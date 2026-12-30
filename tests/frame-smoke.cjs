// After pnpm build. Run with Playwright and local Chrome. This small simulated
// host speaks MCP Apps postMessage to the actual Studio HTML and forwards only
// the expected tool calls to the real local MCP process. No third-party host.
const { chromium } = require('playwright');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');
const { execFileSync } = require('node:child_process');
const { join, resolve } = require('node:path');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');

async function test() {
  const root = await mkdtemp(join(tmpdir(), 'folio-frame-'));
  const vault = join(root, 'demo');
  const entry = resolve('dist/index.js');
  const client = new Client({ name: 'folio-frame', version: '1' });
  let browser;
  try {
    execFileSync(process.execPath, [entry, 'demo', vault], { stdio: 'pipe' });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [entry, 'serve', vault] }));
    const slug = 'coastal-data-engineer';
    const html = (await client.readResource({ uri: 'ui://folio-studio/index.html' })).contents[0].text;
    const calls = [], errors = [], messages = [];
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const page = await browser.newPage({ locale: 'en-US', viewport: { width: 360, height: 900 } });
    page.setDefaultTimeout(12000);
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => route.request().url() === 'http://localhost/folio-test'
      ? route.fulfill({
        contentType: 'text/html',
        headers: { 'Content-Security-Policy': 'img-src data:' },
        body: '<iframe sandbox="allow-scripts" style="width:320px;height:810px;border:0"></iframe>',
      })
      : route.abort());
    await page.goto('http://localhost/folio-test');
    await page.exposeFunction('relay', async msg => {
      if (msg.method === 'ui/initialize') return {
        protocolVersion: msg.params.protocolVersion, hostInfo: { name: 'folio-test', version: '1' },
        hostCapabilities: { updateModelContext: {}, serverTools: {} },
        hostContext: { displayMode: 'inline', theme: 'light' },
      };
      if (msg.method === 'tools/call') {
        assert.ok(['folio_ui_get_bundle', 'folio_ui_patch_layout', 'folio_export'].includes(msg.params.name));
        calls.push(msg.params.name);
        return client.callTool(msg.params);
      }
      if (msg.method === 'ui/update-model-context') messages.push(msg.params);
      return {};
    });
    await page.evaluate(({ html, slug }) => {
      const frame = document.querySelector('iframe');
      window.addEventListener('message', async e => {
        if (e.source !== frame.contentWindow || e.data?.jsonrpc !== '2.0') return;
        if (e.data.method === 'ui/notifications/initialized') {
          e.source.postMessage({ jsonrpc: '2.0', method: 'ui/notifications/tool-input', params: { arguments: { slug } } }, '*');
        }
        if (e.data.id === undefined) return;
        const result = await window.relay(e.data);
        e.source.postMessage({ jsonrpc: '2.0', id: e.data.id, result }, '*');
      });
      frame.srcdoc = html;
    }, { html, slug });
    const app = page.frameLocator('iframe');
    const button = name => app.getByRole('button', { name, exact: true });
    const firstPage = app.getByRole('img', { name: 'Document page 1' });
    await firstPage.waitFor();
    assert.ok(await firstPage.evaluate(async image => {
      await image.decode();
      return image.naturalWidth > 0;
    }));
    assert.equal(await app.locator('.page-nav span').textContent(), '1 / 1');
    assert.equal(await app.getByRole('link', { name: 'Library' }).count(), 0);
    assert.equal(await app.locator('html').evaluate(el => el.scrollWidth), 320);
    await button('Layout & outline').click();
    const control = app.getByRole('checkbox', { name: 'Show Skills', exact: true });
    await control.click();
    await app.locator('.history button:enabled').filter({ hasText: 'Undo' }).waitFor();
    assert.equal(await control.isChecked(), false);
    await button('Undo').click();
    await app.locator('.history button:enabled').filter({ hasText: 'Redo' }).waitFor();
    assert.equal(await control.isChecked(), true);
    await app.getByRole('button', { name: /Built replay tests/ }).first().click();
    assert.equal(messages.length, 0);
    await button('Send to chat context').click();
    await app.getByText('Selection sent to host context.').waitFor();
    assert.equal(messages.length, 1);
    assert.match(JSON.stringify(messages[0]), /experience\/marshline\/replay/);
    await button('Export PDF').click();
    await app.getByText(/^Saved /).waitFor();
    assert.equal(calls.filter(name => name === 'folio_ui_patch_layout').length, 2);
    assert.deepEqual(errors, []);
    console.log('320px simulated MCP Apps host: stdio bundle, edit, undo, explicit selection and export passed');
  } finally {
    await browser?.close();
    await client.close();
    await rm(root, { recursive: true, force: true, maxRetries: 3 });
  }
}
test().catch(error => { console.error(error.message.slice(0, 320)); process.exitCode = 1; });
