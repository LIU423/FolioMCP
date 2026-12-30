import { z } from 'zod';
import { cjkFaces, latinFaces, styles, textRoles } from './design.js';

const RequiredText = z.string().min(1);
const NodeKey = RequiredText.regex(/^[^/]+$/, 'IDs cannot contain /');
const NodePath = RequiredText.regex(/^[^/]+(?:\/[^/]+){0,2}$/, 'Use a section, item, or bullet path');
const SlugSchema = RequiredText.regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/, 'Use letters, digits, _ or -');
const ModeSchema = z.enum(['industry_resume', 'academic_cv']);
const PageBudgetSchema = z.literal(1).nullable();

export const ProfileSchema = z.strictObject({
  name: z.strictObject({
    en: RequiredText.optional(),
    zh: RequiredText.optional(),
  }).refine((name) => name.en !== undefined || name.zh !== undefined, 'Provide at least one name'),
  email: z.email().optional(),
  phone: RequiredText.optional(),
  location: RequiredText.optional(),
  links: z.array(z.strictObject({ label: RequiredText, url: z.httpUrl() })).optional(),
});

const PublicationFields = {
  authors: z.array(RequiredText).min(1),
  status: z.enum(['published', 'accepted', 'under_review', 'preprint']),
  venue: RequiredText.optional(),
  highlight_author: RequiredText.optional(),
};

export const EvidenceSchema = z.strictObject({
  source: z.string().refine((path) => {
    const [folder, ...parts] = path.split('/');
    return folder === 'raw' && /\.(pdf|docx)$/i.test(path)
      && parts.every((part) => part && part !== '.' && part !== '..' && !/[\\:\0]/.test(part));
  }, 'Use a relative PDF or DOCX path under raw/'),
  page: z.int().positive().optional(),
}).refine(({ source, page }) => page === undefined || /\.pdf$/i.test(source), {
  path: ['page'], message: 'Only PDFs support page references',
});

export const ClaimSchema = z.strictObject({
  id: NodeKey.trim().min(1),
  type: z.string().trim().min(1).optional(),
  subject: z.enum(['self', 'team', 'project', 'organization']),
  text: z.string().trim().min(1),
  verification: z.enum(['pending', 'user_confirmed', 'source_supported', 'conflicting', 'outdated', 'rejected'])
    .default('pending'),
  evidence: z.array(EvidenceSchema).optional(),
  interview_history: z.array(z.strictObject({
    change: RequiredText, action: z.enum(['add', 'refine', 'deny', 'conflict']),
    actor: RequiredText, source: RequiredText, statement: RequiredText, basis: RequiredText, previous: RequiredText.optional(),
  })).optional(),
  valid_until: z.iso.date().optional(),
}).refine(({ verification, evidence }) => verification !== 'source_supported' || Boolean(evidence?.length), {
  path: ['evidence'], message: 'A source-supported claim needs at least one reference',
});

const RefId = NodeKey.regex(/\S/);
const RelationSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.enum(['publication', 'practiced_in']), target: RefId }),
  z.strictObject({
    kind: z.enum(['contributed_to', 'conflicts_with']),
    claim: RefId, target: RefId, target_claim: RefId,
  }),
]);

const CardFields = {
  id: NodeKey.regex(/\S/, 'A card ID cannot be blank'),
  date: RequiredText.optional(),
  tags: z.array(RequiredText).optional(),
  raw_refs: z.array(RequiredText).optional(),
  claims: uniqueSiblings(ClaimSchema).optional(),
  relationships: z.array(RelationSchema).optional(),
};

export const CardFrontmatterSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...CardFields,
    type: z.enum(['education', 'experience', 'project', 'award', 'service', 'talk', 'skill_group']),
  }),
  z.strictObject({
    ...CardFields,
    ...PublicationFields,
    type: z.literal('publication'),
  }),
]);

function uniqueSiblings<T extends z.ZodType<{ id: string }>>(nodeSchema: T) {
  return z.array(nodeSchema).superRefine((nodes, context) => {
    const seen = new Set<string>();
    nodes.forEach(({ id }, index) => {
      if (seen.has(id)) {
        context.addIssue({ code: 'custom', message: `Duplicate sibling ID: ${id}`, path: [index, 'id'] });
      }
      seen.add(id);
    });
  });
}

