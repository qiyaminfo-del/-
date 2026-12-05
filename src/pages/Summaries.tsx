import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useApp, useIsSteward } from '@/store/session';
import { Card, Chip, Empty, Loading, PageHead, Sheet } from '@/components/ui';
import { formatDateTime, relativeDay } from '@/lib/format';
import { dbMessage } from '@/lib/errors';
import { toast } from '@/components/feedback';
import { SummaryView } from '@/components/SummaryView';
import { Eye, PencilLine } from 'lucide-react';
import { parseTasks, taskKey, type ParsedTask } from '@/lib/summary';
import type { Session, Summary, SummaryStatus } from '@/lib/types';

const STATUS_LABEL: Record<SummaryStatus, string> = {
  draft: 'مسودة',
  pending_review: 'بانتظار الاعتماد',
  approved: 'معتمد',
  published: 'منشور',
};

const SKELETON = `## المحاور

-

## الفوائد

-

## الأدلة

-

## التكاليف المطلوبة

- [عبادة]
- [نشاط]
`;

interface Row extends Session {
  summary: Summary | null;
}

export default function Summaries() {
  const { profile, activeCircleId } = useApp();
  const steward = useIsSteward();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [editing, setEditing] = useState<Row | null>(null);

  const load = useCallback(async () => {
    if (!activeCircleId) return;
    setRows(null);
    const { data: sessions } = await supabase
      .from('sessions')
      .select('*')
      .eq('circle_id', activeCircleId)
      .order('held_at', { ascending: false })
      .limit(20);

    const ids = (sessions ?? []).map((s) => s.id as string);
    const { data: sums } = ids.length
      ? await supabase.from('summaries').select('*').in('session_id', ids)
      : { data: [] as Summary[] };

    const map = new Map((sums ?? []).map((s) => [s.session_id as string, s as Summary]));
    setRows(((sessions ?? []) as Session[]).map((s) => ({ ...s, summary: map.get(s.id) ?? null })));
  }, [activeCircleId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(row: Row, md: string, status: SummaryStatus) {
    const { error } = await supabase.from('summaries').upsert(
      {
        session_id: row.id,
        summary_md: md,
        status,
        by_profile_id: profile?.id ?? null,
        published_at: status === 'published' ? new Date().toISOString() : null,
        approved_by: status === 'approved' || status === 'published' ? profile?.id ?? null : null,
      },
      { onConflict: 'session_id' },
    );
    if (error) {
      // القاعدة ترفض تعديل ملخص معتمد أو منشور لغير المدير والشيخ
      toast(
        error.code === '42501' || /row-level security/i.test(error.message)
          ? 'تعذّر الحفظ. الملخص المعتمد أو المنشور لا يعدّله إلا مدير المنصة أو الشيخ.'
          : dbMessage(error),
        'error',
      );
      return;
    }
    setEditing(null);
    if (status === 'published') {
      toast('نُشر الملخص، ويراه الطلاب الآن في «الدروس»');
      // التكاليف المكتوبة في الملخص تدخل شاشة التكاليف بلا ضغطة إضافية
      await extractTasks({ ...row, summary: { ...(row.summary as Summary), summary_md: md } }, true);
    } else toast(status === 'draft' ? 'حُفظت المسودة' : 'أُرسل للاعتماد، وسيظهر للشيخ ومدير المنصة');
    await load();
  }

  /** استخراج التكاليف من سطور الملخص المعلّمة [عبادة] ونحوها. */
  async function extractTasks(row: Row, quiet = false) {
    const found = parseTasks(row.summary?.summary_md ?? '');
    if (!found.length) {
      if (!quiet) toast('لم يُعثر على سطور تكاليف. اكتبها بالصيغة: - [عبادة] ورد يومي', 'info');
      return;
    }

    // الضغط المتكرر لا يكرر التكليف: نستبعد ما أُضيف من قبل لهذه الجلسة
    const { data: existing, error: e1 } = await supabase
      .from('tasks')
      .select('type, title')
      .eq('session_id', row.id);
    if (e1) {
      toast(dbMessage(e1), 'error');
      return;
    }
    const have = new Set(((existing ?? []) as ParsedTask[]).map(taskKey));
    const fresh = found.filter((f) => !have.has(taskKey(f)));
    if (!fresh.length) {
      if (!quiet) toast('كل هذه التكاليف مضافة من قبل', 'info');
      return;
    }

    const { error } = await supabase
      .from('tasks')
      .insert(fresh.map((f) => ({ session_id: row.id, ...f, created_by: profile?.id ?? null })));
    if (error) {
      toast(dbMessage(error), 'error');
      return;
    }
    const skipped = found.length - fresh.length;
    toast(`أُضيف ${fresh.length} تكليفًا إلى شاشة التكاليف${skipped ? ` (وتُجوهل ${skipped} مكرر)` : ''}`);
  }

  if (!activeCircleId) return <Empty title="لا يوجد مجلس نشط" hint="اختر مجلسًا من الأعلى." />;
  if (rows === null) return <Loading />;
  if (!rows.length) return <Empty title="لا جلسات بعد" hint="أنشئ جلسة من «الإدارة ← الجلسات»." />;
  const pending = rows.filter((r) => r.summary?.status === 'pending_review').length;

  return (
    <>
      <PageHead title="التفريغ والملخص" sub="المستهدف: النشر خلال ٤٨ ساعة من المجلس" />
      {steward && pending > 0 && (
        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {pending === 1 ? 'ملخص واحد ينتظر اعتمادك' : `${pending} ملخصات تنتظر اعتمادك`}. افتحه، راجعه، ثم «اعتماد ونشر».
        </div>
      )}

      <div className="space-y-2">
        {rows.map((r) => {
          const st = r.summary?.status ?? 'draft';
          const late = !r.summary?.published_at && new Date(r.held_at) < new Date(Date.now() - 48 * 3600_000);
          return (
            <Card key={r.id} className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{r.title || 'مجلس'}</span>
                  <Chip tone={st === 'published' ? 'good' : st === 'draft' ? 'neutral' : 'warn'}>
                    {STATUS_LABEL[st]}
                  </Chip>
                  {late && <Chip tone="bad">تأخر النشر</Chip>}
                </div>
                <p className="mt-0.5 text-xs text-ink-soft">
                  {formatDateTime(r.held_at)} · {relativeDay(r.held_at)}
                </p>
              </div>

              {r.summary?.summary_md && steward && (
                <button className="btn-ghost px-3 py-2 text-xs" onClick={() => void extractTasks(r)}>
                  استخراج التكاليف
                </button>
              )}
              <button className="btn-primary px-3 py-2 text-xs" onClick={() => setEditing(r)}>
                {r.summary ? 'تحرير' : 'كتابة'}
              </button>
            </Card>
          );
        })}
      </div>

      {editing && (
        <Editor row={editing} steward={steward} onClose={() => setEditing(null)} onSave={save} />
      )}
    </>
  );
}

function Editor({
  row,
  steward,
  onClose,
  onSave,
}: {
  row: Row;
  steward: boolean;
  onClose: () => void;
  onSave: (row: Row, md: string, status: SummaryStatus) => Promise<void>;
}) {
  const [md, setMd] = useState(row.summary?.summary_md || SKELETON);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = !steward && (row.summary?.status === 'approved' || row.summary?.status === 'published');

  const go = async (status: SummaryStatus) => {
    setBusy(true);
    await onSave(row, md, status);
    setBusy(false);
  };

  return (
    <Sheet open onClose={onClose} title={row.title || `ملخص ${formatDateTime(row.held_at)}`}>
      <div role="tablist" aria-label="عرض الملخص" className="mb-3 flex gap-1 rounded-xl border border-line bg-stone-50 p-1">
        {[
          { k: false, label: 'كتابة', Icon: PencilLine },
          { k: true, label: 'معاينة كما يراه الطالب', Icon: Eye },
        ].map(({ k, label, Icon }) => (
          <button
            key={label}
            role="tab"
            aria-selected={preview === k}
            onClick={() => setPreview(k)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-sm transition ${
              preview === k ? 'bg-white font-semibold text-brand-700 shadow-card' : 'text-ink-soft'
            }`}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>

      {preview ? (
        <div className="min-h-72 rounded-2xl border border-line p-4">
          <SummaryView md={md} />
        </div>
      ) : (
        <>
          <textarea
            className="field min-h-72 text-[15px] leading-8"
            value={md}
            maxLength={100000}
            readOnly={locked}
            onChange={(e) => setMd(e.target.value)}
          />
          <p className="mt-1.5 text-xs leading-6 text-ink-soft">
            العناوين تبدأ بـ ## والنقاط بـ -. اكتب كل تكليف في سطر: <span dir="ltr">- [عبادة] ورد يومي</span>
            {' '}(أو نشاط، مبادرة، بحث)، فيُضاف لشاشة التكاليف عند النشر.
          </p>
        </>
      )}

      {locked ? (
        <p className="mt-4 rounded-xl bg-stone-50 p-3 text-sm text-ink-soft">
          هذا الملخص {row.summary?.status === 'published' ? 'منشور' : 'معتمد'}، وتعديله للشيخ ومدير المنصة فقط.
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button className="btn-ghost" disabled={busy} onClick={() => void go('draft')}>
            حفظ مسودة
          </button>
          {steward ? (
            <button className="btn-primary" disabled={busy} onClick={() => void go('published')}>
              اعتماد ونشر
            </button>
          ) : (
            <button className="btn-primary" disabled={busy} onClick={() => void go('pending_review')}>
              إرسال للاعتماد
            </button>
          )}
        </div>
      )}
    </Sheet>
  );
}
