import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { fetchAll, selectIn } from '@/lib/query';
import { dbMessage } from '@/lib/errors';
import { toast } from '@/components/feedback';
import { useApp, useIsEnrolled, useIsSteward } from '@/store/session';
import { useCurrentSession } from '@/hooks/useSessions';
import {
  ArrowLeft,
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  Hourglass,
  ChartColumn,
  Check,
  ClipboardCheck,
  ListChecks,
  MapPin,
  NotebookPen,
  PhoneCall,
  Sparkles,
  UsersRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Card, Chip, Empty, Loading, PageHead } from '@/components/ui';
import { firstName, formatDate, formatDateTime, formatNumber, formatTime, relativeDay } from '@/lib/format';
import { studentsInScope } from '@/lib/scope';
import { ROLE_LABEL, TASK_TYPE_LABEL, type ProgressState, type Session, type Task } from '@/lib/types';
import { ONGOING_MS, pickTasksSession } from '@/lib/sessions';
import { updateWidget, type WidgetItem } from '@/lib/nativeApp';

const DUTY_ICON: Record<string, LucideIcon> = {
  '/my-list': PhoneCall,
  '/attendance': ClipboardCheck,
  '/fees': Wallet,
  '/tasks': ListChecks,
  '/summaries': NotebookPen,
  '/report': ChartColumn,
  '/wird': BookOpenCheck,
  '/lessons': BookOpen,
  '/team': UsersRound,
};

const TONE_BOX = {
  bad: 'bg-rose-50 text-rose-700 ring-rose-200',
  warn: 'bg-amber-50 text-amber-700 ring-amber-200',
  good: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  neutral: 'bg-brand-50 text-brand-700 ring-brand-200',
};

interface Duty {
  to: string;
  title: string;
  detail: string;
  tone: 'bad' | 'warn' | 'good' | 'neutral';
}

