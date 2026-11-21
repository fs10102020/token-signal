// Candidate preflight: prove a real browser can render the deployment before
// the suites spend ten minutes proving the same thing badly.
//
// A freshly uploaded deployment answers curl with the right bytes (the release
// verifies that by hash) and still hands a *browser* a managed challenge page
// for the first minutes of its life: check-browser then times out on `.bar-row`
// with zero elements while `check-views`, running later, passes 15 checks on
// the same host. Pacing the suites did not help, because the challenge is
// keyed on the deployment's age and traffic rather than the gap between runs.
//
// So the gate is a browser: load the page, wait for a rendered row, and retry
// with a cooldown until it appears. Only then may the suites run.
//
//   node scripts/candidate-preflight.mjs <url> [deadlineSeconds]
import { chromium } from 'playwright';

const url = process.argv[2];
const deadlineSeconds = Number(process.argv[3] || 300);
if (!url) {
  console.error('usage: node scripts/candidate-preflight.mjs <url> [deadlineSeconds]');
  process.exit(2);
}

const deadline = Date.now() + deadlineSeconds * 1000;
const ROW = '.bar-row';
let attempt = 0;
let ready = false;
let lastReason = '';

while (!ready && Date.now() < deadline) {
  attempt += 1;
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
    const context = await browser.newContext();
    const page = await context.newPage();
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector(ROW, { timeout: 25000 });
    const rows = await page.locator(ROW).count();
    ready = rows > 0;
    console.log(`candidate preflight: attempt ${attempt} ok — ${rows} rows, status ${response?.status() ?? '?'}`);
  } catch (error) {
    lastReason = String(error?.message || error).split('\n')[0];
    console.log(`candidate preflight: attempt ${attempt} not ready — ${lastReason}`);
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
  if (!ready) await new Promise(resolve => setTimeout(resolve, 15000));
}

if (!ready) {
  console.error(`candidate preflight failed after ${attempt} attempt(s) in ${deadlineSeconds}s: ${lastReason}`);
  process.exit(1);
}
