import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

REPO = Path(__file__).resolve().parents[1]
CHROME = Path(os.environ.get('FOLIO_BROWSER_BIN', r'C:\Program Files\Google\Chrome\Application\chrome.exe'))
ORIGIN = 'http://localhost:8080'


def test_host(root, host):
    assert (host / 'dist' / 'index.html').is_file(), 'Build the official reference host first.'
    shutil.copytree(REPO / 'fixtures' / 'sample-vault', root, dirs_exist_ok=True)
    with subprocess.Popen(
        ['node', '--import', 'tsx', 'tests/studio-app-harness.ts', str(root), ORIGIN],
        cwd=REPO, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding='utf-8',
    ) as folio:
        try:
            mcp = folio.stdout.readline().strip()
            assert mcp.startswith('http://127.0.0.1:') and mcp.endswith('/mcp'), mcp
            env = {**os.environ, 'SERVERS': json.dumps([mcp])}
            with subprocess.Popen(['bun', 'serve.ts'], cwd=host, env=env) as gui:
                try:
                    for _ in range(60):
                        if gui.poll() is not None:
                            raise RuntimeError('Reference GUI host exited at startup.')
                        try:
                            with urlopen(ORIGIN + '/api/servers', timeout=1) as response:
                                if mcp in json.load(response):
                                    break
                        except OSError:
                            time.sleep(0.25)
                    else:
                        raise TimeoutError('Reference GUI host did not start.')
                    check_frame(root)
                finally:
                    gui.terminate()
        finally:
            folio.stdin.close()
            try:
                folio.wait(timeout=10)
            except subprocess.TimeoutExpired:
                folio.terminate()


def check_frame(root):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, executable_path=str(CHROME))
        page = browser.new_page(viewport={'width': 1500, 'height': 1000})
        page.goto(ORIGIN)
        page.get_by_role('combobox').nth(1).select_option('folio_render', timeout=15_000)
        page.locator('textarea').fill('{"slug":"coastal-data-engineer"}')
        page.get_by_role('button', name='Call Tool', exact=True).click()
        studio = page.frame_locator('iframe').frame_locator('iframe')
        expect(studio.get_by_role('img', name='Document page 1')).to_be_visible(timeout=20_000)
        control = studio.get_by_role('checkbox', name='Show skills', exact=True)
        control.click()
        layout = root / 'variants' / 'coastal-data-engineer' / 'layout.yaml'
        for _ in range(40):
            if 'skills: false' in layout.read_text(encoding='utf-8'):
                break
            time.sleep(0.15)
        else:
            raise AssertionError('App-only layout tool did not persist the change.')
        bullet = studio.get_by_role('button', name='Built replay tests', exact=False).first
        bullet.click()
        studio.get_by_role('button', name='Send to chat context').click()
        expect(studio.get_by_text('Selection sent to host context.')).to_be_visible()
        page.get_by_text('Model Context', exact=False).first.click(timeout=5000)
        expect(page.get_by_text('variants/coastal-data-engineer/content.yaml', exact=False).last).to_be_visible()
        print('Official MCP Apps reference GUI: HTML loaded in sandbox, app-only bundle and patch succeeded, updateModelContext received.')
        browser.close()


if __name__ == '__main__':
    with tempfile.TemporaryDirectory(prefix='folio-m3-app-') as directory:
        test_host(Path(directory), Path(sys.argv[1]).resolve())
