/**
 * «الدروس»: ملخصات المجالس المنشورة لكل من في المجلس (الطالب والفريق)، مع رابط التسجيل إن وُجد.
 * القاعدة لا تُرجع للطالب إلا الملخص المنشور، فلا يرى المسودات أبدًا.
 */
import { useCallback, useEffect, useState } from 'react';
import { BookOpen, ChevronLeft, PlayCircle, Share2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useApp } from '@/store/session';
import { Empty, Loading, PageHead, SearchBox, Sheet, matchesName } from '@/components/ui';
import { SummaryView } from '@/components/SummaryView';
import { toast } from '@/components/feedback';
import { formatDate, relativeDay } from '@/lib/format';
import type { Session, Summary } from '@/lib/types';

interface Lesson {
  session: Session;
  summary: Summary;
}

export default function Lessons() {
  const activeCircleId = useApp((s) => s.activeCircleId);
  const [lessons, setLessons] = useState<Lesson[] | null>(null);
  const [open, setOpen] = useState<Lesson | null>(null);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    if (!activeCircleId) return setLessons([]);
    setLessons(null);
    const { data: sessions } = await supabase
      .from('sessions')
      .select('*')
      .eq('circle_id', activeCircleId)
      .order('held_at', { ascending: false })
      .limit(60);
    const list = (sessions ?? []) as Session[];
    const ids = list.map((s) => s.id);
    const { data: sums } = ids.length
      ? await supabase.from('summaries').select('*').in('session_id', ids).eq('status', 'published')
      : { data: [] as Summary[] };
    const map = new Map(((sums ?? []) as Summary[]).map((s) => [s.session_id, s]));
    setLessons(list.filter((s) => map.has(s.id)).map((s) => ({ session: s, summary: map.get(s.id)! })));
  }, [activeCircleId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (lessons === null) return <Loading />;

  const shown = lessons.filter(
    (l) => matchesName(l.session.title, q) || matchesName(l.summary.summary_md ?? '', q),
  );

  return (
    <>
      <PageHead title="الدروس" sub="ملخص كل مجلس بعد اعتماده: المحاور والفوائد والتكاليف" />

      {lessons.length === 0 ? (
        <Empty
          icon={BookOpen}
          title="لا ملخصات منشورة بعد"
          hint="بعد كل مجلس يُكتب ملخصه ويُعتمد، فيظهر هنا لتراجعه في أي وقت."
        />
      ) : (
        <>
          {lessons.length > 4 && <SearchBox value={q} onChange={setQ} placeholder="ابحث في الدروس" />}
          <div className="space-y-2.5">
            {shown.map((l, i) => (
              <button
                key={l.session.id}
                onClick={() => setOpen(l)}
                style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
                className="card-link flex w-full items-center gap-4 p-4 text-start animate-rise"
              >
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-200">
                  <BookOpen size={22} strokeWidth={1.7} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{l.session.title || 'مجلس'}</p>
                  <p className="mt-0.5 text-sm text-ink-soft">
                    {formatDate(l.session.held_at)} · {relativeDay(l.session.held_at)}
                  </p>
                </div>
                {l.session.recording_url && <PlayCircle size={18} className="shrink-0 text-brand-500" aria-label="فيه تسجيل" />}
                <ChevronLeft size={18} className="shrink-0 text-ink-faint" />
              </button>
            ))}
            {!shown.length && <p className="py-6 text-center text-sm text-ink-soft">لا درس يطابق البحث.</p>}
          </div>
        </>
      )}

      {open && <LessonSheet lesson={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function LessonSheet({ lesson, onClose }: { lesson: Lesson; onClose: () => void }) {
  const { session, summary } = lesson;
  const title = session.title || 'مجلس';
  const url = session.recording_url && /^https?:\/\//i.test(session.recording_url) ? session.recording_url : null;

  async function share() {
    const text = `${title} · ${formatDate(session.held_at)}\n\n${summary.summary_md ?? ''}`;
    try {
      if (navigator.share) await navigator.share({ title, text });
      else {
        await navigator.clipboard.writeText(text);
        toast('نُسخ الملخص، الصقه حيث تشاء');
      }
    } catch {
      /* ألغى المشاركة */
    }
  }

  return (
    <Sheet open onClose={onClose} title={title}>
      <p className="-mt-3 mb-5 text-sm text-ink-soft">{formatDate(session.held_at)}</p>
      {url && (
        <a href={url} target="_blank" rel="noopener noreferrer" className="btn-primary mb-5 w-full">
          <PlayCircle size={18} />
          استمع للتسجيل
        </a>
      )}
      <SummaryView md={summary.summary_md ?? ''} />
      <button className="btn-ghost mt-6 w-full" onClick={() => void share()}>
        <Share2 size={16} />
        مشاركة الملخص
      </button>
    </Sheet>
  );
}
