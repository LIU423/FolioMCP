import { useEffect, useState } from 'react';
import type { VariantContent, VariantLayout } from '../../../src/schema.js';
import type { ColumnDiagnostic } from '../../../src/roles.js';
import type { LayoutPatch } from '../../../src/studio.js';
import { useT } from '../i18n.js';
import { describeColumns } from './columnText.js';

type Props = {
  content: VariantContent; layout: VariantLayout; section?: string; pairs: string[];
  diagnostics?: ColumnDiagnostic[];
  change: (id: string) => void; patch: (delta: LayoutPatch) => void; busy: boolean;
};

export function SectionControls({ content, layout, section, pairs, diagnostics, change, patch, busy }: Props) {
  const { t } = useT();
  const [override, setOverride] = useState<boolean>();
  useEffect(() => { if (!busy) setOverride(undefined); }, [busy, layout]);
  const target = content.sections.find(s => s.id === section) ?? content.sections[0];
  if (!target) return null;
  const locked = override ?? !!layout.single_column;
  const sidebarMode = layout.template === 'industry-minimal' && layout.section_heading === 'sidebar' && !locked;
  const defaultSide = (kind?: string) => kind === 'skills' || kind === 'languages' || kind === 'education';
  const sideList = layout.sidebar_sections ?? content.sections.filter(s => defaultSide(s.kind)).map(s => s.id);
  const inSidebar = sideList.includes(target.id);
  const paired = !locked && layout.section_columns?.[target.id] === 2;
  const compact = layout.section_pairing?.[target.id] !== 'expanded';
  const diag = diagnostics?.find(d => d.section === target.id);
  const result = diag && describeColumns(t, diag);
  const count = pairs.filter(id => id === target.id).length;
  const n = target.items.filter(item => layout.visibility?.[`${target.id}/${item.id}`] !== false).length;
  const hidden = layout.visibility?.[target.id] === false;
  const summary = hidden ? t('col.hidden')
    : locked ? (result ? `${result.line} · ${result.pairs} · ${t('col.locked')}` : t('col.locked'))
    : result ? `${result.line} · ${result.pairs}`
    : !paired ? t('col.full')
    : count === 0 ? t('col.noFit')
    : `${count === 1 ? t('col.pairsOne') : t('col.pairs', { n: count })}. ${n - 2 * count ? t('col.rest') : t('col.headingFull')}`;
  return <section className="columns appearance" aria-label={t('col.label')}>
    <h2>{t('col.body')}</h2>
    <label>{t('col.section')}
      <select aria-label={t('col.section')} value={target.id} onChange={e => change(e.currentTarget.value)}>
        {content.sections.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
      </select>
    </label>
    {sidebarMode && <div className="selection-actions">
      {([false, true] as const).map(side => <button type="button" key={String(side)} disabled={busy}
        aria-pressed={inSidebar === side}
        onClick={() => {
          if (inSidebar === side) return;
          const next = side
            ? [...sideList, target.id]
            : sideList.filter(id => id !== target.id);
          patch({ sidebar_sections: next });
        }}>{t(side ? 'col.sidebarLane' : 'col.mainLane')}</button>)}
    </div>}
    <div className="column-options">
      {([1, 2] as const).map(num => <button type="button" key={num}
        disabled={locked || busy} aria-pressed={paired === (num === 2)}
        onClick={() => { if (paired !== (num === 2) || (compact && num === 2)) patch({ section_columns: { [target.id]: num }, section_pairing: { [target.id]: 'expanded' } }); }}>
        <svg viewBox="0 0 60 32" aria-hidden="true">
          <path stroke="currentColor" strokeWidth="2.5" d={num === 1 ? 'M4 4H56M4 13H47M4 19H52M4 28H44'
            : 'M4 4H56M4 13H24M4 19H27M4 25H19M34 13H53M34 19H56M34 25H51'} />
        </svg>
        {num === 1 ? t('col.single') : t('col.paired')}
      </button>)}
    </div>
    {paired && <label className="policy"><input type="checkbox" checked={compact} disabled={busy}
      onChange={e => patch({ section_pairing: { [target.id]: e.currentTarget.checked ? 'compact' : 'expanded' } })} />
      {t('col.compact')}</label>}
    <p>{t('col.help')}</p>
    <p aria-live="polite">{summary}</p>
    <div className="selection-actions">
      {([2, 1] as const).map(n => <button key={n} disabled={locked || busy} type="button"
        onClick={() => patch({
          section_columns: Object.fromEntries(content.sections.map(s => [s.id, n])),
          section_pairing: Object.fromEntries(content.sections.map(s => [s.id, 'expanded' as const])),
        })}>{t(n === 2 ? 'col.all' : 'col.one')}</button>)}
    </div>
    {!hidden && result && result.reasons.length > 0 && <ul className="column-reasons">
      {result.reasons.map(reason => <li key={reason}>{reason}</li>)}
    </ul>}
    <label className="policy"><input type="checkbox" disabled={busy} checked={locked}
      onChange={e => {
        setOverride(e.currentTarget.checked);
        patch({ single_column: e.currentTarget.checked });
      }} />{t('col.ats')}</label>
  </section>;
}
