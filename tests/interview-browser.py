"""Run after pnpm build. Real Chrome + stdio MCP, synthetic MCP Apps parent."""
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

import yaml
from playwright.sync_api import expect, sync_playwright

repo = Path(__file__).resolve().parents[1]
shots = repo / 'build' / 'gi4'
shots.mkdir(parents=True, exist_ok=True)
slug = 'coastal-data-engineer'
card = 'proj-tidal'
chrome = os.environ.get('FOLIO_BROWSER_BIN', str(Path(os.environ.get('ProgramFiles', '')) / 'Google/Chrome/Application/chrome.exe'))


def exercise(root, process, browser):
    seq = 0

    def rpc(method, params):
        nonlocal seq
        seq += 1
        msg = dict(jsonrpc='2.0', method=method, params=params)
        if not method.startswith('notifications/'):
            msg['id'] = seq
        process.stdin.write(json.dumps(msg) + '\n')
        process.stdin.flush()
        if 'id' in msg:
            while True:
                reply = json.loads(process.stdout.readline())
                if reply.get('id') == seq:
                    return reply['result']

    def tool(name, args, error=False):
        result = rpc('tools/call', dict(name=name, arguments=args))
        assert bool(result.get('isError')) == error, result
        if not error:
            return json.loads(result['content'][0]['text'])

    def desk(op, error=False, **fields):
        return tool('folio_interview', dict(action='desk', consent=True, changes=dict(op=op, **fields)), error)

    rpc('initialize', dict(protocolVersion='2025-06-18', capabilities={}, clientInfo=dict(name='gi4', version='1')))
    rpc('notifications/initialized', {})
    listed = rpc('tools/list', {})['tools']
    assert sorted(t['name'] for t in listed) == [
        'folio_export', 'folio_extract_raw', 'folio_inspect', 'folio_interview', 'folio_render'
    ]
    url = tool('folio_render', dict(slug=slug))['preview_url']
    page = browser.new_page(viewport=dict(width=1440, height=900), locale='en-US',
                            permissions=['clipboard-read', 'clipboard-write'])
    page.set_default_timeout(8000)
    page.on('pageerror', lambda e: print('Page error', e))
    page.goto(url)
    preview = page.get_by_role('img', name='Document page 1')
    expect(preview).to_be_visible()
    heading = page.get_by_role('combobox', name='Page layout')
    rail = page.get_by_role('slider', name='Left rail')
    expect(heading).to_have_value('margin')
    expect(rail).to_have_value('20')
    heading.select_option('above')
    expect(rail).to_have_count(0)
    undo = page.get_by_role('button', name='Undo', exact=True)
    expect(undo).to_be_enabled()
    undo.click()
    expect(heading).to_have_value('margin')
    expect(rail).to_have_value('20')
    expect(preview).to_be_visible()
    page.get_by_role('button', name='Export PDF', exact=True).click()
    expect(page.get_by_role('status').filter(has_text='Saved')).to_be_visible()
    exports = list((root / 'exports').glob('*/resume.pdf'))
    assert len(exports) == 1 and exports[0].read_bytes().startswith(b'%PDF')
    print('Legacy layout, browser undo and PDF export OK')
    line = '[data-node="projects/tidal/scenarios"] button'
    page.locator(line).click()
    page.get_by_text('Copy interview prompt', exact=True).click()
    prompt = page.evaluate('navigator.clipboard.readText()')
    ctx = json.loads(prompt.split('\n')[-1])
    assert ctx['slug'] == slug and ctx['card'] == card and ctx['refs'][0]['claim'] == 'replay-cases'
    assert ctx['id'] == 'bullet:projects/tidal/scenarios'
    page.screenshot(path=shots / 'studio.png')
    print('Studio selection and clipboard OK')

    # Exercise the shipped app, SDK handshake and updateModelContext with a mock parent.
    html = rpc('resources/read', dict(uri='ui://folio-studio/index.html'))['contents'][0]['text']
    bundle = rpc('tools/call', dict(name='folio_ui_get_bundle', arguments=dict(slug=slug)))
    host = browser.new_page(viewport=dict(width=405, height=860), locale='en-US')
    host.set_default_timeout(8000)
    host.route('**/mock', lambda route: route.fulfill(content_type='text/html', body='<body></body>'))
    host.goto(url.split('?')[0] + 'mock')
    host.on('pageerror', lambda e: print('Frame error', e))
    host.evaluate("""([html,bundle]) => {
      addEventListener('message', e => {
        const {method,id,params} = e.data;
        if(id == null) return;
        const result = method === 'ui/initialize'
          ? {protocolVersion:params.protocolVersion,hostInfo:{name:'test',version:'1'},
             hostCapabilities:{updateModelContext:{},serverTools:{}},hostContext:{}}
          : method === 'tools/call' ? bundle : {};
        if(method === 'ui/update-model-context') window.received = params.content[0].text;
        e.source.postMessage({jsonrpc:'2.0',id,result}, '*');
      });
      const frame = document.createElement('iframe');
      frame.style = 'width:390px;height:830px;border:0';
      frame.srcdoc = html;
      document.body.append(frame);
    }""", [html, bundle])
    app = host.frame_locator('iframe')
    app.locator('.view-nav button').last.click()
    app.locator(line).click()
    app.get_by_text('Send interview context', exact=True).click()
    host.wait_for_function('window.received !== undefined', timeout=5000)
    assert host.evaluate('window.received').splitlines() == prompt.splitlines(), host.evaluate('window.received')
    host.screenshot(path=shots / 'host.png')
    host.close()
    print('Narrow Studio direct context matches clipboard OK')

    page.goto(url.replace('?slug=' + slug, '?view=library'))
    page.set_viewport_size(dict(width=390, height=850))
    def click(text):
        page.get_by_role('button', name=text, exact=True).first.click()
    def close():
        page.locator('dialog .dialoghead button').click()
    def clipboard():
        return page.evaluate('navigator.clipboard.readText()')

    click('Research')
    click('Copy research prompt')
    assert 'standalone' in clipboard()
    click('New brief')
    for box, text in zip(page.locator('dialog textarea').all(), ['Sensors', 'Check drift', 'Synthetic JD, 2026']):
        box.fill(text)
    click('Save brief')
    click('Edit')
    page.locator('dialog textarea').nth(1).fill('Check sensor drift')
    click('Save brief')
    click('Copy reuse prompt')
    brief = desk('research')['briefs'][0]
    assert brief['findings'] == 'Check sensor drift' and brief['id'] in clipboard() and 'Reassess' in clipboard()
    page.screenshot(path=shots / 'research.png')
    close()
    page.locator('#mobileFilters').select_option('all')
    page.locator('#list button').filter(has_text='Tidal Sensor Replay Kit').first.click()
    click('Interview & review')
    sid = tool('folio_interview', dict(action='create', consent=True, scope=[card]))['id']
    page.locator('dialog input').fill(sid)
    click('Copy interview prompt')
    assert sid in clipboard() and card in clipboard()
    print('Library card, resume ID and research OK')

    variants = root / 'variants'
    draft = variants / slug / 'content.yaml'
    frozen = {p: p.read_bytes() for p in variants.rglob('*.yaml')}
    item = dict(key='tests', action='add', text='I checked the replay logs.', basis='Synthetic interview',
                actor='self', source='user', confirmed=True, independent=True, sensitive=False)
    other = dict(item, key='limits', text='I chose the drift limit.', confirmed=False)
    wording = {k: ctx[k] for k in ['slug', 'id', 'stamp', 'before']}
    wording.update(value='Replay tests cover packet loss and timestamp drift.', basis='Protocol')
    proposal = dict(card=card, file=card+'.md', topic='Replay', items=[item, other])
    card_path = root / 'cards' / proposal['file']
    card_before = card_path.read_bytes()
    proposed = tool('folio_interview', dict(action='propose', changes=proposal))
    assert [x['status'] for x in proposed['results']] == ['eligible', 'pending']
    assert card_path.read_bytes() == card_before
    batch = dict(proposal, wording=wording)
    tool('folio_interview', dict(action='desk', consent=False, changes=dict(op='stage', batch=batch)), True)
    r = desk('stage', batch=batch)['reviews'][0]
    assert [x['status'] for x in r['results']] == ['eligible', 'pending']
    key = dict(card=card, id=r['id'], version=r['version'])
    desk('accept', True, **key, slug='estuary-research-cv', bullet=ctx['id'])
    desk('accept', True, **key, slug=slug, bullet='bullet:experience/marshline/replay')
    assert desk('research', id=brief['id'])['briefs'] == [brief]
    desk('stage', True, batch=batch)
    r = desk('stage', batch=batch, replace=dict(id=r['id'], version=r['version']))['reviews'][0]
    desk('remove', True, **key)
    desk('fact', True, card=card, id=r['id'], version=r['version'],
         revision='0'*64, approval=r['results'][0]['approval'])
    # Dismissing a batch removes it without touching the target draft.
    only = desk('stage', batch=dict(batch, topic='Separate sentence', items=[]))['reviews'][0]
    only_key = dict(card=card, id=only['id'], version=only['version'])
    desk('remove', **only_key)
    click('Refresh')
    expect(page.get_by_text('Needs verification · New fact')).to_be_visible()
    assert page.locator('dialog').evaluate('d=>d.scrollWidth<=d.clientWidth')
    page.screenshot(path=shots / 'review.png')
    click('Save fact only')
    expect(page.get_by_text('Saved · New fact')).to_be_visible()
    assert all(p.read_bytes() == b for p,b in frozen.items())
    assert [x['status'] for x in desk('review', card=card)['reviews'][0]['results']] == ['unchanged', 'pending']
    page.get_by_text('Accept this sentence').scroll_into_view_if_needed()
    page.screenshot(path=shots / 'sentence.png')
    click('Accept this sentence')
    expect(page.get_by_text('Saved · '+slug)).to_be_visible()
    assert desk('review', card=card)['reviews'][0]['accepted']
    assert all(p.read_bytes() == b for p,b in frozen.items() if p != draft)
    expected = yaml.safe_load(frozen[draft])
    expected['sections'][2]['items'][0]['bullets'][0]['text'] = wording['value']
    assert yaml.safe_load(draft.read_bytes()) == expected
    desk('accept', True, **key, slug=slug, bullet=ctx['id'])
    desk('stage', True, batch=dict(batch, topic='Old selection', items=[]))
    # Recheck in the opposite direction. Approve through MCP, refresh in Library.
    current = tool('folio_render', dict(slug=slug))['preview_url']
    assert current == url
    new_wording = dict(wording, stamp=hashlib.sha256(draft.read_bytes()).hexdigest(),
                       before=wording['value'], value='Testing covers packet loss and drift.')
    only = desk('stage', batch=dict(batch, topic='Sentence only', items=[], wording=new_wording))['reviews'][0]
    another = dict(item, key='logs', text='I compared two replay logs.')
    staged = desk('stage', batch=dict(card=card, file=card+'.md', topic='Compare', items=[another]))['reviews'][0]
    result = desk('fact', card=card, id=staged['id'], version=staged['version'],
                  revision=staged['revision'], approval=staged['results'][0]['approval'])
    assert result['reviews'][0]['results'][0]['status'] == 'unchanged'
    click('Refresh')
    expect(page.get_by_text('Saved · New fact')).to_have_count(2)
    expect(page.get_by_text('Card changed.', exact=False)).to_be_visible()
    desk('accept', True, card=card, id=only['id'], version=only['version'], slug=slug, bullet=ctx['id'])
    assert yaml.safe_load(draft.read_bytes()) == expected
    assert desk('research', id=brief['id'])['briefs'] == [brief]
    print('MCP and Library reviews, independent approvals, exact draft scope OK')


with tempfile.TemporaryDirectory(dir=shots) as tmp, sync_playwright() as pw:
    vault = Path(tmp) / 'synthetic'
    shutil.copytree(repo / 'fixtures/sample-vault', vault)
    layout = vault / 'variants' / slug / 'layout.yaml'
    legacy = yaml.safe_load(layout.read_bytes())
    legacy.update(section_heading='margin', margin_rail_mm=20,
                  typography={'section': {'en': 'Poppins', 'weight': 'semibold'}})
    layout.write_text(yaml.safe_dump(legacy), encoding='utf-8')
    entry = os.environ.get('FOLIO_TEST_ENTRY', 'dist/index.js')
    node = os.environ.get('FOLIO_TEST_NODE', 'node')
    with subprocess.Popen([node, entry, 'serve', str(vault)], cwd=repo, stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE, text=True, encoding='utf-8') as server:
        try:
            exercise(vault, server, pw.chromium.launch(headless=True, executable_path=chrome))
        finally:
            server.stdin.close()
            try:
                server.wait(timeout=2)
            except subprocess.TimeoutExpired:
                server.terminate()
