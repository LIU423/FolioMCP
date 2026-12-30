import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { RoleRegion } from '../../../src/roles.js';
import type { PreviewRegion } from '../../../src/typst.js';
import { useT } from '../i18n.js';
import type { Key } from '../i18n.js';

type Props = {
  pages?: string[];
  revision: number;
  roleRegions?: RoleRegion[];
  regions?: PreviewRegion[];
  headings?: (PreviewRegion & { title: string })[];
  section?: string;
  editSection: (id: string) => void;
  selected?: string;
  select: (id: string) => void;
  selectedRoleId?: string;
  selectRole: (region: RoleRegion) => void;
  pane: string;
  disabled: boolean;
};

export function SvgPreview({
  pages, revision, roleRegions, regions, headings, section, editSection,
  selected, select, selectedRoleId, selectRole, pane, disabled,
}: Props) {
  const { t } = useT();
  const [zoom, setZoom] = useState<number | null>(null);
  const [images, setImages] = useState<{ urls: string[]; revision: number }>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(1);
  const [hovered, setHovered] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const roleRefs = useRef(new Map<string, HTMLButtonElement>());
  const sheets = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if ((!selected && !section && !selectedRoleId) || images?.revision !== revision) return;
    const target = sheets.current?.querySelector<HTMLElement>(
      selectedRoleId ? '.role-hit[data-primary="true"][aria-pressed="true"]'
        : selected ? '.role-hit[data-primary="true"][aria-pressed="true"], .region[aria-pressed="true"]'
        : '.heading-hit[aria-pressed="true"]',
    );
    if (!target || !target.clientHeight) return;
    setPage(Number(target.dataset.page));
    target.scrollIntoView({ block: 'nearest' });
  }, [selected, section, selectedRoleId, pane, images, revision]);

  const previous = useRef<string[]>([]);
  useEffect(() => {
    if (!pages) return;
    setFailed(pages.length === 0);
    if (pages.length === 0) return;
    // Keep SVG in an image context. Embedded hosts may allow data images but block blob URLs.
    const embedded = window.parent !== window;
    const urls = pages.map((source) => embedded
      ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`
      : URL.createObjectURL(new Blob([source], { type: 'image/svg+xml' })));
    let cancelled = false;
    void Promise.all(urls.map((url) => {
      const img = new Image();
      img.src = url;
      return img.decode();
    })).then(() => {
      if (cancelled) return;
      for (const url of previous.current) URL.revokeObjectURL(url);
      previous.current = urls;
      setImages({ urls, revision });
      setPage((value) => Math.min(value, Math.max(1, urls.length)));
    }, () => {
      for (const url of urls) URL.revokeObjectURL(url);
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
      if (previous.current !== urls) for (const url of urls) URL.revokeObjectURL(url);
    };
  }, [pages, revision, attempt]);
  useEffect(() => () => { for (const url of previous.current) URL.revokeObjectURL(url); }, []);

  const synced = images?.revision === revision;
  const activeRoles = synced && roleRegions && roleRegions.length > 0 ? roleRegions : undefined;
  const primaryIndex = new Map<string, number>();
  const orderedIds: string[] = [];
  if (activeRoles) {
    for (let i = 0; i < activeRoles.length; i++) {
      const id = activeRoles[i].id;
      if (!primaryIndex.has(id)) {
        primaryIndex.set(id, i);
        orderedIds.push(id);
      }
    }
  }
  const tabId = (focused && primaryIndex.has(focused)) ? focused
    : (selectedRoleId && primaryIndex.has(selectedRoleId)) ? selectedRoleId
    : orderedIds[0];

  function navigateRoles(event: KeyboardEvent, id: string) {
    const pos = orderedIds.indexOf(id);
    if (pos < 0 || orderedIds.length < 2) return;
    let nextPos: number | undefined;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') nextPos = (pos + 1) % orderedIds.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') nextPos = (pos - 1 + orderedIds.length) % orderedIds.length;
    else if (event.key === 'Home') nextPos = 0;
    else if (event.key === 'End') nextPos = orderedIds.length - 1;
    if (nextPos === undefined) return;
    event.preventDefault();
    const target = roleRefs.current.get(orderedIds[nextPos]);
    if (target) {
      target.focus();
      target.scrollIntoView({ block: 'nearest' });
    }
  }

  function go(next: number) {
    setPage(next);
    refs.current[next - 1]?.scrollIntoView({ block: 'start' });
  }

  return <main className="canvas" tabIndex={-1} aria-label={t('preview.label')}>
    <div className="preview-bar">
      <div className="page-nav">
        <button aria-label={t('preview.prev')} disabled={!images || page <= 1} onClick={() => go(page - 1)}>‹</button>
        <span>{images ? `${page} / ${images.urls.length}` : t('preview.idle')}</span>
        <button aria-label={t('preview.next')} disabled={!images || page >= images.urls.length} onClick={() => go(page + 1)}>›</button>
      </div>
      <div className="zoom">
        <button aria-label={t('preview.zoomOut')} onClick={() => setZoom(Math.max(50, (zoom ?? 100) - 10))}>−</button>
        <button onClick={() => setZoom(null)} aria-label={t('preview.fitAria')}>{zoom === null ? t('preview.fit') : `${zoom}%`}</button>
        <button aria-label={t('preview.zoomIn')} onClick={() => setZoom(Math.min(200, (zoom ?? 100) + 10))}>+</button>
      </div>
    </div>
    {failed && <div className="message error" role="alert">
      <span>{t('preview.loadFailed')}</span>
      {Boolean(pages?.length) && <button onClick={() => setAttempt(value => value + 1)}>{t('preview.retry')}</button>}
    </div>}
    {activeRoles && <p id="preview-keys-hint" className="sr-only">{t('preview.keys')}</p>}
    <div className="sheets" ref={sheets} data-preview-revision={images?.revision}
      aria-describedby={activeRoles ? 'preview-keys-hint' : undefined}
      onPointerLeave={() => setHovered(undefined)}>
      {images?.urls.map((url, index) => <div key={index} ref={(element) => { refs.current[index] = element; }}
        className="paper-frame" style={zoom === null ? undefined : { width: `${zoom * 7.1}px`, maxWidth: 'none' }}>
        <img className="sheet" src={url} alt={t('preview.page', { n: index + 1 })} />
        {activeRoles && activeRoles.map((region, i) => {
          if (region.page !== index + 1) return null;
          const primary = primaryIndex.get(region.id) === i;
          const isSelected = selectedRoleId === region.id ||
            (region.role === 'bullet' && selected !== undefined && region.node === selected);
          const isActive = hovered === region.id || focused === region.id;
          const style = {
            top: `${region.top}%`, left: `${region.inset}%`,
            right: `${region.rightInset ?? region.inset}%`, height: `${region.height}%`,
          };
          if (primary) {
            return <button key={`p:${region.id}`} type="button" className="role-hit"
              ref={element => {
                if (element) roleRefs.current.set(region.id, element);
                else roleRefs.current.delete(region.id);
              }}
              data-primary="true" data-role-id={region.id} data-role={region.role} data-page={region.page}
              data-selected={isSelected || undefined} data-hover={isActive || undefined}
              tabIndex={disabled ? -1 : tabId === region.id ? 0 : -1}
              aria-pressed={isSelected} disabled={disabled} style={style}
              aria-label={t('preview.hit', { role: t(`role.${region.role}` as Key), text: region.label })}
              onPointerEnter={() => setHovered(region.id)}
              onPointerLeave={() => setHovered(current => current === region.id ? undefined : current)}
              onFocus={() => { setFocused(region.id); setPage(region.page); }}
              onBlur={() => setFocused(current => current === region.id ? undefined : current)}
              onKeyDown={event => navigateRoles(event, region.id)}
              onClick={() => selectRole(region)} />;
          }
          return <button key={`c:${i}:${region.id}`} type="button" className="role-hit role-hit-part"
            tabIndex={-1} aria-hidden="true"
            data-role-id={region.id} data-role={region.role} data-page={region.page}
            data-selected={isSelected || undefined} data-hover={isActive || undefined}
            disabled={disabled} style={style}
            onPointerEnter={() => setHovered(region.id)}
            onPointerLeave={() => setHovered(current => current === region.id ? undefined : current)}
            onClick={() => selectRole(region)} />;
        })}
        {synced && !activeRoles && headings?.filter(h => h.page === index + 1).map(h =>
          <button key={h.id} className="heading-hit" data-page={h.page}
            aria-label={t('preview.editSection', { title: h.title })}
            aria-pressed={!selected && section === h.id} disabled={disabled}
            style={{ top: `${h.top}%`, left: `${h.inset}%`, right: `${h.inset}%`, height: `${h.height}%` }}
            onClick={() => editSection(h.id)} />)}
        {synced && !activeRoles && regions?.filter(region => region.page === index + 1).map(region =>
          <button key={region.id} className="region" data-page={region.page}
            aria-label={t('preview.selectBullet', { id: region.id })}
            aria-pressed={selected === region.id} disabled={disabled}
            style={{ top: `${region.top}%`, left: `${region.inset}%`, right: `${region.rightInset ?? region.inset}%`, height: `${region.height}%` }}
            onClick={() => select(region.id)} />)}
      </div>)}
    </div>
  </main>;
}
