import { useEffect, useState } from 'react';
import type { LibraryCard, LibraryChange } from '../../../src/library.js';
import type { Claim, Evidence } from '../../../src/schema.js';
import { useT } from '../i18n.js';
import { request } from '../transport.js';
import { Dialog, kindKey, kindKeys, pubKey, publicationKeys, roleKey, roleKeys, target } from './common.js';

export type Editor = {
  close(): void; save(change: LibraryChange, thenImport?: boolean): void; busy: boolean; error: string;
};

export function CardEditor({ row, ...editor }: Editor & { row?: LibraryCard }) {
  const { t } = useT();
  const card = row?.card;
  const paper = card?.type === 'publication' ? card : undefined;
  const [title, setTitle] = useState('');
  const [type, setType] = useState<string>(card?.type ?? 'project');
  const [date, setDate] = useState(card?.date ?? '');
  const [tags, setTags] = useState(card?.tags?.join('\n') ?? '');
  const [body, setBody] = useState(row?.body ?? '');
  const [status, setStatus] = useState<string>(paper?.status ?? '');
  const [authors, setAuthors] = useState(paper?.authors.join('\n') ?? '');
  const lines = (s: string) => s.split('\n').map(line => line.trim()).filter(Boolean);
  const extra = type === 'publication' ? { authors: lines(authors), status } : {};
  const ready = (row || title.trim()) && (!extra.authors || (extra.authors.length && status));
  const submit = (thenImport = false) => editor.save(row
    ? { action: 'edit', ...target(row), date, tags: lines(tags), body, ...extra }
    : { action: 'create', type, title, ...extra }, thenImport);
  return <Dialog {...editor} title={row ? t('lib.cardEditTitle') : t('lib.newCard')} actions={<>
    <button className={row ? 'primary' : 'outline'} onClick={() => submit()} disabled={!ready || editor.busy}>
      {row ? t('lib.saveChanges') : t('lib.saveOnly')}</button>
    {!row && <button className="primary" onClick={() => submit(true)} disabled={!ready || editor.busy}>{t('lib.saveAndImport')}</button>}
  </>}>
    {row ? <>
      <label>{t('lib.fieldDate')}<input value={date} onChange={e => setDate(e.target.value)} /></label>
      <label>{t('lib.fieldTags')}<textarea rows={2} value={tags} onChange={e => setTags(e.target.value)} /></label>
      <label>{t('lib.fieldBody')}<textarea rows={7} value={body} onChange={e => setBody(e.target.value)} /></label>
    </> : <>
      <label>{t('lib.fieldTitle')}<input maxLength={160} value={title} onChange={e => setTitle(e.target.value)} /></label>
      <label>{t('lib.fieldType')}<select value={type} onChange={e => setType(e.target.value)}>
        {kindKeys.map(k => <option key={k} value={k}>{t(kindKey(k))}</option>)}
      </select></label>
    </>}
    {type === 'publication' && <>
      <label>{t('lib.fieldAuthors')}<textarea value={authors} onChange={e => setAuthors(e.target.value)} /></label>
      <label>{t('lib.fieldPubStatus')}<select value={status} onChange={e => setStatus(e.target.value)}>
        <option value="">{t('lib.choosePlaceholder')}</option>
        {publicationKeys.map(k => <option key={k} value={k}>{t(pubKey(k))}</option>)}
      </select></label>
    </>}
    <small>{row ? t('lib.cardEditHint') : t('lib.cardCreateHint')}</small>
  </Dialog>;
}

function EvidenceText({ evidence }: { evidence: Evidence }) {
  const { t } = useT();
  const [pages, setPages] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [page, setPage] = useState(evidence.page ?? 1);
  useEffect(() => {
    let active = true;
    request<string[]>('/api/library/evidence', { source: evidence.source }).then(result => {
      if (active) setPages(result);
    }, reason => { if (active) setError(reason.message); });
    return () => { active = false; };
  }, [evidence.source]);
  return <>
    <div className="row wrap"><strong>{evidence.source}</strong>
      {pages.length > 1 && <select className="push" aria-label={t('lib.pageSelectAria')} value={page} onChange={e => setPage(+e.target.value)}>
        {pages.map((_, i) => <option key={i} value={i + 1}>{t('lib.pageOption', { n: i + 1 })}</option>)}
      </select>}</div>
    {error ? <div className="error">{error}</div> : <div className="excerpt" tabIndex={0}>
      {!pages.length ? t('lib.loading') : pages[page - 1] ?? t('lib.missingPage')}
    </div>}
  </>;
}

export function EvidenceDialog({ evidence, ...editor }: Editor & { evidence: Evidence }) {
  const { t } = useT();
  return <Dialog {...editor} title={t('lib.evidenceTitle')}><EvidenceText evidence={evidence} /></Dialog>;
}

export function RoleField({ value, set }: { value: Claim['subject']; set(role: Claim['subject']): void }) {
  const { t } = useT();
  return <label>{t('lib.fieldRole')}<select value={value} onChange={e => set(e.target.value as Claim['subject'])}>
    {roleKeys.map(k => <option key={k} value={k}>{t(roleKey(k))}</option>)}
  </select></label>;
}

export function ClaimEditor({ row, fact, ...editor }: Editor & { row: LibraryCard; fact?: Claim }) {
  const { t } = useT();
  const [text, setText] = useState(fact?.text ?? '');
  const [subject, setSubject] = useState<Claim['subject']>(fact?.subject ?? 'project');
  const [until, setUntil] = useState(fact?.valid_until ?? '');
  const [confirmed, setConfirmed] = useState(false);
  const submit = (verification: 'user_confirmed' | 'pending' | 'rejected' | 'conflicting') =>
    editor.save({ action: 'claim', ...target(row), id: fact?.id, text, subject, verification,
      valid_until: until || (fact?.valid_until ? null : undefined) });
  const disabled = editor.busy || !text.trim();
  return <Dialog {...editor} title={fact ? t('lib.claimReviewTitle') : t('lib.addFact')} actions={<>
    {fact && <>
      <button className="warn" onClick={() => submit('rejected')} disabled={disabled}>{t('lib.rejectClaim')}</button>
      <button onClick={() => submit('conflicting')} disabled={disabled}>{t('lib.flagConflict')}</button>
    </>}
    <button className="primary" disabled={disabled} onClick={() => submit(confirmed ? 'user_confirmed' : 'pending')}>
      {confirmed ? t('lib.confirmSave') : t('lib.savePending')}</button>
  </>}>
    {fact?.evidence?.map((ref, i) => <details key={i} open={i === 0}>
      <summary>{t('lib.viewEvidence')}{ref.page ? t('lib.pageRef', { page: ref.page }) : ''}</summary>
      <EvidenceText evidence={ref} />
    </details>)}
    <label>{t('lib.fieldClaimText')}<textarea value={text} maxLength={4000} rows={3}
      onChange={e => { setConfirmed(false); setText(e.target.value); }} /></label>
    <RoleField value={subject} set={s => { setConfirmed(false); setSubject(s); }} />
    <label>{t('lib.fieldValidUntil')}<input type="date" value={until}
      onChange={e => { setConfirmed(false); setUntil(e.target.value); }} /></label>
    {subject === 'self' && <p className="warn">{t('lib.selfWarn')}</p>}
    <label className="switch"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
      {t('lib.confirmCheck')}</label>
    <small>{t('lib.claimHint')}</small>
  </Dialog>;
}
