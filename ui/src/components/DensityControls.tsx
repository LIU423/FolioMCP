import { useEffect, useState } from 'react';
import type { VariantLayout } from '../../../src/schema.js';
import type { LayoutPatch } from '../../../src/studio.js';
import { useT } from '../i18n.js';

const settings = [
  ['font_size_pt', 'density.font', 'pt', 8.8, 11.5, 0.1],
  ['line_leading_em', 'density.leading', 'em', 0.45, 0.85, 0.01],
  ['section_gap_pt', 'density.gap', 'pt', 6, 16, 0.5],
  ['margin_mm', 'density.margin', 'mm', 9, 22, 0.5],
] as const;

export function DensityControls({ layout, busy, patch }: {
  layout: VariantLayout; busy: boolean; patch: (update: LayoutPatch) => void;
}) {
  const { t } = useT();
  const [values, setValues] = useState(layout);
  useEffect(() => { if (!busy) setValues(layout); }, [busy, layout]);
  return <section className="density" aria-labelledby="density-title">
    <h2 id="density-title">{t('density.title')}</h2>
    {settings.map(([key, name, unit, min, max, step]) => <label key={key}>
      <span>{t(name)}</span><output>{values[key]} {unit}</output>
      <input type="range" aria-label={t(name)} min={min} max={max} step={step} value={values[key]}
        onChange={(event) => {
          const value = event.currentTarget.valueAsNumber;
          setValues((previous) => ({ ...previous, [key]: value }));
          patch({ [key]: value });
        }} />
    </label>)}
  </section>;
}
