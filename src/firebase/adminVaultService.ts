import {
  doc,
  getDoc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebaseClient';
import { AdminAccountVaultEntry } from '../types/ioisplay';
import {
  buildPublicPlayerFromBlueprint,
  RankedSeedProfileBlueprint,
  TOP_30_RANKED_BLUEPRINTS,
} from '../utils/rankedProfilesSeed';

const PASSWORD_ALPHABET =
  'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-fA-F]/g, '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function generateStrongPassword(length = 12): string {
  const random = new Uint8Array(length);
  window.crypto.getRandomValues(random);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += PASSWORD_ALPHABET[random[i] % PASSWORD_ALPHABET.length];
  }
  return out;
}

export async function hashPasswordPBKDF2(
  password: string,
  existingSaltHex?: string
): Promise<{ hashHex: string; saltHex: string }> {
  const saltBytes = existingSaltHex
    ? hexToBytes(existingSaltHex)
    : window.crypto.getRandomValues(new Uint8Array(16));
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return {
    hashHex: bytesToHex(new Uint8Array(derivedBits)),
    saltHex: bytesToHex(saltBytes),
  };
}

export async function verifyPasswordPBKDF2(
  candidatePassword: string,
  saltHex: string,
  expectedHashHex: string
): Promise<boolean> {
  if (!candidatePassword || !saltHex || !expectedHashHex) return false;
  const { hashHex } = await hashPasswordPBKDF2(candidatePassword, saltHex);
  if (hashHex.length !== expectedHashHex.length) return false;
  let diff = 0;
  for (let i = 0; i < hashHex.length; i++) {
    diff |= hashHex.charCodeAt(i) ^ expectedHashHex.charCodeAt(i);
  }
  return diff === 0;
}

async function deriveVaultAesKey(
  passphrase: string,
  vaultSaltBytes: Uint8Array,
  usage: KeyUsage[]
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const material = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: vaultSaltBytes.buffer as ArrayBuffer,
      iterations: 100000,
      hash: 'SHA-256',
    },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    usage
  );
}

export interface DecryptedVaultPayload {
  loginAddress: string;
  username: string;
  playerCode: string;
  password: string;
}

export async function encryptCredentialWithVaultKey(
  passphrase: string,
  payload: DecryptedVaultPayload
): Promise<{ encryptedCredential: string; iv: string; vaultSalt: string }> {
  const vaultSaltBytes = window.crypto.getRandomValues(new Uint8Array(16));
  const ivBytes = window.crypto.getRandomValues(new Uint8Array(12));
  const aesKey = await deriveVaultAesKey(passphrase, vaultSaltBytes, ['encrypt']);
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuf = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: ivBytes.buffer as ArrayBuffer },
    aesKey,
    encoded
  );
  return {
    encryptedCredential: bytesToBase64(new Uint8Array(cipherBuf)),
    iv: bytesToBase64(ivBytes),
    vaultSalt: bytesToHex(vaultSaltBytes),
  };
}

