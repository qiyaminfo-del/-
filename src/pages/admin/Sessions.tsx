import { useCallback, useEffect, useState } from 'react';
import { CalendarPlus, PencilLine, PlayCircle, Repeat, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { dbMessage } from '@/lib/errors';
import { ask, toast } from '@/components/feedback';
import { Card, Chip, Empty, Loading, Sheet } from '@/components/ui';
import { formatDateTime, relativeDay } from '@/lib/format';
import { ONGOING_MS } from '@/lib/sessions';
import type { Session } from '@/lib/types';

/** قيمة حقل datetime-local من ISO بالتوقيت المحلي */
export function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** مواعيد متكررة أسبوعيًا بدءًا من موعد، بعدد مرات (١ = موعد واحد) */
export function weeklyDates(firstIso: string, count: number): string[] {
  const first = new Date(firstIso);
  return Array.from({ length: Math.max(1, Math.min(count, 26)) }, (_, i) => {
    const d = new Date(first);
    d.setDate(d.getDate() + 7 * i);
    return d.toISOString();
  });
}

export function isSafeUrl(v: string): boolean {
  return /^https?:\/\/\S+$/i.test(v.trim());
}

export default function Sessions({ circleId }: { circleId: string }) {
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [editing, setEditing] = useState<Session | 'new' | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('sessions')
      .select('*')
      .eq('circle_id', circleId)
      .order('held_at', { ascending: false })
      .limit(40);
    setSessions((data ?? []) as Session[]);
  }, [circleId]);

  useEffect(() => {
    setSessions(null);
    void load();
  }, [load]);

  if (sessions === null) return <Loading />;

  const now = Date.now();
  const upcoming = sessions.filter((s) => new Date(s.held_at).getTime() >= now - ONGOING_MS).reverse();
  const past = sessions.filter((s) => new Date(s.held_at).getTime() < now - ONGOING_MS);

  const card = (s: Session) => (
    <Card key={s.id} className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate font-semibold">
          {s.title || 'مجلس'}
          {s.recording_url && <PlayCircle size={15} className="shrink-0 text-brand-500" aria-label="له تسجيل" />}
        </p>
        <p className="text-xs text-ink-soft">
          {formatDateTime(s.held_at)} · {relativeDay(s.held_at)}
        </p>
      </div>
      <Chip tone={s.status === 'closed' ? 'neutral' : 'good'}>
        {s.status === 'closed' ? 'مغلق' : s.status === 'open' ? 'جارٍ' : 'مجدول'}
      </Chip>
      <button
        onClick={() => setEditing(s)}
        aria-label={`تعديل ${s.title || 'المجلس'}`}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-ink-faint transition hover:bg-stone-100 hover:text-ink"
      >
        <PencilLine size={17} />
      </button>
    </Card>
  );

  return (
    <>
      <button className="btn-primary mb-4" onClick={() => setEditing('new')}>
        <CalendarPlus size={17} />
        جلسة جديدة
      </button>
      {sessions.length === 0 ? (
        <Empty title="لا جلسات" hint="أنشئ جلسة ليبدأ التواصل والحضور. يمكنك جدولة أسابيع قادمة دفعة واحدة." />
      ) : (
        <>
          <h3 className="mb-2 text-sm font-semibold text-ink-soft">القادمة</h3>
          {upcoming.length ? (
            <div className="mb-6 space-y-2">{upcoming.map(card)}</div>
          ) : (
            <p className="mb-6 rounded-2xl border border-dashed border-line p-4 text-sm text-ink-soft">
              لا جلسة قادمة. أنشئ الجلسة القادمة ليبدأ مسؤول التواصل تأكيد الحضور.
            </p>
          )}
          {past.length > 0 && (
            <>
              <h3 className="mb-2 text-sm font-semibold text-ink-soft">السابقة</h3>
              <div className="space-y-2">{past.map(card)}</div>
            </>
          )}
        </>
      )}
      {editing && (
        <SessionSheet
          circleId={circleId}
          session={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      )}
    </>
  );
}

