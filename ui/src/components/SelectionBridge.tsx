import type { Selection } from './OutlineTree.js';
import { useT } from '../i18n.js';
import type { Message } from '../i18n.js';

export function SelectionBridge({ slug, selected, context, report }: {
  slug: string; selected: Selection; context?: (text: string) => Promise<void>;
  report: (message: Message) => void;
}) {
  const { t } = useT();
  // The prompt is addressed to the agent, so it stays in English whatever the Studio language.
  const instruction = `Revise only ${selected.id} in variants/${slug}/content.yaml. Keep its stable ID and leave layout.yaml untouched.\n\nCurrent text: ${selected.text}`;
  return <div className="selection">
    <p>{selected.text}</p>
    <div className="selection-actions">
      <button onClick={async () => {
        try {
          await navigator.clipboard.writeText(instruction);
          report({ key: 'sel.copied' });
        } catch {
          report({ raw: instruction });
        }
      }}>{t('sel.copy')}</button>
      {context && <button onClick={async () => {
        try {
          await context(instruction);
          report({ key: 'sel.sent' });
        } catch {
          report({ key: 'sel.rejected' });
        }
      }}>{t('sel.send')}</button>}
    </div>
  </div>;
}
