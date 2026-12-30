import type { LibraryCard } from '../../../src/library.js';
import type { Evidence } from '../../../src/schema.js';
import { useT } from '../i18n.js';
import { linkedSources } from './tags.js';
import { Icon } from './common.js';
import { CapabilityEvidence } from './Capabilities.js';

type Props = {
  tag: string; rows: LibraryCard[]; raw: string[];
  select(row: LibraryCard): void; evidence(ref: Evidence): void; close(): void;
};

// A native nested list doubles as a keyboard-accessible graph and stacks on narrow screens.
export function TagMap({ tag, rows, raw, select, evidence, close }: Props) {
  const { t } = useT();
  const available = new Set(raw);
  return <div className="paper tag-map">
    <div className="row wrap"><h2>{t('lib.tagMapTitle')}</h2>
      <button className="push outline" onClick={close}>{t('lib.backList')}</button>
    </div>
    <p className="sub">{t('lib.tagMapSub')}</p>
    <h3>{t('lib.tagMapHeading', { tag, n: rows.length })}</h3>
    <ul>{rows.map(row => {
      const { sources, unavailable } = linkedSources(row, available);
      return <li key={row.file}>
        <button className="card-node" onClick={() => select(row)}>
          <Icon name={row.card!.type} />{row.title}</button>
        {!sources.length && !unavailable && <small>{t('lib.noLinkedRaw')}</small>}
        <ul>{sources.map(({ source, pages }) => <li key={source}>
          <button className="source-node" onClick={() => evidence({ source, page: pages[0] })}>
            <Icon name="publication" />{source.slice(4)}
            {pages.length > 0 && t('lib.pagesList', { pages: pages.join(t('lib.listSep')) })}
          </button>
        </li>)}
        {unavailable && <li><small>{t('lib.someRawUnavailable')}</small></li>}
        </ul>
      </li>;
    })}</ul>
    {!rows.length && <p className="empty">{t('lib.noCardsInFilter')}</p>}
  </div>;
}

export function CapabilityMap({ rows, select, openSource, close }: {
  rows: LibraryCard[]; select(row: LibraryCard): void;
  openSource(file: string, claim: string): void; close(): void;
}) {
  const { t } = useT();
  return <div className="paper tag-map capability-map">
    <div className="row wrap"><h2>{t('cap.map')}</h2>
      <button className="push outline" onClick={close}>{t('lib.backList')}</button>
    </div>
    {!rows.length && <p className="empty">{t('lib.noCardsInFilter')}</p>}
    <ul>{rows.map(row => <li key={row.file}>
      <button className="card-node" onClick={() => select(row)}>
        <Icon name="skill_group" />{row.title}
      </button>
      {row.issue ? <small className="warn">{row.issue}</small> :
        !row.card?.claims?.length ? <small>{t('lib.noFacts')}</small> :
        <ul>{row.card.claims.map(fact => <li key={fact.id} data-capability={fact.id}>
          <CapabilityEvidence graph card={row.card!.id} fact={fact} openSource={openSource} />
        </li>)}</ul>}
    </li>)}</ul>
  </div>;
}
