import { useEffect, useState } from 'react';
import { cjkFaces, contrastOnPaper, latinFaces, textRoles, readingPreset, resolveDesign } from '../../../src/design.js';
import type { Role } from '../../../src/design.js';
import type { RoleRegion, RoleStyles } from '../../../src/roles.js';
import type { VariantContent, VariantLayout } from '../../../src/schema.js';
import type { LayoutPatch } from '../../../src/studio.js';
import { useT } from '../i18n.js';
import { RoleStyleControls } from './RoleStyleControls.js';
import type { EditorProps, RoleTarget } from './RoleStyleControls.js';

const tracking = [
  ['body_tracking', 'style.tBody', -3, 8],
  ['section_tracking', 'style.tSections', -6, 18],
  ['name_tracking', 'style.tName', -6, 18],
  ['item_gap_pt', 'style.tItem', 2, 14],
  ['bullet_gap_pt', 'style.tBullet', 0, 8],
] as const;
const faces = [
  ['heading', 'style.heading', latinFaces], ['body', 'style.body', latinFaces],
  ['heading_cjk', 'style.cjkHeading', cjkFaces], ['body_cjk', 'style.cjkBody', cjkFaces],
] as const;
const defaultBand = '#e9efea';

type Props = EditorProps & {
  layout: VariantLayout;
  lang: VariantContent['lang'];
  styles?: RoleStyles;
  regions?: RoleRegion[];
  target?: RoleTarget;
  busy: boolean;
  chooseRole: (role: Role) => void;
  patch: (delta: LayoutPatch, delay?: number) => void;
  backToPreview: () => void;
};

