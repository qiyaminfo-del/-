/**
 * عرض ملخص الدرس للقارئ: عناوين «##» وقوائم «-» وفقرات، ونوع التكليف «[عبادة]» شارةً ملونة.
 * نصّ خالص بلا أي HTML خام، فلا يمكن لأي ملخص أن يحقن شيئًا في الصفحة.
 */
import { Fragment, type ReactNode } from 'react';

export type Block =
  | { kind: 'h'; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'p'; text: string };

/** يحوّل نص الملخص إلى كتل، ويُسقط البنود الفارغة التي يتركها القالب («- [عبادة]» بلا عنوان) */
export function parseSummary(md: string): Block[] {
  const out: Block[] = [];
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const h = line.match(/^#{1,6}\s*(.+)$/);
    if (h) {
      out.push({ kind: 'h', text: h[1].trim() });
      continue;
    }
    const li = line.match(/^[-*•]\s*(.*)$/);
    if (li) {
      const text = li[1].trim();
      if (!text || /^\[[^\]]+\]$/.test(text)) continue;
      const last = out[out.length - 1];
      if (last?.kind === 'ul') last.items.push(text);
      else out.push({ kind: 'ul', items: [text] });
      continue;
    }
    out.push({ kind: 'p', text: line });
  }
  // عنوان بلا محتوى تحته (قالب لم يُملأ) لا يُعرض
  return out.filter((b, i) => b.kind !== 'h' || (out[i + 1] && out[i + 1].kind !== 'h'));
}

function inline(text: string): ReactNode {
  const m = text.match(/^\[([^\]]+)\]\s*(.*)$/);
  if (!m) return text;
  return (
    <>
      <span className="chip me-1.5 bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200">{m[1]}</span>
      {m[2]}
    </>
  );
}

export function SummaryView({ md }: { md: string }) {
  const blocks = parseSummary(md);
  if (!blocks.length) return <p className="text-sm text-ink-soft">لم يُكتب في هذا الملخص شيء بعد.</p>;
  return (
    <div className="space-y-3 text-[15px] leading-8 text-ink">
      {blocks.map((b, i) => (
        <Fragment key={i}>
          {b.kind === 'h' && <h3 className="display pt-2 text-lg text-brand-800 first:pt-0">{b.text}</h3>}
          {b.kind === 'p' && <p>{b.text}</p>}
          {b.kind === 'ul' && (
            <ul className="space-y-1.5">
              {b.items.map((it, k) => (
                <li key={k} className="flex gap-2.5">
                  <span className="mt-[13px] h-1.5 w-1.5 shrink-0 rounded-full bg-gold-400" />
                  <span>{inline(it)}</span>
                </li>
              ))}
            </ul>
          )}
        </Fragment>
      ))}
    </div>
  );
}
