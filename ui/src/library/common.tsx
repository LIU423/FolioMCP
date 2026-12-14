import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { LibraryCard } from '../../../src/library.js';
import type { Claim } from '../../../src/schema.js';
import { useT } from '../i18n.js';
import type { Key } from '../i18n.js';

export const kindKeys = ['project', 'publication', 'experience', 'education', 'skill_group', 'award', 'service', 'talk'] as const;
export const filterKeys = ['all', 'wait', 'bad', ...kindKeys, 'book'] as const;
export const roleKeys = ['self', 'team', 'project', 'organization'] as const;
export const publicationKeys = ['preprint', 'under_review', 'accepted', 'published'] as const;

export const kindKey = (k: string) => (`lib.kind.${k}` as Key);
export const roleKey = (r: Claim['subject']) => (`lib.role.${r}` as Key);
export const statusKey = (s: Claim['verification']) => (`lib.status.${s}` as Key);
export const pubKey = (s: string) => (`lib.pub.${s}` as Key);

export const expired = (claim: Claim) => Boolean(claim.valid_until && claim.valid_until < new Date().toISOString().slice(0, 10));
export const needsReview = (claim: Claim) => ['pending', 'outdated', 'conflicting'].includes(claim.verification) ||
  (claim.verification !== 'rejected' && expired(claim));
export const target = ({ file, revision }: LibraryCard) => ({ file, revision });

const paths: Record<string, string> = {
  all: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
  wait: 'M12 3a9 9 0 1 0 .1 0 M12 7v5l3 2', bad: 'M12 3 2 20h20L12 3 M12 9v4m0 3v.4',
  project: 'M3 5h7l2 3h9v11H3z', publication: 'M5 3h10l4 4v14H5z M14 3v6h5M8 13h8m-8 4h5',
  experience: 'M3 7h18v13H3zM8 7V4h8v3M3 11q9 5 18 0M12 12v3',
  education: 'M2 9 12 4l10 5-10 5L2 9m4 3v5l6 3 6-3v-5m4-3v7',
  skill_group: 'm12 3 9 5-9 5-9-5 9-5zM3 12l9 5 9-5M3 16l9 5 9-5',
  reset: 'M4 10a8 8 0 1 1 1 7M4 4v6h6', add: 'M12 4v16M4 12h16', search: 'M10 3a7 7 0 1 0 .1 0M15 15l6 6',
  ok: 'm5 12 4 4L19 6', close: 'M6 6l12 12M18 6 6 18', edit: 'm5 15 11-11 4 4L9 19l-5 1 1-5zM14 6l4 4',
  back: 'M20 12H4m7-7-7 7 7 7', book: 'M4 4h16v16H4zM8 4v16', arrow: 'm9 6 6 6-6 6',
  lock: 'M5 10h14v10H5zM8 10V7a4 4 0 1 1 8 0v3m-4 4v2',
};

export function Icon({ name, size = 16 }: { name: string; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name] ?? paths.book} />
  </svg>;
}

export function Badge({ value }: { value: Claim['verification'] }) {
  const { t } = useT();
  const style = value === 'conflicting' ? 'bad' : ['pending', 'outdated'].includes(value)
    ? 'wait' : value === 'rejected' ? '' : 'ok';
  return <span className={`status ${style}`}>{value === 'user_confirmed' && <Icon name="ok" size={13} />}{t(statusKey(value))}</span>;
}

export function Dialog({ title, close, children, actions, error, busy }: {
  title: string; close(): void; children: ReactNode; actions?: ReactNode; error: string; busy: boolean;
}) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} aria-labelledby="dialogTitle" onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
    <div className="row dialoghead"><h2 id="dialogTitle">{title}</h2>
      <button className="push" disabled={busy} onClick={close} aria-label={t('lib.close')}><Icon name="close" /></button>
    </div>
    <div className="body">{children}</div>
    {error && <div className="error" role="alert">{error}</div>}
    <footer><button onClick={close} disabled={busy}>{actions ? t('lib.cancel') : t('lib.backCard')}</button>{actions}</footer>
  </dialog>;
}
