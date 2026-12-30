import json
import os
import re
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
                            with urlopen('http://127.0.0.1:8080/api/servers', timeout=1) as response:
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


def real_model(root, event, payload):
    import hashlib
    import yaml

    evidence = REPO / 'build/gi7'
    evidence.mkdir(parents=True, exist_ok=True)
    event_json = json.dumps(event, ensure_ascii=False)
    (evidence / 'host-event.json').write_text(event_json, encoding='utf-8')
    skill = (REPO / 'plugin/skills/folio-guided-interview/SKILL.md').read_text(encoding='utf-8')
    args = json.dumps([str(REPO / 'dist/index.js'), 'serve', str(root)])
    config = 'mcp_servers.folio={command="node",args=' + args + '}'
    options = ['--ignore-user-config', '--no-read-memories', '--no-subagents', '--web-search', 'disabled',
               '--ephemeral', '--json', '--skip-git-repo-check', '-C', str(root),
               '--approvals-reviewer', 'auto-review', '-c', config]

    def turn(prompt, label):
        result = subprocess.run([os.environ['FOLIO_TEST_CODEX'], 'exec', *options, '-'],
                                input=skill + '\n' + prompt, cwd=root, encoding='utf-8',
                                errors='replace', capture_output=True, timeout=240)
        (evidence / f'{label}.jsonl').write_text(result.stdout, encoding='utf-8')
        assert result.returncode == 0, f'Codex failed; see {label}.jsonl'
        items = [row['item'] for row in map(json.loads, result.stdout.splitlines())
                 if row['type'] == 'item.completed']
        assert any(item['type'] == 'mcp_tool_call' and item['tool'] == 'folio_interview'
                   and item.get('status') == 'completed' for item in items)
        return next(item['text'] for item in reversed(items) if item['type'] == 'agent_message')

    variants = root / 'variants'
    target = variants / payload['slug'] / 'content.yaml'
    original = target.read_bytes()

    def hashes():
        return {str(path.relative_to(root)): hashlib.sha256(path.read_bytes()).hexdigest()
                for path in variants.rglob('*.yaml')}

    before = hashes()
    context = '\nActual host event:\n' + event_json
    answer = turn(context + '\nSynthetic user: read back the exact original, version and reference claim ID. '
                  'Suggest a faithful shorter sentence. I authorize staging wording only via Folio MCP. '
                  'Do not accept or edit files. Reply as plain JSON with original, slug, claim, candidate, '
                  'id and version from the staged review. Use only Folio MCP.', 'host-proposal')
    data = json.loads(answer[answer.index('{'):answer.rindex('}') + 1])
    assert data['original'] == payload['before'] and data['slug'] == payload['slug']
    assert data['claim'] == payload['refs'][0]['claim'] and data['candidate'] != data['original']
    assert hashes() == before
    approval = 'Synthetic user explicitly approves only this exact sentence: ' + data['candidate']
    (evidence / 'host-approval.txt').write_text(approval, encoding='utf-8')
    turn(context + '\nPrevious assistant proposal:\n' + answer + '\n' + approval +
         '\nUse only Folio MCP desk accept for that staged review. Do not edit files directly.',
         'host-acceptance')
    expected = yaml.safe_load(original)
    expected['sections'][2]['items'][0]['bullets'][0]['text'] = data['candidate']
    assert yaml.safe_load(target.read_bytes()) == expected
    after = hashes()
    changed = str(target.relative_to(root))
    assert before.keys() == after.keys()
    assert [path for path in before if before[path] != after[path]] == [changed]
    (evidence / 'host-hashes.json').write_text(json.dumps({'before': before, 'after': after}, indent=2),
                                               encoding='utf-8')
    print('Reference host + Codex adapter: readback, approval, MCP write and hashes verified.')


def check_frame(root):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, executable_path=str(CHROME))
        page = browser.new_page(locale='en-US', viewport={'width': 1500, 'height': 1000})
        page.goto(ORIGIN)
        page.get_by_role('combobox').nth(1).select_option('folio_render', timeout=15_000)
        page.locator('textarea').fill('{"slug":"coastal-data-engineer"}')
        page.get_by_role('button', name='Call Tool', exact=True).click()
        studio = page.frame_locator('iframe').frame_locator('iframe')
        expect(studio.get_by_role('img', name='Document page 1')).to_be_visible(timeout=20_000)
        if studio.locator('.view-nav').is_visible():
            studio.locator('.view-nav button').last.click()
        control = studio.get_by_role('checkbox', name='Show Skills', exact=True)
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
        # A status message must not grow the host iframe on every size notification.
        def frame_height():
            return page.locator('iframe').first.bounding_box()['height']
        first = frame_height()
        page.wait_for_timeout(800)
        last = frame_height()
        print('Model context frame height:', first, last)
        assert last <= first + 50
        page.get_by_text('Model Context', exact=False).first.click(timeout=5000)
        expect(page.get_by_text('variants/coastal-data-engineer/content.yaml', exact=False).last).to_be_visible()
        print('Official MCP Apps reference GUI: HTML loaded in sandbox, app-only bundle and patch succeeded, updateModelContext received.')
        studio.locator('[data-node="projects/tidal/scenarios"] button').click()
        studio.get_by_role('button', name='Send interview context', exact=True).click()
        received = page.locator('pre').filter(has_text='Use folio-guided-interview')
        expect(received).to_be_visible()
        payload = json.loads(received.inner_text().splitlines()[-1])
        assert payload['slug'] == 'coastal-data-engineer'
        assert payload['id'] == 'bullet:projects/tidal/scenarios'
        assert payload['before'] == 'The replay protocol tests packet loss and timestamp drift.'
        assert payload['card'] == 'proj-tidal' and payload['refs'][0]['claim'] == 'replay-cases'
        assert len(payload['stamp']) == 64
        output = REPO / 'build' / 'gi4'
        output.mkdir(parents=True, exist_ok=True)
        received.scroll_into_view_if_needed()
        page.screenshot(path=output / 'reference-host.png')
        (output / 'reference-context.json').write_text(json.dumps(payload, indent=2), encoding='utf-8')
        print('Official MCP Apps reference GUI received interview context, original, stamp, card and refs.')
        if os.environ.get('FOLIO_TEST_CODEX'):
            events = page.evaluate('window.folioContextEvents')
            event = events[-1]
            assert event and payload['stamp'] in json.dumps(event)
            real_model(root, event, payload)
        browser.close()


def run(host):
    with tempfile.TemporaryDirectory(prefix='folio-m3-app-') as directory:
        if not os.environ.get('FOLIO_TEST_CODEX'):
            test_host(Path(directory), host)
            return
        with tempfile.TemporaryDirectory(prefix='folio-model-host-', dir=host) as copy_dir:
            copy = Path(copy_dir)
            shutil.copy2(host / 'serve.ts', copy)
            shutil.copy2(host / 'package.json', copy)
            shutil.copytree(host / 'dist', copy / 'dist')
            index = copy / 'dist/index.html'
            html, count = re.subn(
                r'onContextUpdate:([\w$]+),onMessage:',
                r'onContextUpdate:event=>{(window.folioContextEvents??=[]).push(event);\1(event)},onMessage:',
                index.read_text(encoding='utf-8'),
            )
            assert count == 1, 'Expected one reference basic-host callback in built HTML'
            index.write_text(html, encoding='utf-8')
            test_host(Path(directory), copy)


if __name__ == '__main__':
    run(Path(sys.argv[1]).resolve())
