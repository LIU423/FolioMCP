"""GI-5 acceptance on a temporary synthetic Vault, Chrome and built stdio MCP."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

import yaml
from playwright.sync_api import expect, sync_playwright

REPO = Path(__file__).resolve().parents[1]
SHOTS = REPO / 'build' / 'gi5'
CHROME = os.environ.get('FOLIO_BROWSER_BIN', str(Path(os.environ.get('ProgramFiles', '')) / 'Google/Chrome/Application/chrome.exe'))
SLUG = 'coastal-data-engineer'
PRIVATE_TASK = 'private-heron-task'
PRIVATE_ASSISTANCE = 'private-egret-assistance'


def write_card(vault, card, kind, title, claims, relationships=None):
    fields = dict(id=card, type=kind, claims=claims)
    if relationships:
        fields['relationships'] = relationships
    (vault / 'cards' / (card + '.md')).write_text(
        '---\n' + yaml.safe_dump(fields) + '---\n\n# ' + title + '\n', encoding='utf-8')


def claim(id_, text, subject='self', verification='user_confirmed', **fields):
    return dict(id=id_, text=text, subject=subject, verification=verification, **fields)


def exercise(vault, server, browser):
    seq = 0

    def rpc(method, params):
        nonlocal seq
        seq += 1
        message = dict(jsonrpc='2.0', method=method, params=params)
        if not method.startswith('notifications/'):
            message['id'] = seq
        server.stdin.write(json.dumps(message) + '\n')
        server.stdin.flush()
        if 'id' in message:
            while True:
                line = server.stdout.readline()
                assert line, 'MCP process closed'
                response = json.loads(line)
                if response.get('id') == seq:
                    return response['result']

    def tool(name, args, error=False):
        response = rpc('tools/call', dict(name=name, arguments=args))
        assert bool(response.get('isError')) == error, response
        if not error:
            return json.loads(response['content'][0]['text'])

    def capability(item, op='view', consent=None, error=False, **fields):
        args = dict(action='capability', changes=dict(op=op, card='planning', claim=item, **fields))
        if consent is not None:
            args['consent'] = consent
        return tool('folio_interview', args, error)

    rpc('initialize', dict(protocolVersion='2025-06-18', capabilities={}, clientInfo=dict(name='gi5', version='1')))
    rpc('notifications/initialized', {})
    url = tool('folio_render', dict(slug=SLUG))['preview_url'].replace('?slug=' + SLUG, '?view=library')
    page = browser.new_page(viewport={'width': 1440, 'height': 900}, locale='en-US')
    page.set_default_timeout(8000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url)
    graph = page.locator('.capability-map')
    toggle = page.get_by_role('button', name='Capability map', exact=True)
    toggle.click()
    expect(graph.locator('.empty')).to_be_visible()
    expect(graph.locator('.card-node')).to_have_count(0)

    raw = 'raw/papers/priority-evidence.pdf'
    shutil.copyfile(vault / 'raw/papers/tidal-notes.pdf', vault / raw)
    claims = [
        claim('feedback', 'I grouped customer feedback by recurring theme.'),
        claim('proposal', 'I recommended prioritizing calibration.'),
        claim('decision', 'The prioritization committee approved the final sequence.', 'team'),
        claim('testing', 'I tested calibration on two sensor logs.', verification='source_supported',
              evidence=[{'source': raw, 'page': 1}]),
        claim('unconfirmed', 'An unrelated tentative assertion.', verification='pending'),
    ]
    write_card(vault, 'priority', 'project', 'Priority case', claims)
    write_card(vault, 'fieldwork', 'project', 'Fieldwork case', [
        claim('followup', 'I proposed repeating the field measurements.'),
    ])
    write_card(vault, 'planning', 'skill_group', 'Planning and testing', [
        claim('recommendation', 'Make priority recommendations.', verification='pending'),
        claim('validation', 'Validate calibration.', verification='pending'),
        claim('authority', 'Make final priority decisions.', verification='pending'),
    ], [{'kind': 'practiced_in', 'target': 'priority'}])

    initial = capability('recommendation')
    assert initial['status'] == 'insufficient' and not initial['sources']
    assert 'unconfirmed' not in {fact['claim'] for fact in initial['candidates']}
    refs = {ref['claim']: ref for ref in initial['candidates'] if ref['card'] == 'priority'}

    def select_ref(id_, stage, use_as='support'):
        return {k: refs[id_][k] for k in ('card', 'claim', 'fingerprint')} | {'stage': stage, 'use_as': use_as}

    authority = capability('authority')
    capability('authority', 'review', consent=True, error=True, fingerprint=authority['fingerprint'],
               sources=[select_ref('decision', 'decided')])
    decision = select_ref('decision', 'decided', 'context')
    capability('authority', 'review', error=True, fingerprint=authority['fingerprint'], sources=[decision])
    authority = capability('authority', 'review', consent=True, fingerprint=authority['fingerprint'], sources=[decision])
    assert authority['status'] == 'insufficient'
    assert authority['sources'][0]['fact']['subject'] == 'team'
    assert authority['sources'][0]['supports'] is False

    validation = capability('validation')
    validation = capability('validation', 'review', consent=True, fingerprint=validation['fingerprint'],
                            sources=[select_ref('testing', 'other')])
    assert validation['status'] == 'supported'

    page.reload()
    expect(graph).to_have_count(0)
    expect(page.locator('#list button')).to_have_count(1)
    page.locator('#list button').filter(has_text='Planning and testing').click()
    rec = page.locator('[data-claim="recommendation"]')
    rec.get_by_text('Claim evidence', exact=True).click()
    expect(rec.get_by_text('Insufficient evidence')).to_be_visible()
    rec.get_by_role('button', name='Review evidence', exact=True).click()
    rec.get_by_label('I grouped customer feedback', exact=False).select_option('organized_feedback')
    rec.get_by_label('I proposed repeating', exact=False).select_option('recommended')
    rec.get_by_label('I recommended prioritizing', exact=False).select_option('recommended')
    rec.get_by_label('The prioritization committee approved', exact=False).select_option('decided')
    rec.locator('.capability-candidate').filter(has_text='I recommended prioritizing').get_by_role('checkbox').check()
    rec.locator('.capability-candidate').filter(has_text='I proposed repeating').get_by_role('checkbox').check()
    rec.get_by_role('button', name='Confirm evidence review').click()
    expect(rec.get_by_text('Reviewed evidence')).to_be_visible()
    expect(rec.get_by_text('Context only', exact=True)).to_have_count(2)
    reviewed = capability('recommendation')
    assert {(source['claim'], source['stage'], source['supports']) for source in reviewed['sources']} == {
        ('followup', 'recommended', True), ('feedback', 'organized_feedback', False), ('proposal', 'recommended', True), ('decision', 'decided', False)}
    assert [source['claim'] for source in capability('validation')['sources']] == ['testing']
    page.screenshot(path=SHOTS / 'evidence.png')
    search = page.locator('input[type=search]')
    search.fill('no-such-capability')
    toggle.click()
    expect(graph.locator('.empty')).to_be_visible()
    search.fill('Planning')
    expect(graph.locator('.card-node')).to_have_count(1)
    relation = graph.locator('[data-capability="recommendation"]')

    def open_relation():
        relation.locator('summary').click()
        expect(relation.get_by_role('button', name='Fieldwork case / followup')).to_be_visible()

    def effective(scope):
        return set(scope.locator('li').filter(
            has=page.get_by_text('Effective evidence', exact=True)
        ).locator(':scope > button, :scope > ul > li > button').all_text_contents())

    open_relation()
    initial_sources = {'Priority case / proposal', 'Fieldwork case / followup'}
    assert effective(relation) == initial_sources
    expect(relation.get_by_text('Context only', exact=True)).to_have_count(2)
    page.screenshot(path=SHOTS / 'capability-map.png')
    graph.get_by_role('button', name='Back to list').click()
    rec.get_by_text('Claim evidence', exact=True).click()
    expect(rec.get_by_text('Reviewed evidence')).to_be_visible()
    assert effective(rec) == initial_sources
    assert search.input_value() == 'Planning'
    toggle.click()
    open_relation()
    relation.get_by_role('button', name='Fieldwork case / followup').click()
    expect(page.locator('[data-claim="followup"]')).to_be_focused()
    page.locator('aside button').filter(has_text='Skills').click()
    page.locator('#list button').click()
    rec.get_by_text('Claim evidence', exact=True).click()
    expect(rec.get_by_text('Reviewed evidence')).to_be_visible()
    rec.get_by_role('button', name='Priority case / proposal').click()
    expect(page.locator('[data-claim="proposal"]')).to_be_focused()

    page.set_viewport_size({'width': 390, 'height': 850})
    page.locator('#back').click()
    page.locator('#mobileFilters').select_option('skill_group')
    page.locator('#list button').click()
    claims[1]['text'] = 'I proposed collecting additional calibration data.'
    claims[0]['verification'] = 'rejected'
    write_card(vault, 'priority', 'project', 'Priority case', claims)
    (vault / raw).unlink()
    rec.get_by_text('Claim evidence', exact=True).click()
    expect(rec.get_by_text('Review required', exact=True).first).to_be_visible()
    page.screenshot(path=SHOTS / 'review-required.png')
    stale = capability('recommendation')
    assert stale['status'] == 'review_required'
    assert {source['claim'] for source in stale['sources'] if 'source_changed' in source['issues']} == {'feedback', 'proposal'}
    capability('recommendation', 'review', consent=True, error=True, fingerprint=stale['fingerprint'],
               sources=[select_ref('proposal', 'recommended')])
    invalid = capability('validation')
    assert invalid['status'] == 'review_required' and 'invalid_evidence: ' + raw in invalid['sources'][0]['issues']
    write_card(vault, 'priority', 'project', 'Priority case', [fact for fact in claims if fact['id'] != 'decision'])
    assert capability('authority')['sources'][0]['issues'] == ['missing_claim']
    assert effective(rec) == {'Fieldwork case / followup'}
    page.locator('#back').click()
    toggle.click()
    open_relation()
    expect(relation.get_by_text('Invalid source', exact=True)).to_have_count(3)
    assert effective(relation) == {'Fieldwork case / followup'}
    graph.locator('[data-capability="validation"] summary').click()
    expect(graph.locator('[data-capability="validation"]').get_by_text('Invalid source', exact=True)).to_be_visible()
    expect(graph.get_by_text('I proposed collecting additional calibration data.')).to_be_visible()
    assert graph.evaluate('element => element.scrollWidth <= element.clientWidth')
    page.screenshot(path=SHOTS / 'capability-map-invalid-mobile.png')
    relation.get_by_role('button', name='Priority case / proposal').click()
    expect(page.locator('[data-claim="proposal"]')).to_be_focused()

    tracked = {path: path.read_bytes() for folder in ('cards', 'variants') for path in (vault / folder).rglob('*') if path.is_file()}
    page.locator('#back').click()
    page.get_by_role('button', name='Private self-assessments').click()
    dialog = page.get_by_role('dialog')
    dialog.get_by_label('Task', exact=True).fill(PRIVATE_TASK)
    dialog.get_by_label('Assistance used', exact=True).fill(PRIVATE_ASSISTANCE)
    dialog.get_by_label('Date', exact=True).fill('2026-12-28')
    expect(dialog.get_by_role('button', name='Save private assessment')).to_be_disabled()
    api_result = page.evaluate("""async ({task, assistance}) => {
      const token = new URLSearchParams(location.hash.slice(1)).get('token');
      const headers = {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'};
      const response = await fetch('/api/library/private-assessments', {
        method: 'POST', headers, body: JSON.stringify({op: 'save', consent: false, task, assistance, date: '2026-12-28'})
      });
      return response.ok;
    }""", {'task': PRIVATE_TASK, 'assistance': PRIVATE_ASSISTANCE})
    assert not api_result
    assert not list((vault / '.folio/private-assessments').glob('*.json'))
    dialog.get_by_role('checkbox').check()
    dialog.get_by_role('button', name='Save private assessment').click()
    expect(dialog.get_by_text('Private assessment saved')).to_be_visible()
    assert dialog.evaluate('element => element.scrollWidth <= element.clientWidth')
    page.screenshot(path=SHOTS / 'private.png')
    dialog.get_by_role('button', name='Cancel').click()
    page.reload()
    page.get_by_role('button', name='Private self-assessments').click()
    expect(dialog.get_by_text(PRIVATE_TASK, exact=True)).to_be_visible()
    expect(dialog.get_by_text(PRIVATE_ASSISTANCE, exact=False)).to_be_visible()
    assert len(list((vault / '.folio/private-assessments').glob('*.json'))) == 1
    assert all(path.read_bytes() == before for path, before in tracked.items())
    assert tool('folio_inspect', {'search': {'query': PRIVATE_TASK}})['results'] == []
    assert PRIVATE_ASSISTANCE not in json.dumps(capability('recommendation'))
    assert PRIVATE_TASK not in json.dumps(tool('folio_inspect', {'trace': SLUG}))
    assert PRIVATE_TASK not in page.evaluate("""async () => {
      const token = new URLSearchParams(location.hash.slice(1)).get('token');
      return (await fetch('/api/library', {headers: {Authorization: 'Bearer ' + token}})).text();
    }""")
    dialog.get_by_role('button', name='Cancel').click()
    observed = []
    page.on('response', lambda response: observed.append(response)
            if response.url.endswith('/api/library/capability') else None)
    toggle.click()
    open_relation()
    assert PRIVATE_TASK not in graph.inner_text()
    assert PRIVATE_ASSISTANCE not in graph.inner_text()
    assert observed and all(PRIVATE_TASK not in response.text() and PRIVATE_ASSISTANCE not in response.text()
                            for response in observed)
    exports = tool('folio_export', {'slug': SLUG})
    assert PRIVATE_TASK not in Path(exports['typ']).read_text(encoding='utf-8')
    assert Path(exports['pdf']).read_bytes().startswith(b'%PDF')
    assert not errors, errors
    print('Chrome and stdio: claim review, capability map, source navigation, consent and privacy passed.')


if __name__ == '__main__':
    SHOTS.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=SHOTS) as tmp, sync_playwright() as pw:
        vault = Path(tmp) / 'synthetic'
        shutil.copytree(REPO / 'fixtures/sample-vault', vault)
        with subprocess.Popen(['node', 'dist/index.js', 'serve', str(vault)], cwd=REPO, stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE, text=True, encoding='utf-8') as server:
            try:
                exercise(vault, server, pw.chromium.launch(headless=True, executable_path=CHROME))
            finally:
                server.stdin.close()
                try:
                    server.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    server.terminate()
