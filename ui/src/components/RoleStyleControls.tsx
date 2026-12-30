import { useEffect, useState } from 'react';
import { cjkFaces, latinFaces, textRoles } from '../../../src/design.js';
import type { Role } from '../../../src/design.js';
import type { RoleRegion, RoleStyles } from '../../../src/roles.js';
import type { VariantLayout } from '../../../src/schema.js';
import type { Edit, LayoutPatch } from '../../../src/studio.js';
import { localeNames, locales, pt, useT } from '../i18n.js';
import type { Key, Locale } from '../i18n.js';

export type RoleTarget = { id?: string; role: Role };
type Typography = NonNullable<LayoutPatch['typography']>;
type RolePatch = NonNullable<Typography[Role]>;
type Field = keyof RolePatch;
type Draft = Partial<Record<Role, RolePatch | null>>;
export type EditorProps = {
  availableFonts?: string[];
  academic: boolean;
  editor: { draft?: Edit['text']; setDraft: (text?: Edit['text']) => void;
    stamp?: string; save: (text: NonNullable<Edit['text']>) => void };
};
type Props = EditorProps & {
  layout: VariantLayout; hasCjk: boolean; styles?: RoleStyles; regions?: RoleRegion[]; target?: RoleTarget; busy: boolean;
  choose: (role: Role) => void; patch: (delta: LayoutPatch, delay?: number) => void; back: () => void;
};

const sizes = [['size_pt', 'role.size'], ['latin_size_pt', 'role.latinSize'], ['cjk_size_pt', 'role.cjkSize']] as const;
const fontKeys = { 'zh-Hans': 'zh_hans', 'zh-Hant': 'zh_hant', en: 'en', ja: 'ja' } as const;
const suggestions: Record<Locale, readonly string[]> = {
  'zh-Hans': cjkFaces.filter(f => !/ (TC|JP)$/.test(f)),
  'zh-Hant': ['Noto Sans TC', 'Noto Serif TC', 'LXGW WenKai', 'LXGW Neo XiHei Plus', 'LXGW Neo ZhiSong Plus', 'Noto Sans HK', 'Noto Serif HK', 'Microsoft JhengHei'],
  ja: ['Noto Sans JP', 'Noto Serif JP', 'BIZ UDPGothic', 'BIZ UDPMincho', 'IBM Plex Sans JP', 'Yu Gothic', 'Yu Mincho', 'Meiryo'],
  en: ['Source Sans 3', 'Source Serif 4', 'Poppins', 'IBM Plex Sans', 'Inter 18pt', 'Georgia', 'Cambria', 'Segoe UI', 'Calibri', 'Arial', 'Constantia', 'Times New Roman'],
};
const fields = ['zh_hans', 'zh_hant', 'ja', 'en', 'latin', 'cjk', 'size_pt', 'latin_size_pt', 'cjk_size_pt'] as const;
const cleared: RolePatch = { zh_hans: null, zh_hant: null, ja: null, en: null, latin: null, cjk: null, size_pt: null, latin_size_pt: null, cjk_size_pt: null };
const linkable = /^(https?:\/\/|mailto:|tel:)/i;
const typing = 400;

