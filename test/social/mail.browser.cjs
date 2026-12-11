/* global document */
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const backend = path.resolve(__dirname, '../../../phd-quest-backend');
const { messages } = require(path.join(backend, 'scripts/social-acceptance/mailpit.cjs'));
const { launchBrowser } = require(path.join(backend, 'test/safety/browser.cjs'));
async function main() {
  const rows = (await messages()).filter((r) =>
    r.To?.some((t) => t.Address?.endsWith('@social-acceptance.test')),
  );
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 720, height: 900 } });
    await page.route('**/*', (route) => route.abort()); // Rendering never follows links or loads remote assets.
    const output = path.resolve(__dirname, '../../.artifacts/feature-4/screenshots');
    fs.mkdirSync(output, { recursive: true });
    for (const [kind, label] of [
      ['friend', 'Review friend request'],
      ['competition', 'Review competition'],
    ]) {
      const message = rows.find((r) => r.Subject === 'PhD Quest — ' + label);
      assert.ok(message, 'New branded ' + kind + ' email must be captured locally');
      const response = await fetch(
        'http://127.0.0.1:8025/api/v1/message/' + encodeURIComponent(message.ID),
      );
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.match(body.HTML, /background:#0b1020/);
      assert.match(body.HTML, /background:#7c3aed/);
      assert.ok(body.Text?.length > 100);
      assert.doesNotMatch(body.HTML, /#token=/);
      await page.setContent(body.HTML);
      await page.getByRole('link', { name: label, exact: true }).waitFor();
      const href = await page.getByRole('link', { name: label, exact: true }).getAttribute('href');
      assert.match(href, /^http:\/\/localhost:4200\/app\/(?:friends|competitions)/);
      await page.screenshot({ path: path.join(output, 'branded-' + kind + '-email.png') });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= 720), true);
    }
    console.log(
      JSON.stringify({
        status: 'PASS',
        checks: [
          'Mailpit friend/competition delivery',
          'shared branding',
          'escaped template covered by unit tests',
          'plain-text alternatives',
          'safe authenticated review links',
          'no external rendering requests',
        ],
        screenshots: output,
      }),
    );
  } finally {
    await browser.close();
  }
}
main().catch(() => {
  console.error(
    'Local branded email rendering verification failed; no message content or credentials logged.',
  );
  process.exitCode = 1;
});
