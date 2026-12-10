import nodemailer from 'nodemailer';

/**
 * Sends the few emails Teduh needs (only the email verification link).
 * - With GMAIL_USER and GMAIL_APP_PASSWORD it sends through Gmail's SMTP server, to any address.
 * - Else with RESEND_API_KEY it uses Resend (https://resend.com), over plain HTTPS.
 * - Without a key, outside production, the email is printed in the server log so it can be tried locally.
 */
export function createMailer(config, { createTransport = nodemailer.createTransport } = {}) {
  const gmail =
    config.gmailUser && config.gmailAppPassword
      ? createTransport({
          host: 'smtp.gmail.com',
          port: 465,
          secure: true,
          auth: { user: config.gmailUser, pass: config.gmailAppPassword },
          connectionTimeout: 10_000,
          socketTimeout: 15_000,
        })
      : null;
  return {
    async send({ to, subject, text }) {
      if (gmail) {
        // Gmail only sends as the signed-in account, so MAIL_FROM is not used here.
        await gmail.sendMail({ from: { name: 'Teduh', address: config.gmailUser }, to, subject, text });
        return;
      }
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
        console.warn('No GMAIL_APP_PASSWORD or RESEND_API_KEY: the verification email was not sent.');
        return;
      }
      console.log(`[mail] to ${to}: ${subject}\n${text}`);
    },
  };
}