// Unsaved choices stay in a local overlay until the matching save renders, so a
// language switch, a slow render or a stale response never shows older values.
export function RoleStyleControls({ layout, hasCjk, styles, regions, target, busy, choose, patch, back, academic, editor, availableFonts }: Props) {
  const { t, locale } = useT();
  const [draft, setDraft] = useState<Draft>({});
  const [typed, setTyped] = useState<Record<string, string>>({});
  useEffect(() => {
    if (busy) return;
    setDraft({});
    const activeField = document.activeElement?.getAttribute('data-size-field');
    setTyped(previous => {
      if (!activeField || !(activeField in previous)) return {};
      const raw = previous[activeField];
      const num = Number(raw);
      return raw.trim() !== '' && !(Number.isFinite(num) && num >= 6 && num <= 48)
        ? { [activeField]: raw } : {};
    });
  }, [busy, layout]);
  const role = target?.role ?? 'bullet';
  const name = t(`role.${role}` as Key);
  const own = layout.typography?.[role];
  const pending = draft[role];
  function current<K extends Field>(key: K): RolePatch[K] | undefined {
    if (pending === null) return undefined;
    if (pending && key in pending) return pending[key] ?? undefined;
    return own?.[key];
  }
  function send(next: RolePatch | null, delay?: number) {
    const typography: Typography = {};
    typography[role] = next;
    patch({ typography }, delay);
  }
  function set(next: RolePatch, delay?: number) {
    setDraft(previous => {
      const copy = { ...previous };
      const prior = previous[role];
      copy[role] = prior === null ? { ...cleared, ...next } : { ...prior, ...next };
      return copy;
    });
    send(next, delay);
  }
  function reset() {
    setDraft(previous => {
      const copy = { ...previous };
      copy[role] = null;
      return copy;
    });
    setTyped(previous => Object.fromEntries(Object.entries(previous).filter(([id]) => !id.startsWith(`${role}-`))));
    send(null);
  }
  const style = styles?.[role];
  const here = target?.id ? regions?.find(region => region.id === target.id) : undefined;
  const count = new Set(regions?.filter(region => region.role === role).map(region => region.id)).size;
  const custom = fields.some(key => current(key) !== undefined);
  const compact = here && style && current('size_pt') === undefined && Math.abs(here.size_pt - style.size_pt) > 0.01;
  const shown = here ?? style;
  function fallback(face: string, value?: string) {
    return <li data-missing={value !== undefined || undefined}>{value === undefined ? t('role.fbOk', { face })
      : value === 'unknown' ? t('role.fbUnknown', { face })
      : value === 'system' ? t('role.fbSystem', { face }) : t('role.fbFont', { face, fallback: value })}</li>;
  }
  function facePicker(code: Locale) {
    const key = fontKeys[code];
    const legacy = code === 'en' ? current('latin') : code === 'zh-Hans' ? current('cjk') : undefined;
    const selected = current(key) ?? legacy ?? '';
    const recommended = [...new Set([...suggestions[code], ...(selected ? [selected] : [])])];
    const installed = new Set(availableFonts?.map(name => name.toLowerCase()));
    const available = (name: string) => !availableFonts || installed.has(name.toLowerCase());
    const extras = availableFonts?.filter(name => !recommended.includes(name));
    const labels: Record<string, string> = {
      'LXGW WenKai': '霞鹜文楷 / LXGW WenKai',
      'LXGW Neo XiHei Plus': '霞鹜新晰黑＋ / LXGW Neo XiHei Plus',
      'LXGW Neo ZhiSong Plus': '霞鹜新致宋＋ / LXGW Neo ZhiSong Plus',
      'LXGW 975 Hei SC 400W': '霞鹜 975 黑 / LXGW 975 Hei SC 400W',
    };
    const option = (face: string) => <option key={face} value={face}>{labels[face] ?? face}</option>;
    return <label key={code} className="font-pick">{localeNames[code]}
      <select data-font-locale={code} value={selected} onChange={event => {
        const next: RolePatch = { [key]: event.currentTarget.value || null };
        if (!event.currentTarget.value && legacy) {
          if (code === 'en') next.latin = null;
          if (code === 'zh-Hans') next.cjk = null;
        }
        set(next);
      }}>
        <option value="">{t('role.default')}</option>
        <optgroup label={t('font.recommended')}>{recommended.filter(available).map(option)}</optgroup>
        {!!extras?.length && <optgroup label={t('font.local')}>{extras.map(option)}</optgroup>}
        {recommended.some(face => !available(face)) && <optgroup label={t('font.missing')} disabled>
          {recommended.filter(face => !available(face)).map(option)}
        </optgroup>}
      </select>
    </label>;
  }
  const editable = here?.node && !(academic && here.role === 'citation_label');
  const local = editor.draft;
  const conflict = local && (local.stamp !== editor.stamp || local.id !== here?.id || local.before !== here.label);
  const primaryLocale: Locale = hasCjk ? locale : 'en';
  const hasCjkFontOverride = Boolean(current('zh_hans') || current('zh_hant') || current('ja') || current('cjk'));
  const visibleSizes = hasCjk ? sizes : sizes.filter(([key]) =>
    key === 'size_pt' || current(key) !== undefined);
  return <section className="appearance role-style" id="role-style" aria-labelledby="role-style-title">
    <div className="role-head">
      <h2 id="role-style-title" tabIndex={-1}>{t('role.heading')}</h2>
      <button type="button" className="back-preview" onClick={back}>{t('role.back')}</button>
    </div>
    <label>{t('role.pick')}
      <select value={role} onChange={event => choose(event.currentTarget.value as Role)}>
        {textRoles.map(key => <option key={key} value={key}>{t(`role.${key}` as Key)}</option>)}
      </select>
    </label>
    {editable && here && editor.stamp || local ? <div className="draft-text">
      <label>{t('edit.title')}
        <textarea rows={3} value={local?.value ?? here?.label ?? ''} maxLength={12000}
          disabled={busy || !!conflict}
          onChange={event => {
            if (!here || !editor.stamp) return;
            const value = event.currentTarget.value;
            editor.setDraft(value === here.label ? undefined :
              { id: here.id, before: here.label, stamp: editor.stamp, value });
          }} />
      </label>
      <div className="selection-actions">
        <button type="button" className="save-text" disabled={busy || !local?.value.trim() || !!conflict}
          onClick={() => local && editor.save(local)}>{t('edit.save')}</button>
        {local && <button type="button" disabled={busy} onClick={() => editor.setDraft()}>{t('edit.cancel')}</button>}
      </div>
      <p role={conflict ? 'alert' : undefined}>{t(conflict ? 'edit.conflict' : 'edit.local')}</p>
    </div> : here && <><p className="role-text">{here.label}</p><p>{t('edit.locked')}</p></>}
    {here?.url && linkable.test(here.url) && <a className="role-link" href={here.url} title={here.url} target="_blank" rel="noopener noreferrer">
      {t('role.link')} ↗</a>}
    {facePicker(primaryLocale)}
    {(hasCjk || hasCjkFontOverride) && <details className="other-fonts">
      <summary>{t('font.more')}</summary>
      {locales.filter(code => code !== primaryLocale).map(facePicker)}
    </details>}
    {hasCjk && <>
      <label>{t('font.region')}
        <select className="font-region" value={layout.cjk_region ?? 'zh-Hans'}
          onChange={e => patch({ cjk_region: e.currentTarget.value as VariantLayout['cjk_region'] })}>
          {locales.filter(code => code !== 'en').map(code => <option key={code} value={code}>{localeNames[code]}</option>)}
        </select>
      </label>
      <p>{t('font.regionHelp')}</p>
    </>}
    {visibleSizes.map(([key, label]) => {
      const id = `${role}-${key}`;
      const raw = typed[id] ?? String(current(key) ?? '');
      const value = Number(raw);
      const invalid = raw.trim() !== '' && !(Number.isFinite(value) && value >= 6 && value <= 48);
      return <label key={key} className="role-size">{t(label)}
        <span className="unit">
          <input type="number" inputMode="decimal" min={6} max={48} step={0.5} value={raw}
            data-size-field={id}
            placeholder={style ? pt(style[key]) : undefined} aria-invalid={invalid || undefined}
            aria-describedby={invalid ? `${id}-error` : undefined}
            onChange={event => {
              const text = event.currentTarget.value;
              setTyped(previous => ({ ...previous, [id]: text }));
              const number = Number(text);
              const next: RolePatch = {};
              if (text.trim() === '') next[key] = null;
              else if (Number.isFinite(number) && number >= 6 && number <= 48) next[key] = number;
              else return;
              set(next, typing);
            }} />pt
        </span>
        {invalid && <small id={`${id}-error`} className="field-error" aria-live="polite">{t('role.invalid')}</small>}
      </label>;
    })}
    {shown && <p className="role-size-result">{hasCjk
      ? t(here ? 'role.here' : 'role.resolved',
        { size: pt(shown.size_pt), latin: pt(shown.latin_size_pt), cjk: pt(shown.cjk_size_pt) })
      : t(here ? 'role.hereSingle' : 'role.resolvedSingle', { size: pt(shown.size_pt) })}</p>}
    {compact && <p>{t('role.compact')}</p>}
    {style && <ul className="role-fallbacks">
      {fallback(style.latin, style.latinFallback)}
      {hasCjk && fallback(style.cjk, style.cjkFallback)}
    </ul>}
    <p>{count ? t('role.scope', { role: name, n: count }) : t('role.scopeNone', { role: name })}</p>
    <button type="button" disabled={!custom} onClick={reset}>{t('role.reset', { role: name })}</button>
  </section>;
}
