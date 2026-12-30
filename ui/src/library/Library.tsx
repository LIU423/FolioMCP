import { useEffect, useMemo, useRef, useState } from 'react';
import type { LibraryCard, LibraryChange } from '../../../src/library.js';
import type { Claim, Evidence } from '../../../src/schema.js';
import { localeNames, locales, useT } from '../i18n.js';
import type { Locale } from '../i18n.js';
import { request } from '../transport.js';
import { Badge, expired, filterKeys, Icon, kindKey, needsReview, pubKey, roleKey } from './common.js';
import { CardEditor, ClaimEditor, EvidenceDialog } from './Editors.js';
import { ImportDialog } from './ImportDialog.js';
import { tagIndex } from './tags.js';
import { InterviewDesk } from './InterviewDesk.js';
import { CapabilityEvidence, PrivateAssessments } from './Capabilities.js';
import { CapabilityMap, TagMap } from './TagMap.js';

type Overlay = { kind: 'desk' | 'research' | 'private' } | { kind: 'create' | 'edit' } | { kind: 'import'; created?: boolean } | { kind: 'claim'; fact?: Claim }
  | { kind: 'evidence'; evidence: Evidence };
type View = { cards: LibraryCard[]; raw: string[]; uses?: { card: string; claim: string; slug: string }[] | null };
const note = (row: LibraryCard) => row.body.replace(/^#[ \t]+.+$/m, '').trim();

function matches(row: LibraryCard, filter: string) {
  if (filter === 'all') return true;
  if (filter === 'wait') return row.card?.claims?.some(needsReview);
  if (filter === 'bad') return row.issue || row.card?.claims?.some(c => c.verification === 'conflicting');
  if (filter === 'book') return !row.card;
  return row.card?.type === filter;
}

export function Library({ switchView, locale, setLocale }: {
  switchView: React.MouseEventHandler<HTMLAnchorElement>;
  locale: Locale;
  setLocale: (locale: Locale) => void;
}) {
  const { t } = useT();
  const [data, setData] = useState<View>({ cards: [], raw: [] });
  const [filter, setFilter] = useState('skill_group');
  const [tagsOpen, setTagsOpen] = useState(false);
  const [tag, setTag] = useState('');
  const [map, setMap] = useState(false);
  const [libraryRevision, setLibraryRevision] = useState(0);
  const mapTitle = filter === 'skill_group' ? 'cap.map' : 'lib.tagMapTitle';
  function closeMap() {
    setMap(false); setDetail(false);
  }
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('default');
  const [file, setFile] = useState('');
  const [detail, setDetail] = useState(false);
  const [overlay, setOverlay] = useState<Overlay>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const article = useRef<HTMLElement>(null);
  const [source, setSource] = useState<{ file: string; claim: string }>();
  const { cards, raw } = data;
  const index = useMemo(() => tagIndex(cards), [cards]);
  const active = index.get(tag);
  const counts = filterKeys.map(k => ({ k, count: cards.filter(c => matches(c, k)).length }))
    .filter(({ k, count }) => count || ['all', 'wait', 'bad', filter].includes(k));
  const terms = query.normalize('NFKC').toLowerCase().trim().split(/\s+/);
  const rows = cards.filter(c => {
    if (active && !active.has(c.file)) return false;
    if (!matches(c, filter)) return false;
    const text = [c.file, c.body, c.card?.id, c.card?.date, ...c.card?.tags ?? [],
      ...c.card?.claims?.map(f => f.text) ?? [],
      ...(c.card?.type === 'publication' ? [...c.card.authors, c.card.venue, c.card.status] : [])]
      .join(' ').normalize('NFKC').toLowerCase();
    return terms.every(term => text.includes(term));
  });
  if (sort === 'title') rows.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === 'time') rows.sort((a, b) => (b.card?.date ?? '').localeCompare(a.card?.date ?? ''));
  const row = rows.find(r => r.file === file) ?? rows[0];
  const card = row?.card;
  const editable = cards.filter(c => c.card && !c.issue);

  function select(c: LibraryCard) {
    setMap(false); setFile(c.file); setDetail(true);
  }
  function openSource(file: string, claim: string) {
    choose('all');
    setFile(file);
    setDetail(true);
    setSource({ file, claim });
  }

  function chooseTag(next: string) {
    setMap(false); setTag(next); setTagsOpen(true);
    setFilter('all'); setQuery(''); setFile(''); setDetail(false);
  }
  function choose(k: string) {
    setMap(false); setTag(''); setTagsOpen(false);
    setFilter(k); setQuery(''); setFile(''); setDetail(false);
  }
  function open(next?: Overlay) {
    setError(''); setOverlay(next);
  }
  function refresh(next: View) {
    setData(next); setLibraryRevision(previous => previous + 1);
    if (tag && !tagIndex(next.cards).has(tag)) {
      setTag(''); setMap(false); setDetail(false);
    }
  }
  async function load() {
    setBusy(true); setError('');
    try {
      refresh(await request<View>('/api/library'));
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  useEffect(() => { void load(); }, []);
  const list = useRef<HTMLDivElement>(null);
  const returnFocus = useRef(false);
  useEffect(() => {
    if (!window.matchMedia('(max-width: 720px)').matches) return;
    if (detail) {
      article.current?.querySelector<HTMLButtonElement>('#back')?.focus();
      returnFocus.current = true;
    } else if (returnFocus.current) {
      list.current?.querySelector<HTMLButtonElement>('button.current')?.focus();
      returnFocus.current = false;
    }
  }, [detail, map]);
  useEffect(() => { article.current?.scrollTo(0, 0); }, [row?.file, map]);
  useEffect(() => {
    if (!source || source.file !== row?.file) return;
    const target = [...(article.current?.querySelectorAll<HTMLElement>('[data-claim]') ?? [])]
      .find(node => node.dataset.claim === source.claim);
    target?.focus();
    setSource(undefined);
  }, [row?.file, source]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  async function save(change: LibraryChange, thenImport = false) {
    setBusy(true); setError('');
    try {
      const saved = await request<{ file: string; added?: number }>('/api/library/save', change);
      // The write has succeeded. Retrying create on a refresh error would duplicate
      // the card. Never substitute the first card as an import destination.
      let next: View;
      try { next = await request<View>('/api/library'); }
      catch {
        setOverlay(undefined);
        setError(t('lib.saveRefreshErr'));
        return;
      }
      setOverlay(undefined);
      refresh(next);
      const savedCard = next.cards.find(c => c.file === saved.file);
      if (!savedCard?.card || savedCard.issue) {
        setError(t('lib.saveOpenErr'));
        return;
      }
      choose('all'); select(savedCard);
      if (thenImport && change.action === 'create') {
        open({ kind: 'import', created: true });
        return;
      }
      setNotice(saved.added ? t('lib.addedPending', { n: saved.added }) : t('lib.savedLocal'));
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  const editor = { close: () => open(), save, busy, error };
  const title = (c: LibraryCard) => t(kindKey(c.card?.type ?? 'book'));
  return <>
    <header tabIndex={-1}>
      <div className="brand" data-short={t('lib.shortTitle')}><svg width="30" height="32" viewBox="0 0 30 32" aria-hidden="true">
        <path fill="#114e3e" d="M2 3h26l-5 6H9v16l-7 5z"/><path fill="#268269" d="M11 12h13l-5 6h-8zm0 9h6l-6 6z"/>
      </svg><span>Folio <i>Library</i></span></div>
      <a className="studio-link" href={`?${location.hash}`} onClick={switchView} rel="noreferrer">Studio</a>
      <select className="locale-picker" aria-label={t('toolbar.language')} value={locale}
        onChange={e => setLocale(e.currentTarget.value as Locale)}>
        {locales.map(code => <option key={code} value={code}>{localeNames[code]}</option>)}
      </select>
      <span className="divider"/><span className="local">{t('lib.vaultTitle')}</span>
      <span className="sub push"><Icon name="lock"/>{t('lib.localOnly')}<span className="wide">{t('lib.localNote')}</span></span>
      <div className="actions">
        <button className="outline" disabled={busy} onClick={() => open({ kind: 'create' })}>{t('lib.newCard')}</button>
        <button className="primary" disabled={busy || !editable.length} onClick={() => open({ kind: 'import' })}>
          <Icon name="add" />{t('lib.import')}</button>
      </div>
    </header>
    {overlay?.kind === 'private' && <PrivateAssessments close={() => open()} />}
    {!overlay && error && <div className="error" role="alert">{error}</div>}
    <main className={detail ? 'detail' : ''}>
      <aside aria-label={t('lib.categoriesAria')}>
        {counts.map(({ k, count }, i) => <div key={k}>
          {i === 3 && <h3>{t('lib.byType')}</h3>}
          <button aria-pressed={k === filter} className={k === filter ? 'active' : ''} onClick={() => choose(k)}>
            <Icon name={k} />{t(kindKey(k))}<span>{count}</span>
          </button></div>)}
      </aside>
      <section aria-label={t('lib.listAria')}>
        <div className="tools">
          <div className="browse-tabs" role="group" aria-label={t('lib.browseAria')}>
            <button aria-pressed={!tagsOpen && filter === 'all'} onClick={() => choose('all')}>{t('lib.tabCards')}</button>
            <button aria-pressed={tagsOpen} onClick={() => chooseTag(tag)}>{t('lib.tabTags', { n: index.size })}</button>
            <button onClick={() => open({ kind: 'research' })}>{t('gi.research')}</button>
          </div>
          <button className="link private-assessments" onClick={() => open({ kind: 'private' })}>{t('cap.private')}</button>
          {tagsOpen && <>
            {!index.size ? <small>{t('lib.noTags')}</small> :
              <div className="tag-filter" role="group" aria-label={t('lib.tagFilterAria')}>
                <button aria-pressed={!tag} onClick={() => chooseTag('')}>{t('lib.all')}</button>
                {[...index].map(([name, files]) => <button key={name} aria-pressed={tag === name}
                  onClick={() => chooseTag(name)}>{name} <span>{files.size}</span></button>)}
              </div>}
            {active && <button className="outline tag-map-toggle" aria-pressed={map} onClick={() => {
              setMap(!map); setDetail(!map);
            }}>{map ? t('lib.backList') : t('lib.viewTagMap')} · {t('lib.cardsCount', { n: rows.length })}</button>}
          </>}
          {filter === 'skill_group' && <button className="outline tag-map-toggle" aria-pressed={map}
            onClick={() => { setMap(!map); setDetail(!map); }}>
            {map ? t('lib.backList') : t('cap.map')}
          </button>}
          <div className="row"><h2 id="label">{tag || t(kindKey(filter))}</h2>
            {!tagsOpen && <select id="mobileFilters" aria-label={t('lib.filterAria')} value={filter} onChange={e => choose(e.target.value)}>
              {counts.map(({ k, count }) => <option key={k} value={k}>{t(kindKey(k))} ({count})</option>)}
            </select>}
            <select aria-label={t('lib.sortAria')} className="push" value={sort} onChange={e => setSort(e.target.value)}>
              <option value="default">{t('lib.sortDefault')}</option>
              <option value="time">{t('lib.sortTime')}</option>
              <option value="title">{t('lib.sortTitle')}</option>
            </select>
          </div>
          <div className="row"><label><Icon name="search"/><input type="search" aria-label={t('lib.searchAria')}
            placeholder={t('lib.searchPlaceholder')} value={query} onChange={e => setQuery(e.target.value)} /></label>
            <button aria-label={t('lib.refreshAria')} onClick={load} disabled={busy}><Icon name="reset" /></button>
          </div>
        </div>
        <div id="list" ref={list}>
          {!rows.length && <div className="empty">{busy ? t('lib.loading') : cards.length ? t('lib.noMatch') : t('lib.emptyHint')}
            {!!cards.length && <button className="outline" onClick={() => choose('all')}>{t('lib.showAll')}</button>}</div>}
          {rows.map(c => <button className={row === c ? 'current' : ''} key={c.file}
            aria-pressed={row === c} onClick={() => select(c)}>
            <small className="row"><Icon name={c.card?.type ?? 'book'} />{title(c)}
              <span className="push warn">{c.issue ? t('lib.issue') : matches(c, 'bad') ? t('lib.kind.bad') : matches(c, 'wait') ? t('lib.kind.wait') : ''}</span>
            </small>
            <strong>{c.title}</strong><div className="desc">{note(c) || c.card?.date || c.file}</div>
          </button>)}
        </div>
      </section>
      <article id="detail" ref={article} aria-label={map ? t(mapTitle) : t('lib.detailAria')}>
        <button id="back" onClick={() => { setMap(false); setDetail(false); }}><Icon name="back"/>{t('lib.backCards')}</button>
        {map && filter === 'skill_group' ? <CapabilityMap key={libraryRevision}
          rows={rows} select={select} openSource={openSource} close={closeMap} /> :
        map && active ? <TagMap tag={tag} rows={rows} raw={raw} select={select}
          evidence={evidence => open({ kind: 'evidence', evidence })}
          close={closeMap} /> :
        !row ? <div className="empty">{t('lib.selectCard')}</div> : <div className="paper">
          <div className="row cardmeta"><span className="sub"><Icon name={card?.type ?? 'book'}/>{title(row)}</span>
            <span className="sub">{card?.date}</span>
            {card && !row.issue && <>
              <button className="push outline" disabled={busy} onClick={() => open({ kind: 'import' })}>{t('lib.import')}</button>
              <button className="outline" disabled={busy} onClick={() => open({ kind: 'edit' })}><Icon name="edit"/>{t('lib.edit')}</button>
            </>}
          </div>
          <h1>{row.title}</h1>
          {card && !row.issue && <button className="outline" onClick={() => open({ kind: 'desk' })}>{t('gi.interview')}</button>}
          {row.issue ? <div role="alert" className="error">{row.file} · {row.issue}</div> :
            !card && <p className="warn">{t('lib.plainNoteWarn')}</p>}
          {card?.type === 'publication' && <p>{card.authors.join(', ')} · {t(pubKey(card.status))} {card.venue}</p>}
          <p className="note">{note(row)}</p>
          <div className="tagline">{!row.issue && [...new Set(card?.tags?.map(tagItem => tagItem.trim()))].map(tagItem =>
            <button className="tag" key={tagItem} onClick={() => chooseTag(tagItem)}>{tagItem}</button>)}</div>
          {card && !row.issue && <div className="facts">
            <h3>{t('lib.factsHeading')} <small>{t('lib.factsCount', { n: card.claims?.length ?? 0 })}</small>
              <button className="push link" onClick={() => open({ kind: 'claim' })}><Icon name="add"/>{t('lib.addFact')}</button></h3>
            {!card.claims?.length && <p className="sub">{t('lib.noFacts')}</p>}
            {card.claims?.map(f => <div className="fact" key={f.id} data-claim={f.id} tabIndex={-1}>
              <div className="row"><Badge value={f.verification}/><span className="sub">{t(roleKey(f.subject))}</span>
                <button className="push outline" onClick={() => open({ kind: 'claim', fact: f })}>
                  {needsReview(f) ? t('lib.reviewRole') : t('lib.modify')}<Icon name="arrow" size={13}/></button></div>
              {f.valid_until && <small className={expired(f) ? 'warn' : 'sub'}>
                {expired(f) ? t('lib.expiredWarn') : t('lib.validUntil')} · {f.valid_until} UTC</small>}
              <p>{f.text}</p>
              {card.type === 'skill_group' && <CapabilityEvidence key={JSON.stringify([libraryRevision, row.revision, f.id])}
                card={card.id} fact={f} openSource={openSource} />}
              {data.uses === null ? <small className="warn">{t('lib.usesUnavailable')}</small> :
                data.uses?.some(u => u.card === card.id && u.claim === f.id) &&
                  <small className="sub">{t('lib.usedIn', { slugs: [...new Set(data.uses
                    .filter(u => u.card === card.id && u.claim === f.id).map(u => u.slug))].join(t('lib.listSep')) })}</small>}
              {f.subject === 'self' && needsReview(f) && <div className="warn">{t('lib.selfUnverified')}</div>}
              {f.evidence?.map((ref, i) => <button className="link" key={i} onClick={() => open({ kind: 'evidence', evidence: ref })}>
                <Icon name="publication"/>{ref.source}{ref.page ? t('lib.pageRef', { page: ref.page }) : ''}</button>)}
            </div>)}
            {!!card.raw_refs?.length && <div className="facts"><h3>{t('lib.rawMaterials')}</h3>{card.raw_refs.map((source, i) =>
              <button className="link" key={i} onClick={() => open({ kind: 'evidence', evidence: { source } })}>
                <Icon name="publication"/>{source}</button>)}</div>}
          </div>}
        </div>}
      </article>
    </main>
    {(overlay?.kind === 'research' || overlay?.kind === 'desk') &&
      <InterviewDesk row={overlay.kind === 'desk' ? row : undefined} close={() => { setOverlay(undefined); void load(); }} />}
    {notice && <div id="toast" role="status">{notice}</div>}
    {overlay?.kind === 'create' && <CardEditor {...editor} />}
    {overlay?.kind === 'edit' && <CardEditor {...editor} row={row} />}
    {overlay?.kind === 'claim' && <ClaimEditor {...editor} row={row} fact={overlay.fact} />}
    {overlay?.kind === 'evidence' && <EvidenceDialog {...editor} evidence={overlay.evidence} />}
    {overlay?.kind === 'import' && <ImportDialog {...editor} created={overlay.created} cards={editable} raw={raw}
      initial={editable.includes(row) ? row : overlay.created ? undefined : editable[0]} />}
  </>;
}
