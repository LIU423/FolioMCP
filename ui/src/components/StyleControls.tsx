import { useEffect, useState } from 'react';
import { builtInTemplates, cjkFaces, contrastOnPaper, latinFaces, textRoles, readingPreset, resolveDesign } from '../../../src/design.js';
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
const defaultSideBg = '#f1f5f4';
const sideFontChoices = ['Source Sans 3', 'Source Serif 4', 'Poppins', 'IBM Plex Sans', 'Inter 18pt', 'Segoe UI', 'Calibri', 'Arial'] as const;
const sideWeights = ['regular', 'medium', 'semibold', 'bold'] as const;

type Props = EditorProps & {
  layout: VariantLayout;
  lang: VariantContent['lang'];
  hasCjk: boolean;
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
export function StyleControls({ layout, lang, hasCjk, styles, regions, target, busy, chooseRole, patch, backToPreview, ...extra }: Props) {
  const { t, locale } = useT();
  const [theme, setTheme] = useState(layout.theme);
  const [header, setHeader] = useState(layout.header_layout ?? 'stacked');
  const [band, setBand] = useState(layout.section_band ?? 'none');
  const [bandColor, setBandColor] = useState(layout.section_band && layout.section_band !== 'none' ? layout.section_band : defaultBand);
  const [sideBgColor, setSideBgColor] = useState(
    layout.sidebar_style?.background && layout.sidebar_style.background !== 'none'
      ? layout.sidebar_style.background : defaultSideBg,
  );
  useEffect(() => {
    if (busy) return;
    setTheme(layout.theme);
    setHeader(layout.header_layout ?? 'stacked');
    setBand(layout.section_band ?? 'none');
    if (layout.section_band && layout.section_band !== 'none') setBandColor(layout.section_band);
    if (layout.sidebar_style?.background && layout.sidebar_style.background !== 'none') {
      setSideBgColor(layout.sidebar_style.background);
    }
  }, [busy, layout]);
  const builtIn = builtInTemplates.includes(layout.template as typeof builtInTemplates[number]);
  const design = builtIn ? resolveDesign(theme, lang) : undefined;
  const preset = builtIn && theme && theme.style !== 'legacy' ? readingPreset(theme.style, lang) : undefined;
  const visibleFaces = hasCjk ? faces : faces.filter(([key]) => !key.endsWith('_cjk'));
  const industry = layout.template === 'industry-minimal';
  function applySwiss(body: 'Source Sans 3' | 'Source Serif 4', mode: 'relaxed' | 'compact' | 'sidebar' = 'relaxed') {
    const compact = mode === 'compact';
    const sidebar = mode === 'sidebar';
    const typography: NonNullable<LayoutPatch['typography']> = {};
    for (const role of textRoles) {
      const heading = role === 'name' || role === 'section' || role === 'title';
      const citation = role === 'citation_title' || role === 'citation_label';
      const meta = role === 'date' || role === 'contact' || role === 'homepage';
      const size = compact
        ? (role === 'name' ? 25.5 : role === 'section' ? 8.8 : role === 'title' ? 10.3
          : role === 'subtitle' ? 9.7 : citation ? 8.9 : meta ? 9.2 : 9.8)
        : sidebar
          ? (role === 'name' ? 27 : role === 'section' ? 9.3 : role === 'title' ? 10.6
            : role === 'subtitle' ? 9.9 : citation ? 9.1 : meta ? 9.3 : 10.1)
          : (role === 'name' ? 31 : role === 'section' ? 9.6 : role === 'title' ? 11.4
            : citation ? 9.6 : meta ? 10 : 11);
      typography[role] = {
        en: heading ? 'Poppins' : body,
        weight: heading ? 'semibold' : null,
        ...(hasCjk ? { latin_size_pt: size } : { size_pt: size, latin_size_pt: null }),
      };
    }
    const current = layout.theme && layout.theme.style !== 'legacy' ? layout.theme : undefined;
    patch({
      section_heading: sidebar ? 'sidebar' : 'margin',
      ...(compact ? { margin_rail_mm: 19 } : !sidebar ? { margin_rail_mm: 28 } : { sidebar_width_mm: 54 }),
      header_layout: 'split',
      section_band: 'none',
      margin_mm: compact ? 13.5 : sidebar ? 14.5 : 18,
      font_size_pt: compact ? 9.8 : sidebar ? 10.1 : 11,
      line_leading_em: compact ? 0.55 : sidebar ? 0.58 : 0.68,
      section_gap_pt: compact ? 7.5 : sidebar ? 9.5 : 16,
      theme: {
        ...current, style: 'modern', body, name_tracking: -3, section_tracking: compact ? 5 : sidebar ? 7 : 8.5,
        item_gap_pt: compact ? 4.5 : sidebar ? 6.5 : 11,
        bullet_gap_pt: compact ? 1.2 : sidebar ? 1.8 : 4,
      },
      typography,
    });
  }
  function update(next: VariantLayout['theme']) {
    setTheme(next);
    patch({ theme: next });
  }
  function setSectionBand(next: string) {
    setBand(next);
    if (next !== 'none') setBandColor(next);
    patch({ section_band: next });
  }
  const sideStyle = layout.sidebar_style;
  const sideBg = sideStyle?.background ?? 'none';
  const sideSize = sideStyle?.font_size_pt ?? layout.font_size_pt;
  const sideLead = sideStyle?.line_leading_em ?? Number((layout.line_leading_em * 0.92).toFixed(2));
  const sideItemGap = sideStyle?.item_gap_pt ?? Number(((theme?.style !== 'legacy' ? theme?.item_gap_pt : undefined) ?? 5) * 0.8).toFixed(1);
  const sideBulletGap = sideStyle?.bullet_gap_pt ?? Number(((theme?.style !== 'legacy' ? theme?.bullet_gap_pt : undefined) ?? 1.5) * 0.7).toFixed(1);
  const installed = new Set(extra.availableFonts?.map(name => name.toLowerCase()));
  const sideFonts = [...new Set([
    ...sideFontChoices.filter(face => !extra.availableFonts || installed.has(face.toLowerCase())),
    ...(sideStyle?.font ? [sideStyle.font] : []),
    ...(extra.availableFonts ?? []),
  ])];
  function patchSidebar(delta: NonNullable<LayoutPatch['sidebar_style']>) {
    patch({ sidebar_style: delta });
  }
  return <>
    {(builtIn || styles || regions?.length || layout.typography) && <RoleStyleControls
      {...extra} layout={layout} hasCjk={hasCjk} styles={styles} regions={regions} target={target} busy={busy}
      choose={chooseRole} patch={patch} back={backToPreview} />}
    {!builtIn && <section className="appearance custom-template" aria-label={t('style.label')}>
      <p>{t('style.customNote', { template: layout.template })}</p>
      <button type="button" className="use-builtin" disabled={busy}
        onClick={() => patch({ template: extra.academic ? 'academic-cv' : 'industry-minimal' })}>
        {t('style.useBuiltIn')}
      </button>
    </section>}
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
      {industry && <label>{t('style.sectionHeading')}
        <select disabled={busy} value={layout.section_heading ?? 'above'} onChange={event => {
          const value = event.currentTarget.value;
          if (value === 'above' || value === 'margin' || value === 'sidebar') patch({ section_heading: value });
        }}>
          <option value="above">{t('style.headingAbove')}</option>
          <option value="margin">{t('style.headingMargin')}</option>
          <option value="sidebar">{t('style.headingSidebar')}</option>
        </select>
      </label>}
      {industry && layout.section_heading === 'margin' && <label className="tune">
        <span>{t('style.marginRail')}</span><output>{layout.margin_rail_mm ?? 28} mm</output>
        <input type="range" min={16} max={36} step={1} value={layout.margin_rail_mm ?? 28}
          aria-label={t('style.marginRail')} disabled={busy}
          onChange={event => patch({ margin_rail_mm: event.currentTarget.valueAsNumber })} />
      </label>}
      {industry && layout.section_heading === 'sidebar' && <>
        <label className="tune">
          <span>{t('style.sidebarWidth')}</span><output>{layout.sidebar_width_mm ?? 54} mm</output>
          <input type="range" min={42} max={74} step={1} value={layout.sidebar_width_mm ?? 54}
            aria-label={t('style.sidebarWidth')} disabled={busy}
            onChange={event => patch({ sidebar_width_mm: event.currentTarget.valueAsNumber })} />
        </label>
        <details className="font-pairings" open>
          <summary>{t('style.sidebarStyle')}</summary>
          <div className="band">
            <label className="policy"><input type="checkbox" disabled={busy} checked={sideBg !== 'none'}
              onChange={event => patchSidebar({ background: event.currentTarget.checked ? sideBgColor : 'none' })} />
              {t('style.sidebarBg')}</label>
            <input type="color" aria-label={t('style.sidebarBg')} value={sideBgColor} disabled={busy || sideBg === 'none'}
              onChange={event => {
                setSideBgColor(event.currentTarget.value);
                patchSidebar({ background: event.currentTarget.value });
              }} />
          </div>
          <label>{t('style.sidebarFont')}
            <select disabled={busy} value={sideStyle?.font ?? ''} onChange={event =>
              patchSidebar({ font: event.currentTarget.value || null })}>
              <option value="">{t('style.followMain')}</option>
              {sideFonts.map(face => <option key={face} value={face}>{face}</option>)}
            </select>
          </label>
          <label className="tune">
            <span>{t('density.font')}</span><output>{sideSize} pt</output>
            <input type="range" min={7.5} max={11.5} step={0.1} value={sideSize}
              aria-label={`${t('style.sidebarStyle')} · ${t('density.font')}`} disabled={busy}
              onChange={event => patchSidebar({ font_size_pt: event.currentTarget.valueAsNumber })} />
          </label>
          <label className="tune">
            <span>{t('density.leading')}</span><output>{sideLead} em</output>
            <input type="range" min={0.45} max={0.85} step={0.01} value={sideLead}
              aria-label={`${t('style.sidebarStyle')} · ${t('density.leading')}`} disabled={busy}
              onChange={event => patchSidebar({ line_leading_em: event.currentTarget.valueAsNumber })} />
          </label>
          <label>{t('style.sidebarTitleWeight')}
            <select disabled={busy} value={sideStyle?.title_weight ?? ''} onChange={event => {
              const value = event.currentTarget.value;
              patchSidebar({ title_weight: value === 'regular' || value === 'medium' || value === 'semibold' || value === 'bold' ? value : null });
            }}>
              <option value="">{t('style.followMain')}</option>
              {sideWeights.map(w => <option key={w} value={w}>{t(`style.weight.${w}`)}</option>)}
            </select>
          </label>
          <label>{t('style.sidebarBodyWeight')}
            <select disabled={busy} value={sideStyle?.body_weight ?? ''} onChange={event => {
              const value = event.currentTarget.value;
              patchSidebar({ body_weight: value === 'regular' || value === 'medium' || value === 'semibold' || value === 'bold' ? value : null });
            }}>
              <option value="">{t('style.followMain')}</option>
              {sideWeights.map(w => <option key={w} value={w}>{t(`style.weight.${w}`)}</option>)}
            </select>
          </label>
          <label className="tune">
            <span>{t('style.tItem')}</span><output>{sideItemGap} pt</output>
            <input type="range" min={2} max={14} step={0.5} value={Number(sideItemGap)}
              aria-label={`${t('style.sidebarStyle')} · ${t('style.tItem')}`} disabled={busy}
              onChange={event => patchSidebar({ item_gap_pt: event.currentTarget.valueAsNumber })} />
          </label>
          <label className="tune">
            <span>{t('style.tBullet')}</span><output>{sideBulletGap} pt</output>
            <input type="range" min={0} max={8} step={0.5} value={Number(sideBulletGap)}
              aria-label={`${t('style.sidebarStyle')} · ${t('style.tBullet')}`} disabled={busy}
              onChange={event => patchSidebar({ bullet_gap_pt: event.currentTarget.valueAsNumber })} />
          </label>
          <button type="button" disabled={busy || !sideStyle} onClick={() => patch({ sidebar_style: null })}>
            {t('style.sidebarReset')}
          </button>
        </details>
      </>}
      {industry && lang === 'en' && <details className="font-pairings">
        <summary>{t('style.swissPresets')}</summary>
        <p>{t('style.swissNote')}</p>
        <button type="button" disabled={busy} onClick={() => applySwiss('Source Sans 3', 'relaxed')}>
          Poppins + Source Sans 3
        </button>
        <button type="button" disabled={busy} onClick={() => applySwiss('Source Serif 4', 'relaxed')}>
          Poppins + Source Serif 4
        </button>
        <button type="button" disabled={busy} onClick={() => applySwiss('Source Sans 3', 'compact')}>
          {t('style.swissCompact')}
        </button>
        <button type="button" disabled={busy} onClick={() => applySwiss('Source Sans 3', 'sidebar')}>
          {t('style.swissSidebar')}
        </button>
      </details>}
      <details className="font-pairings">
        <summary>{t('font.presets')}</summary>
        <p>{t('font.note')}</p>
        {(['sans', 'serif', 'xi', 'editorial'] as const).map(id => {
          const preferred = theme?.style.startsWith('journal') || (!theme && extra.academic) ? 'serif' : 'sans';
          const latinSubtitle: Record<typeof id, string> = {
            sans: 'Source Sans 3',
            serif: 'Source Serif 4 / Source Sans 3',
            xi: 'IBM Plex Sans',
            editorial: 'Source Serif 4',
          };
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
              if (!hasCjk) {
                typography[role] = {
                  en: id === 'sans' ? 'Source Sans 3'
                    : id === 'xi' ? 'IBM Plex Sans'
                    : id === 'editorial' ? 'Source Serif 4'
                    : strongTitle ? 'Source Serif 4' : 'Source Sans 3',
                };
              } else if (id === 'sans') {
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
            <small>{hasCjk ? subtitle[id][locale] : latinSubtitle[id]}</small>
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
          {visibleFaces.map(([key, title, choices]) => {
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
