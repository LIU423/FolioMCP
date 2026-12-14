// After pnpm build. Requires local Playwright and Chrome, no host account or real vault.
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const { join, resolve } = require('node:path');
const { mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const assert = require('node:assert/strict');

async function fit(page) {
  const wide = await page.evaluate(() => {
    const selector = 'html,body,main,aside,section,article,dialog,.paper,.workspace,.toolbar,.preview-bar,.canvas,.tools,header';
    return Array.from(document.querySelectorAll(selector))
      .filter(e => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
      .map(e => [e.tagName, e.className, e.scrollWidth, e.clientWidth]);
  });
  assert.deepEqual(wide, []);
}

async function exercise(page, width) {
  const button = name => page.getByRole('button', { name, exact: true });
  const link = name => page.getByRole('link', { name, exact: true }).click();
  const modal = page.locator('dialog[open]');
  await page.setViewportSize({ width, height: 770 });
  await fit(page);
  await page.locator('#mobileFilters').selectOption('project');
  await page.getByLabel('搜索').fill('Replay');
  await page.getByRole('button', { name: /Replay Kit/ }).first().press('Enter');
  await page.waitForSelector('#back:focus');
  await fit(page);
  await page.locator('#detail .fact button.link').first().click();
  await modal.getByText(/Tidal Notes/).first().waitFor();
  await fit(page);
  await page.keyboard.press('Escape');
  await button('返回卡片列表').click();
  await page.waitForSelector('#list button.current:focus');
  await button('导入材料').click();
  await modal.getByLabel('或使用已有材料').selectOption('raw/papers/tidal-notes.pdf');
  await button('预览材料').click();
  await modal.getByText(/已有相同原件/).waitFor();
  await fit(page);
  await page.keyboard.press('Escape');

  await link('Studio');
  await page.getByRole('img', { name: 'Document page 1' }).waitFor({ timeout: 20_000 });
  await fit(page);
  assert.equal(await page.locator('.sidebar').isVisible(), false);
  await button('Layout & outline').press('Enter');
  await page.locator('.density').waitFor();
  assert.equal(await page.locator('.canvas').isVisible(), false);
  await fit(page);
  const slider = page.getByRole('slider', { name: 'Font size' });
  const saved = await slider.inputValue();
  const bullet = page.locator('.bullet-node button').first();
  await bullet.click();
  await page.setViewportSize({ width: 1280, height: 900 });
  await fit(page);
  assert.equal(await page.locator('.canvas').isVisible(), true);
  await page.setViewportSize({ width, height: 770 });
  await link('Library');
  await page.waitForSelector('#list button.current');
  assert.equal(await page.getByLabel('搜索').inputValue(), 'Replay');
  assert.equal(await page.locator('#mobileFilters').inputValue(), 'project');
  await link('Studio');
  assert.equal(await slider.inputValue(), saved);
  assert.equal(await bullet.getAttribute('aria-pressed'), 'true');
  await button('Preview').click();
  await fit(page);
  if (width === 360) {
    await button('Export PDF').click();
    await page.getByText(/^Saved /).waitFor({ timeout: 14_000 });
    await fit(page);
    await button('Dismiss message').click();
  }
  await link('Library');
  console.log('Navigation, keyboard, evidence, review and resize passed at', width);
}

async function history(page, vault) {
  const button = name => page.getByRole('button', { name, exact: true });
  await page.getByRole('link', { name: 'Studio', exact: true }).click();
  await button('Layout & outline').click();
  const slider = page.getByRole('slider', { name: 'Font size' });
  await slider.scrollIntoViewIfNeeded();
  const start = await slider.inputValue();
  const pos = await slider.boundingBox();
  await page.mouse.move(pos.x + pos.width * .25, pos.y + pos.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(180);
  await page.mouse.move(pos.x + pos.width * .7, pos.y + pos.height / 2, { steps: 5 });
  await page.mouse.up();
  const ready = name => page.locator('.history button:enabled').filter({ hasText: name }).waitFor({ timeout: 12_000 });
  await ready('Undo');
  const changed = await slider.inputValue();
  assert.notEqual(start, changed);
  await page.keyboard.press('Control+z');
  await ready('Redo');
  assert.equal(await slider.inputValue(), start);
  assert.equal(await button('Undo').isDisabled(), true);
  await page.keyboard.press('Control+Shift+z');
  await ready('Undo');
  assert.equal(await slider.inputValue(), changed);
  await button('Undo').click();
  await ready('Redo');
  await fit(page);
  const path = join(vault, 'variants', 'coastal-data-engineer', 'content.yaml');
  const content = await readFile(path);
  await writeFile(path, 'sections: [\n');
  await page.getByRole('alert').filter({ hasText: 'Last good preview' }).waitFor();
  assert.equal(await button('Export PDF').isDisabled(), true);
  assert.equal(await slider.isDisabled(), true);
  await writeFile(path, content);
  await page.getByRole('alert').waitFor({ state: 'hidden', timeout: 15_000 });
  assert.equal(await button('Export PDF').isEnabled(), true);
  console.log('Single-step drag, keyboard undo/redo, native error and recovery passed');
}

async function canvas(page) {
  const marked = page.locator('.region[aria-pressed=true]').first();
  const first = page.locator('.region').first();
  const button = name => page.getByRole('button', { name, exact: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await fit(page);
  assert.ok((await page.locator('.navigator').boundingBox()).x < (await page.locator('.canvas').boundingBox()).x);
  assert.ok((await page.locator('.inspector').boundingBox()).x > (await page.locator('.canvas').boundingBox()).x);
  const order = () => page.locator('.section-node').evaluateAll(nodes => nodes.map(n => n.dataset.node));
  const original = await order();
  const [one, two] = original;
  const handle = id => page.locator(`.section-node[data-node="${id}"] .grip`);
  const idle = () => page.waitForFunction(() => !document.querySelector('.history span')?.textContent &&
    !!document.querySelector('.heading-hit:enabled'), null, { timeout: 15_000 });
  await handle(two).press('ArrowUp');
  await idle();
  assert.deepEqual(await order(), [two, one, ...original.slice(2)]);
  await handle(one).dragTo(handle(two));
  await idle();
  assert.deepEqual(await order(), original);
  const show = page.getByRole('checkbox', { name: 'Show experience', exact: true });
  await show.uncheck();
  await idle();
  assert.equal(await button('Edit section Experience').count(), 0);
  await show.check();
  await idle();
  assert.equal(await button('Edit section Experience').count(), 1);
  console.log('Keyboard move, drag restore and per-variant hide/show passed');
  await page.locator('.section-node[data-node=experience] .expand').click();
  await first.press('Enter');
  await page.locator('.bullet-node button[aria-pressed=true]').waitFor();
  assert.match(await page.locator('.selection p').innerText(), /Built replay tests/);
  assert.equal(await page.locator('[aria-label="Select projects/tidal/internal"]').count(), 0);
  await page.locator('.bullet-node[data-node="experience/marshline/triage"] button').click();
  assert.equal(await marked.getAttribute('aria-label'), 'Select experience/marshline/triage');
  await button('Zoom in').click();
  assert.equal(await marked.getAttribute('aria-label'), 'Select experience/marshline/triage');
  await button('Fit preview to width').click();
  await page.setViewportSize({ width: 360, height: 810 });
  await button('Preview').click();
  await first.click();
  await page.waitForSelector('.selection button:focus');
  await fit(page);
  await button('Preview').click();
  await page.getByRole('combobox', { name: 'Variant', exact: true }).selectOption('estuary-research-cv');
  const last = page.locator('.region[data-page="2"]').last();
  await last.waitFor({ timeout: 18_000 });
  await page.setViewportSize({ width: 1300, height: 810 });
  await page.locator('.bullet-node[data-node="teaching/reproducible-notebooks/review"] button').click();
  assert.equal(await last.getAttribute('aria-pressed'), 'true');
  await page.getByText('2 / 2', { exact: true }).waitFor();
  const rect = await last.boundingBox();
  assert.ok(rect.y > 0 && rect.y < 810);
  await fit(page);
  console.log('Page-to-outline, reverse navigation, zoom, compact focus and multi-page targeting passed');
}

async function sections(page, vault) {
  const button = name => page.getByRole('button', { name, exact: true });
  const slug = 'estuary-research-cv';
  const path = join(vault, 'variants', slug, 'content.yaml');
  const item = id => ({ id, title: 'Dr ' + id, bullets: [
    { id: 'work', text: 'Research associate' }, { id: 'mail', text: id + '@example.org' },
  ] });
  const content = JSON.stringify({ slug, mode: 'academic_cv', lang: 'en', target: { org: 'Lab', role: 'Researcher' },
    sections: [{ id: 'refs', title: 'References', kind: 'references', items: ['Ada', 'Ben', 'Cam'].map(item) }] });
  await writeFile(path, content);
  await button('Edit section References').waitFor({ timeout: 15_000 });
  const style = page.getByRole('combobox', { name: 'Document style', exact: true });
  const settled = async () => page.waitForFunction(() =>
    !document.querySelector('.history span')?.textContent && !document.querySelector('.message.error') &&
    !!document.querySelector('.heading-hit:enabled'), null, { timeout: 15_000 });
  await style.selectOption('journal-ruled');
  await settled();
  await button('Apply recommended density').click();
  await settled();
  await button('Edit section References').press('Enter');
  await page.waitForSelector('.columns select:focus');
  await button('Paired').click();
  await page.getByText(/1 paired row/).waitFor({ timeout: 15_000 });
  await settled();
  const left = button('Select refs/Ada/work'), right = button('Select refs/Ben/work');
  const a = await left.boundingBox(), b = await right.boundingBox();
  assert.ok(a.x + a.width < b.x && Math.abs(a.y - b.y) < 1);
  await right.click();
  assert.match(await page.locator('.selection p').innerText(), /Research associate/);
  assert.equal(await right.getAttribute('aria-pressed'), 'true');
  await button('Layout for References').click();
  const ats = page.getByLabel('Single column for ATS');
  await ats.check();
  await settled();
  assert.ok(await button('Paired').isDisabled());
  assert.ok((await right.boundingBox()).y > (await left.boundingBox()).y);
  await button('Export PDF').click();
  await page.getByText(/^Saved /).waitFor({ timeout: 15_000 });
  await button('Dismiss message').click();
  await ats.uncheck();
  await settled();
  await page.locator('summary').filter({ hasText: 'Fonts & color' }).click();
  await page.getByRole('combobox', { name: 'Body', exact: true }).selectOption('Georgia');
  await settled();
  for (const width of [320, 360, 480]) {
    await page.setViewportSize({ width, height: 800 });
    await button('Preview').click();
    await button('Edit section References').click();
    await page.waitForSelector('.columns select:focus');
    assert.equal(await button('Paired').getAttribute('aria-pressed'), 'true');
    await fit(page);
    await button('Preview').click();
    const l = await left.boundingBox(), r = await right.boundingBox();
    assert.ok(l.x + l.width < r.x);
    await fit(page);
  }
  await button('Export PDF').click();
  await page.getByText(/^Saved /).waitFor({ timeout: 15_000 });
  assert.equal(await readFile(path, 'utf8'), content);
  console.log('Section controls, card targets, single-column override, restored pair, font switch and both exports passed');
}

async function run() {
  const tmp = await mkdtemp(join(tmpdir(), 'folio-sidebar-'));
  const vault = join(tmp, '示例 Vault');
  const entry = resolve('dist/index.js');
  let browser, proc;
  try {
    execFileSync(process.execPath, [entry, 'demo', vault], { stdio: 'pipe' });
    proc = spawn(process.execPath, [entry, 'library', vault], { stdio: ['ignore', 'pipe', 'pipe'] });
    const [out] = await once(proc.stdout, 'data');
    const link = out.toString().trim();
    const origin = new URL(link).origin;
    assert.equal((await fetch(origin + '/api/library')).status, 401);
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    page.setDefaultTimeout(5_000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      if (route.request().url().startsWith(origin + '/')) return route.continue();
      errors.push('Unexpected external request');
      return route.abort();
    });
    await page.goto(link);
    for (const width of [320, 360, 480, 720]) await exercise(page, width);
    await history(page, vault);
    await canvas(page);
    await sections(page, vault);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    if (proc && proc.exitCode === null && proc.signalCode === null) {
      const closed = once(proc, 'close');
      proc.kill();
      await closed;
    }
    await rm(tmp, { recursive: true, force: true, maxRetries: 3 });
  }
}
run().catch(error => {
  console.error(error.message.replace(/#token=[^\s]+/g, '#redacted'));
  process.exitCode = 1;
});
