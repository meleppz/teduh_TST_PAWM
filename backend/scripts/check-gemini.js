/**
 * Checks your Gemini key and model with one made-up story. Run: npm run check:gemini
 * It prints what the AI answered, or why it failed. It never prints the key.
 */
import { config } from '../src/config.js';
import { openDb } from '../src/db.js';
import { createAssistant } from '../src/services/gemini.js';

if (!config.geminiApiKey) {
  console.error('GEMINI_API_KEY is empty. Put your key in backend/.env first.');
  process.exit(1);
}

const db = openDb(':memory:');
const techniques = db.prepare('SELECT * FROM coping_techniques ORDER BY sort_order').all();

console.log(`Model: ${config.geminiModel}`);
// The check waits longer than the server does, to tell "slow today" apart from "broken".
const started = Date.now();
const seconds = () => `${((Date.now() - started) / 1000).toFixed(1)} s`;
try {
  const reply = await createAssistant({ ...config, geminiTimeoutMs: 30_000 }).suggest({
    // Made up on purpose: never send real personal stories while testing on the free tier.
    text: 'Ini cerita contoh: besok presentasi dan aku deg-degan, susah fokus.',
    emotion: 'Cemas',
    techniques,
  });
  console.log(`OK after ${seconds()}. Gemini answered:`, reply);
  if (Date.now() - started > config.geminiTimeoutMs) {
    console.warn(
      `That was slower than the server's limit (${config.geminiTimeoutMs} ms): it would have used the fallback.`,
    );
  }
} catch (error) {
  console.error(`Failed after ${seconds()}: ${error.code ?? error.message}`);
  console.error(
    [
      'TIMEOUT: no answer in time. Often a temporary slowdown: run the check again.',
      'NETWORK: this computer could not reach Google. Check the connection, VPN or firewall.',
      'HTTP_400/403: usually a wrong key or model name. HTTP_429: the free quota is used up.',
    ].join('\n'),
  );
  process.exitCode = 1;
}
db.close();
