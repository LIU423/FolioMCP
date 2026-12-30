import concurrent.futures
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time

from playwright.sync_api import expect, sync_playwright

REPO = Path(__file__).resolve().parents[1]
CHROME = Path(os.environ.get('FOLIO_BROWSER_BIN', r'C:\Program Files\Google\Chrome\Application\chrome.exe'))
INDUSTRY = 'coastal-data-engineer'
ACADEMIC = 'estuary-research-cv'


def percentiles(samples):
    ordered = sorted(samples)
    return {f'P{p}': round(ordered[math.ceil(len(ordered) * p / 100) - 1], 1) for p in (50, 95)}


def rendered_after(page, revision):
    return page.wait_for_function(
        """previous => {
            const sheets = document.querySelector('.sheets');
            const revision = Number(sheets.dataset.previewRevision);
            if (revision <= previous || !sheets.querySelector('img')?.naturalWidth) return;
            return new Promise(resolve => requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve({revision, painted: performance.timeOrigin + performance.now()}))));
        }""",
        arg=revision,
    ).json_value()


def test_studio(root, url, screenshots):
    content = root / 'variants' / INDUSTRY / 'content.yaml'
    layout = content.with_name('layout.yaml')
    original = content.read_text(encoding='utf-8')
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, executable_path=str(CHROME))
        print('Windows Chrome', browser.version, flush=True)
        page = browser.new_page(viewport={'width': 1400, 'height': 900}, locale='en-US')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url)
        first = rendered_after(page, 0)
        assert page.get_by_role('img', name='Document page 1').count() == 1
        page.screenshot(path=str(screenshots / 'folio-studio-desktop.png'))
        narrow = browser.new_page(viewport={'width': 420, 'height': 850}, locale='en-US')
        narrow.goto(url)
        rendered_after(narrow, 0)
        assert narrow.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
        narrow.screenshot(path=str(screenshots / 'folio-studio-narrow.png'))
        narrow.close()

        slider = page.get_by_role('slider', name='Font size')
        checkbox = page.locator('.section-node[data-node="skills"] input[type="checkbox"]')

        ui_samples = []
        revision = first['revision']
        for index in range(15):
            target = 10.4 if index % 2 == 0 else 10.2
            start = slider.evaluate("""(input, value) => {
                const started = performance.timeOrigin + performance.now();
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
                input.dispatchEvent(new Event('input', { bubbles: true }));
                return started;
            }""", target)
            result = rendered_after(page, revision)
            revision = result['revision']
            ui_samples.append(result['painted'] - start)
            assert f'font_size_pt: {target}' in layout.read_text(encoding='utf-8')

        external_samples = []
        for index in range(15):
            native = original.replace('title: Skills', f'title: Skills sample {index}')
            assert native != original
            content.write_text(native, encoding='utf-8')
            saved = time.time() * 1000
            result = rendered_after(page, revision)
            revision = result['revision']
            external_samples.append(result['painted'] - saved)
        print('Action to painted SVG (ms), n=15 each', json.dumps({
            'ui': percentiles(ui_samples), 'external': percentiles(external_samples),
        }), flush=True)

        # Start the UI change and native content save together on the same variant.
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as executor:
            native = original.replace('title: Selected Projects', 'title: Updated Projects')
            future = executor.submit(content.write_text, native, encoding='utf-8')
            checkbox.uncheck()
            future.result()
        rendered_after(page, revision)
        expect(page.get_by_role('button', name='Updated Projects', exact=False).first).to_be_visible()
        expect(checkbox).not_to_be_checked()
        assert 'skills: false' in layout.read_text(encoding='utf-8')
        assert 'Updated Projects' in content.read_text(encoding='utf-8')
        prior = page.locator('.sheets').get_attribute('data-preview-revision')

        source = page.get_by_role('button', name='Reorder Skills', exact=True)
        first_section = page.locator('.section-node').first
        assert first_section.get_attribute('data-node') != 'skills'
        source.drag_to(first_section)
        rendered_after(page, int(prior))
        expect(page.locator('.section-node').first).to_have_attribute('data-node', 'skills')
        assert 'sections:\n    - skills' in layout.read_text(encoding='utf-8')

        page.get_by_role('button', name='Export PDF').click()
        expect(page.get_by_role('status').filter(has_text='Saved')).to_be_visible(timeout=12000)
        exports = list((root / 'exports').glob('*/resume.pdf'))
        assert len(exports) == 1
        rendered = subprocess.run(
            ['node', '--input-type=module', '-e',
             "import {readFile} from 'node:fs/promises'; import {extractText} from 'unpdf';"
             "console.log(JSON.stringify(await extractText(new Uint8Array(await readFile(process.argv[1])), {mergePages:true})));",
             str(exports[0])],
            cwd=REPO, check=True, capture_output=True, encoding='utf-8',
        )
        output = json.loads(rendered.stdout)
        assert output['totalPages'] == 1
        assert 'Updated Projects' in output['text']
        assert 'time-series validation' not in output['text']

        page.get_by_role('combobox', name='Variant').select_option(ACADEMIC)
        expect(page.get_by_role('img', name='Document page 2')).to_be_visible()
        page.get_by_role('button', name='Next page').click()
        expect(page.locator('.page-nav')).to_contain_text('2 / 2')
        page.get_by_role('button', name='Zoom in').click()
        expect(page.get_by_role('button', name='Fit preview to width')).to_have_text('110%')

        page.get_by_role('combobox', name='Variant').select_option(INDUSTRY)
        expect(page.get_by_role('button', name='Reorder Skills')).to_be_visible()
        content.write_text('broken: [', encoding='utf-8')
        expect(page.get_by_role('alert')).to_contain_text('content.yaml')
        expect(page.get_by_role('img', name='Document page 1')).to_be_visible()
        expect(page.get_by_role('button', name='Export PDF')).to_be_disabled()
        assert not errors, errors
        browser.close()
        print('Visibility, slider, drag, concurrent saves, PDF export, multi-page view and invalid YAML recovery passed.')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory(prefix='folio-m3-vault-') as directory:
        root = Path(directory)
        screenshots = Path(tempfile.mkdtemp(prefix='folio-m3-screenshots-'))
        shutil.copytree(REPO / 'fixtures' / 'sample-vault', root, dirs_exist_ok=True)
        process = subprocess.Popen(
            ['node', '--import', 'tsx', 'tests/studio-harness.ts', str(root)],
            cwd=REPO, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding='utf-8',
        )
        try:
            url = process.stdout.readline().strip()
            assert url.startswith('http://127.0.0.1:'), url
            test_studio(root, url, screenshots)
            print('Screenshots:', screenshots)
        finally:
            process.stdin.close()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.terminate()
                process.wait(timeout=10)