function SessionSheet({
  circleId,
  session,
  onClose,
  onSaved,
}: {
  circleId: string;
  session: Session | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(session?.title ?? '');
  const [when, setWhen] = useState(session ? toLocalInput(session.held_at) : '');
  const [repeat, setRepeat] = useState(1);
  const [recording, setRecording] = useState(session?.recording_url ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (!when) return setErr('حدد موعد المجلس.');
    const iso = new Date(when).toISOString();
    if (recording.trim() && !isSafeUrl(recording)) return setErr('رابط التسجيل يبدأ بـ https://');
    setBusy(true);
    const base = { title: title.trim().slice(0, 200) || null, recording_url: recording.trim() || null };
    const { error } = session
      ? await supabase.from('sessions').update({ ...base, held_at: iso }).eq('id', session.id)
      : await supabase
          .from('sessions')
          .insert(weeklyDates(iso, repeat).map((held_at) => ({ ...base, circle_id: circleId, held_at, status: 'scheduled' })));
    setBusy(false);
    if (error) return setErr(dbMessage(error));
    toast(session ? 'حُفظ التعديل' : repeat > 1 ? `أُنشئت ${repeat} جلسات أسبوعية` : 'أُنشئت الجلسة');
    onSaved();
  }

  async function remove() {
    if (!session) return;
    const ok = await ask({
      title: `حذف «${session.title || 'المجلس'}»؟`,
      body: 'يُحذف معها كشف حضورها وسجل التواصل وتكاليفها وملخصها نهائيًا. إن تأجل المجلس فعدّل موعده بدل الحذف.',
      confirm: 'حذف نهائي',
      danger: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('sessions').delete().eq('id', session.id);
    if (error) return setErr(dbMessage(error));
    toast('حُذفت الجلسة');
    onSaved();
  }

  return (
    <Sheet open onClose={onClose} title={session ? 'تعديل الجلسة' : 'جلسة جديدة'}>
      <label className="label" htmlFor="ns-title">
        عنوان المجلس (اختياري)
      </label>
      <input
        id="ns-title"
        className="field"
        maxLength={200}
        placeholder="مثال: مجلس السيرة النبوية"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <label className="label mt-4" htmlFor="ns-when">
        الموعد
      </label>
      <input id="ns-when" className="field" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />

      {!session && (
        <>
          <label className="label mt-4 flex items-center gap-1.5" htmlFor="ns-repeat">
            <Repeat size={14} />
            التكرار أسبوعيًا
          </label>
          <select id="ns-repeat" className="field" value={repeat} onChange={(e) => setRepeat(Number(e.target.value))}>
            <option value={1}>مرة واحدة</option>
            {[4, 8, 12].map((n) => (
              <option key={n} value={n}>
                {n} أسابيع في نفس اليوم والوقت
              </option>
            ))}
          </select>
        </>
      )}

      <label className="label mt-4" htmlFor="ns-rec">
        رابط التسجيل (اختياري)
      </label>
      <input
        id="ns-rec"
        className="field"
        type="url"
        maxLength={500}
        dir="ltr"
        placeholder="https://…"
        value={recording}
        onChange={(e) => setRecording(e.target.value)}
      />
      <p className="mt-1 text-xs text-ink-faint">يظهر للطلاب في «الدروس» بجوار ملخص المجلس.</p>

      {err && <p className="mt-3 text-sm text-rose-700">{err}</p>}
      <button className="btn-primary mt-4 w-full" disabled={busy} onClick={() => void submit()}>
        {busy ? 'جارٍ الحفظ…' : session ? 'حفظ التعديل' : 'إنشاء'}
      </button>
      {session && (
        <button className="btn mt-2 w-full text-rose-700 hover:bg-rose-50" onClick={() => void remove()}>
          <Trash2 size={16} />
          حذف الجلسة
        </button>
      )}
    </Sheet>
  );
}
