# Instructor registration: audit (2026-12-28)

## What exists and will be reused
| Part | Where | Notes |
|---|---|---|
| Register page, student and instructor modes | frontend/src/components/auth/RegisterForm.jsx | Instructor mode asks for a first section name and two section passwords (to be removed). |
| Register rules in the browser | frontend/src/utils/registerForm.js, services/authService.js | |
| Instructor register endpoint | POST /api/auth/register, registerTeacher() in controllers/auth.controller.js | Makes a pending, unverified account; replaces an unverified one; 3 requests an hour per address. |
| Email code | controllers/emailVerification.controller.js, utils/emailCode.js, utils/instructorVerification.js | 6 digits, hashed, 5 wrong tries, 60 s resend wait. Expiry 15 min and 3 sends in 15 min (shared with password reset). |
| Code email (Brevo) | mail/verificationCodeEmail.js, mail/send.js | |
| Code screen | components/auth/VerifyEmailScreen.jsx | |
| Approval setting | SystemSetting requireInstructorApproval (default ON), Admin settings page | |
| Pending approval | Manage instructors (Approve, Reject), Overview "Pending approvals", sidebar badge | Unverified accounts also show there (to be hidden). |
| Login handling | controllers/auth.controller.js signIn() | Unverified opens the code screen; pending shows a waiting message; both only after the right password. |
| Cleanup | utils/unverifiedCleanup.js, started by server.js | Removes unverified instructors after 24 hours (to become 7 days). |
| Activity log | approve-instructor, reject-instructor | No "registered" or "verified" entries yet. |

## Missing
- No approve or reject email to the instructor.
- No bell notification to the admin for a new instructor.
- No disposable email block.

## Tests that cover this
instructorVerification.test.js, instructorVerificationUi.test.js, registerAccountType.test.js.

## Old data
Pending accounts that still hold a first section request (teacherRequest) keep working: approving one still makes or claims that section.

## How it works now (2026-12-28)
1. Sign up with name, email and password. No section. Any email domain; throwaway mail services are refused.
2. A 6 digit code goes to the email: 10 minutes, 5 wrong tries, a new code after 60 seconds, at most 5 resends an hour.
3. With "Approve instructor accounts" ON, the account waits for the program head (bell, Overview tile, Manage instructors). Approve and Reject send an email. OFF: active right after the code.
4. Sign ups that never type the code are not in the queue and are removed after 7 days (the server does this every hour).

## Cleanup by hand (from backend, on a clean copy of origin/main)
```
node scripts/cleanup-unverified-instructors.js                      # dry run
node scripts/cleanup-unverified-instructors.js --apply              # backup, then remove
node scripts/cleanup-unverified-instructors.js --restore backups/<file>          # dry run
node scripts/cleanup-unverified-instructors.js --restore backups/<file> --apply
```