export async function decryptCredentialWithVaultKey(
  passphrase: string,
  entry: Pick<AdminAccountVaultEntry, 'encryptedCredential' | 'iv' | 'vaultSalt'>
): Promise<DecryptedVaultPayload | null> {
  try {
    const vaultSaltBytes = hexToBytes(entry.vaultSalt);
    const ivBytes = base64ToBytes(entry.iv);
    const cipherBytes = base64ToBytes(entry.encryptedCredential);
    const aesKey = await deriveVaultAesKey(passphrase, vaultSaltBytes, ['decrypt']);
    const plainBuf = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: ivBytes.buffer as ArrayBuffer },
      aesKey,
      cipherBytes.buffer as ArrayBuffer
    );
    const parsed = JSON.parse(new TextDecoder().decode(plainBuf)) as DecryptedVaultPayload;
    if (!parsed || typeof parsed.password !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

async function seedChunkOfRankedProfiles(
  chunk: RankedSeedProfileBlueprint[],
  vaultPassphrase: string
): Promise<number> {
  const batch = writeBatch(db);
  let seededCount = 0;

  for (const bp of chunk) {
    const playerRef = doc(db, 'players', bp.uid);
    const vaultRef = doc(db, 'admin_account_vault', bp.uid);
    const roomRef = doc(db, 'rooms', bp.roomId);

    const [existingPlayer, existingVault, existingRoom] = await Promise.all([
      getDoc(playerRef),
      getDoc(vaultRef),
      getDoc(roomRef),
    ]);

    const publicPlayer = buildPublicPlayerFromBlueprint(bp);
    if (!existingPlayer.exists()) {
      batch.set(playerRef, {
        ...publicPlayer,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(playerRef, {
        ...publicPlayer,
        updatedAt: serverTimestamp(),
      });
    }

    // Reserve unique handles if missing
    const handles: { key: string; kind: 'playerCode' | 'username' | 'roomId' }[] = [
      { key: bp.playerCode.toLowerCase(), kind: 'playerCode' },
      { key: bp.username.toLowerCase(), kind: 'username' },
      { key: bp.roomId, kind: 'roomId' },
    ];
    for (const h of handles) {
      const hRef = doc(db, 'unique_handles', h.key);
      const hSnap = await getDoc(hRef);
      if (!hSnap.exists()) {
        batch.set(hRef, {
          key: h.key,
          kind: h.kind,
          ownerUid: bp.uid,
          createdAt: serverTimestamp(),
        });
      }
    }

    // Create ranked VIP room + 8 seats if not present
    if (!existingRoom.exists()) {
      batch.set(roomRef, {
        roomId: bp.roomId,
        hostUid: bp.uid,
        hostCode: bp.playerCode,
        hostName: bp.displayName,
        title: bp.roomTitle,
        topic: bp.roomTopic,
        activeGame: bp.roomActiveGame,
        roomTheme: bp.rankTier <= 10 ? 'nightclub' : 'lounge',
        language: bp.preferredLanguage,
        tags: bp.interests,
        seatCount: 8,
        onlineCount: Math.max(2, Math.min(8, 9 - (bp.rankTier % 7))),
        charmTotal: bp.charm,
        isOfficial: bp.rankTier <= 5,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (let seatIdx = 0; seatIdx < 8; seatIdx++) {
        batch.set(doc(db, 'rooms', bp.roomId, 'seats', String(seatIdx)), {
          seatIndex: seatIdx,
          occupantUid: seatIdx === 0 ? bp.uid : '',
          occupantName: seatIdx === 0 ? bp.displayName : '',
          occupantCode: seatIdx === 0 ? bp.playerCode : '',
          occupantFrame: seatIdx === 0 ? bp.activeFrame : '',
          isMicOn: seatIdx === 0,
          isSpeaking: false,
          charmInRoom: seatIdx === 0 ? Math.round(bp.charm / 10) : 0,
          ...(seatIdx === 0 ? { occupantAvatar: bp.avatarConfig } : {}),
          updatedAt: serverTimestamp(),
        });
      }
    }

    // Encrypt and PBKDF2-hash vault credential record ONLY if new vault entry or missing
    if (!existingVault.exists()) {
      const freshPassword = generateStrongPassword(12);
      const { hashHex, saltHex } = await hashPasswordPBKDF2(freshPassword);
      const encrypted = await encryptCredentialWithVaultKey(vaultPassphrase, {
        loginAddress: bp.loginAddress,
        username: bp.username,
        playerCode: bp.playerCode,
        password: freshPassword,
      });

      batch.set(vaultRef, {
        uid: bp.uid,
        rankTier: bp.rankTier,
        displayName: bp.displayName,
        username: bp.username,
        playerCode: bp.playerCode,
        roomId: bp.roomId,
        loginAddress: bp.loginAddress,
        passwordHash: hashHex,
        passwordSalt: saltHex,
        encryptedCredential: encrypted.encryptedCredential,
        iv: encrypted.iv,
        vaultSalt: encrypted.vaultSalt,
        keyVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    seededCount += 1;
  }

  await batch.commit();
  return seededCount;
}

export async function provisionTop30RankedProfiles(
  vaultPassphrase: string
): Promise<{ ok: boolean; count: number; error?: string }> {
  const cleanPass = vaultPassphrase.trim();
  if (cleanPass.length < 6) {
    return {
      ok: false,
      count: 0,
      error: 'Admin Vault Passphrase must be at least 6 characters.',
    };
  }

  try {
    let total = 0;
    // Chunk of 3 keeps each Firestore batch well under the 500-op limit (~42 ops/chunk)
    for (let i = 0; i < TOP_30_RANKED_BLUEPRINTS.length; i += 3) {
      const slice = TOP_30_RANKED_BLUEPRINTS.slice(i, i + 3);
      total += await seedChunkOfRankedProfiles(slice, cleanPass);
    }
    return { ok: true, count: total };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'admin_account_vault');
  }
}

export async function rotateVaultEntryPassword(
  entry: AdminAccountVaultEntry,
  newPlainPassword: string,
  vaultPassphrase: string
): Promise<{ ok: boolean; newPassword?: string; error?: string }> {
  const passToUse = newPlainPassword.trim() || generateStrongPassword(12);
  if (passToUse.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters.' };
  }
  if (vaultPassphrase.trim().length < 6) {
    return { ok: false, error: 'Enter your Admin Vault Passphrase to encrypt credentials.' };
  }

  try {
    const { hashHex, saltHex } = await hashPasswordPBKDF2(passToUse);
    const encrypted = await encryptCredentialWithVaultKey(vaultPassphrase.trim(), {
      loginAddress: entry.loginAddress,
      username: entry.username,
      playerCode: entry.playerCode,
      password: passToUse,
    });

    const batch = writeBatch(db);
    batch.update(doc(db, 'admin_account_vault', entry.uid), {
      passwordHash: hashHex,
      passwordSalt: saltHex,
      encryptedCredential: encrypted.encryptedCredential,
      iv: encrypted.iv,
      vaultSalt: encrypted.vaultSalt,
      keyVersion: (entry.keyVersion || 1) + 1,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { ok: true, newPassword: passToUse };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `admin_account_vault/${entry.uid}`);
  }
}
