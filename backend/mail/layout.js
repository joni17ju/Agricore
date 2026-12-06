/**
 * The shared AgriCore email layout.
 *
 * Built for email apps, not browsers: HTML tables and inline styles only (no
 * flex, grid, <style> blocks, external CSS, scripts or web fonts). Outlook
 * draws with Word, Gmail removes <style> blocks, and many apps block images
 * until asked, so every part still reads well with images off: the header has
 * a solid green background and every image has alt text and a set size.
 *
 * The colours are copied by hand from frontend/src/styles/tokens.css.
 */

export const COLORS = Object.freeze({
  cream: '#f6f3ea',
  card: '#ffffff',
  green900: '#0b3a22',
  green800: '#0e4d2c',
  green700: '#0f7a3a',
  green100: '#dcf5e4',
  green50: '#effaf2',
  ink: '#1b2420',
  muted: '#55645c',
  border: '#dfe7e2',
});

export const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/** The live site, where the email images are served without signing in. */
export const DEFAULT_SITE_URL = 'https://agricore-web.vercel.app';

/**
 * The frontend address: PUBLIC_APP_URL when set, otherwise the first https
 * origin in CORS_ORIGINS, otherwise the live site. Only https is used, so a
 * local http address never ends up in a real email.
 */
export function siteUrlFrom(env = process.env) {
  const candidates = [env.PUBLIC_APP_URL, env.FRONTEND_URL, ...String(env.CORS_ORIGINS ?? '').split(',')];
  for (const raw of candidates) {
    try {
      const url = new URL(String(raw ?? '').trim());
      if (url.protocol === 'https:') return url.origin;
    } catch {
      // Not a URL: try the next one.
    }
  }
  return DEFAULT_SITE_URL;
}

/** The email-ready PNGs (2x size), in frontend/public/images/email/. */
export const LOGOS = Object.freeze({
  agricore: { file: 'agricore-logo-light.png', width: 196, height: 50, alt: 'AgriCore' },
  dorsu: { file: 'dorsu-logo-badge.png', width: 60, height: 60, alt: 'DOrSU logo' },
  agri: { file: 'agri-logo-badge.png', width: 60, height: 60, alt: 'BS Agri logo' },
});

export const logoUrl = (siteUrl, logo) => `${siteUrl}/images/email/${logo.file}`;

/** Text made safe for HTML: names and section names come from users. */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function img(siteUrl, logo, extraStyle = '') {
  return `<img src="${escapeHtml(logoUrl(siteUrl, logo))}" width="${logo.width}" height="${logo.height}" alt="${escapeHtml(logo.alt)}" style="display:block; width:${logo.width}px; height:${logo.height}px; max-width:100%; border:0; outline:none; text-decoration:none; color:#ffffff; font-family:${FONT}; font-size:14px; font-weight:bold; ${extraStyle}" />`;
}

/**
 * A solid green button built from a table cell with a background colour, so
 * it shows in every email app (no images, no CSS buttons). At least 44 px high.
 */
export function button({ href, label }) {
  const safeHref = escapeHtml(href);
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;">
  <tr>
    <td align="center" bgcolor="${COLORS.green700}" style="background-color:${COLORS.green700}; border-radius:10px; mso-padding-alt:16px 34px;">
      <a href="${safeHref}" target="_blank" style="display:inline-block; padding:16px 34px; min-height:20px; line-height:20px; font-family:${FONT}; font-size:17px; font-weight:bold; color:#ffffff; text-decoration:none; border-radius:10px; background-color:${COLORS.green700};">${escapeHtml(label)}</a>
    </td>
  </tr>
</table>`;
}

/**
 * The whole email: a cream page, a centred card at most 600 px wide, a deep
 * green header with the AgriCore logo and the two school logos under it, the
 * content, then the footer.
 *
 * @param {{ title: string, preheader: string, contentHtml: string, footerLines: string[], siteUrl?: string }} parts
 *   contentHtml is trusted HTML (escape user values before passing them in);
 *   title, preheader and footerLines are plain text and are escaped here.
 */
export function renderLayout({ title, preheader, contentHtml, footerLines, siteUrl = siteUrlFrom() }) {
  const footer = footerLines.map((line) => `<p style="margin:0 0 6px 0; font-family:${FONT}; font-size:12px; line-height:1.6; color:${COLORS.muted};">${escapeHtml(line)}</p>`).join('\n          ');
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="x-apple-disable-message-reformatting" />
<meta name="color-scheme" content="light only" />
<meta name="supported-color-schemes" content="light only" />
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0; padding:0; width:100%; background-color:${COLORS.cream}; -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%;">
<!-- Preheader: the grey preview line in the inbox. Hidden in the email itself. -->
<div style="display:none; font-size:1px; line-height:1px; max-height:0; max-width:0; opacity:0; overflow:hidden; mso-hide:all; color:${COLORS.cream};">${escapeHtml(preheader)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLORS.cream}" style="background-color:${COLORS.cream};">
<tr>
<td align="center" style="padding:24px 12px;">

<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; max-width:600px; background-color:${COLORS.card}; border:1px solid ${COLORS.border}; border-radius:14px; overflow:hidden;">

  <!-- Header: solid green behind the logos, so it reads with images off. -->
  <tr>
    <td align="center" bgcolor="${COLORS.green800}" style="background-color:${COLORS.green800}; padding:28px 24px 22px 24px;">
      ${img(siteUrl, LOGOS.agricore, 'margin:0 auto;')}
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:16px auto 0 auto;">
        <tr>
          <td style="padding:0 7px;">${img(siteUrl, LOGOS.dorsu, 'border-radius:30px; font-size:11px; text-align:center;')}</td>
          <td style="padding:0 7px;">${img(siteUrl, LOGOS.agri, 'border-radius:30px; font-size:11px; text-align:center;')}</td>
        </tr>
      </table>
    </td>
  </tr>

  ${contentHtml}

  <!-- Footer -->
  <tr>
    <td style="padding:0 32px;">
      <div style="height:1px; line-height:1px; font-size:0; background-color:${COLORS.border};">&nbsp;</div>
    </td>
  </tr>
  <tr>
    <td style="padding:18px 32px 26px 32px;">
          ${footer}
    </td>
  </tr>

</table>
<!--[if mso]></td></tr></table><![endif]-->

</td>
</tr>
</table>
</body>
</html>`;
}
