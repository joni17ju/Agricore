/**
 * A pretend email provider for tests: turns email "on" and catches every
 * call to Brevo instead of sending it. Other requests (the test server) go
 * through as normal. Nothing ever leaves the machine.
 */
const BREVO = 'https://api.brevo.com/';

export function mockMail() {
  const sent = [];
  const realFetch = globalThis.fetch;
  const saved = { key: process.env.BREVO_API_KEY, from: process.env.MAIL_FROM_EMAIL };
  process.env.BREVO_API_KEY = 'test-key';
  process.env.MAIL_FROM_EMAIL = 'noreply@example.test';
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith(BREVO)) {
      sent.push(JSON.parse(options.body));
      return new Response(JSON.stringify({ messageId: `<m${sent.length}@test>` }), { status: 201, headers: { 'content-type': 'application/json' } });
    }
    return realFetch(url, options);
  };
  return {
    sent,
    /** The last code sent to this address (read from the plain text part). */
    codeFor(email) {
      const mail = [...sent].reverse().find((m) => m.to?.[0]?.email === email);
      return mail?.textContent.match(/\b(\d{6})\b/)?.[1] ?? null;
    },
    countFor: (email) => sent.filter((m) => m.to?.[0]?.email === email).length,
    restore() {
      globalThis.fetch = realFetch;
      if (saved.key === undefined) delete process.env.BREVO_API_KEY; else process.env.BREVO_API_KEY = saved.key;
      if (saved.from === undefined) delete process.env.MAIL_FROM_EMAIL; else process.env.MAIL_FROM_EMAIL = saved.from;
    },
  };
}
