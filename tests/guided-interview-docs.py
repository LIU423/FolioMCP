"""Check release links and render the Mermaid diagrams with local Chrome."""
import argparse
import os
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DOCS = [
    *sorted(ROOT.glob('README*.md')),
    ROOT / 'docs/INSTALL.md',
    ROOT / 'docs/guided-interview-verification.md',
]
CHROME = os.environ.get('FOLIO_BROWSER_BIN', str(Path(os.environ.get('ProgramFiles', '')) / 'Google/Chrome/Application/chrome.exe'))


def check_links():
    for doc in DOCS:
        source = re.sub(r'(?ms)^ *\x60{3}.*?^ *\x60{3}[ \t]*$', '', doc.read_text(encoding='utf-8'))
        for href in re.findall(r'\]\(([^()\s]+)\)', source):
            link = urlsplit(href)
            if link.scheme or link.netloc:
                continue
            target = doc.parent / unquote(link.path) if link.path else doc
            assert target.exists(), (doc.relative_to(ROOT), href)
            if not link.fragment or target.suffix != '.md':
                continue
            body = target.read_text(encoding='utf-8')
            anchors = set(re.findall(r'<a (?:name|id)="([^"]+)"', body))
            for heading in re.findall(r'^#{1,6} (.+)$', body, re.M):
                anchors.add(re.sub(r'[^\w -]', '', heading.lower()).replace(' ', '-'))
            assert unquote(link.fragment) in anchors, (doc.relative_to(ROOT), href)
    print(f'Local paths and Markdown anchors verified across {len(DOCS)} files.')


def render_diagrams(bundle):
    diagrams = [
        (doc, diagram)
        for doc in DOCS
        for diagram in re.findall(r'(?ms)^\x60{3}mermaid\n(.*?)^\x60{3}', doc.read_text(encoding='utf-8'))
    ]
    assert diagrams
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, executable_path=CHROME)
        page = browser.new_page(viewport={'width': 390, 'height': 900})
        page.add_script_tag(path=str(bundle))
        page.evaluate('mermaid.initialize({startOnLoad: false})')
        for index, (doc, diagram) in enumerate(diagrams):
            page.evaluate("""async ([id, source]) => {
                const {svg} = await mermaid.render(id, source);
                document.body.innerHTML = svg;
            }""", [f'diagram-{index}', diagram])
            assert page.locator('svg .node').count() > 0, doc.relative_to(ROOT)
            box = page.locator('svg').first.bounding_box()
            assert box and box['width'] <= 390 and box['height'] > 0, box
        browser.close()
    print(f'{len(diagrams)} Mermaid diagrams rendered in Chrome at 390px.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('mermaid_bundle', type=Path, help='Path to Mermaid v11 dist/mermaid.js')
    args = parser.parse_args()
    check_links()
    render_diagrams(args.mermaid_bundle)
