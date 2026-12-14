import { useEffect, useState } from 'react';
import type { VariantContent, VariantLayout } from '../../../src/schema.js';
import type { LayoutPatch } from '../../../src/studio.js';
import type { ColumnDiagnostic } from '../../../src/roles.js';
import { useT } from '../i18n.js';
import { describeColumns } from './columnText.js';

export type Selection = { id: string; text: string };
type Props = {
  content: VariantContent;
  layout: VariantLayout;
  selected?: Selection;
  section?: string;
  editSection?: (id: string) => void;
  select: (selection: Selection) => void;
  patch: (patch: LayoutPatch) => void;
  diagnostics?: ColumnDiagnostic[];
};

function ordered<T extends { id: string }>(nodes: T[], order?: string[]) {
  const indexes = new Map(order?.map((id, index) => [id, index]));
  return [...nodes].sort((a, b) => (indexes.get(a.id) ?? Infinity) - (indexes.get(b.id) ?? Infinity));
}

export function OutlineTree({ content, layout, selected, select, patch, section: active, editSection, diagnostics }: Props) {
  const { t } = useT();
  const [drag, setDrag] = useState<{ id: string; parent?: string }>();
  const [target, setTarget] = useState<string>();
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [visibilityDraft, setVisibilityDraft] = useState<Record<string, boolean>>({});
  useEffect(() => setVisibilityDraft((current) => Object.fromEntries(
    Object.entries(current).filter(([id, value]) => value !== (layout.visibility?.[id] !== false)),
  )), [layout.visibility]);
  useEffect(() => {
    if (!selected) return;
    const section = selected.id.split('/')[0];
    setCollapsed(previous => {
      if (!previous.has(section)) return previous;
      const next = new Set(previous);
      next.delete(section);
      return next;
    });
    if (!matchMedia('(min-width: 1120px)').matches) return;
    const frame = requestAnimationFrame(() => document.querySelector('.bullet-node [aria-pressed=true]')
      ?.scrollIntoView({ block: 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [selected]);
  function visibility(id: string, label: string) {
    return <input type="checkbox" aria-label={t('outline.show', { label })}
      checked={visibilityDraft[id] ?? (layout.visibility?.[id] !== false)}
      onChange={(event) => {
        const checked = event.target.checked;
        setVisibilityDraft((current) => ({ ...current, [id]: checked }));
        patch({ visibility: { [id]: checked } });
      }} />;
  }
  function reorder(ids: string[], from: string, to: string, parent?: string) {
    const next = ids.filter((id) => id !== from);
    next.splice(ids.indexOf(to), 0, from);
    patch({ order: parent ? { items: { [parent]: next } } : { sections: next } });
  }
  function handle(id: string, label: string, ids: string[], parent?: string) {
    return <button type="button" className="grip" draggable
      aria-label={t('outline.reorder', { label })} title={t('outline.reorderTitle')}
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', id);
        event.dataTransfer.effectAllowed = 'move';
        setDrag({ id, parent });
      }}
      onDragEnd={() => { setDrag(undefined); setTarget(undefined); }}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        event.preventDefault();
        const next = ids[ids.indexOf(id) + (event.key === 'ArrowUp' ? -1 : 1)];
        if (next) reorder(ids, id, next, parent);
      }}>⠿</button>;
  }
  function drop(id: string, ids: string[], parent?: string) {
    return {
      onDragOver(event: React.DragEvent) {
        if (!drag || drag.parent !== parent || drag.id === id) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setTarget(parent ? `${parent}/${id}` : id);
      },
      onDrop(event: React.DragEvent) {
        if (!drag || drag.parent !== parent || drag.id === id) return;
        event.preventDefault();
        reorder(ids, drag.id, id, parent);
        setDrag(undefined);
        setTarget(undefined);
      },
    };
  }
  const sections = ordered(content.sections, layout.order?.sections);
  const sectionIds = sections.map(({ id }) => id);
  return <section className="outline" aria-labelledby="outline-title">
    <h2 id="outline-title">{t('outline.title')}</h2>
    <ul>{sections.map((section) => {
      const order = layout.order?.items;
      const items = ordered(section.items, order && Object.hasOwn(order, section.id) ? order[section.id] : undefined);
      const itemIds = items.map(({ id }) => id);
      const open = !collapsed.has(section.id);
      const diag = diagnostics?.find(d => d.section === section.id);
      const columns = diag ? describeColumns(t, diag) : undefined;
      const choice = layout.single_column
        ? (columns && columns.req !== columns.eff ? `${t('col.atsShort')} · ${columns.short}` : `${t('col.atsShort')} · ${t('col.single')}`)
        : columns ? columns.short : layout.section_columns?.[section.id] === 2 ? t('col.paired') : t('col.single');
      const detail = columns ? [columns.line, columns.pairs, ...columns.reasons].join(' · ')
        : layout.single_column ? t('col.ats') : choice;
      return <li key={section.id}>
        <div className="node section-node" data-node={section.id} data-drop={target === section.id} {...drop(section.id, sectionIds)}>
          {handle(section.id, section.title, sectionIds)}
          {visibility(section.id, section.title)}
          <button className="expand" aria-expanded={open} onClick={() => setCollapsed((previous) => {
            const next = new Set(previous);
            if (next.has(section.id)) next.delete(section.id);
            else next.add(section.id);
            return next;
          })}><span>{section.title}</span><span aria-hidden="true">{open ? '−' : '+'}</span></button>
          {editSection && <button type="button" className="section-choice" title={detail}
            aria-label={`${t('outline.layoutFor', { title: section.title })}: ${detail}`}
            data-mismatch={columns ? columns.req !== columns.eff : undefined}
            aria-pressed={active === section.id} onClick={() => editSection(section.id)}>
            {choice}
          </button>}
        </div>
        {open && <ul>{items.map((item) => {
          const id = `${section.id}/${item.id}`;
          return <li key={item.id}>
            <div className="node item-node" data-node={id} data-drop={target === id} {...drop(item.id, itemIds, section.id)}>
              {handle(item.id, item.title, itemIds, section.id)}
              {visibility(id, item.title)}
              <span title={item.subtitle ? `${item.title} · ${item.subtitle}` : item.title}>
                {item.title}{item.subtitle && <small> · {item.subtitle}</small>}
              </span>
            </div>
            <ul>{item.bullets.map((bullet) => {
              const bulletId = `${id}/${bullet.id}`;
              return <li key={bullet.id} className="node bullet-node" data-node={bulletId}>
                {visibility(bulletId, bullet.text)}
                <button title={bullet.text} aria-pressed={selected?.id === bulletId}
                  onClick={() => select({ id: bulletId, text: bullet.text })}>{bullet.text}</button>
              </li>;
            })}</ul>
          </li>;
        })}</ul>}
      </li>;
    })}</ul>
  </section>;
}