export default function Home() {
  const { profile, roles, circles, activeCircleId } = useApp();
  const steward = useIsSteward();
  const enrolled = useIsEnrolled();
  const { session } = useCurrentSession();
  const [duties, setDuties] = useState<Duty[] | null>(null);
  const [myTasks, setMyTasks] = useState<(Task & { state: ProgressState })[]>([]);
  const [tasksFrom, setTasksFrom] = useState<Session | null>(null);

  const load = useCallback(async () => {
    if (!profile || !activeCircleId) {
      setDuties([]);
      return;
    }
    setDuties(null);
    const out: Duty[] = [];
    const mine = new Set(roles.filter((r) => r.circle_id === activeCircleId).map((r) => r.role));

    // تكاليف الطالب نفسه: تكاليف آخر مجلس انعقد وعليه تكاليف (تُستخرج من ملخصه بعد انعقاده)
    let mine2: (Task & { state: ProgressState })[] = [];
    const { data: recent } = await supabase
      .from('sessions')
      .select('*')
      .eq('circle_id', activeCircleId)
      .order('held_at', { ascending: false })
      .limit(12);
    const recentList = (recent ?? []) as Session[];
    const recentIds = recentList.map((s) => s.id);
    const { data: withTasks } = recentIds.length
      ? await supabase.from('tasks').select('*').in('session_id', recentIds)
      : { data: [] as Task[] };
    const allTasks = (withTasks ?? []) as Task[];
    const taskSession = pickTasksSession(recentList, new Set(allTasks.map((t) => t.session_id)));
    const tasks = taskSession ? allTasks.filter((t) => t.session_id === taskSession.id) : [];
    const contactRole = roles.find((r) => r.role === 'contact_officer' && r.circle_id === activeCircleId);
    if ((contactRole || steward) && session) {
      // المسؤول: نطاقه (بالاسم والمجموعة وكل المجلس). الشيخ والمدير: كل طلاب المجلس
      const scope = contactRole
        ? await studentsInScope(contactRole.id, activeCircleId)
        : (
            await fetchAll<{ student_id: string }>(() =>
              supabase.from('enrollments').select('id, student_id').eq('circle_id', activeCircleId),
            )
          ).map((e) => e.student_id);
      const done = await fetchAll<{ student_id: string }>(() =>
        supabase.from('contacts_log').select('id, student_id').eq('session_id', session.id),
      );
      const doneSet = new Set(done.map((d) => d.student_id));
      const left = scope.filter((id) => !doneSet.has(id)).length;
      out.push({
        to: '/my-list',
        title: 'قائمتي — التواصل والتأكيد',
        detail: !scope.length
          ? 'لا طلاب في النطاق بعد'
          : left
            ? `${formatNumber(left)} من ${formatNumber(scope.length)} لم يُتواصل معهم بعد`
            : 'اكتمل التواصل مع الجميع',
        tone: left ? 'bad' : 'good',
      });
    }

    if ((mine.has('attendance_officer') || steward) && session) {
      const { count: marked } = await supabase
        .from('attendance')
        .select('id', { count: 'exact', head: true })
        .eq('session_id', session.id);
      out.push({
        to: '/attendance',
        title: 'كشف الحضور',
        detail:
          session.status === 'closed'
            ? 'الكشف مغلق'
            : `سُجّل ${formatNumber(marked ?? 0)} · ${formatDateTime(session.held_at)}`,
        tone: session.status === 'closed' ? 'good' : 'warn',
      });
    }

    if (mine.has('finance_officer') || steward) {
      const { count } = await supabase
        .from('v_enrollment_balance')
        .select('enrollment_id', { count: 'exact', head: true })
        .eq('circle_id', activeCircleId)
        .gt('remaining', 0);
      const late = count ?? 0;
      out.push({
        to: '/fees',
        title: 'الرسوم',
        detail: late ? `${formatNumber(late)} متأخرون عن السداد` : 'لا متأخرات',
        tone: late ? 'bad' : 'good',
      });
    }

    if ((mine.has('tasks_officer') || steward) && taskSession) {
      // التكاليف السارية: تكاليف آخر مجلس انعقد (لا المجلس القادم الذي لم يُكلَّف فيه أحد بعد)
      const ids = tasks.map((t) => t.id);
      const prog = await selectIn<{ state: ProgressState }>('task_progress', 'id, state', 'task_id', ids, (q) =>
        q.eq('state', 'stalled'),
      );
      const stalled = prog.length;
      out.push({
        to: '/tasks',
        title: 'متابعة التكاليف',
        detail: stalled
          ? `${formatNumber(stalled)} حالة متعثرة تحتاج سؤالًا`
          : ids.length
            ? `${formatNumber(ids.length)} تكليف قائم`
            : 'لا تكاليف لهذا المجلس بعد',
        tone: stalled ? 'bad' : 'neutral',
      });
    }

    if ((mine.has('transcription_officer') || steward) && session) {
      const { data: sum } = await supabase
        .from('summaries')
        .select('status')
        .eq('session_id', session.id)
        .maybeSingle();
      out.push({
        to: '/summaries',
        title: 'التفريغ والملخص',
        detail: sum?.status === 'published' ? 'منشور' : `بانتظار النشر · ${relativeDay(session.held_at)}`,
        tone: sum?.status === 'published' ? 'good' : 'warn',
      });
    }

    // الطالب: أوراد اليوم وآخر درس منشور، بلمسة من الرئيسية
    // يعامَل طالبًا من انتسب للمجلس، ولو كان في الفريق أيضًا (طالب ومسؤول تواصل مثلًا)
    const isStaffHere = [...mine].some((r) => r !== 'student');
    const asStudent = enrolled || (!isStaffHere && !steward);
    if (asStudent) {
      out.push({ to: '/wird', title: 'أوراد اليوم', detail: 'علّم على ما أنجزته اليوم', tone: 'neutral' });
    }

    if (steward) {
      const { data: recentS } = await supabase
        .from('sessions')
        .select('id')
        .eq('circle_id', activeCircleId)
        .order('held_at', { ascending: false })
        .limit(12);
      const sIds = (recentS ?? []).map((x) => x.id as string);
      const { count: pending } = sIds.length
        ? await supabase
            .from('summaries')
            .select('id', { count: 'exact', head: true })
            .in('session_id', sIds)
            .eq('status', 'pending_review')
        : { count: 0 };
      if (pending)
        out.unshift({
          to: '/summaries',
          title: 'ملخصات تنتظر اعتمادك',
          detail: `${formatNumber(pending)} ملخص أرسله مسؤول التفريغ، راجعه وانشره للطلاب`,
          tone: 'warn',
        });
      out.push({ to: '/report', title: 'تقرير المجلس للشيخ', detail: 'ملخص الحضور والتكاليف', tone: 'neutral' });
      out.push({ to: '/team', title: 'أداء الفريق', detail: 'من أدّى ومن تأخر', tone: 'neutral' });
    }

    if (tasks.length && asStudent) {
      const ids = tasks.map((t) => t.id);
      const { data: mineProg } = await supabase
        .from('task_progress')
        .select('task_id, state')
        .eq('student_id', profile.id)
        .in('task_id', ids);
      const map = new Map((mineProg ?? []).map((p) => [p.task_id as string, p.state as ProgressState]));
      mine2 = tasks.map((t) => ({ ...t, state: map.get(t.id) ?? 'not_started' }));
    }
    setMyTasks(mine2);

    if (asStudent && recentIds.length) {
      const { data: lastSum } = await supabase
        .from('summaries')
        .select('session_id, published_at')
        .in('session_id', recentIds)
        .eq('status', 'published')
        .order('published_at', { ascending: false })
        .limit(1);
      if (lastSum?.length)
        out.push({
          to: '/lessons',
          title: 'ملخص آخر درس',
          detail: `نُشر ${relativeDay(lastSum[0].published_at as string)}، راجعه قبل المجلس القادم`,
          tone: 'neutral',
        });
    }
    setTasksFrom(taskSession && tasks.length ? taskSession : null);

    setDuties(out);

    // ويدجت الشاشة الرئيسية (تطبيق أندرويد فقط): المسؤوليات أولًا، ثم تكاليفي غير المنجزة، ثم الأوراد
    const items: WidgetItem[] = [
      ...out
        .filter((d) => d.tone !== 'good' && !['/report', '/team', '/lessons'].includes(d.to))
        .map((d) => ({ ...d, path: d.to })),
      ...mine2
        .filter((t) => t.state !== 'done')
        .map((t) => ({ title: t.title, detail: TASK_TYPE_LABEL[t.type], tone: 'warn' as const, path: '/' })),
    ];
    void updateWidget({
      name: firstName(profile.full_name),
      circle: circles.find((c) => c.id === activeCircleId)?.name ?? '',
      next: session ? formatDateTime(session.held_at) : '',
      items,
      at: Date.now(),
    });
  }, [activeCircleId, profile, roles, steward, session, circles]);

  useEffect(() => {
    void load();
  }, [load]);

  async function markMine(task: Task, state: ProgressState) {
    if (!profile) return;
    const { error } = await supabase.from('task_progress').upsert(
      {
        task_id: task.id,
        student_id: profile.id,
        state,
        percent: state === 'done' ? 100 : 0,
        updated_by: profile.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'task_id,student_id' },
    );
    if (error) toast(dbMessage(error), 'error');
    await load();
  }

  if (duties === null) return <Loading />;

  // حساب جديد لم يُضمّ لأي مجلس بعد
  if (!circles.length)
    return (
      <>
        <PageHead title={`أهلًا ${firstName(profile?.full_name)}`} sub="حسابك جاهز" />
        <Empty
          icon={Hourglass}
          title="بانتظار ضمّك إلى المجلس"
          hint="أبلغ مدير المنصة أو مسؤول التواصل باسمك ليضيفك، وستظهر هنا مواعيد المجلس وتكاليفك وأورادك تلقائيًا."
        />
      </>
    );

  const myRoleNames = [...new Set(roles.map((r) => ROLE_LABEL[r.role]))].join(' · ');

  const circle = circles.find((c) => c.id === activeCircleId);
  const doneCount = myTasks.filter((t) => t.state === 'done').length;
  const upcoming = !!session && new Date(session.held_at).getTime() >= Date.now() - ONGOING_MS;

  return (
    <>
      <PageHead
        title={`أهلًا ${firstName(profile?.full_name)}`}
        sub={myRoleNames || 'طالب'}
      />

      {upcoming && session && (
        <section className="brand-panel relative mb-8 overflow-hidden rounded-3xl p-6 text-white shadow-lift animate-rise sm:p-8">
          <div className="relative flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="mb-2 flex items-center gap-2 text-sm text-gold-200">
                <CalendarDays size={16} />
                {new Date(session.held_at).getTime() <= Date.now() ? 'المجلس الآن' : 'المجلس القادم'}
                {session.title && <span className="text-white/85">· {session.title}</span>}
              </p>
              <p className="display text-[28px] leading-tight sm:text-[38px]">{formatDate(session.held_at)}</p>
              <p className="mt-1 text-lg font-semibold text-white/90">الساعة {formatTime(session.held_at)}</p>
              {(circle?.location || circle?.name) && (
                <p className="mt-2 flex items-center gap-2 text-sm text-white/80">
                  <MapPin size={15} />
                  {[circle?.name, circle?.location].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
            <span className="chip bg-white text-brand-700 ring-0">
              {relativeDay(session.held_at)}
            </span>
          </div>
        </section>
      )}

      {duties.length > 0 && (
        <section className="mb-9">
          <h2 className="display mb-3 text-2xl">ما عليك الآن</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {duties.map((d, i) => {
              const Icon = DUTY_ICON[d.to] ?? ArrowLeft;
              return (
                <Link
                  key={d.to + d.title}
                  to={d.to}
                  style={{ animationDelay: `${i * 45}ms` }}
                  className="card-link group flex items-center gap-4 p-4 animate-rise"
                >
                  <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ring-1 ring-inset ${TONE_BOX[d.tone]}`}>
                    <Icon size={22} strokeWidth={1.7} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{d.title}</p>
                    <p className="mt-0.5 truncate text-sm text-ink-soft">{d.detail}</p>
                  </div>
                  <ArrowLeft
                    size={18}
                    className="shrink-0 text-ink-faint transition group-hover:-translate-x-1 group-hover:text-brand-700"
                  />
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {myTasks.length > 0 && (
        <section>
          <div className="mb-3 flex items-end justify-between">
            <div>
              <h2 className="display text-2xl">تكاليفي</h2>
              {tasksFrom && (
                <p className="mt-0.5 text-xs text-ink-soft">
                  من {tasksFrom.title || 'مجلس'} · {formatDate(tasksFrom.held_at)}
                </p>
              )}
            </div>
            <span className="text-sm text-ink-soft">
              {formatNumber(doneCount)} من {formatNumber(myTasks.length)} منجزة
            </span>
          </div>
          <div className="space-y-2.5">
            {myTasks.map((t) => {
              const done = t.state === 'done';
              return (
                <Card key={t.id} className="flex items-center gap-4">
                  <button
                    onClick={() => void markMine(t, done ? 'not_started' : 'done')}
                    aria-label={done ? 'إلغاء الإنجاز' : 'تسجيل إنجاز'}
                    aria-pressed={done}
                    className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border transition ${
                      done
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-stone-300 bg-white text-transparent hover:border-emerald-500 hover:text-emerald-500/50'
                    }`}
                  >
                    <Check size={18} strokeWidth={2.4} />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`font-medium ${done ? 'text-ink-faint line-through' : ''}`}>{t.title}</span>
                      <Chip tone="info">{TASK_TYPE_LABEL[t.type]}</Chip>
                    </div>
                    {t.description && <p className="mt-0.5 text-xs text-ink-soft">{t.description}</p>}
                  </div>
                  {done && <span className="text-xs font-medium text-emerald-700">أنجزته</span>}
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {duties.length === 0 && myTasks.length === 0 && (
        <Empty
          icon={Sparkles}
          title="لا مهام عليك الآن"
          hint="ستظهر هنا تكاليفك ومسؤولياتك فور إسنادها إليك من مدير المنصة."
        />
      )}
    </>
  );
}
