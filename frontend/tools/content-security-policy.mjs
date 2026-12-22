/**
 * Writes the Content-Security-Policy into the built page: the only places its scripts, frames and requests may use.
 * If someone ever manages to put their own script into a page, the browser refuses to run it.
 *
 * `npm run build` runs this by itself (postbuild). `npm start` has no policy, so try a new outside service with a
 * production build. To switch the policy off, build with `npx ng build`.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const stop = (why) => {
  console.error(`Content-Security-Policy: ${why}`);
  process.exit(1);
};

const page = process.argv[2] ?? here('../dist/frontend/browser/index.html');
const html = readFileSync(page, 'utf8');
if (html.includes('Content-Security-Policy')) stop('this page already has one. Build again first.');
// The policy would block these, and the page would break for visitors instead of here.
if (/<[^>]+\son\w+=/i.test(html)) stop('the page has an inline event handler (onload="…"). Move it into a script.');

// The API is either on the site's own domain ('/api') or on another one, which the site must then be allowed to call.
const apiUrl = /^\s*apiUrl: '([^']+)'/m.exec(readFileSync(here('../src/environments/environment.ts'), 'utf8'))?.[1] ?? '';
if (!/^(\/(?!\/)|https:\/\/)/.test(apiUrl)) stop(`apiUrl in environment.ts must start with / or https://, not "${apiUrl}".`);
const api = apiUrl.startsWith('https://') ? [new URL(apiUrl).origin] : [];

const ownScripts = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)]
  .map(([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`);

const policy = {
  'default-src': ["'self'"],
  'script-src': ["'self'", ...ownScripts, 'https://checkout.razorpay.com', 'https://accounts.google.com/gsi/client'],
  // 'unsafe-inline' is needed: Angular adds each component's styles to the page as it runs, and a site made of plain
  // files has no server that could mark them as its own. It allows styles only, never scripts.
  'style-src': ["'self'", "'unsafe-inline'", 'https://accounts.google.com/gsi/style'],
  'font-src': ["'self'", 'https://fonts.gstatic.com'],
  // Any https address is needed: organisers link to their own photo, wherever it is.
  'img-src': ["'self'", 'data:', 'https:'],
  // Razorpay publishes no list of the hosts its checkout uses; these were seen with the real one in December 2026
  // (lumberjack is its error log).
  'connect-src': ["'self'", ...api, 'https://api.razorpay.com', 'https://lumberjack.razorpay.com', 'https://accounts.google.com/gsi/'],
  'frame-src': ['https://api.razorpay.com', 'https://checkout.razorpay.com', 'https://accounts.google.com/gsi/'],
  'form-action': ["'self'", 'https://api.razorpay.com'],
  'base-uri': ["'self'"],
  'object-src': ["'none'"],
};
const content = Object.entries(policy).map(([name, sources]) => `${name} ${sources.join(' ')}`).join('; ');

const start = '<meta charset="utf-8">';
if (!html.includes(start)) stop(`the page has no ${start} to put the policy after.`);
writeFileSync(page, html.replace(start, `${start}\n  <meta http-equiv="Content-Security-Policy" content="${content}">`));
console.log(`Content-Security-Policy added to ${page}`);
