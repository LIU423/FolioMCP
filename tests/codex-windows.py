import argparse
import json
import os
import re
from pathlib import Path
import shutil
import subprocess
import tempfile
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

REPO = Path(__file__).resolve().parents[1]
SLUG = 'codex-estuary-engineer'
BROWSER = os.environ.get('FOLIO_BROWSER_BIN', r'C:\Program Files\Google\Chrome\Application\chrome.exe')
FIRST = f"""Use $folio in this temporary synthetic Folio vault. Call folio_inspect, then use
folio_extract_raw on raw/papers/tidal-notes.pdf with pages '1'. Write a Markdown
project card at cards/proj-tide.md based on the synthetic source and an English
industry_resume at variants/{SLUG}/content.yaml. Use slug {SLUG},
lang en, target org Graywater Lab, target role Data Engineer. Use one section
with ID projects and two items with IDs replay and validation, each with one
bullet whose ID is b1. Make the validation bullet one sentence of at least
24 words so it can be shortened in the next session. Preserve facts from the
synthetic text, omit unsupported numerical outcomes, and leave layout alone.
Use only this fixture directory. After saving, call folio_render and then
folio_inspect. Report the result and stop."""
SECOND = """使用 $folio。继续刚才那版，把第二个项目压缩一下。先调用 folio_inspect 确定当前版本。
只缩短第二个项目的正文 bullet，保留稳定 ID、第一项及排版。不要改其他文件。
保存后调用 folio_render，然后调用 folio_inspect 并报告页数。"""


def command(args, env, cwd):
    return subprocess.run(args, env=env, cwd=cwd, stdin=subprocess.DEVNULL,
                          text=True, encoding='utf-8', errors='replace', capture_output=True, check=True)


def run_turn(codex, env, vault, prompt, browser):
    args = [codex, 'exec', '--json', '--skip-git-repo-check', '-s', 'workspace-write',
            '-c', 'approval_policy="never"', '-c', 'windows.sandbox="unelevated"',
            '-c', 'mcp_servers.folio.default_tools_approval_mode="approve"', '-c', 'model_reasoning_effort="low"', '-C', str(vault), prompt]
    outputs = {}
    preview = False
    diagnostic = []
    summary = ''
    with tempfile.TemporaryFile(mode='w+', encoding='utf-8', errors='replace') as stderr:
        with subprocess.Popen(args, env=env, cwd=vault, stdout=subprocess.PIPE, stderr=stderr,
                              stdin=subprocess.DEVNULL, text=True, encoding='utf-8', errors='replace') as process:
            for line in process.stdout:
                try:
                    event = json.loads(line)
                except ValueError:
                    continue
                item = event.get('item', {})
                if event.get('type') in ('error', 'turn.failed'):
                    message = event.get('message') or (event.get('error') or {}).get('message', '')
                    diagnostic.append(str(message).splitlines()[0][:180] if message else event.get('type'))
                if event.get('type') != 'item.completed':
                    continue
                if item.get('type') == 'agent_message':
                    summary = item.get('text', '')
                if item.get('type') == 'command_execution' and item.get('exit_code'):
                    raw = item.get('aggregated_output', '')
                    diagnostic.append(re.sub(r'https?://\S+', '[url]', raw)[:350])
                if item.get('type') != 'mcp_tool_call':
                    continue
                tool = item.get('tool')
                result = item.get('result') or {}
                texts = [part['text'] for part in result.get('content', []) if part.get('type') == 'text']
                print('Codex MCP tool:', tool, item.get('status'), flush=True)
                if item.get('status') != 'completed' or not texts:
                    failure = (item.get('error') or {}).get('message', '')
                    if failure:
                        print('MCP diagnostic:', re.sub(r'https?://\S+', '[url]', failure)[:350], flush=True)
                    continue
                try:
                    value = json.loads(texts[0])
                except ValueError:
                    value = texts[0]
                outputs.setdefault(tool, []).append(value)
                if tool == 'folio_render' and isinstance(value, dict) and 'preview_url' in value and not preview:
                    url = value['preview_url']
                    assert urlsplit(url).hostname == '127.0.0.1'
                    page = browser.new_page()
                    try:
                        page.goto(url, timeout=10_000)
                        page.get_by_role('img', name='Document page 1').wait_for(timeout=10_000)
                        preview = True
                    finally:
                        page.close()
            exit_code = process.wait()
            if exit_code:
                raise RuntimeError(f'Codex exited {exit_code}: {diagnostic[-4:]}')
        if not preview:
            stderr.seek(0)
            for line in stderr:
                if re.search(r'mcp|sandbox|permission', line, re.IGNORECASE):
                    print(re.sub(r'https?://\S+', '[url]', line.strip())[:360], flush=True)
    if not preview:
        text = re.sub(r'https?://\S+', '[url]', summary)
        raise AssertionError(f'Codex did not return a live preview. {diagnostic[-4:]} {text[:600]}')
    return outputs


