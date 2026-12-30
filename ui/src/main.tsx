import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { builtInTemplates, documentHasCjk, textRoles } from '../../src/design.js';
import type { Role } from '../../src/design.js';
import type { RoleRegion } from '../../src/roles.js';
import type { Bundle, Edit, LayoutPatch } from '../../src/studio.js';
import { connectTransport } from './transport.js';
import type { Transport } from './transport.js';
import { I18n, fromError, initialLocale, render, translator, useT } from './i18n.js';
import type { Locale, Message } from './i18n.js';
import { Toolbar } from './components/Toolbar.js';
import { SectionControls } from './components/SectionControls.js';
import { StyleControls } from './components/StyleControls.js';
import type { RoleTarget } from './components/RoleStyleControls.js';
import { DensityControls } from './components/DensityControls.js';
import { OutlineTree } from './components/OutlineTree.js';
import type { Selection } from './components/OutlineTree.js';
import { SelectionBridge } from './components/SelectionBridge.js';
import { SvgPreview } from './components/SvgPreview.js';
import { Library } from './library/Library.js';
import studioCss from './studio.css?inline';
import libraryCss from './library/library.css?inline';

const editor = crypto.randomUUID();
const initialSlug = new URLSearchParams(location.search).get('slug') ?? undefined;

type TypographyPatch = NonNullable<LayoutPatch['typography']>;
type RolePatchValue = NonNullable<TypographyPatch[Role]>;
const clearedRole: RolePatchValue = { weight: null, zh_hans: null, zh_hant: null, ja: null, en: null, latin: null, cjk: null, size_pt: null, latin_size_pt: null, cjk_size_pt: null };

// Deep-merge debounced patches so concurrent role edits keep sibling fields and
// roles, while theme changes still replace theme without touching typography.
function mergeLayoutPatch(base: LayoutPatch, delta: LayoutPatch): LayoutPatch {
  const next: LayoutPatch = { ...base, ...delta };
  if (base.typography || delta.typography) {
    const merged: TypographyPatch = { ...base.typography };
    if (delta.typography) {
      for (const role of textRoles) {
        const incoming = delta.typography[role];
        if (incoming === undefined) continue;
        if (incoming === null) {
          merged[role] = null;
        } else {
          const prior = merged[role];
          merged[role] = prior === null ? { ...clearedRole, ...incoming } : { ...prior, ...incoming };
        }
      }
    }
    next.typography = merged;
  }
  if (base.section_columns || delta.section_columns) {
    next.section_columns = { ...base.section_columns, ...delta.section_columns };
  }
  if (base.sidebar_style !== undefined || delta.sidebar_style !== undefined) {
    next.sidebar_style = delta.sidebar_style === null ? null
      : base.sidebar_style === null ? delta.sidebar_style
      : { ...base.sidebar_style, ...delta.sidebar_style };
  }
  if (base.visibility || delta.visibility) {
    next.visibility = { ...base.visibility, ...delta.visibility };
  }
  if (base.order || delta.order) {
    next.order = {
      ...base.order,
      ...delta.order,
      ...(base.order?.items || delta.order?.items
        ? { items: { ...base.order?.items, ...delta.order?.items } }
        : {}),
    };
  }
  return next;
}

