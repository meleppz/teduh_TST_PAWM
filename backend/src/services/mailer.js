/**
 * Sends the few emails Teduh needs (only the email verification link).
 * - With RESEND_API_KEY it uses Resend (https://resend.com), over plain HTTPS.
 * - Without a key, outside production, the email is printed in the server log so it can be tried locally.
 */
export function createMailer(config) {
  return {
    async send({ to, subject, text }) {
      if (config.resendApiKey) {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { authorization: `Bearer ${config.resendApiKey}`, 'content-type': 'application/json' },
          body: JSON.stringify({ from: config.mailFrom, to: [to], subject, text }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) throw new Error(`Resend answered ${response.status}`);
        return;
      }
      if (config.isProduction) {
        console.warn('RESEND_API_KEY is not set: the verification email was not sent.');
        return;
      }
      console.log(`[mail] to ${to}: ${subject}\n${text}`);
    },
  };
}
