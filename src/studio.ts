import { EventEmitter, once } from 'node:events';
import { z } from 'zod';
import { stringify } from 'yaml';
import { draftSource, saveDraftText, textEditSchema, type TextSnapshot } from './studio-text.js';
import { builtInTemplates, textRoles } from './design.js';
import { VariantLayoutSchema, RoleKey, RoleStyleSchema, SidebarStyleSchema, type VariantLayout } from './schema.js';
import { compilePreview, readVariant } from './typst.js';
import { layoutDigest, layoutStamp, listVariants, saveLayout, watchWorkspace } from './workspace.js';

export const slugSchema = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/);
const { zh_hans, zh_hant, ja, en, latin, cjk, size_pt, latin_size_pt, cjk_size_pt, weight } = RoleStyleSchema.shape;
const rolePatch = z.strictObject({
  weight: weight.nullable(),
  zh_hans: zh_hans.nullable(), zh_hant: zh_hant.nullable(), ja: ja.nullable(), en: en.nullable(),
  latin: latin.nullable(), cjk: cjk.nullable(), size_pt: size_pt.nullable(),
  latin_size_pt: latin_size_pt.nullable(), cjk_size_pt: cjk_size_pt.nullable(),
}).partial();
const { background, font, font_size_pt: sideFontSize, line_leading_em: sideLeading, title_weight, body_weight, item_gap_pt: sideItemGap, bullet_gap_pt: sideBulletGap } = SidebarStyleSchema.shape;
const sidebarStylePatch = z.strictObject({
  background: background.nullable(), font: font.nullable(),
  font_size_pt: sideFontSize.nullable(), line_leading_em: sideLeading.nullable(),
  title_weight: title_weight.nullable(), body_weight: body_weight.nullable(),
  item_gap_pt: sideItemGap.nullable(), bullet_gap_pt: sideBulletGap.nullable(),
}).partial();
export const layoutPatchSchema = VariantLayoutSchema.omit({ template: true }).partial().extend({
  template: z.enum(builtInTemplates).optional(),
  typography: z.partialRecord(RoleKey, rolePatch.nullable()).optional(),
  sidebar_style: sidebarStylePatch.nullable().optional(),
});

function mergeSidebarStyle(prior: VariantLayout['sidebar_style'], patch: LayoutPatch['sidebar_style']) {
  if (patch === undefined) return prior;
  if (patch === null) return undefined;
  const merged = { ...prior, ...patch };
  const clean = Object.fromEntries(Object.entries(merged).filter(([, value]) => value != null));
  return Object.keys(clean).length ? SidebarStyleSchema.parse(clean) : undefined;
}

function mergeTypography(prior: VariantLayout['typography'], patch: LayoutPatch['typography']) {
  if (!patch) return prior;
  const result = { ...prior };
  for (const role of textRoles) {
    const fields = patch[role];
    if (fields === undefined) continue;
    if (fields === null) { delete result[role]; continue; }
    const next = { ...prior?.[role], ...fields };
    const clean = Object.fromEntries(Object.entries(next).filter(([, value]) => value != null));
    if (Object.keys(clean).length) result[role] = RoleStyleSchema.partial().parse(clean);
    else delete result[role];
  }
  return Object.keys(result).length ? result : undefined;
}
export type LayoutPatch = z.infer<typeof layoutPatchSchema>;
type Preview = Awaited<ReturnType<typeof compilePreview>>;
export const editSchema = z.strictObject({
  owner: z.string().min(1).max(64), base: z.string().min(1).max(64),
  text: textEditSchema.optional(),
  move: z.enum(['undo', 'redo']).optional(),
});
export type Edit = z.infer<typeof editSchema>;
type Snapshot = { layout: Preview['layout'] } | { text: TextSnapshot };
type History = { owner: string; stamp: string; undo: Snapshot[]; redo: Snapshot[] };
type Rendered = { revision: number; preview?: Preview; error?: string;
  stamp?: string; draftStamp?: string; history?: { owner: string; undo: boolean; redo: boolean } };

