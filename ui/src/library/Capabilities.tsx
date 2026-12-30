import { useEffect, useState } from 'react';
import type { CapabilityDetail, ContributionStage, PrivateAssessment } from '../../../src/capabilities.js';
import type { Claim } from '../../../src/schema.js';
import { useT } from '../i18n.js';
import { request } from '../transport.js';
import { Dialog, roleKey } from './common.js';

type Source = CapabilityDetail['sources'][number];
const stages = ['organized_feedback', 'recommended', 'decided', 'other'] as const;
const sourceKey = (source: { card: string; claim: string }) => JSON.stringify([source.card, source.claim]);

export function CapabilityEvidence({ card, fact, openSource, graph = false }: {
  card: string; fact: Claim; openSource(file: string, claim: string): void; graph?: boolean;
}) {
  const { t } = useT();
  const [data, setData] = useState<CapabilityDetail>();
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<Record<string, ContributionStage>>({});
  const [support, setSupport] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function load(op: 'view' | 'review') {
    setBusy(true);
    setError('');
    try {
      const sources = (data?.candidates ?? []).flatMap(candidate => {
        const stage = selected[sourceKey(candidate)];
        return stage && candidate.fingerprint ? [{
          card: candidate.card, claim: candidate.claim, fingerprint: candidate.fingerprint, stage,
          use_as: support.includes(sourceKey(candidate)) && candidate.subject === fact.subject ? 'support' : 'context',
        }] : [];
      });
      setData(await request<CapabilityDetail>('/api/library/capability', {
        op, card, claim: fact.id, ...(op === 'review' && { consent: true, fingerprint: data?.fingerprint, sources }),
      }));
      setEditing(false);
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }

  function edit() {
    setSelected(Object.fromEntries((data?.sources ?? [])
      .filter(source => !source.issues.length)
      .map(source => [sourceKey(source), source.stage])));
    setSupport((data?.sources ?? []).filter(source => source.supports).map(sourceKey));
    setEditing(true);
  }

  function evidence(source: Source) {
    const { fact: claim } = source;
    return <li key={sourceKey(source)}>
      <span>{t(`cap.${source.stage}`)}</span>
      {' · '}
      <span className={source.issues.length || (!source.supports && source.use_as === 'support') ? 'warn' : 'sub'}>
        {t(source.issues.length ? 'cap.invalidSource' : source.supports ? 'cap.effectiveSource' :
          source.use_as === 'context' ? 'cap.context' : 'cap.review_required')}
      </span>
      {claim ? <>
        <span> · {t(roleKey(claim.subject))}</span>
        <p>{claim.text}</p>
        {graph ? <ul><li>
          <button className="source-node" onClick={() => openSource(claim.file, claim.claim)}>{claim.title} / {claim.claim}</button>
        </li></ul> : <button className="link" onClick={() => openSource(claim.file, claim.claim)}>{claim.title} / {claim.claim}</button>}
      </> : <span> · {source.card} / {source.claim}</span>}


    </li>;
  }

  return <details onToggle={event => {
    if (event.currentTarget.open && !busy) void load('view');
  }}>
    <summary>{graph ? fact.text : t('cap.evidence')}</summary>
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">{t('lib.loading')}</p>}
    {data && <>
      <p className={data.status === 'supported' ? 'sub' : 'warn'}>{t(`cap.${data.status}`)}</p>
      {!!data.sources.length && <ul>{data.sources.map(evidence)}</ul>}
      {graph ? null : editing ? <form onSubmit={event => { event.preventDefault(); void load('review'); }}>
        <fieldset disabled={busy}>
          <legend>{t('cap.select')}</legend>
          {data.candidates.map(candidate => {
            const key = sourceKey(candidate);
            return <div className="capability-candidate" key={key}><label>
              {candidate.title} · {t(roleKey(candidate.subject))} · {candidate.text}
              <select value={selected[key] ?? ''} onChange={event => {
                const stage = event.target.value;
                setSelected(previous => {
                  const next = { ...previous };
                  if (stages.some(value => value === stage)) next[key] = stage as ContributionStage;
                  else delete next[key];
                  return next;
                });
              }}>
                <option value="">{t('cap.omit')}</option>
                {stages.map(stage => <option key={stage} value={stage}>{t(`cap.${stage}`)}</option>)}
              </select>
            </label>
              {candidate.subject === fact.subject && selected[key] && <label className="capability-support">
                <input type="checkbox" checked={support.includes(key)} onChange={event => {
                  const checked = event.target.checked;
                  setSupport(previous => checked ? [...previous, key] : previous.filter(value => value !== key));
                }} /> {t('cap.markSupport')}
              </label>}
            </div>;
          })}
        </fieldset>
        <button type="submit" className="primary" disabled={busy}>{t('cap.confirmReview')}</button>
      </form> : <>
        <button className="outline" disabled={busy} onClick={edit}>{t('cap.review')}</button>
        <button className="link" disabled={busy} onClick={() => void load('view')}>{t('lib.refreshAria')}</button>
      </>}
    </>}
  </details>;
}

export function PrivateAssessments({ close }: { close(): void }) {
  const { t } = useT();
  const [records, setRecords] = useState<PrivateAssessment[]>([]);
  const [task, setTask] = useState('');
  const [assistance, setAssistance] = useState('');
  const [date, setDate] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [saved, setSaved] = useState(false);
  const endpoint = '/api/library/private-assessments';
  useEffect(() => {
    request<PrivateAssessment[]>(endpoint, { op: 'list' })
      .then(setRecords, failure => setError(failure.message))
      .finally(() => setBusy(false));
  }, []);

  async function save() {
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      await request(endpoint, { op: 'save', consent, task, assistance, date });
      const record = { task: task.trim(), assistance: assistance.trim(), date };
      setRecords(previous => [record, ...previous].sort((a, b) => b.date.localeCompare(a.date)));
      setTask('');
      setAssistance('');
      setDate('');
      setConsent(false);
      setSaved(true);
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }
  return <Dialog title={t('cap.private')} close={close} error={error} busy={busy}
    actions={<button form="private-assessment" className="primary" disabled={busy || !consent || !task.trim() || !assistance.trim() || !date}>
      {t('cap.savePrivate')}</button>}>
    {saved && <p role="status">{t('cap.saved')}</p>}
    <form id="private-assessment" onSubmit={event => { event.preventDefault(); void save(); }}>
      <p><label>{t('cap.task')} <textarea required maxLength={2000} value={task} onChange={event => setTask(event.target.value)} /></label></p>
      <p><label>{t('cap.assistance')} <textarea required maxLength={2000} value={assistance} onChange={event => setAssistance(event.target.value)} /></label></p>
      <p><label>{t('cap.date')} <input type="date" required value={date} onChange={event => setDate(event.target.value)} /></label></p>
      <label className="consent"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} /> {t('cap.consent')}</label>
    </form>
    {!!records.length && <ul>{records.map((record, index) =>
      <li key={index}><time>{record.date}</time><p>{record.task}</p><p>{t('cap.assistance')} · {record.assistance}</p></li>)}</ul>}
  </Dialog>;
}
