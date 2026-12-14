import type { ColumnDiagnostic } from '../../../src/roles.js';
import { textRoles } from '../../../src/design.js';
import type { Key, Translate } from '../i18n.js';

const effectiveKey = { single: 'col.single', paired: 'col.paired', mixed: 'col.mixed' } as const;

// Selected → actual comes from the rendered rows, never from the requested setting alone.
export function describeColumns(t: Translate, diag: ColumnDiagnostic) {
  const req = t(diag.requested === 2 ? 'col.paired' : 'col.single');
  const eff = t(effectiveKey[diag.effective]);
  const n = diag.rows.filter(row => row.reason === 'paired').length;
  const counts = new Map<string, number>();
  for (const row of diag.rows) {
    if (row.reason === 'paired' || (row.reason === 'single' && diag.requested === 1)) continue;
    const field = row.reason !== 'global_single' && row.field && (textRoles as readonly string[]).includes(row.field)
      ? t(`role.${row.field}` as Key) : row.reason !== 'global_single' ? row.field : undefined;
    const reason = t(`reason.${row.reason}` as Key);
    const label = field ? t('col.field', { reason, field }) : reason;
    counts.set(label, (counts.get(label) ?? 0) + row.items.length);
  }
  const reasons = [...counts].map(([reason, count]) => count > 1 ? t('col.count', { reason, n: count }) : reason);
  return {
    req, eff, n, reasons,
    short: req === eff ? eff : `${req} → ${eff}`,
    line: t('col.result', { req, eff }),
    pairs: n === 1 ? t('col.pairsOne') : t('col.pairs', { n }),
  };
}