const BulletSchema = z.strictObject({
  id: NodeKey,
  text: RequiredText,
  source_ref: RequiredText.optional(),
  fact_refs: z.array(z.strictObject({
    card: RefId, claim: RefId,
    subject: ClaimSchema.shape.subject,
    fingerprint: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  })).optional(),
});

// Only explicit web destinations; never resolve or fetch a link during rendering.
const ResumeUrl = z.httpUrl().refine(value => {
  const url = URL.parse(value);
  return url?.protocol === 'https:' && !url.username && !url.password;
}, 'Use an HTTPS link without credentials');

const ItemSchema = z.strictObject({
  id: NodeKey,
  title: RequiredText,
  subtitle: RequiredText.trim().min(1).optional(),
  date: RequiredText.optional(),
  card_id: NodeKey.optional(),
  url: ResumeUrl.optional(),
  citation: z.strictObject({ title: RequiredText.trim().min(1), label: RequiredText.trim().min(1), url: ResumeUrl }).optional(),
  bullets: uniqueSiblings(BulletSchema),
  publication: z.strictObject({ ...PublicationFields, url: z.httpUrl().optional() }).optional(),
});

const SectionSchema = z.strictObject({
  id: NodeKey,
  title: RequiredText,
  kind: RequiredText,
  items: uniqueSiblings(ItemSchema),
});

export const VariantContentSchema = z.strictObject({
  slug: SlugSchema,
  mode: ModeSchema,
  lang: z.enum(['en', 'zh']),
  target: z.strictObject({ org: RequiredText, role: RequiredText }),
  sections: uniqueSiblings(SectionSchema),
  // Absent preserves previous documents. New job drafts select fields explicitly.
  resume: z.strictObject({
    audience: z.enum(['campus', 'professional']),
    email: z.boolean().optional(),
    phone: z.boolean().optional(),
    homepages: z.array(ResumeUrl).optional(),
  }).optional(),
}).refine(doc => !doc.resume || doc.mode === 'industry_resume', {
  path: ['resume'], message: 'The résumé header is only available for job drafts',
}).refine(doc => doc.mode === 'industry_resume' || !doc.sections.some(section =>
  section.items.some(item => item.url || item.citation)), {
  path: ['sections'], message: 'Academic CVs use the publication field instead of job links and citations',
});

function nodeOverrides<T extends z.ZodType>(key: z.ZodType<string>, value: T) {
  // Validate own entries so stable IDs such as __proto__ survive Zod's record filtering.
  return z.preprocess((input) => {
    if (input === null || typeof input !== 'object') return undefined;
    const prototype = Object.getPrototypeOf(input);
    return prototype === Object.prototype || prototype === null ? Object.entries(input) : undefined;
  }, z.array(z.tuple([key, value])).transform((entries) => Object.fromEntries(entries)));
}

// Layout files contain only overrides; null is a PATCH-only reset sentinel.
const points = z.number().min(6).max(48);
// Local font families are data (Typst JSON), never paths or markup.
const family = z.string().trim().min(1).max(128).regex(/^[^\x00-\x1f\x7f/\\:]+$/);
export const RoleStyleSchema = z.strictObject({
  zh_hans: family, zh_hant: family, ja: family, en: family,
  weight: z.enum(['semibold', 'bold']),
  latin: z.enum(latinFaces), cjk: z.enum(cjkFaces),
  size_pt: points, cjk_size_pt: points, latin_size_pt: points,
});
export const RoleKey = z.enum(textRoles);