export function createStudio(root: string, onPreview?: (slug: string, result: Preview | Error) => void) {
  const events = new EventEmitter();
  // One writer per variant. No content, undo stack or session ID goes on disk.
  const history = new Map<string, History>();
  const latest = new Map<string, Rendered>();
  const generation = new Map<string, number>();
  const renders = new Map<string, Promise<Rendered>>();
  const pending = new Map<string, ReturnType<typeof setTimeout>>();
  let revision = 0;
  let closed = false;

  async function refresh(slug: string): Promise<Rendered> {
    clearTimeout(pending.get(slug));
    pending.delete(slug);
    const current = (generation.get(slug) ?? 0) + 1;
    generation.set(slug, current);
    const render = (async () => {
      let preview: Preview | undefined;
      let error: string | undefined;
      let stamp: string | undefined;
      let draftStamp: string | undefined;
      try {
        stamp = await layoutStamp(root, slug);
        draftStamp = (await draftSource(root, slug)).stamp;
        preview = await compilePreview(root, slug);
      } catch (problem) {
        const failure = problem as Error & { stderr?: string };
        error = (failure.stderr || failure.message).slice(0, 1500);
        preview = latest.get(slug)?.preview;
      }
      if (generation.get(slug) !== current) return renders.get(slug) ?? latest.get(slug)!;
      const journal = history.get(slug);
      const available = journal && journal.stamp === stamp ? {
        owner: journal.owner, undo: journal.undo.length > 0, redo: journal.redo.length > 0,
      } : undefined;
      const outcome = { revision: ++revision, preview, error, stamp, draftStamp, history: available };
      latest.set(slug, outcome);
      renders.delete(slug);
      if (!closed) {
        onPreview?.(slug, error === undefined ? preview! : new Error(error));
        events.emit('change', slug);
      }
      return outcome;
    })();
    renders.set(slug, render);
    return render;
  }

  const watcher = watchWorkspace(root, (slug) => {
    if (closed) return;
    for (const target of slug === undefined ? generation.keys() : [slug]) {
      clearTimeout(pending.get(target));
      pending.set(target, setTimeout(() => { void refresh(target); }, 12));
    }
  });
  watcher.on('error', (error) => console.error('Folio workspace watcher:', error));

  let saves = Promise.resolve();
  function patch(slug: string, input: unknown, editInput?: unknown) {
    slugSchema.parse(slug);
    const update = layoutPatchSchema.parse(input);
    const edit = editSchema.optional().parse(editInput);
    if (!edit && (update.template || update.typography || update.cjk_region || update.header_layout
      || update.section_band || update.section_heading || update.margin_rail_mm !== undefined
      || update.sidebar_width_mm !== undefined || update.sidebar_sections !== undefined
      || update.sidebar_style !== undefined)) {
      throw new Error('Use the active Studio owner and base stamp for typography and header edits.');
    }
    const saving = saves.then(async () => {
      const { layout } = await readVariant(root, slug);
      const current = history.get(slug);
      const prior = edit && current && current.owner === edit.owner && current.stamp === edit.base
        ? current : undefined;
      const undo = prior?.undo.slice() ?? [];
      const redo = prior?.redo.slice() ?? [];
      let restore: Snapshot | undefined;
      if (edit?.text && (edit.move || Object.keys(update).length)) throw new Error('Save text separately.');
      if (edit?.move) {
        if (Object.keys(update).length) throw new Error('Choose a change or a history action.');
        restore = (edit.move === 'undo' ? undo : redo).pop();
        if (!restore) throw new Error('No matching layout history. Review the current version.');
      } else redo.length = 0;
      const opposite = edit?.move === 'undo' ? redo : undo;
      const text = edit?.text ?? (restore && 'text' in restore ? restore.text : undefined);
      if (edit && text) {
        const inverse = await saveDraftText(root, slug, edit.base, text);
        opposite.push({ text: inverse });
        history.set(slug, { owner: edit.owner, stamp: edit.base, undo: undo.slice(-40), redo });
        return layout;
      }
      opposite.push({ layout });
      const order = layout.order || update.order ? {
        ...layout.order, ...update.order,
        items: { ...layout.order?.items, ...update.order?.items },
      } : undefined;
      const saved = await saveLayout(root, slug, restore && 'layout' in restore ? restore.layout : {
        ...layout, ...update, order,
        typography: mergeTypography(layout.typography, update.typography),
        sidebar_style: mergeSidebarStyle(layout.sidebar_style, update.sidebar_style),
        ...(update.section_pairing && { section_pairing: { ...layout.section_pairing, ...update.section_pairing } }),
        ...(update.section_columns && { section_columns: { ...layout.section_columns, ...update.section_columns } }),
        visibility: { ...layout.visibility, ...update.visibility },
      }, edit?.base);
      if (edit) {
        history.set(slug, { owner: edit.owner, stamp: layoutDigest(stringify(saved)), undo: undo.slice(-40), redo });
      } else {
        history.delete(slug);
      }
      return saved;
    });
    saves = saving.then(() => {}, () => {});
    // For interactive edits wait for a render of that save, not only a watcher
    // event. The client must not export while a new preview is still pending.
    return edit ? saving.then(async saved => { await refresh(slug); return saved; }) : saving;
  }

  async function bundle(requested?: string, seen?: number): Promise<Bundle> {
    const variants = await listVariants(root);
    const slug = requested ?? variants[0];
    if (!slug) return { variants, slug: null, revision: 0 };
    slugSchema.parse(slug);
    const rendered = await (renders.get(slug) ?? latest.get(slug) ?? refresh(slug));
    if (rendered.revision === seen) return { variants, slug, revision: seen };
    return { variants, slug, ...rendered };
  }

  return {
    bundle, patch, refresh, events,
    ready: once(watcher, 'ready'),
    async close() {
      closed = true;
      for (const timer of pending.values()) clearTimeout(timer);
      await watcher.close();
      await Promise.allSettled(renders.values());
    },
  };
}

export type Studio = ReturnType<typeof createStudio>;
export type Bundle = Rendered & { variants: string[]; slug: string | null };
