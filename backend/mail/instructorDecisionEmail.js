import { COLORS, FONT, button, escapeHtml, renderLayout, siteUrlFrom } from './layout.js';

/**
 * Sent to an instructor when the program head approves or rejects their sign
 * up. No password, code or link with a token is ever in it.
 */

export const APPROVED_SUBJECT = 'Your AgriCore instructor account was approved';
export const REJECTED_SUBJECT = 'Your AgriCore instructor request';
export const APPROVED_LINE = 'Your AgriCore instructor account was approved. You can log in now.';
export const REJECTED_LINE = 'Your request was not approved. Please contact the program head.';

const FOOTER = ['Davao Oriental State University · BS Agriculture · Principles of Crop Protection I'];

/** One line of text, so a name cannot break the plain text layout. */
const oneLine = (value) => String(value ?? '').replace(/\s+/g, ' ').trim() || 'there';

export function instructorDecisionEmail({ firstName, approved, siteUrl = siteUrlFrom() }) {
  const first = oneLine(firstName);
  const line = approved ? APPROVED_LINE : REJECTED_LINE;
  const subject = approved ? APPROVED_SUBJECT : REJECTED_SUBJECT;
  const loginUrl = `${siteUrl}/login`;
  const contentHtml = `<tr>
    <td style="padding:32px 32px 16px 32px; font-family:${FONT};">
      <h1 style="margin:0 0 14px 0; font-family:${FONT}; font-size:24px; line-height:1.3; font-weight:bold; color:${COLORS.green900};">Hi ${escapeHtml(first)},</h1>
      <p style="margin:0; font-family:${FONT}; font-size:16px; line-height:1.6; color:${COLORS.ink};">${escapeHtml(line)}</p>
    </td>
  </tr>${approved ? `
  <tr>
    <td align="center" style="padding:8px 32px 28px 32px;">${button({ href: loginUrl, label: 'Log in to AgriCore' })}</td>
  </tr>` : ''}`;
  return {
    subject,
    html: renderLayout({ title: subject, preheader: line, contentHtml, footerLines: FOOTER, siteUrl }),
    text: [`Hi ${first},`, '', line, ...(approved ? ['', `Log in: ${loginUrl}`] : []), '', ...FOOTER].join('\n'),
  };
}