// Typography lives in its own layout key, so switching style or resetting theme
// preserves per-role fonts and point sizes.
export function StyleControls({ layout, lang, styles, regions, target, busy, chooseRole, patch, backToPreview, ...extra }: Props) {
  const { t, locale } = useT();
  const [theme, setTheme] = useState(layout.theme);
  const [header, setHeader] = useState(layout.header_layout ?? 'stacked');
  const [band, setBand] = useState(layout.section_band ?? 'none');
  const [bandColor, setBandColor] = useState(layout.section_band && layout.section_band !== 'none' ? layout.section_band : defaultBand);
  useEffect(() => {
    if (busy) return;
    setTheme(layout.theme);
    setHeader(layout.header_layout ?? 'stacked');
    setBand(layout.section_band ?? 'none');
    if (layout.section_band && layout.section_band !== 'none') setBandColor(layout.section_band);
  }, [busy, layout]);
  const builtIn = ['industry-minimal', 'academic-cv'].includes(layout.template);
  const design = builtIn ? resolveDesign(theme, lang) : undefined;
  const preset = builtIn && theme && theme.style !== 'legacy' ? readingPreset(theme.style, lang) : undefined;
  function update(next: VariantLayout['theme']) {
    setTheme(next);
    patch({ theme: next });
  }
  function setSectionBand(next: string) {
    setBand(next);
    if (next !== 'none') setBandColor(next);
    patch({ section_band: next });
  }
  return <>
    {(builtIn || styles || regions?.length || layout.typography) && <RoleStyleControls
      {...extra} layout={layout} styles={styles} regions={regions} target={target} busy={busy}
      choose={chooseRole} patch={patch} back={backToPreview} />}
    {builtIn && <section className="appearance" aria-label={t('style.label')}>
      <label>{t('style.label')}
        <select value={theme?.style ?? 'legacy'} onChange={event => {
          const style = event.currentTarget.value;
          if (style === 'modern' || style === 'journal' || style === 'journal-ruled' || style === 'legacy') update({ style });
        }}>
          <option value="legacy">{t('style.legacy')}</option>
          <option value="modern">{t('style.modern')}</option>
          <option value="journal">{t('style.journal')}</option>
          <option value="journal-ruled">{t('style.ruled')}</option>
        </select>
      </label>
      <details className="font-pairings">
        <summary>{t('font.presets')}</summary>
        <p>{t('font.note')}</p>
        {(['sans', 'serif', 'xi', 'editorial'] as const).map(id => {
          const preferred = theme?.style.startsWith('journal') || (!theme && extra.academic) ? 'serif' : 'sans';
          const subtitle: Record<typeof id, Record<typeof locale, string>> = {
            sans: {
              en: 'Source Sans 3 · Noto Sans',
              'zh-Hans': 'Noto Sans SC + Source Sans 3',
              'zh-Hant': 'Noto Sans TC + Source Sans 3',
              ja: 'Noto Sans JP + Source Sans 3',
            },
            serif: {
              en: 'Source Serif 4 / Source Sans 3',
              'zh-Hans': 'Noto Serif SC + Source Serif 4 / Noto Sans SC',
              'zh-Hant': 'Noto Serif TC + Source Serif 4 / Noto Sans TC',
              ja: 'Noto Serif JP + Source Serif 4 / Noto Sans JP',
            },
            xi: {
              en: 'IBM Plex Sans · LXGW / BIZ UD',
              'zh-Hans': 'LXGW 975 Hei + LXGW Neo XiHei Plus + IBM Plex Sans',
              'zh-Hant': 'LXGW Neo XiHei Plus + IBM Plex Sans',
              ja: 'BIZ UDPGothic + IBM Plex Sans',
            },
            editorial: {
              en: 'Source Serif 4 / Source Sans 3 · Editorial CJK',
              'zh-Hans': 'LXGW WenKai + LXGW Neo ZhiSong Plus + Source Serif 4',
              'zh-Hant': 'LXGW WenKai + LXGW Neo ZhiSong Plus + Source Serif 4',
              ja: 'BIZ UDPMincho + Source Serif 4 / Source Sans 3',
            },
          };
          return <button key={id} type="button" data-pairing={id} disabled={busy} onClick={() => {
            const typography: NonNullable<LayoutPatch['typography']> = {};
            for (const role of textRoles) {
              const head = role === 'name' || role === 'section';
              const strongTitle = head || role === 'title' || role === 'citation_title';
              if (id === 'sans') {
                typography[role] = { en: 'Source Sans 3', zh_hans: 'Noto Sans SC', zh_hant: 'Noto Sans TC', ja: 'Noto Sans JP' };
              } else if (id === 'serif') {
                const group = strongTitle ? 'Noto Serif ' : 'Noto Sans ';
                typography[role] = {
                  en: strongTitle ? 'Source Serif 4' : 'Source Sans 3',
                  zh_hans: group + 'SC', zh_hant: group + 'TC', ja: group + 'JP',
                };
              } else if (id === 'xi') {
                typography[role] = {
                  en: 'IBM Plex Sans',
                  zh_hans: strongTitle ? 'LXGW 975 Hei SC 400W' : 'LXGW Neo XiHei Plus',
                  zh_hant: 'LXGW Neo XiHei Plus',
                  ja: 'BIZ UDPGothic',
                };
              } else {
                typography[role] = {
                  en: strongTitle ? 'Source Serif 4' : 'Source Sans 3',
                  zh_hans: head ? 'LXGW WenKai' : strongTitle ? 'Noto Serif SC' : 'LXGW Neo ZhiSong Plus',
                  zh_hant: head ? 'LXGW WenKai' : strongTitle ? 'Noto Serif TC' : 'LXGW Neo ZhiSong Plus',
                  ja: head || strongTitle ? 'Noto Serif JP' : 'BIZ UDPMincho',
                };
              }
            }
            patch({ typography });
          }}>{t(`font.${id}`)}{preferred === id ? ' · ' + t('font.recommended') : ''}
            <small>{subtitle[id][locale]}</small>
          </button>;
        })}
      </details>
      <label>{t('style.header')}
        <select value={header} onChange={event => {
          const next = event.currentTarget.value;
          if (next !== 'stacked' && next !== 'split') return;
          setHeader(next);
          patch({ header_layout: next });
        }}>
          <option value="stacked">{t('style.stacked')}</option>
          <option value="split">{t('style.split')}</option>
        </select>
      </label>
      <div className="band">
        <label className="policy"><input type="checkbox" checked={band !== 'none'}
          onChange={event => setSectionBand(event.currentTarget.checked ? bandColor : 'none')} />{t('style.band')}</label>
        <input type="color" aria-label={t('style.bandColor')} value={bandColor} disabled={band === 'none'}
          onChange={event => setSectionBand(event.currentTarget.value)} />
      </div>
      {theme && theme.style !== 'legacy' && design && preset && <>
        <button type="button" onClick={() => patch(preset)}>{t('style.density')}</button>
        <p>{t('style.preset', { size: preset.font_size_pt, lead: preset.line_leading_em, gap: preset.section_gap_pt, margin: preset.margin_mm })}</p>
        <details>
          <summary>{t('style.fonts')}</summary>
          <p>{t('style.fontsNote')}</p>
          {faces.map(([key, title, choices]) => {
            const stack = key.startsWith('heading') ? design.heading : design.body;
            const initial = key.endsWith('_cjk') ? stack.find(face => cjkFaces.some(value => value === face)) : stack[0];
            return <label key={key}>{t(title)}
              <select aria-label={t(title)} value={initial} onChange={event => update({ ...theme, [key]: event.currentTarget.value })}>
                {choices.map(face => <option key={face}>{face}</option>)}
              </select>
            </label>;
          })}
          <label>{t('style.accent')} {design.color.toUpperCase()}
            <input type="color" aria-label={t('style.accentAria')} value={design.color}
              onChange={event => update({ ...theme, color: event.currentTarget.value })} />
          </label>
          {contrastOnPaper(design.color) < 4.5 && <p role="status">{t('style.lowContrast')}</p>}
        </details>
        <details>
          <summary>{t('style.spacing')}</summary>
          <p>{t('style.spacingNote')}</p>
          {tracking.map(([key, label, min, max]) => <label className="tune" key={key}>
            <span>{t(label)}</span><output>{design[key]}{key.endsWith('_pt') ? ' pt' : '%'}</output>
            <input type="range" min={min} max={max} step={0.5} value={design[key]} aria-label={t(label)}
              onChange={event => update({ ...theme, [key]: event.currentTarget.valueAsNumber })} />
          </label>)}
        </details>
        <button type="button" onClick={() => update({ style: theme.style })}>{t('style.reset')}</button>
      </>}
    </section>}
  </>;
}
