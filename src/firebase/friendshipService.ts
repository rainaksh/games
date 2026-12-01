import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, isValidFirestoreId, OperationType } from './firebaseClient';
import { FriendshipRecord, PlayerProfile } from '../types/ioisplay';

export function makeFriendshipId(uidA: string, uidB: string): string {
  const [a, b] = [uidA.trim(), uidB.trim()].sort();
  return `${a}_${b}`.slice(0, 120);
}

export function subscribeFriendships(
  uid: string,
  onUpdate: (friendships: FriendshipRecord[]) => void
): () => void {
  if (!isValidFirestoreId(uid)) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'friendships'),
    where('participants', 'array-contains', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<FriendshipRecord, 'id'>) }))
        .sort((a, b) => {
          const ta = (a.updatedAt as { seconds?: number } | undefined)?.seconds || 0;
          const tb = (b.updatedAt as { seconds?: number } | undefined)?.seconds || 0;
          return tb - ta;
        });
      onUpdate(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'friendships')
  );
}

const safeName = (name?: string, username?: string) => {
  const cleaned = (name || username || 'Player').trim().slice(0, 40);
  return cleaned.length >= 1 ? cleaned : 'Player';
};

const safeCode = (code?: string) => {
  const cleaned = (code || '').trim().slice(0, 16);
  return cleaned.length >= 4 ? cleaned : 'PLAYERRK00';
};

export async function sendFriendRequest(
  from: PlayerProfile,
  to: PlayerProfile
): Promise<{ ok: boolean; error?: string }> {
  if (from.uid === to.uid) {
    return { ok: false, error: 'You cannot add yourself as a friend.' };
  }
  const friendshipId = makeFriendshipId(from.uid, to.uid);
  const ref = doc(db, 'friendships', friendshipId);
  const participants = [from.uid, to.uid].sort();
  const notifRef = doc(db, 'notifications', to.uid, 'items', `fr_${from.uid}_${Date.now()}`);

  const requesterName = safeName(from.displayName, from.username);
  const requesterCode = safeCode(from.playerCode);
  const recipientName = safeName(to.displayName, to.username);
  const recipientCode = safeCode(to.playerCode);

  try {
    await runTransaction(db, async (tx) => {
      const existing = await tx.get(ref);
      if (existing.exists()) {
        const cur = existing.data() as FriendshipRecord;
        if (cur.status === 'accepted') throw new Error('ALREADY_FRIENDS');
        if (cur.status === 'pending') {
          if (cur.recipientUid === from.uid) throw new Error('INCOMING_PENDING');
          throw new Error('ALREADY_PENDING');
        }
        // If previously declined, delete and recreate cleanly
        tx.delete(ref);
      }

      tx.set(ref, {
        requesterUid: from.uid,
        requesterName,
        requesterCode,
        recipientUid: to.uid,
        recipientName,
        recipientCode,
        participants,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      } satisfies Omit<FriendshipRecord, 'id'>);

      tx.set(notifRef, {
        uid: to.uid,
        title: 'New Friend Request',
        body: `${requesterName} sent you a Friend Request on RGS.`.slice(0, 240),
        category: 'relationship',
        read: false,
        createdAt: serverTimestamp(),
      });
    });

    return { ok: true };
  } catch (err) {
    if (err instanceof Error && err.message === 'ALREADY_FRIENDS') {
      return { ok: false, error: 'You are already friends!' };
    }
    if (err instanceof Error && err.message === 'INCOMING_PENDING') {
      return {
        ok: false,
        error: `${recipientName} already sent you a friend request — confirm it in Pending Requests!`,
      };
    }
    if (err instanceof Error && err.message === 'ALREADY_PENDING') {
      return { ok: false, error: 'Friend request is already pending.' };
    }
    handleFirestoreError(err, OperationType.CREATE, `friendships/${friendshipId}`);
  }
}

export async function respondFriendRequest(
  friendship: FriendshipRecord,
  accept: boolean
): Promise<{ ok: boolean }> {
  const ref = doc(db, 'friendships', friendship.id);
  const recipientName = safeName(friendship.recipientName);
  try {
    if (accept) {
      await updateDoc(ref, {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });
      // Non-blocking notification to requester
      try {
        const notifRef = doc(
          db,
          'notifications',
          friendship.requesterUid,
          'items',
          `fr_acc_${friendship.recipientUid}_${Date.now()}`
        );
        await runTransaction(db, async (tx) => {
          tx.set(notifRef, {
            uid: friendship.requesterUid,
            title: 'Friend Request Accepted',
            body: `${recipientName} accepted your Friend Request!`.slice(0, 240),
            category: 'relationship',
            read: false,
            createdAt: serverTimestamp(),
          });
        });
      } catch {
        // Ignore notification errors
      }
    } else {
      await deleteDoc(ref);
    }
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `friendships/${friendship.id}`);
  }
}

export async function cancelOrUnfriend(friendshipId: string): Promise<{ ok: boolean }> {
  try {
    await deleteDoc(doc(db, 'friendships', friendshipId));
    return { ok: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friendships/${friendshipId}`);
  }
}
