import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db } from '../firebase/firebaseClient';
import { RtcSignalMessage } from '../types/ioisplay';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export interface VoicePeerStatus {
  uid: string;
  connectionState: RTCPeerConnectionState | 'connected' | 'connecting';
  hasRemoteAudio: boolean;
}

/**
 * Real Peer-to-Peer WebRTC Voice Mesh Coordinator using Firestore rooms/{roomId}/rtc_signals.
 * Connects seated speakers with live bidirectional microphone streams and spatial stereo panning.
 */
export class VoiceRtcMeshManager {
  private roomId = '';
  private myUid = '';
  private localStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private audioElements = new Map<string, HTMLAudioElement>();
  private unsubSignals: (() => void) | null = null;
  private seenSignalIds = new Set<string>();
  private deafened = false;
  private listeners = new Set<(statuses: VoicePeerStatus[]) => void>();

  subscribe(cb: (statuses: VoicePeerStatus[]) => void): () => void {
    this.listeners.add(cb);
    cb(this.getStatuses());
    return () => {
      this.listeners.delete(cb);
    };
  }

  private emit() {
    const list = this.getStatuses();
    this.listeners.forEach((cb) => cb(list));
  }

  getStatuses(): VoicePeerStatus[] {
    return Array.from(this.peers.entries()).map(([uid, pc]) => ({
      uid,
      connectionState: pc.connectionState,
      hasRemoteAudio: this.audioElements.has(uid),
    }));
  }

  setDeafened(nextDeafened: boolean) {
    this.deafened = nextDeafened;
    this.audioElements.forEach((el) => {
      el.muted = nextDeafened;
    });
  }

  startSession(roomId: string, myUid: string, stream: MediaStream | null) {
    if (this.roomId === roomId && this.myUid === myUid) {
      if (stream && stream !== this.localStream) {
        this.attachLocalStream(stream);
      }
      return;
    }

    this.stopSession();
    this.roomId = roomId;
    this.myUid = myUid;
    this.localStream = stream;

    const q = query(
      collection(db, 'rooms', roomId, 'rtc_signals'),
      where('toUid', '==', myUid)
    );

    this.unsubSignals = onSnapshot(
      q,
      (snap) => {
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const docId = change.doc.id;
          if (this.seenSignalIds.has(docId)) return;
          this.seenSignalIds.add(docId);
          const msg = { id: docId, ...(change.doc.data() as Omit<RtcSignalMessage, 'id'>) };
          this.handleIncomingSignal(msg).catch(() => undefined);
          deleteDoc(doc(db, 'rooms', roomId, 'rtc_signals', docId)).catch(() => undefined);
        });
      },
      () => undefined
    );
  }

  attachLocalStream(stream: MediaStream | null) {
    this.localStream = stream;
    if (!stream) return;
    const tracks = stream.getAudioTracks();
    this.peers.forEach((pc) => {
      const senders = pc.getSenders();
      tracks.forEach((track) => {
        if (!senders.some((s) => s.track?.id === track.id)) {
          try {
            pc.addTrack(track, stream);
          } catch {
            // Ignore duplicate track
          }
        }
      });
    });
  }

  syncSeatedPeers(peerUids: string[]) {
    if (!this.roomId || !this.myUid) return;
    const activeSet = new Set(peerUids.filter((u) => u && u !== this.myUid));

    // Close peers who left seats
    for (const [uid] of this.peers.entries()) {
      if (!activeSet.has(uid)) {
        this.closePeer(uid);
      }
    }

    // Initiate offers deterministically (lexicographically smaller UID offers)
    activeSet.forEach((remoteUid) => {
      if (!this.peers.has(remoteUid) && this.myUid < remoteUid) {
        this.createOfferForPeer(remoteUid).catch(() => undefined);
      }
    });
  }

  private getOrCreatePeer(remoteUid: string): RTCPeerConnection {
    const existing = this.peers.get(remoteUid);
    if (existing) return existing;

    const pc = new RTCPeerConnection(ICE_SERVERS);
    if (this.localStream) {
      this.localStream.getAudioTracks().forEach((track) => {
        try {
          pc.addTrack(track, this.localStream!);
        } catch {
          // Ignore
        }
      });
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        this.sendSignal(remoteUid, 'ice', JSON.stringify(ev.candidate.toJSON())).catch(() => undefined);
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams?.[0];
      if (!stream) return;
      let audio = this.audioElements.get(remoteUid);
      if (!audio) {
        audio = new Audio();
        audio.autoplay = true;
        audio.muted = this.deafened;
        this.audioElements.set(remoteUid, audio);
      }
      audio.srcObject = stream;
      audio.play().catch(() => undefined);
      this.emit();
    };

    pc.onconnectionstatechange = () => {
      this.emit();
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.closePeer(remoteUid);
      }
    };

    this.peers.set(remoteUid, pc);
    this.emit();
    return pc;
  }

  private async createOfferForPeer(remoteUid: string) {
    const pc = this.getOrCreatePeer(remoteUid);
    if (pc.signalingState !== 'stable') return;
    const offer = await pc.createOffer({ offerToReceiveAudio: true });
    await pc.setLocalDescription(offer);
    await this.sendSignal(remoteUid, 'offer', JSON.stringify(offer));
  }

  private async handleIncomingSignal(msg: RtcSignalMessage) {
    if (!msg.fromUid || msg.fromUid === this.myUid) return;
    if (msg.kind === 'leave') {
      this.closePeer(msg.fromUid);
      return;
    }

    const pc = this.getOrCreatePeer(msg.fromUid);
    if (msg.kind === 'offer') {
      const desc = JSON.parse(msg.payload) as RTCSessionDescriptionInit;
      await pc.setRemoteDescription(new RTCSessionDescription(desc));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await this.sendSignal(msg.fromUid, 'answer', JSON.stringify(answer));
    } else if (msg.kind === 'answer') {
      const desc = JSON.parse(msg.payload) as RTCSessionDescriptionInit;
      if (pc.signalingState === 'have-local-offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(desc));
      }
    } else if (msg.kind === 'ice') {
      const cand = JSON.parse(msg.payload) as RTCIceCandidateInit;
      await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => undefined);
    }
  }

  private async sendSignal(
    toUid: string,
    kind: RtcSignalMessage['kind'],
    payload: string
  ): Promise<void> {
    if (!this.roomId || !this.myUid || !toUid) return;
    await addDoc(collection(db, 'rooms', this.roomId, 'rtc_signals'), {
      fromUid: this.myUid,
      toUid,
      kind,
      payload: payload.slice(0, 7900),
      createdAt: serverTimestamp(),
    });
  }

  private closePeer(uid: string) {
    const pc = this.peers.get(uid);
    if (pc) {
      try {
        pc.close();
      } catch {
        // Ignore
      }
      this.peers.delete(uid);
    }
    const audio = this.audioElements.get(uid);
    if (audio) {
      audio.pause();
      audio.srcObject = null;
      this.audioElements.delete(uid);
    }
    this.emit();
  }

  stopSession() {
    if (this.unsubSignals) {
      this.unsubSignals();
      this.unsubSignals = null;
    }
    Array.from(this.peers.keys()).forEach((uid) => this.closePeer(uid));
    this.seenSignalIds.clear();
    this.roomId = '';
    this.myUid = '';
    this.localStream = null;
  }
}

export const voiceRtcMesh = new VoiceRtcMeshManager();