export const SidebarStyleSchema = z.strictObject({
  background: z.union([z.literal('none'), z.string().regex(/^#[0-9a-fA-F]{6}$/)]).optional(),
  font: family.optional(),
  font_size_pt: z.number().min(7.5).max(11.5).optional(),
  line_leading_em: z.number().min(0.45).max(0.85).optional(),
  title_weight: z.enum(['regular', 'medium', 'semibold', 'bold']).optional(),
  body_weight: z.enum(['regular', 'medium', 'semibold', 'bold']).optional(),
  item_gap_pt: z.number().min(2).max(14).optional(),
  bullet_gap_pt: z.number().min(0).max(8).optional(),
});
export type SidebarStyle = z.infer<typeof SidebarStyleSchema>;

export const VariantLayoutSchema = z.strictObject({
  template: RequiredText,
  typography: z.partialRecord(RoleKey, RoleStyleSchema.partial()).optional(),
  cjk_region: z.enum(['zh-Hans', 'zh-Hant', 'ja']).optional(),
  section_heading: z.enum(['above', 'margin', 'sidebar']).optional(),
  margin_rail_mm: z.number().min(16).max(36).optional(),
  sidebar_width_mm: z.number().min(42).max(74).optional(),
  sidebar_sections: z.array(NodeKey).optional(),
  sidebar_style: SidebarStyleSchema.optional(),
  header_layout: z.enum(['stacked', 'split']).optional(),
  section_band: z.union([z.literal('none'), z.string().regex(/^#[0-9a-fA-F]{6}$/)]).optional(),
  theme: z.union([
    z.strictObject({ style: z.literal('legacy') }),
    z.strictObject({
      style: z.enum(styles),
      color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      heading: z.enum(latinFaces).optional(), body: z.enum(latinFaces).optional(),
      heading_cjk: z.enum(cjkFaces).optional(), body_cjk: z.enum(cjkFaces).optional(),
      body_tracking: z.number().min(-3).max(8).optional(),
      section_tracking: z.number().min(-6).max(18).optional(),
      name_tracking: z.number().min(-6).max(18).optional(),
      item_gap_pt: z.number().min(2).max(14).optional(),
      bullet_gap_pt: z.number().min(0).max(8).optional(),
    }),
  ]).optional(),
  font_size_pt: z.number().min(8.8).max(11.5),
  line_leading_em: z.number().min(0.45).max(0.85),
  section_gap_pt: z.number().min(6).max(16),
  margin_mm: z.number().min(9).max(22),
  section_pairing: nodeOverrides(NodeKey, z.enum(['compact', 'expanded'])).optional(),
  section_columns: nodeOverrides(NodeKey, z.union([z.literal(1), z.literal(2)])).optional(),
  single_column: z.boolean().optional(),
  visibility: nodeOverrides(NodePath, z.boolean()).optional(),
  order: z.strictObject({
    sections: z.array(NodeKey).optional(),
    items: nodeOverrides(NodeKey, z.array(NodeKey)).optional(),
  }).optional(),
});

export const TelemetrySchema = z.strictObject({
  status: z.enum(['ok', 'overflow']),
  page_count: z.int().positive(),
  page_budget: PageBudgetSchema,
  last_page_fill_ratio: z.number().min(0).max(1),
  overflow_pt: z.number().nonnegative().optional(),
  organization: z.strictObject({ advisory: z.literal(true), checks: z.array(z.string()) }).optional(),
  preview_url: z.httpUrl().optional(),
}).refine(({ status, page_count, page_budget }) => {
  const overflow = page_budget !== null && page_count > page_budget;
  return status === (overflow ? 'overflow' : 'ok');
}, { path: ['status'], message: 'Status must match the page count and budget' });

export const CacheStateSchema = z.strictObject({
  typst: z.strictObject({
    typst_bin: RequiredText,
    version: RequiredText,
    mtime_ms: z.number().nonnegative(),
    cjk_fonts_ready: z.boolean(),
  }).optional(),
  raw_index: z.record(RequiredText, z.strictObject({
    mtime_ms: z.number().nonnegative(),
    size_bytes: z.int().nonnegative(),
    sha256: z.string().regex(/^[a-f\d]{64}$/i).optional(),
  })).optional(),
  last_active_variant: SlugSchema.optional(),
  last_actor: RequiredText.optional(),
  last_action_at: z.iso.datetime({ offset: true }).optional(),
});

export type Profile = z.infer<typeof ProfileSchema>;
export type Claim = z.infer<typeof ClaimSchema>;
export type Evidence = z.infer<typeof EvidenceSchema>;
export type CardFrontmatter = z.infer<typeof CardFrontmatterSchema>;
export type VariantContent = z.infer<typeof VariantContentSchema>;
export type VariantLayout = z.infer<typeof VariantLayoutSchema>;
export type Telemetry = z.infer<typeof TelemetrySchema>;
export type CacheState = z.infer<typeof CacheStateSchema>;
export type Mode = z.infer<typeof ModeSchema>;
export type PageBudget = z.infer<typeof PageBudgetSchema>;
