import { useCallback, useEffect, useMemo, useState } from 'react';
import { PencilLine, Plus, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fetchAll, selectIn } from '@/lib/query';
import { dbMessage } from '@/lib/errors';
import { toast, ask } from '@/components/feedback';
import { useApp, useIsSteward } from '@/store/session';
import { useSessionChoice, useTemplates } from '@/hooks/useSessions';
import { Chip, Empty, Loading, PageHead, SearchBox, SessionPicker, Sheet, Stat, matchesName } from '@/components/ui';
import { fillTemplate, isValidPhone, openWhatsApp } from '@/lib/whatsapp';
import {
  PROGRESS_LABEL,
  REASON_LABEL,
  TASK_TYPE_LABEL,
  type ProgressState,
  type Profile,
  type ReasonCode,
  type Task,
  type TaskProgress,
  type TaskType,
} from '@/lib/types';

const CELL: Record<ProgressState, string> = {
  done: 'bg-emerald-500 text-white',
  partial: 'bg-amber-400 text-white',
  stalled: 'bg-rose-500 text-white',
  not_started: 'bg-stone-200 text-ink-soft',
};

type StateFilter = 'all' | 'stalled' | 'none' | 'done';

export default function Tasks() {
  const { profile, activeCircleId, circles, roles } = useApp();
  const steward = useIsSteward();
  const canEdit = steward || roles.some((r) => r.role === 'tasks_officer' && r.circle_id === activeCircleId);
  const { session, sessions, choose, loading: sessLoading, reload: reloadSessions } = useSessionChoice('tasks');
  const templates = useTemplates();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [students, setStudents] = useState<Profile[]>([]);
  const [progress, setProgress] = useState<Map<string, TaskProgress>>(new Map());
  const [loading, setLoading] = useState(true);
  const [cell, setCell] = useState<{ task: Task; student: Profile } | null>(null);
  const [editing, setEditing] = useState<Task | 'new' | null>(null);
  const [q, setQ] = useState('');
  const [only, setOnly] = useState<StateFilter>('all');

  const circle = circles.find((c) => c.id === activeCircleId);
  const key = (t: string, s: string) => `${t}|${s}`;

  const load = useCallback(async () => {
    if (!activeCircleId || !session) {
      setLoading(false);
      return;
    }
    setLoading(true);

    const [{ data: taskRows }, enrolled] = await Promise.all([
      supabase.from('tasks').select('*').eq('session_id', session.id).order('created_at'),
      fetchAll<{ student_id: string }>(() =>
        supabase.from('enrollments').select('id, student_id').eq('circle_id', activeCircleId),
      ),
    ]);

    const ids = enrolled.map((e) => e.student_id);
    const [people, prog] = await Promise.all([
      selectIn<Profile>('profiles', '*', 'id', ids),
      selectIn<TaskProgress>(
        'task_progress',
        '*',
        'task_id',
        (taskRows ?? []).map((t) => t.id as string),
      ),
    ]);

    const map = new Map<string, TaskProgress>();
    for (const p of prog) map.set(key(p.task_id, p.student_id), p);

    setTasks((taskRows ?? []) as Task[]);
    setStudents(people.sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar')));
    setProgress(map);
    setLoading(false);
  }, [activeCircleId, session]);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    const cells = tasks.length * students.length;
    let done = 0;
    let stalled = 0;
    let none = 0;
    for (const t of tasks)
      for (const s of students) {
        const p = progress.get(key(t.id, s.id));
        if (!p || p.state === 'not_started') none += 1;
        else if (p.state === 'done') done += 1;
        else if (p.state === 'stalled') stalled += 1;
      }
    return { cells, done, stalled, none };
  }, [tasks, students, progress]);

  async function setState(task: Task, student: Profile, state: ProgressState, reason?: ReasonCode) {
    const { error } = await supabase.from('task_progress').upsert(
      {
        task_id: task.id,
        student_id: student.id,
        state,
        percent: state === 'done' ? 100 : state === 'partial' ? 50 : 0,
        // السبب يخص التعثر وحده؛ لا يبقى عالقًا بعد الإنجاز
        reason: state === 'stalled' ? (reason ?? null) : null,
        updated_by: profile?.id ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'task_id,student_id' },
    );
    if (error) toast(dbMessage(error), 'error');
    setCell(null);
    await load();
  }

  const stateOf = (t: Task, s: Profile): ProgressState => progress.get(key(t.id, s.id))?.state ?? 'not_started';
  const shown = students.filter(
    (s) =>
      matchesName(s.full_name, q) &&
      (only === 'all' ||
        tasks.some((t) => {
          const st = stateOf(t, s);
          return only === 'none' ? st === 'not_started' : st === only;
        })),
  );

  if (sessLoading) return <Loading />;
  if (!session)
    return <Empty title="لا توجد جلسات بعد" hint="التكاليف تُربط بمجلس. أنشئ جلسة من «الإدارة ← الجلسات» أولًا." />;

  const addButton = canEdit && (
    <button className="btn-primary" onClick={() => setEditing('new')}>
      <Plus size={17} />
      تكليف
    </button>
  );

  const sheet = editing && (
    <TaskSheet
      task={editing === 'new' ? null : editing}
      sessionId={session.id}
      authorId={profile?.id ?? null}
      canDelete={steward}
      onClose={() => setEditing(null)}
      onSaved={() => {
        setEditing(null);
        void load();
        void reloadSessions();
      }}
    />
  );

  return (
    <>
      <PageHead title="متابعة التكاليف" sub="اضغط خلية لتسجيل الحالة أو سؤال الطالب" action={addButton} />
      <SessionPicker sessions={sessions} value={session.id} onChange={choose} label="تكاليف" />

      {loading ? (
        <Loading />
      ) : !tasks.length ? (
        <Empty
          title="لا تكاليف لهذا المجلس بعد"
          hint={
            canEdit
              ? 'أضفها بزر «تكليف» أعلاه، أو اكتبها في ملخص الدرس واضغط «استخراج التكاليف».'
              : 'يضيفها الشيخ أو مسؤول التكاليف، أو تُستخرج تلقائيًا من ملخص الدرس.'
          }
        />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-3 gap-2">
            <Stat label="منجز" value={stats.done} tone="good" onClick={() => setOnly(only === 'done' ? 'all' : 'done')} />
            <Stat
              label="متعثر"
              value={stats.stalled}
              tone="bad"
              onClick={() => setOnly(only === 'stalled' ? 'all' : 'stalled')}
            />
            <Stat label="لم يُسجَّل" value={stats.none} onClick={() => setOnly(only === 'none' ? 'all' : 'none')} />
          </div>

          <SearchBox value={q} onChange={setQ} placeholder="ابحث عن طالب" />
          {only !== 'all' && (
            <div className="mb-3 flex items-center gap-2 text-sm text-ink-soft">
              يعرض من عنده تكليف «{PROGRESS_LABEL[only === 'none' ? 'not_started' : only]}» فقط
              <button className="font-semibold text-brand-700 underline" onClick={() => setOnly('all')}>
                عرض الكل
              </button>
            </div>
          )}

          <div className="scroll-x card p-0">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-line">
                  <th className="sticky start-0 z-10 bg-white p-3 text-start font-semibold">الطالب</th>
                  {tasks.map((t) => (
                    <th key={t.id} className="min-w-28 p-2 text-center font-semibold">
                      {canEdit ? (
                        <button
                          onClick={() => setEditing(t)}
                          className="group w-full rounded-lg px-1.5 py-1 hover:bg-stone-50"
                          title="تعديل التكليف"
                        >
                          <span className="flex items-center justify-center gap-1">
                            <span className="truncate">{t.title}</span>
                            <PencilLine size={12} className="shrink-0 text-ink-faint group-hover:text-brand-600" />
                          </span>
                          <span className="mt-0.5 block text-[11px] font-normal text-ink-faint">
                            {TASK_TYPE_LABEL[t.type]}
                          </span>
                        </button>
                      ) : (
                        <>
                          <div className="truncate">{t.title}</div>
                          <div className="mt-0.5 text-[11px] font-normal text-ink-faint">{TASK_TYPE_LABEL[t.type]}</div>
                        </>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((s) => (
                  <tr key={s.id} className="border-b border-line last:border-0">
                    <td className="sticky start-0 z-10 bg-white p-3 font-medium">
                      <span className="block max-w-36 truncate">{s.full_name}</span>
                    </td>
                    {tasks.map((t) => {
                      const state = stateOf(t, s);
                      return (
                        <td key={t.id} className="p-2 text-center">
                          <button
                            onClick={() => setCell({ task: t, student: s })}
                            aria-label={`${s.full_name}: ${t.title}، ${PROGRESS_LABEL[state]}`}
                            className={`h-9 w-full rounded-lg text-xs font-medium transition active:scale-95 ${CELL[state]}`}
                          >
                            {PROGRESS_LABEL[state]}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {!shown.length && (
                  <tr>
                    <td colSpan={tasks.length + 1} className="p-6 text-center text-sm text-ink-soft">
                      لا أحد يطابق البحث.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {cell && (
        <CellSheet
          task={cell.task}
          student={cell.student}
          current={progress.get(key(cell.task.id, cell.student.id)) ?? null}
          circleName={circle?.name ?? ''}
          askTemplate={templates.find((t) => t.key === 'task')?.body ?? null}
          onClose={() => setCell(null)}
          onSet={setState}
        />
      )}
      {sheet}
    </>
  );
}

const TYPES = Object.keys(TASK_TYPE_LABEL) as TaskType[];

function TaskSheet({
  task,
  sessionId,
  authorId,
  canDelete,
  onClose,
  onSaved,
}: {
  task: Task | null;
  sessionId: string;
  authorId: string | null;
  canDelete: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [type, setType] = useState<TaskType>(task?.type ?? 'worship');
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    if (!title.trim()) return setErr('اكتب عنوان التكليف.');
    setBusy(true);
    setErr(null);
    const row = { type, title: title.trim().slice(0, 300), description: description.trim().slice(0, 2000) || null };
    const { error } = task
      ? await supabase.from('tasks').update(row).eq('id', task.id)
      : await supabase.from('tasks').insert({ ...row, session_id: sessionId, created_by: authorId });
    setBusy(false);
    if (error) return setErr(dbMessage(error));
    toast(task ? 'حُفظ التعديل' : 'أُضيف التكليف');
    onSaved();
  }

  async function remove() {
    if (!task) return;
    const ok = await ask({
      title: `حذف «${task.title}»؟`,
      body: 'يُحذف معه ما سُجّل من إنجاز الطلاب فيه، ولا يمكن التراجع.',
      confirm: 'حذف التكليف',
      danger: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('tasks').delete().eq('id', task.id);
    if (error) return setErr(dbMessage(error));
    toast('حُذف التكليف');
    onSaved();
  }

  return (
    <Sheet open onClose={onClose} title={task ? 'تعديل التكليف' : 'تكليف جديد'}>
      <p className="label">النوع</p>
      <div className="mb-4 grid grid-cols-4 gap-1.5">
        {TYPES.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={type === t}
            onClick={() => setType(t)}
            className={`rounded-xl py-2.5 text-sm font-medium transition ${
              type === t ? 'bg-brand-600 text-white' : 'border border-line bg-white text-ink-soft hover:bg-stone-50'
            }`}
          >
            {TASK_TYPE_LABEL[t]}
          </button>
        ))}
      </div>
      <label className="label" htmlFor="task-title">
        العنوان
      </label>
      <input
        id="task-title"
        className="field"
        maxLength={300}
        placeholder="مثال: ورد يومي من سورة البقرة"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <label className="label mt-4" htmlFor="task-desc">
        تفاصيل (اختياري)
      </label>
      <textarea
        id="task-desc"
        className="field min-h-20"
        maxLength={2000}
        placeholder="مثال: صفحتان بعد الفجر"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      {err && <p className="mt-3 text-sm text-rose-700">{err}</p>}
      <button className="btn-primary mt-4 w-full" disabled={busy} onClick={() => void save()}>
        {busy ? 'جارٍ الحفظ…' : task ? 'حفظ التعديل' : 'إضافة التكليف'}
      </button>
      {task && canDelete && (
        <button className="btn mt-2 w-full text-rose-700 hover:bg-rose-50" onClick={() => void remove()}>
          <Trash2 size={16} />
          حذف التكليف
        </button>
      )}
    </Sheet>
  );
}

function CellSheet({
  task,
  student,
  current,
  circleName,
  askTemplate,
  onClose,
  onSet,
}: {
  task: Task;
  student: Profile;
  current: TaskProgress | null;
  circleName: string;
  askTemplate: string | null;
  onClose: () => void;
  onSet: (t: Task, s: Profile, state: ProgressState, reason?: ReasonCode) => Promise<void>;
}) {
  const [reason, setReason] = useState<ReasonCode | undefined>(current?.reason ?? undefined);

  return (
    <Sheet open onClose={onClose} title={student.full_name}>
      <div className="mb-4">
        <Chip tone="info">{TASK_TYPE_LABEL[task.type]}</Chip>
        <p className="mt-2 font-semibold">{task.title}</p>
        {task.description && <p className="mt-1 text-sm text-ink-soft">{task.description}</p>}
      </div>

      <p className="label">الحالة</p>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn bg-emerald-600 py-3 text-white" onClick={() => void onSet(task, student, 'done')}>
          منجز
        </button>
        <button className="btn bg-amber-500 py-3 text-white" onClick={() => void onSet(task, student, 'partial')}>
          جزئي
        </button>
        <button
          className="btn bg-rose-500 py-3 text-white"
          onClick={() => void onSet(task, student, 'stalled', reason)}
        >
          متعثر
        </button>
        <button className="btn-ghost py-3" onClick={() => void onSet(task, student, 'not_started')}>
          إعادة تصفير
        </button>
      </div>

      <p className="label mt-5">سبب التعثر (يُفيد الشيخ أكثر من الرقم نفسه)</p>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(REASON_LABEL) as ReasonCode[]).map((r) => (
          <button
            key={r}
            onClick={() => setReason(r)}
            className={`chip border ${
              reason === r ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-line bg-white'
            }`}
          >
            {REASON_LABEL[r]}
          </button>
        ))}
      </div>

      {isValidPhone(student.phone) && askTemplate && (
        <button
          className="btn-wa mt-5 w-full"
          onClick={() =>
            openWhatsApp(
              student.phone!,
              fillTemplate(askTemplate, { اسم_الطالب: student.full_name, اسم_المجلس: circleName }),
            )
          }
        >
          سؤاله على واتساب
        </button>
      )}
    </Sheet>
  );
}