def state(root):
    return json.loads((root / '.folio' / 'cache.json').read_text(encoding='utf-8'))


def content(root):
    path = root / 'variants' / SLUG / 'content.yaml'
    parsed = subprocess.check_output(['node', '--input-type=module', '-e',
        "import {readFile} from 'node:fs/promises'; import {parse} from 'yaml'; "
        "console.log(JSON.stringify(parse(await readFile(process.argv[1], 'utf8'))));", str(path)],
        cwd=REPO, encoding='utf-8')
    return json.loads(parsed)


def test(codex, auth):
    with tempfile.TemporaryDirectory(prefix='folio-m4-') as workspace:
        trial = Path(workspace)
        vault = trial / 'synthetic vault'
        config = trial / 'isolated-codex'
        config.mkdir()
        if auth:
            shutil.copyfile(auth, config / 'auth.json')
        # Keep the nested CLI independent of a desktop agent's broker and tools pipe.
        env = {key: value for key, value in os.environ.items()
               if not key.upper().startswith('CODEX_') and key.upper() != 'GITHUB_MCP_TOKEN'}
        env.update(CODEX_HOME=str(config), FOLIO_CODEX_BIN=codex)
        package = ['node', str(REPO / 'dist' / 'index.js')]
        print(command([codex, '--version'], env, trial).stdout.strip(), flush=True)
        login = command([codex, 'login', 'status'], env, trial)
        assert 'Logged in' in (login.stdout + login.stderr)
        command([*package, 'init', str(vault)], env, trial)
        source = REPO / 'fixtures' / 'sample-vault' / 'raw' / 'papers' / 'tidal-notes.pdf'
        (vault / 'raw' / 'papers').mkdir()
        shutil.copyfile(source, vault / 'raw' / 'papers' / source.name)
        command([*package, 'install', '--workspace', str(vault)], env, trial)
        config_data = json.loads(command([codex, 'mcp', 'get', 'folio', '--json'], env, vault).stdout)
        assert str(vault) in config_data['transport']['args']
        assert 'FOLIO_ACTOR' in json.dumps(config_data)
        assert (vault / '.agents' / 'skills' / 'folio' / 'SKILL.md').is_file()
        assert not (vault / '.folio' / 'cache.json').exists()
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(headless=True, executable_path=BROWSER)
            first = run_turn(codex, env, vault, FIRST, browser)
            assert 'folio_extract_raw' in first
            assert first['folio_render'][-1]['page_count'] == 1
            assert (vault / 'cards' / 'proj-tide.md').is_file()
            initial_content = content(vault)
            initial_state = state(vault)
            assert initial_state['last_active_variant'] == SLUG
            assert initial_state['last_actor'] == 'codex'
            second = run_turn(codex, env, vault, SECOND, browser)
            browser.close()
        assert second['folio_inspect'][0]['last_active_variant'] == SLUG
        assert second['folio_render'][-1]['page_count'] == 1
        current = content(vault)
        first_item, second_item = initial_content['sections'][0]['items']
        first_after, second_after = current['sections'][0]['items']
        assert first_item == first_after
        assert second_item['id'] == second_after['id'] == 'validation'
        assert second_item['bullets'][0]['id'] == second_after['bullets'][0]['id'] == 'b1'
        before = second_item['bullets'][0]['text']
        after = second_after['bullets'][0]['text']
        assert len(after) < len(before)
        assert state(vault)['typst'] == initial_state['typst']
        assert not (vault / 'variants' / SLUG / 'layout.yaml').exists()
        print(f'Cold and restarted Codex CLI opened the Windows preview, retained Typst snapshot and shortened only the second project ({len(before)} to {len(after)} characters).')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--codex', required=True)
    parser.add_argument('--local-auth-file', type=Path, help='Optional local Codex login to copy only into the disposable test configuration.')
    args = parser.parse_args()
    test(args.codex, args.local_auth_file)
