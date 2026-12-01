import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, isValidFirestoreId, OperationType } from './firebaseClient';
import {
  PartyGameType,
  PlayerProfile,
  RivalryReasonTag,
  RivalryRecord,
} from '../types/ioisplay';
import { createLiveMatch } from './matchService';

export function makeRivalryId(uidA: string, uidB: string): string {
  const [first, second] = [uidA, uidB].sort();
  return `${first}_${second}`;
}

export function subscribeRivalries(
  uid: string,
  onData: (rows: RivalryRecord[]) => void
): () => void {
  if (!isValidFirestoreId(uid)) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    query(collection(db, 'rivalries'), where('participants', 'array-contains', uid)),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<RivalryRecord, 'id'>) }))
        .sort((a, b) => {
          const ta = (a.updatedAt as { seconds?: number } | undefined)?.seconds || 0;
          const tb = (b.updatedAt as { seconds?: number } | undefined)?.seconds || 0;
          return tb - ta;
        });
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'rivalries')
  );
}

export async function markPlayerAsEnemy(params: {
  challenger: PlayerProfile;
  target: PlayerProfile;
  reasonTag: RivalryReasonTag;
  note?: string;
}): Promise<{ ok: boolean; error?: string; rivalryId?: string }> {
  if (params.challenger.uid === params.target.uid) {
    return { ok: false, error: 'You cannot declare yourself as an enemy.' };
  }
  const rivalryId = makeRivalryId(params.challenger.uid, params.target.uid);
  const participants = [params.challenger.uid, params.target.uid].sort();
  const ref = doc(db, 'rivalries', rivalryId);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        reasonTag: params.reasonTag,
        note: (params.note || '').trim().slice(0, 160),
        status: 'active',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        challengerUid: params.challenger.uid,
        challengerName: params.challenger.displayName.slice(0, 40),
        challengerCode: params.challenger.playerCode,
        targetUid: params.target.uid,
        targetName: params.target.displayName.slice(0, 40),
        targetCode: params.target.playerCode,
        participants,
        reasonTag: params.reasonTag,
        note: (params.note || '').trim().slice(0, 160),
        tauntText: '',
        status: 'active',
        blockedByUids: [],
        winsMap: { [params.challenger.uid]: 0, [params.target.uid]: 0 },
        duelGameType: 'NONE',
        duelMatchId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { ok: true, rivalryId };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `rivalries/${rivalryId}`);
  }
}

export async function toggleBlockEnemy(
  rivalryId: string,
  myUid: string,
  block: boolean
): Promise<void> {
  const ref = doc(db, 'rivalries', rivalryId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const data = snap.data() as RivalryRecord;
      const current = Array.isArray(data.blockedByUids) ? data.blockedByUids : [];
      const next = block
        ? Array.from(new Set([...current, myUid])).slice(0, 2)
        : current.filter((u) => u !== myUid);
      tx.update(ref, {
        blockedByUids: next,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rivalries/${rivalryId}`);
  }
}

export async function sendRivalryTaunt(
  rivalryId: string,
  tauntText: string
): Promise<void> {
  const clean = tauntText.trim().slice(0, 140);
  if (!clean) return;
  try {
    await updateDoc(doc(db, 'rivalries', rivalryId), {
      tauntText: clean,
      status: 'active',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rivalries/${rivalryId}`);
  }
}

export async function declarePeaceTruce(rivalryId: string, acceptTruce: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'rivalries', rivalryId), {
      status: acceptTruce ? 'truce' : 'active',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rivalries/${rivalryId}`);
  }
}

export async function removeRivalry(rivalryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'rivalries', rivalryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `rivalries/${rivalryId}`);
  }
}

export async function challengeEnemyToDuel(params: {
  rivalry: RivalryRecord;
  challenger: PlayerProfile;
  gameType: Exclude<PartyGameType, 'NONE'>;
}): Promise<string> {
  const matchId = await createLiveMatch(params.challenger, params.gameType, '');
  try {
    await updateDoc(doc(db, 'rivalries', params.rivalry.id), {
      status: 'active',
      duelGameType: params.gameType,
      duelMatchId: matchId,
      tauntText: `${params.challenger.displayName} challenged you to ${params.gameType} (${matchId})!`.slice(0, 140),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rivalries/${params.rivalry.id}`);
  }
  return matchId;
}

export async function recordRivalryMatchOutcome(
  winnerUid: string,
  participantUids: string[]
): Promise<void> {
  if (!winnerUid || participantUids.length < 2) return;
  const opponents = participantUids.filter((u) => u && u !== winnerUid);
  await Promise.all(
    opponents.map(async (oppUid) => {
      const rivalryId = makeRivalryId(winnerUid, oppUid);
      const ref = doc(db, 'rivalries', rivalryId);
      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return;
          const data = snap.data() as RivalryRecord;
          const nextWins = { ...(data.winsMap || {}) };
          nextWins[winnerUid] = (Number(nextWins[winnerUid]) || 0) + 1;
          tx.update(ref, {
            winsMap: nextWins,
            duelMatchId: '',
            updatedAt: serverTimestamp(),
          });
        });
      } catch {
        // Non-blocking if no rivalry doc exists between these players
      }
    })
  );
}
