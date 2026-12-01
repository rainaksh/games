# ioisplay Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity & Uniqueness**: `players/{uid}` may only be created by `request.auth.uid == uid` with `email_verified == true`. `playerCode`, `roomId`, and `sponsorId` are immutable after creation; `username` must be alphanumeric (`^[a-zA-Z0-9]{3,16}$`), globally unique via `/unique_handles/{handleKey}`, and free of symbols.
2. **PII Isolation**: Email addresses, notification preferences, and `encryptedSyncBlob` live exclusively in `/users_private/{uid}` and are readable/writable only by `uid` or verified admin.
3. **Privilege Escalation Prevention**: Users cannot self-assign `role: 'admin'`, `isMuted`, or `isBanned` on `/players/{uid}`. Only verified admins (`santosh09patidar@gmail.com` or `/admins/{uid}`) may alter `role`, `isMuted`, `isBanned`, `isFlagged`, or report resolutions.
4. **Master Gate & Atomicity**: Room seats/messages, moment likes/comments, guild chat, and direct messages check parent existence/membership via `get()`/`exists()` and `existsAfter()`/`getAfter()` where atomic counters apply.
5. **Temporal Integrity**: All `createdAt` on create and `updatedAt` on update must equal `request.time`.

## 2. Dirty Dozen Attack Payloads (All MUST Return PERMISSION_DENIED)
1. **Self-Admin Escalation**: `create /players/u1` with `role: "admin"` by non-admin.
2. **Shadow Ghost Field**: `create /players/u1` with extra `isVipBypass: true`.
3. **Immutable PlayerCode Tamper**: `update /players/u1` changing `playerCode` from `PLAYERRK01` to `HACK01`.
4. **Immutable RoomId Tamper**: `update /players/u1` changing `roomId` from `100101` to `999999`.
5. **Symbol Injection in Username**: `update /players/u1` setting `username: "bad_name!"`.
6. **PII Leak Attempt**: `get /users_private/u2` as `u1`.
7. **Unverified Email Spoof**: `create /players/u1` with `email_verified: false` claiming admin email.
8. **Forged Moment Author**: `create /moments/m1` with `authorUid: "u2"` as `u1`.
9. **Oversized ID Poisoning**: `get /rooms/AAAA...(200 chars)` or `create /rooms/abc` (non-digits).
10. **Non-Participant DM Read**: `get /direct_messages/u2_u3/messages/m1` as `u1`.
11. **Report Resolution by Non-Admin**: `update /reports/r1` setting `status: "resolved"` by normal user.
12. **Timestamp Forgery**: `create /global_chat/g1` with client-forged `createdAt` != `request.time`.
