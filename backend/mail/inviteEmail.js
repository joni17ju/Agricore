import { COLORS, FONT, button, escapeHtml, renderLayout, siteUrlFrom } from './layout.js';
import { INVITE_HOURS } from '../utils/instructorInvite.js';

/**
 * "Set your password": sent when an administrator makes an instructor account.
 * It carries one single-use link and never a password.
 */

export const INVITE_SUBJECT = 'Set your password to start using AgriCore';
const PREHEADER = 'Your instructor account is ready. Set your password to log in.';
const COURSE = 'Principles of Crop Protection I';
const FOOTER = [
  `Davao Oriental State University · BS Agriculture · ${COURSE}`,
  'You received this email because the AgriCore program head made an instructor account for you. If this is not right, you can ignore this email.',
];

const oneLine = (value, fallback) => String(value ?? '').replace(/\s+/g, ' ').trim() || fallback;

export const inviteUrlFor = (token, siteUrl = siteUrlFrom()) => `${siteUrl}/set-password?token=${encodeURIComponent(token)}`;

export function inviteEmailText({ firstName, token, siteUrl = siteUrlFrom() }) {
  return [
    `Hi ${oneLine(firstName, 'there')},`,
    '',
    'The AgriCore program head made an instructor account for you.',
    'Open this link to choose your own password:',
    '',
    inviteUrlFor(token, siteUrl),
    '',
    `The link works once and expires in ${INVITE_HOURS} hours.`,
    '',
    ...FOOTER,
  ].join('\n');
}

export function inviteEmailHtml({ firstName, token, siteUrl = siteUrlFrom() }) {
  const url = inviteUrlFor(token, siteUrl);
  const contentHtml = `<tr>
    <td style="padding:32px 32px 4px 32px; font-family:${FONT};">
      <h1 style="margin:0 0 14px 0; font-family:${FONT}; font-size:24px; line-height:1.3; font-weight:bold; color:${COLORS.green900};">Welcome to AgriCore, ${escapeHtml(oneLine(firstName, 'there'))}!</h1>
      <p style="margin:0; font-family:${FONT}; font-size:16px; line-height:1.6; color:${COLORS.ink};">The program head made an instructor account for you. Choose your own password to get started.</p>
    </td>
  </tr>
  <tr>
    <td align="center" style="padding:24px 32px 6px 32px;">
      ${button({ href: url, label: 'Set your password' })}
    </td>
  </tr>
  <tr>
    <td align="center" style="padding:10px 32px 26px 32px; font-family:${FONT}; font-size:13px; line-height:1.6; color:${COLORS.muted};">
      The link works once and expires in ${INVITE_HOURS} hours.
    </td>
  </tr>`;
  return renderLayout({ title: INVITE_SUBJECT, preheader: PREHEADER, contentHtml, footerLines: FOOTER, siteUrl });
}

export const inviteEmail = (details) => ({ subject: INVITE_SUBJECT, html: inviteEmailHtml(details), text: inviteEmailText(details) });
