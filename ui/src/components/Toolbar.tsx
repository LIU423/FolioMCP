import type { Mode, Telemetry } from '../../../src/schema.js';
import { localeNames, locales, useT } from '../i18n.js';
import type { Locale } from '../i18n.js';

type Props = {
  switchView: React.MouseEventHandler<HTMLAnchorElement>;
  slug?: string | null;
  variants: string[];
  mode?: Mode;
  telemetry?: Telemetry;
  select: (slug: string) => void;
  exportPdf: () => void;
  busy: boolean;
  invalid: boolean;
  saving: boolean;
  setLocale: (locale: Locale) => void;
};
export function Toolbar({ switchView, slug, variants, mode, telemetry, select, exportPdf, busy, invalid, saving, setLocale }: Props) {
  const { t, locale } = useT();
  const overflow = telemetry?.status === 'overflow';
  return <header className="toolbar" tabIndex={-1}>
    <div className="brand">Folio <em>Studio</em></div>
    <div className="toolbar-links">
      {window.parent === window && <a className="library-link" onClick={switchView} rel="noreferrer"
        href={`?view=library${location.hash}`}>{t('toolbar.library')}</a>}
      <select className="locale" aria-label={t('toolbar.language')} value={locale}
        onChange={event => setLocale(event.currentTarget.value as Locale)}>
        {locales.map(code => <option key={code} value={code} lang={code}>{localeNames[code]}</option>)}
      </select>
    </div>
    <label className="variant-picker">
      <span className="sr-only">{t('toolbar.variant')}</span>
      <select disabled={saving || busy} value={slug ?? ''} onChange={(event) => select(event.target.value)}>
        {!slug && <option value="">{t('toolbar.pickVariant')}</option>}
        {variants.map((variant) => <option key={variant} value={variant}>{variant}</option>)}
      </select>
    </label>
    <div className={overflow ? 'status overflow' : 'status'} aria-live="polite">
      {mode && <span className="mode">{t(mode === 'industry_resume' ? 'mode.industry' : 'mode.academic')}</span>}
      {telemetry && <span>
        {t(telemetry.page_count === 1 ? 'toolbar.pageOne' : 'toolbar.pages', { n: telemetry.page_count })}
        {' · '}
        {overflow ? telemetry.overflow_pt === undefined ? t('toolbar.over') : t('toolbar.overBy', { pt: telemetry.overflow_pt })
          : t('toolbar.free', { pct: Math.round((1 - telemetry.last_page_fill_ratio) * 100) })}
      </span>}
    </div>
    <button className="primary" onClick={exportPdf} disabled={!telemetry || overflow || busy || invalid}>
      {busy ? t('toolbar.exporting') : t('toolbar.export')}
    </button>
  </header>;
}
