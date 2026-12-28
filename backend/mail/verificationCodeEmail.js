import { COLORS, FONT, escapeHtml, renderLayout, siteUrlFrom } from './layout.js';
import { VERIFY_CODE_MINUTES } from '../utils/instructorVerification.js';

/**
 * The instructor email check: a 6-digit code sent when a teacher registers
 * (or asks for a new one). Uses the shared branded layout with the logos.
 * The name is escaped; a plain text part goes with it. No tracking images.
 */

export const VERIFICATION_SUBJECT = 'Your AgriCore verification code';
export const VERIFICATION_PREHEADER = 'Type this code in AgriCore to finish creating your instructor account.';
const expiryLine = () => `This code expires in ${VERIFY_CODE_MINUTES} minutes.`;
const IGNORE_LINE = 'If you did not create an AgriCore account, you can ignore this email.';

const FOOTER = [
  'Davao Oriental State University · BS Agriculture · Principles of Crop Protection I',
  IGNORE_LINE,
];

/** One line of text, so a name cannot break the plain text layout. */
const oneLine = (value, fallback) => String(value ?? '').replace(/\s+/g, ' ').trim() || fallback;

export function verificationEmailText({ firstName, code }) {
  return [
    `Hi ${oneLine(firstName, 'there')},`,
    '',
    'Use this code to finish creating your AgriCore instructor account:',
    '',
    `    ${code}`,
    '',
    expiryLine(),
    IGNORE_LINE,
    '',
    FOOTER[0],
  ].join('\n');
}

export function verificationEmailHtml({ firstName, code, siteUrl = siteUrlFrom() }) {
  const first = oneLine(firstName, 'there');
  const contentHtml = `<!-- Greeting -->
  <tr>
    <td style="padding:32px 32px 4px 32px; font-family:${FONT};">
      <h1 style="margin:0 0 14px 0; font-family:${FONT}; font-size:24px; line-height:1.3; font-weight:bold; color:${COLORS.green900};">Hi ${escapeHtml(first)},</h1>
      <p style="margin:0; font-family:${FONT}; font-size:16px; line-height:1.6; color:${COLORS.ink};">
        Use this code to finish creating your AgriCore instructor account.
      </p>
    </td>
  </tr>

  <!-- Code -->
  <tr>
    <td align="center" style="padding:24px 32px 8px 32px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLORS.green50}" style="background-color:${COLORS.green50}; border:1px solid ${COLORS.green100}; border-radius:12px;">
        <tr>
          <td align="center" style="padding:18px 28px; font-family:'Courier New', Courier, monospace; font-size:36px; line-height:1.2; font-weight:bold; letter-spacing:10px; color:${COLORS.green900};">${escapeHtml(code)}</td>
        </tr>
      </table>
    </td>
  </tr>

  <tr>
    <td align="center" style="padding:12px 32px 4px 32px; font-family:${FONT}; font-size:15px; line-height:1.6; color:${COLORS.ink};">
      ${escapeHtml(expiryLine())}
    </td>
  </tr>
  <tr>
    <td align="center" style="padding:4px 32px 26px 32px; font-family:${FONT}; font-size:13px; line-height:1.6; color:${COLORS.muted};">
      ${escapeHtml(IGNORE_LINE)}
    </td>
  </tr>`;

  return renderLayout({ title: VERIFICATION_SUBJECT, preheader: VERIFICATION_PREHEADER, contentHtml, footerLines: FOOTER, siteUrl });
}

/** Subject, HTML and text together. */
export function verificationEmail(details) {
  return { subject: VERIFICATION_SUBJECT, html: verificationEmailHtml(details), text: verificationEmailText(details) };
}
