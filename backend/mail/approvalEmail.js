import { COLORS, FONT, button, escapeHtml, renderLayout, siteUrlFrom } from './layout.js';

/**
 * "You're in!": sent to a student once, when their instructor approves their
 * request to join a section (utils/approvalEmail.js). No password, section
 * password or code is ever in it, and there are no tracking images.
 */

export const APPROVAL_SUBJECT = "You're in! Your AgriCore account is approved";
export const APPROVAL_PREHEADER = 'Your instructor approved you. Log in and start Module 1.';
export const COURSE = 'Principles of Crop Protection I';
export const WELCOME_SUBJECT = 'Your AgriCore account is ready';
export const WELCOME_PREHEADER = 'Your account is ready, you can log in now.';

const STEPS = [
  'Log in with your school email and the password you created.',
  'Open Module 1 and start your first mission.',
  'Earn XP, badges and climb your section leaderboard.',
];

const FOOTER = [
  `Davao Oriental State University · BS Agriculture · ${COURSE}`,
  'You received this email because you asked to join a section on AgriCore. If this was not you, you can ignore this email.',
];

/** One line of text, so a name cannot break the plain text layout. */
const oneLine = (value, fallback) => String(value ?? '').replace(/\s+/g, ' ').trim() || fallback;

/** The login page, from the frontend address setting (or the live site). */
export const loginUrlFor = (siteUrl = siteUrlFrom()) => `${siteUrl}/login`;

function words({ firstName, instructorName, sectionName, auto = false }) {
  return {
    auto,
    first: oneLine(firstName, 'there'),
    instructor: oneLine(instructorName, 'Your instructor'),
    section: oneLine(sectionName, 'your section'),
  };
}

/** The first line under the greeting: approved by the instructor, or joined right away. */
const joinedLine = (w) => (w.auto
  ? `Your account is ready, you can log in now. You joined ${w.section} for ${COURSE}.`
  : `${w.instructor} approved your request to join ${w.section} for ${COURSE}.`);

export function approvalEmailText({ firstName, instructorName, sectionName, auto = false, siteUrl = siteUrlFrom() }) {
  const w = words({ firstName, instructorName, sectionName, auto });
  return [
    `Welcome to AgriCore, ${w.first}!`,
    '',
    joinedLine(w),
    '',
    'What to do next',
    ...STEPS.map((step, i) => `${i + 1}) ${step}`),
    '',
    `Log in to AgriCore: ${loginUrlFor(siteUrl)}`,
    '',
    ...FOOTER,
  ].join('\n');
}

export function approvalEmailHtml({ firstName, instructorName, sectionName, auto = false, siteUrl = siteUrlFrom() }) {
  const w = words({ firstName, instructorName, sectionName, auto });
  const loginUrl = loginUrlFor(siteUrl);
  const steps = STEPS.map((step, i) => `
            <tr>
              <td width="40" valign="top" style="width:40px; padding:0 0 12px 0;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td align="center" valign="middle" width="28" height="28" bgcolor="${COLORS.green100}" style="width:28px; height:28px; background-color:${COLORS.green100}; border-radius:14px; font-family:${FONT}; font-size:14px; font-weight:bold; line-height:28px; color:${COLORS.green900};">${i + 1}</td>
                  </tr>
                </table>
              </td>
              <td valign="top" style="padding:4px 0 12px 0; font-family:${FONT}; font-size:15px; line-height:1.5; color:${COLORS.ink};">${escapeHtml(step)}</td>
            </tr>`).join('');

  const contentHtml = `<!-- Greeting -->
  <tr>
    <td style="padding:32px 32px 4px 32px; font-family:${FONT};">
      <h1 style="margin:0 0 14px 0; font-family:${FONT}; font-size:24px; line-height:1.3; font-weight:bold; color:${COLORS.green900};">Welcome to AgriCore, ${escapeHtml(w.first)}!</h1>
      <p style="margin:0; font-family:${FONT}; font-size:16px; line-height:1.6; color:${COLORS.ink};">
        ${w.auto
          ? `<strong>Your account is ready, you can log in now.</strong> You joined <strong>${escapeHtml(w.section)}</strong> for ${escapeHtml(COURSE)}.`
          : `<strong>${escapeHtml(w.instructor)}</strong> approved your request to join <strong>${escapeHtml(w.section)}</strong> for ${escapeHtml(COURSE)}.`}
      </p>
    </td>
  </tr>

  <!-- What to do next -->
  <tr>
    <td style="padding:24px 32px 8px 32px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLORS.green50}" style="background-color:${COLORS.green50}; border:1px solid ${COLORS.green100}; border-radius:12px;">
        <tr>
          <td style="padding:18px 20px 8px 20px;">
            <h2 style="margin:0 0 14px 0; font-family:${FONT}; font-size:17px; line-height:1.3; font-weight:bold; color:${COLORS.green900};">What to do next</h2>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${steps}
            </table>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Button -->
  <tr>
    <td align="center" style="padding:22px 32px 6px 32px;">
      ${button({ href: loginUrl, label: 'Log in to AgriCore' })}
    </td>
  </tr>
  <tr>
    <td align="center" style="padding:10px 32px 26px 32px; font-family:${FONT}; font-size:13px; line-height:1.6; color:${COLORS.muted};">
      Or open this link: <a href="${escapeHtml(loginUrl)}" target="_blank" style="color:${COLORS.green700}; text-decoration:underline; word-break:break-all;">${escapeHtml(loginUrl)}</a>
    </td>
  </tr>`;

  return renderLayout({ title: auto ? WELCOME_SUBJECT : APPROVAL_SUBJECT, preheader: auto ? WELCOME_PREHEADER : APPROVAL_PREHEADER, contentHtml, footerLines: FOOTER, siteUrl });
}

/** Subject, HTML and text together. */
export function approvalEmail(details) {
  return { subject: details?.auto ? WELCOME_SUBJECT : APPROVAL_SUBJECT, html: approvalEmailHtml(details), text: approvalEmailText(details) };
}
