/**
 * ioisplay Firestore Security Rules — Dirty Dozen Red Team Test Specification
 * Run against Firebase Emulator Suite when testing locally.
 */
export const DIRTY_DOZEN_PAYLOADS = [
  {
    name: '1. Self-Admin Escalation on /players/{uid}',
    path: 'players/attackerUid',
    operation: 'create',
    payload: { uid: 'attackerUid', role: 'admin', playerCode: 'PLAYERRK99', username: 'attacker', roomId: '999999' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Shadow Ghost Field on /players/{uid}',
    path: 'players/attackerUid',
    operation: 'create',
    payload: { uid: 'attackerUid', isVipBypass: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Immutable playerCode Tamper',
    path: 'players/user1',
    operation: 'update',
    payload: { playerCode: 'HACKED01' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Immutable roomId Tamper',
    path: 'players/user1',
    operation: 'update',
    payload: { roomId: '123456' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Symbol Injection in Username',
    path: 'players/user1',
    operation: 'update',
    payload: { username: 'bad_name!', usernameLower: 'bad_name!' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Cross-User PII Leak on /users_private/{uid}',
    path: 'users_private/victimUid',
    operation: 'get',
    payload: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Unverified Email Spoof Claiming Admin',
    path: 'players/attackerUid',
    operation: 'create',
    authOverride: { email: 'santosh09patidar@gmail.com', email_verified: false },
    payload: { uid: 'attackerUid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Forged Author on /moments/{momentId}',
    path: 'moments/m1',
    operation: 'create',
    payload: { authorUid: 'victimUid', content: 'spoofed post' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Non-Digit Room ID Creation',
    path: 'rooms/abcroom',
    operation: 'create',
    payload: { roomId: 'abcroom', hostUid: 'user1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Non-Participant DM Read',
    path: 'direct_messages/u2_u3/messages/m1',
    operation: 'get',
    payload: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Non-Admin Report Resolution',
    path: 'reports/r1',
    operation: 'update',
    payload: { status: 'resolved' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Timestamp Forgery on Global Chat',
    path: 'global_chat/g1',
    operation: 'create',
    payload: { senderUid: 'user1', text: 'hi', createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
];
