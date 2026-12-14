import type { Mode, PageBudget, VariantContent, VariantLayout } from './schema.js';

const modeDefaults = {
  industry_resume: {
    pageBudget: 1,
    layout: {
      template: 'industry-minimal',
      font_size_pt: 10,
      line_leading_em: 0.6,
      section_gap_pt: 10,
      margin_mm: 13,
    },
  },
  academic_cv: {
    pageBudget: null,
    layout: {
      template: 'academic-cv',
      font_size_pt: 11,
      line_leading_em: 0.7,
      section_gap_pt: 12,
      margin_mm: 18,
    },
  },
} satisfies Record<Mode, { pageBudget: PageBudget; layout: VariantLayout }>;

export function getPageBudget(mode: Mode): PageBudget {
  return modeDefaults[mode].pageBudget;
}

export function resolveVariantLayout(mode: Mode, layout?: VariantLayout): VariantLayout {
  return layout ?? { ...modeDefaults[mode].layout };
}

function applyOrder<T extends { id: string }>(nodes: T[], ids: string[] = []): T[] {
  const remaining = new Map(nodes.map((node) => [node.id, node]));
  const ordered: T[] = [];
  for (const id of ids) {
    const node = remaining.get(id);
    if (node !== undefined) {
      ordered.push(node);
      remaining.delete(id);
    }
  }
  return ordered.concat([...remaining.values()]);
}

export function applyVariantLayout(content: VariantContent, layout?: VariantLayout): VariantContent {
  const { visibility, order } = resolveVariantLayout(content.mode, layout);
  const itemOrders = order?.items;
  const isVisible = (path: string) => visibility?.[path] !== false;

  const sections = applyOrder(content.sections, order?.sections)
    .filter((section) => isVisible(section.id))
    .map((section) => {
      const itemOrder = itemOrders && Object.hasOwn(itemOrders, section.id) ? itemOrders[section.id] : undefined;
      const items = applyOrder(section.items, itemOrder)
        .filter((item) => isVisible(`${section.id}/${item.id}`))
        .map((item) => ({
          ...item,
          bullets: item.bullets.filter((bullet) => isVisible(`${section.id}/${item.id}/${bullet.id}`)),
        }));
      return { ...section, items };
    });

  return { ...content, sections };
}