function Studio({ switchView, locale, setLocale }: {
  switchView: React.MouseEventHandler<HTMLAnchorElement>;
  locale: Locale;
  setLocale: (locale: Locale) => void;
}) {
  const { t } = useT();
  const [pane, setPane] = useState<'preview' | 'edit'>('preview');
  const [bundle, setBundle] = useState<Bundle>();
  const [notice, setNotice] = useState<Message>();
  const [error, setError] = useState<Message>();
  const [selected, setSelected] = useState<Selection>();
  const [roleTarget, setRoleTarget] = useState<RoleTarget>();
  const [draft, setDraft] = useState<Edit['text']>();
  const discardDraft = () => {
    if (draft && !window.confirm(t('edit.discard'))) return false;
    setDraft(undefined);
    return true;
  };
  useEffect(() => {
    if (!draft) return;
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = true; }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [draft]);
  const [activeSection, setActiveSection] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [transport, setTransport] = useState<Transport>();
  const requested = useRef(initialSlug);
  const revision = useRef<number | undefined>(undefined);
  const epoch = useRef(0);
  const loadSeq = useRef(0);
  const queued = useRef(Promise.resolve());
  const stamp = useRef<string | undefined>(undefined);
  const pending = useRef(0);
  const dragging = useRef(false);
  const pendingPatch = useRef<LayoutPatch>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  async function load(using: Transport, slug = requested.current, afterSave = false) {
    const currentEpoch = epoch.current;
    const currentLoad = ++loadSeq.current;
    try {
      const result = await using.bundle(slug, revision.current);
      if (currentEpoch !== epoch.current) return;
      if (!afterSave && (pending.current || dragging.current || timer.current)) return;
      if (slug !== undefined && slug !== requested.current) return;
      if (requested.current !== undefined && result.slug && result.slug !== requested.current) return;
      if (result.revision && result.revision <= (revision.current ?? -1)) return;
      requested.current = result.slug ?? undefined;
      revision.current = result.revision;
      stamp.current = result.stamp;
      setBundle(result);
      setError(result.error ? fromError(result.error) : undefined);
    } catch (problem) {
      if (currentEpoch !== epoch.current ||
        (!afterSave && (pending.current || dragging.current || timer.current || currentLoad !== loadSeq.current))) return;
      setError(fromError(problem));
    }
  }

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let disposed = false;
    void connectTransport().then((using) => {
      if (disposed) return;
      setTransport(using);
      cleanup = using.subscribe((slug) => {
        if (!slug || !requested.current || slug === requested.current) void load(using);
      });
      void load(using);
    }, (problem: unknown) => setError(fromError(problem)));
    return () => { disposed = true; cleanup?.(); clearTimeout(timer.current); };
  }, []);

  function flushPending() {
    clearTimeout(timer.current);
    timer.current = undefined;
    dragging.current = false;
    if (Object.keys(pendingPatch.current).length) {
      const patch = pendingPatch.current;
      pendingPatch.current = {};
      save(patch);
    }
  }

  function save(patch: LayoutPatch, move?: Edit['move'], text?: Edit['text']) {
    const slug = requested.current;
    if (!slug || !transport) return;
    if (!move && Object.keys(pendingPatch.current).length) flushPending();
    setSaving(true);
    setNotice(undefined);
    pending.current++;
    const currentEpoch = epoch.current;
    queued.current = queued.current.then(async () => {
      try {
        if (currentEpoch !== epoch.current || requested.current !== slug || !stamp.current) {
          throw new Error('Refresh the current variant first.');
        }
        await transport.patch(slug, patch, { owner: editor, base: stamp.current, move, text });
        if (text) setDraft(previous => previous === text ? undefined : previous);
        await load(transport, slug, true);
      } catch (problem) {
        if (currentEpoch !== epoch.current) return;
        // Discard the optimistic edits rather than replaying them onto another writer's layout.
        stamp.current = undefined;
        revision.current = undefined;
        clearTimeout(timer.current);
        timer.current = undefined;
        dragging.current = false;
        pendingPatch.current = {};
        if (pending.current === 1) await load(transport, slug, true);
        setError(fromError(problem));
      } finally {
        pending.current--;
        if (!pending.current && !timer.current && !dragging.current) setSaving(false);
      }
    });
  }

  const journal = bundle?.history?.owner === editor ? bundle.history : undefined;
  function moveLayout(move: 'undo' | 'redo') {
    if (!saving && !exporting && !draft && journal?.[move]) save({}, move);
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey) ||
          event.key.toLowerCase() !== 'z' || !document.querySelector('[data-active-view] .studio')) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('textarea,input:not([type=range]),[contenteditable=true]')) return;
      const move = event.shiftKey ? 'redo' : 'undo';
      if (journal?.[move]) {
        event.preventDefault();
        moveLayout(move);
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  });

  function scheduleLayout(patch: LayoutPatch, delay = 100) {
    pendingPatch.current = mergeLayoutPatch(pendingPatch.current, patch);
    setSaving(true);
    clearTimeout(timer.current);
    timer.current = dragging.current ? undefined : setTimeout(flushPending, delay);
  }

  function select(slug: string) {
    if (!transport || !slug || saving || exporting || pending.current || !discardDraft()) return;
    epoch.current++;
    clearTimeout(timer.current);
    timer.current = undefined;
    dragging.current = false;
    pendingPatch.current = {};
    setSelected(undefined);
    setRoleTarget(undefined);
    setActiveSection(undefined);
    setNotice(undefined);
    setError(undefined);
    setSaving(false);
    setBundle((current) => current ? { variants: current.variants, slug, revision: 0 } : current);
    requested.current = slug;
    stamp.current = undefined;
    revision.current = undefined;
    void load(transport, slug);
  }

  async function archive() {
    const slug = requested.current;
    if (!transport || !slug || draft || pending.current || saving || timer.current || bundle?.error || error) return;
    setExporting(true);
    setNotice(undefined);
    try {
      flushPending();
      await queued.current;
      const outcome = await transport.exportPdf(slug);
      setNotice({ key: 'msg.saved', vars: { path: outcome.pdf } });
    } catch (problem) {
      setError(fromError(problem));
    } finally {
      setExporting(false);
    }
  }

  const preview = bundle?.preview;
  const builtIn = preview && builtInTemplates.includes(preview.layout.template as typeof builtInTemplates[number]);
  const hasCjk = preview ? documentHasCjk(preview.content, preview.roleRegions?.map(region => region.label)) : false;
  function editSection(id: string, focus = true) {
    setSelected(undefined);
    setActiveSection(id);
    if (focus) {
      setPane('edit');
      requestAnimationFrame(() => {
        const control = document.querySelector<HTMLElement>('.columns select');
        control?.scrollIntoView({ block: 'nearest' });
        control?.focus({ preventScroll: true });
      });
    }
  }
  function focusStyleControls(narrow: boolean) {
    requestAnimationFrame(() => {
      const panel = document.getElementById('role-style');
      const heading = document.getElementById('role-style-title');
      panel?.scrollIntoView({ block: narrow ? 'start' : 'nearest' });
      heading?.focus({ preventScroll: true });
    });
  }
  function pickRoleRegion(region: RoleRegion) {
    if (region.id !== roleTarget?.id && !discardDraft()) return;
    setRoleTarget({ id: region.id, role: region.role });
    if (region.role === 'section' && region.node) {
      setSelected(undefined);
      setActiveSection(region.node);
    } else if (region.role === 'bullet' && region.node) {
      const [sec, item, bul] = region.node.split('/');
      const text = preview?.content.sections.find(s => s.id === sec)?.items.find(i => i.id === item)
        ?.bullets.find(b => b.id === bul)?.text;
      setSelected(text ? { id: region.node, text } : undefined);
      setActiveSection(sec);
    } else {
      setSelected(undefined);
      if (region.node) setActiveSection(region.node.split('/')[0]);
    }
    const narrow = matchMedia('(max-width: 800px)').matches;
    if (narrow) setPane('edit');
    focusStyleControls(narrow);
  }
  function chooseRole(role: Role) {
    if (role !== roleTarget?.role && !discardDraft()) return;
    setRoleTarget(current => current?.role === role ? current : { role });
  }
  function backToPreview() {
    setPane('preview');
    requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(
        '.role-hit[data-primary="true"][aria-pressed="true"], .region[aria-pressed="true"], .canvas',
      );
      target?.focus();
    });
  }
  function selectBullet(next: Selection) {
    if (next.id !== selected?.id && !discardDraft()) return;
    setSelected(next);
    setRoleTarget({ id: `bullet:${next.id}`, role: 'bullet' });
  }

  const [sectionId, itemId, bulletId] = selected?.id.split('/') ?? [];
  const selectedItem = preview?.content.sections.find(({ id }) => id === sectionId)
    ?.items.find(({ id }) => id === itemId);
  const selectedLine = selectedItem?.bullets.find(({ id }) => id === bulletId);
  const selectedText = selectedLine?.text;

  return <div className="studio">
      <Toolbar switchView={switchView} slug={bundle?.slug} variants={bundle?.variants ?? []} mode={preview?.content.mode}
        telemetry={preview?.telemetry} select={select} exportPdf={() => void archive()} busy={exporting}
        invalid={Boolean(error || bundle?.error || draft) || saving} saving={saving} setLocale={setLocale} />
      {bundle?.error && <div className="message error" role="alert">
        {t(bundle.preview ? 'msg.lastGood' : 'msg.unavailable')}{' '}{render(t, fromError(bundle.error))}
      </div>}
      {!bundle?.error && (error || notice) && <div className={error ? 'message error' : 'message'} role={error ? 'alert' : 'status'}>
        <span>{render(t, error ?? notice)}</span>
        <button aria-label={t('msg.dismiss')} onClick={() => { setError(undefined); setNotice(undefined); }}>×</button>
      </div>}
      <nav className="view-nav" aria-label={t('pane.nav')}>
        <button aria-pressed={pane === 'preview'} onClick={() => setPane('preview')}>{t('pane.preview')}</button>
        <button aria-pressed={pane === 'edit'} onClick={() => setPane('edit')}>{t('pane.edit')}</button>
      </nav>
      <div className="workspace" data-pane={pane}>
        <div className="sidebar">
          <aside className="inspector" aria-label={t('aside.layout')}>
            {preview ? <>
              <div role="group" aria-label={t('history.label')} className="history">
                <button disabled={!!draft || !journal?.undo || saving || exporting} title={t('history.undoTitle')} onClick={() => moveLayout('undo')}>{t('history.undo')}</button>
                <button disabled={!!draft || !journal?.redo || saving || exporting} title={t('history.redoTitle')} onClick={() => moveLayout('redo')}>{t('history.redo')}</button>
                <span aria-live="polite">{saving ? t('history.updating') : bundle?.error ? t('history.review') : ''}</span>
              </div>
              <fieldset className="editable" disabled={Boolean(bundle?.error) || exporting}
                onPointerDownCapture={event => {
                  if (!(event.target instanceof HTMLInputElement) || event.target.type !== 'range') return;
                  // One pointer drag is one undo step, even when it pauses mid-track.
                  dragging.current = true;
                  const finish = () => {
                    window.removeEventListener('pointerup', finish);
                    window.removeEventListener('pointercancel', finish);
                    window.removeEventListener('blur', finish);
                    flushPending();
                    if (!pending.current) setSaving(false);
                  };
                  window.addEventListener('pointerup', finish);
                  window.addEventListener('pointercancel', finish);
                  window.addEventListener('blur', finish);
                }}>
              <StyleControls key={`style-${bundle?.slug}`} layout={preview.layout} lang={preview.content.lang}
                hasCjk={hasCjk}
                editor={{ draft, setDraft, save: value => save({}, undefined, value), stamp: bundle?.draftStamp }}
                availableFonts={preview.availableFonts} academic={preview.content.mode === 'academic_cv'}
                styles={preview.roleStyles} regions={preview.roleRegions} target={roleTarget} busy={saving}
                chooseRole={chooseRole} patch={scheduleLayout} backToPreview={backToPreview} />
              {builtIn && <SectionControls content={preview.content} layout={preview.layout}
                section={sectionId ?? activeSection} pairs={preview.pairs ?? []}
                diagnostics={preview.columnDiagnostics} busy={saving}
                change={id => editSection(id, false)} patch={save} />}
              {selected && selectedText && bundle?.slug && <SelectionBridge slug={bundle.slug} selected={{ ...selected, text: selectedText }}
                source={{ card: selectedItem?.card_id, refs: selectedLine?.fact_refs ?? [], stamp: bundle.draftStamp }}
                context={transport?.context} report={setNotice} />}
              <DensityControls key={bundle?.slug} layout={preview.layout} busy={saving} patch={scheduleLayout} />
              </fieldset>
            </> : <p className="empty">{bundle?.slug === null ? t('empty.create') : t('empty.loading')}</p>}
          </aside>
          {preview && <aside className="navigator" aria-label={t('aside.outline')}>
            <fieldset className="editable" disabled={Boolean(bundle?.error) || exporting}>
              <OutlineTree key={bundle?.slug} content={preview.content} layout={preview.layout}
                selected={selected} select={selectBullet} patch={save}
                diagnostics={preview.columnDiagnostics}
                section={sectionId ?? activeSection} editSection={builtIn ? editSection : undefined} />
            </fieldset>
          </aside>}
        </div>
        <SvgPreview key={bundle?.slug} pages={preview?.pages} revision={bundle?.revision ?? 0}
          roleRegions={preview?.roleRegions} selectedRoleId={roleTarget?.id} selectRole={pickRoleRegion}
          section={activeSection} editSection={editSection}
          headings={builtIn ? preview.headings?.map(h => ({ ...h,
            title: preview.content.sections.find(s => s.id === h.id)?.title ?? h.id })) : undefined}
          regions={preview?.regions} selected={selected?.id} pane={pane} disabled={Boolean(bundle?.error) || exporting}
          select={id => {
            const [section, item, bullet] = id.split('/');
            const text = preview?.content.sections.find(s => s.id === section)?.items.find(i => i.id === item)
              ?.bullets.find(b => b.id === bullet)?.text;
            if (!text) return;
            selectBullet({ id, text });
            if (matchMedia('(max-width: 800px)').matches) {
              setPane('edit');
              requestAnimationFrame(() => document.querySelector<HTMLElement>('.selection button')?.focus());
            } else {
              requestAnimationFrame(() => document.querySelector('.selection')?.scrollIntoView({ block: 'nearest' }));
            }
          }} />
      </div>
    </div>;
}

