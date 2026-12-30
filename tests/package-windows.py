import argparse
import json
import os
from pathlib import Path, PurePosixPath
import shutil
import subprocess
import tarfile
import tempfile
import time

from playwright.sync_api import expect, sync_playwright

BROWSER = os.environ.get('FOLIO_BROWSER_BIN', r'C:\Program Files\Google\Chrome\Application\chrome.exe')
MODES = {'coastal-data-engineer': 1, 'estuary-research-cv': 2}
RAW_SAMPLE = 'package/fixtures/sample-vault/raw/papers/tidal-notes.pdf'


def audit_tarball(path):
    with tarfile.open(path, 'r:gz') as archive:
        names = set(archive.getnames())
        manifest = archive.extractfile('package/package.json')
        assert manifest is not None
        package_name = json.load(manifest)['name']
    assert {
        'package/README.md', 'package/package.json', 'package/dist/index.js',
        'package/dist/studio/index.html', 'package/templates/industry-minimal.typ',
        'package/templates/academic-cv.typ', 'package/plugin/SKILL.md', 'package/plugin/skills/folio-guided-interview/SKILL.md', RAW_SAMPLE,
    } <= names
    assert {name for name in names if name.endswith(('.pdf', '.docx'))} == {RAW_SAMPLE}
    for name in names:
        assert not {'.folio', 'exports', '.env', '.npmrc', 'auth.json', 'config.toml'} & set(PurePosixPath(name).parts)
    print(f'Pack manifest verified ({len(names)} entries).', flush=True)
    return package_name


class McpClient:
    def __init__(self, process):
        self.process = process
        self.next_id = 0

    def send(self, payload):
        self.process.stdin.write(json.dumps({'jsonrpc': '2.0', **payload}) + '\n')
        self.process.stdin.flush()

    def request(self, method, params):
        self.next_id += 1
        self.send({'id': self.next_id, 'method': method, 'params': params})
        for answer in self.process.stdout:
            parsed = json.loads(answer)
            if parsed.get('id') == self.next_id:
                assert 'error' not in parsed, parsed
                return parsed['result']
        raise RuntimeError(f'Packaged stdio server stopped before {method}.')

    def connect(self):
        self.request('initialize', {
            'clientInfo': {'name': 'folio-package-smoke', 'version': '1.0'},
            'protocolVersion': '2025-11-25', 'capabilities': {},
        })
        self.send({'method': 'notifications/initialized'})

    def tool(self, name, slug):
        result = self.request('tools/call', {'name': name, 'arguments': {'slug': slug}})
        assert not result.get('isError'), result['content'][0].get('text', 'Tool failed')
        return json.loads(result['content'][0]['text'])


def pdf_info(path, cwd):
    result = subprocess.check_output(
        ['node', '--input-type=module', '-e',
         "import {readFile} from 'node:fs/promises'; import {extractText} from 'unpdf';"
         "console.log(JSON.stringify(await extractText(new Uint8Array(await readFile(process.argv[1])), {mergePages:true})));",
         str(path)],
        cwd=cwd, encoding='utf-8',
    )
    return json.loads(result)


def test_installed(tarball, codex, root, package_name):
    pnpm = shutil.which('pnpm.cmd')
    assert pnpm, 'Windows pnpm.cmd is required.'
    env = {key: value for key, value in os.environ.items()
           if not key.upper().startswith('CODEX_') and key.upper() != 'GITHUB_MCP_TOKEN'}
    config = root / 'isolated-codex'
    config.mkdir()
    env.update(CODEX_HOME=str(config), FOLIO_CODEX_BIN=codex)
    workspace = root / 'clean installation'
    workspace.mkdir()
    # An empty directory is not a pnpm project; pnpm can otherwise find an
    # existing project in an ancestor and modify it instead.
    (workspace / 'package.json').write_text('{"name":"folio-package-smoke","private":true}\n', encoding='utf-8')
    start = time.perf_counter()
    subprocess.run([pnpm, '--dir', str(workspace), 'add', '--ignore-workspace', '--prefer-offline', str(tarball)],
                   cwd=workspace, env=env, check=True, timeout=150)
    installed = workspace / 'node_modules' / package_name
    vault = workspace / 'demo vault'
    shutil.copytree(installed / 'fixtures' / 'sample-vault', vault)
    subprocess.run([pnpm, '--dir', str(workspace), 'exec', 'folio-mcp', 'install', '--workspace', str(vault)],
                   cwd=workspace, env=env, check=True, timeout=150)
    configured = json.loads(subprocess.check_output([codex, 'mcp', 'get', 'folio', '--json'],
                                                     cwd=vault, env=env, encoding='utf-8'))
    assert any(Path(argument).resolve() == (installed / 'dist' / 'index.js').resolve() for argument in configured['transport']['args'])
    assert str(vault) in configured['transport']['args']
    guided = Path('folio-guided-interview') / 'SKILL.md'
    standalone = root / 'standalone' / '.agents' / 'skills' / guided.parent
    shutil.copytree(installed / 'plugin' / 'skills' / guided.parent, standalone)
    assert (standalone / 'SKILL.md').read_bytes() == (vault / '.agents' / 'skills' / guided).read_bytes()
    assert (vault / '.agents' / 'skills' / 'folio' / 'SKILL.md').read_bytes() == (installed / 'plugin' / 'SKILL.md').read_bytes()

    with subprocess.Popen([configured['transport']['command'], *configured['transport']['args']],
                          cwd=vault, env={**env, **configured['transport']['env']}, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          encoding='utf-8') as process:
        try:
            mcp = McpClient(process)
            mcp.connect()
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(headless=True, executable_path=BROWSER)
                page = browser.new_page(locale='en-US')
                for slug, pages in MODES.items():
                    rendered = mcp.tool('folio_render', slug)
                    assert rendered['page_count'] == pages
                    page.goto(rendered['preview_url'])
                    expect(page.get_by_role('img', name=f'Document page {pages}')).to_be_visible()
                    slider = page.get_by_role('slider', name='Page margin')
                    before = slider.get_attribute('value')
                    rev = page.locator('.sheets').get_attribute('data-preview-revision')
                    slider.press('ArrowLeft')
                    expect(slider).not_to_have_value(before)
                    expect(page.locator('.sheets')).not_to_have_attribute('data-preview-revision', rev)
                    page.get_by_role('button', name='Export PDF').click()
                    expect(page.get_by_role('status').filter(has_text='Saved')).to_be_visible()
                    paths = list((vault / 'exports').glob(f'*-{slug}/resume.pdf'))
                    assert len(paths) == 1, paths
                    pdf = pdf_info(paths[0], installed.resolve())
                    assert pdf['totalPages'] == pages
                    assert len(pdf['text']) > 50
                    print(f'{slug}: loaded {pages} page(s), tweaked margin, archived PDF.', flush=True)
                browser.close()
        finally:
            process.stdin.close()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.terminate()
    elapsed = time.perf_counter() - start
    assert elapsed < 180, f'Clean Windows setup exceeded 180 s ({elapsed:.1f} s)'
    print(f'Clean Windows install + both browser exports: {elapsed:.1f} s.', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('tarball', type=Path)
    parser.add_argument('--codex', required=True)
    args = parser.parse_args()
    tarball = args.tarball.resolve()
    package_name = audit_tarball(tarball)
    with tempfile.TemporaryDirectory(prefix='folio-m5-package-') as directory:
        test_installed(tarball, args.codex, Path(directory), package_name)
