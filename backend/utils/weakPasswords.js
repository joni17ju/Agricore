/**
 * A small list of the most common weak passwords (lowercase), used by
 * passwordPolicy.js. IDENTICAL COPIES live in backend/utils/weakPasswords.js
 * and frontend/src/utils/weakPasswords.js (a test compares them).
 *
 * Only passwords that would otherwise pass the length, letter and number
 * rules need to be here (shorter or digit-only ones fail those rules already).
 * Compared case-insensitively, with spaces removed.
 */
export const WEAK_PASSWORDS = Object.freeze([
  // The classics, with the usual digits added.
  'password1', 'password12', 'password123', 'password1234', 'passw0rd', 'p4ssw0rd', 'password2024', 'password2025', 'password2026',
  'qwerty123', 'qwerty1234', 'qwertyuiop1', '1qaz2wsx', 'zaq12wsx', '1q2w3e4r', '1q2w3e4r5t', 'q1w2e3r4', 'qazwsx123', 'asdf1234', 'zxcvbnm1',
  'abc12345', 'abcd1234', 'abc123456', 'a1b2c3d4', '123456789a', 'a123456789', '12345678a', '1234abcd', '123qwe123', '123abc123',
  'iloveyou1', 'iloveyou2', 'iloveyou123', 'admin123', 'admin1234', 'administrator1', 'welcome1', 'welcome123', 'welcome2024',
  'letmein1', 'letmein123', 'trustno1', 'changeme1', 'changeme123', 'default123', 'test1234', 'testing123', 'guest1234', 'user1234',
  'login123', 'secret123', 'hello123', 'hello1234', 'loveyou1', 'lovely123', 'monkey123', 'dragon123', 'master123', 'shadow123',
  'football1', 'baseball1', 'basketball1', 'soccer123', 'superman1', 'batman123', 'princess1', 'sunshine1', 'starwars1', 'pokemon123',
  'michael1', 'charlie1', 'jordan23', 'jessica1', 'ashley123', 'iloveu123', 'computer1', 'internet1', 'whatever1', 'freedom1',
  'mahalkita1', 'mahalkoikaw1', 'pilipinas1', 'philippines1', 'student1', 'student123', 'school123', 'teacher1', 'teacher123', 'classof2026',
  // This app and school: the old shared starting password and its cousins.
  'agricore1', 'agricore12', 'agricore123', 'agricore2026', 'dorsu123', 'dorsu2026', 'dorsu1234',
]);
