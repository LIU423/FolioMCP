import { useEffect, useState } from 'react';
import type { LibraryCard } from '../../../src/library.js';
import type { ImportPreview } from '../../../src/library-materials.js';
import type { Claim } from '../../../src/schema.js';
import { useT } from '../i18n.js';
import { request } from '../transport.js';
import { Dialog, Icon, target } from './common.js';
import { RoleField } from './Editors.js';
import type { Editor } from './Editors.js';

type Candidate = { text: string; page: number; subject: Claim['subject']; include: boolean };
const key = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

export function ImportDialog({ cards, initial, raw, created, ...editor }: Editor & {
  cards: LibraryCard[]; initial?: LibraryCard; raw: string[]; created?: boolean;
}) {
  const { t } = useT();
  const [dest, setDest] = useState(initial?.file ?? '');
  const [source, setSource] = useState('');
  const [upload, setUpload] = useState<File>();
  const [preview, setPreview] = useState<ImportPreview>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState('');
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const row = cards.find(item => item.file === dest);
  const busy = loading || editor.busy;
  const known = new Set(row?.card?.claims?.map(f => key(f.text)));
  const duplicate = candidates.map(item => {
    const term = key(item.text);
    if (known.has(term)) return true;
    if (item.include) known.add(term);
    return false;
  });
  const selected = candidates.filter((item, i) => item.include && !duplicate[i] && item.text.trim());
  const patch = (i: number, fields: Partial<Candidate>) =>
    setCandidates(candidates.map((item, index) => index === i ? { ...item, ...fields } : item));
  useEffect(() => () => {
    if (preview) void request('/api/library/discard', { ticket: preview.ticket }).catch(() => {});
  }, [preview]);

  async function inspect() {
    setLoading(true);
    setError('');
    try {
      const suffix = upload ? `?name=${encodeURIComponent(upload.name)}` : '';
      setPreview(await request<ImportPreview>('/api/library/preview' + suffix, upload ?? { source }));
    } catch (e) {
      setError((e as Error).message);
    } finally { setLoading(false); }
  }

  return <Dialog {...editor} busy={busy} error={error || editor.error} title={preview ? t('lib.importReviewTitle') : t('lib.import')}
    actions={preview ? <button className="primary" disabled={!row || !selected.length || busy} onClick={() => {
      if (row) editor.save({ action: 'import', ...target(row), ticket: preview.ticket,
        claims: selected.map(({ text, page, subject }) => ({ text, page, subject })) });
    }}>{t('lib.addPendingCount', { n: selected.length })}</button> :
    <button className="primary" disabled={busy || !row || !(source || upload)}
      onClick={inspect}>{loading ? t('lib.extracting') : t('lib.previewMaterial')}</button>}>
    {created && <small role="status">{t('lib.createdNotice')}</small>}
    <label>{t('lib.destCard')}<select value={dest} disabled={busy || Boolean(preview)} onChange={e => setDest(e.target.value)}>
      <option value="">{t('lib.pickCard')}</option>
      {cards.map(c => <option key={c.file} value={c.file}>{c.title}</option>)}
    </select></label>
    {!preview ? <>
      <label>{t('lib.pickFile')}<input type="file" accept=".pdf,.docx" disabled={busy} onChange={e => {
        setUpload(e.target.files?.[0]); setSource('');
      }} /></label>
      {!!raw.length && <label>{t('lib.orExistingRaw')}<select value={source} disabled={busy || !!upload} onChange={e => setSource(e.target.value)}>
        <option value="">{t('lib.pickRaw')}</option>
        {raw.map(path => <option key={path}>{path}</option>)}
      </select></label>}
      <small>{t('lib.importHint')}</small>
    </> : <>
      <div className="source"><Icon name="publication" /><div><strong>{preview.source}</strong>
        <p>{preview.reuse ? t('lib.reuseNotice') : t('lib.copyNotice')}{t('lib.previewTtl')}</p></div></div>
      <div className="row"><strong>{t('lib.sourceText')}</strong>
        {preview.pages.length > 1 && <select aria-label={t('lib.citePageAria')} className="push" value={page}
          onChange={e => { setPage(+e.target.value); setDraft(''); }}>
          {preview.pages.map((_, i) => <option key={i} value={i + 1}>{t('lib.pageOption', { n: i + 1 })}</option>)}
        </select>}</div>
      <div className="excerpt" tabIndex={0} onMouseUp={e => {
        const selection = window.getSelection();
        if (selection?.anchorNode && e.currentTarget.contains(selection.anchorNode) && selection.toString().trim()) {
          setDraft(selection.toString().trim().slice(0, 4000));
        }
      }}>{preview.pages[page - 1] || t('lib.emptyPage')}</div>
      <label>{t('lib.draftCandidatesLabel')}
        <textarea rows={3} value={draft} onChange={e => setDraft(e.target.value)} />
      </label>
      <button className="outline" disabled={!draft.trim() || busy} onClick={() => {
        const lines = draft.split('\n').map(s => s.trim()).filter(Boolean);
        if (lines.length + candidates.length > 20 || lines.some(text => text.length > 4000)) {
          setError(t('lib.maxCandidatesErr')); return;
        }
        setError('');
        setCandidates([...candidates, ...lines.map(text => ({ text, page, subject: 'project' as const, include: true }))]);
        setDraft('');
      }}>{t('lib.queueCandidates')}</button>
      {candidates.map((item, i) => <div className="fact" key={i}>
        <label className="switch"><input type="checkbox" checked={item.include && !duplicate[i]}
          disabled={duplicate[i] || busy} onChange={e => patch(i, { include: e.target.checked })} />
          <strong>{t('lib.pageOption', { n: item.page })} · {duplicate[i] ? t('lib.dupSkip') : t('lib.status.pending')}</strong></label>
        <textarea aria-label={t('lib.candidateAria', { n: i + 1 })} rows={2} value={item.text} maxLength={4000}
          onChange={e => patch(i, { text: e.target.value })} />
        {!duplicate[i] && <RoleField value={item.subject} set={subject => patch(i, { subject })} />}
      </div>)}
      <small>{t('lib.importConfirmHint')}</small>
    </>}
  </Dialog>;
}