const topLevel = window.parent === window;
const initialLibrary = topLevel && new URLSearchParams(location.search).get('view') === 'library';

function Workspace() {
  // Keep each view mounted only after first use: no Studio work on a Library-only visit,
  // and no Library requests in an MCP App. Never write filters, drafts or tokens to storage.
  const [library, setLibrary] = useState(initialLibrary);
  const [both, setBoth] = useState(false);
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const t = useMemo(() => translator(locale), [locale]);
  const i18n = useMemo(() => ({ locale, t }), [locale, t]);
  const toggle = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (!topLevel || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    history.replaceState(null, '', event.currentTarget.href);
    setBoth(true);
    setLibrary(!library);
  };
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.title = library ? 'Folio Library' : 'Folio Studio';
  }, [library, locale]);
  useLayoutEffect(() => {
    if (both) document.querySelector<HTMLElement>('[data-active-view] header')?.focus();
  }, [library, both]);
  return <I18n.Provider value={i18n}>
    <style>{library ? libraryCss : studioCss}</style>
    {(both || !library) && <div style={{ display: library ? 'none' : 'contents' }} data-active-view={!library || undefined}>
      <Studio switchView={toggle} locale={locale} setLocale={setLocale} />
    </div>}
    {(both || library) && <div style={{ display: library ? 'contents' : 'none' }} data-active-view={library || undefined}>
      <Library switchView={toggle} locale={locale} setLocale={setLocale} />
    </div>}
  </I18n.Provider>;
}

createRoot(document.getElementById('root')!).render(<Workspace />);
