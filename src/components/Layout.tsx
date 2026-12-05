import { NavLink, Outlet } from 'react-router-dom';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import {
  BookOpen,
  BookOpenCheck,
  IdCard,
  Building2,
  ChartPie,
  ChartColumn,
  ChevronsRight,
  CircleHelp,
  Download,
  ClipboardCheck,
  Ellipsis,
  House,
  ListChecks,
  LogOut,
  NotebookPen,
  PhoneCall,
  ShieldCheck,
  UsersRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useApp } from '@/store/session';
import { clearFailed, failedCount, failedOps, pendingCount, startAutoSync } from '@/lib/offline';
import { ROLE_LABEL, type RoleKey } from '@/lib/types';
import { Logo } from '@/components/Logo';
import { Loading, Sheet } from '@/components/ui';
import { Tour, startTour } from '@/components/Tour';
import { InstallApp } from '@/components/InstallApp';
import { openInstall, useInstall } from '@/lib/install';
import { buildTourSteps } from '@/lib/tourSteps';
import { ask } from '@/components/feedback';
import { AccountSheet } from '@/components/AccountSheet';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles: RoleKey[] | 'all';
  group: 'daily' | 'oversight' | 'admin';
}

const NAV: NavItem[] = [
  { to: '/', label: 'الرئيسية', icon: House, roles: 'all', group: 'daily' },
  { to: '/my-list', label: 'قائمتي', icon: PhoneCall, roles: ['contact_officer'], group: 'daily' },
  { to: '/attendance', label: 'الحضور', icon: ClipboardCheck, roles: ['attendance_officer'], group: 'daily' },
  { to: '/fees', label: 'الرسوم', icon: Wallet, roles: ['finance_officer'], group: 'daily' },
  { to: '/tasks', label: 'التكاليف', icon: ListChecks, roles: ['tasks_officer'], group: 'daily' },
  { to: '/summaries', label: 'التفريغ', icon: NotebookPen, roles: ['transcription_officer'], group: 'daily' },
  { to: '/wird', label: 'الأوراد', icon: BookOpenCheck, roles: 'all', group: 'daily' },
  { to: '/lessons', label: 'الدروس', icon: BookOpen, roles: 'all', group: 'daily' },
  // سجل الحضور والرسوم الشخصي: للطالب المنتسب (ولو كان في الفريق أيضًا)
  { to: '/me', label: 'سجلّي', icon: IdCard, roles: 'all', group: 'daily' },
  { to: '/report', label: 'تقرير المجلس', icon: ChartColumn, roles: ['sheikh', 'admin'], group: 'oversight' },
  { to: '/team', label: 'أداء الفريق', icon: UsersRound, roles: ['sheikh', 'admin'], group: 'oversight' },
  {
    to: '/reports',
    label: 'التقارير',
    icon: ChartPie,
    roles: ['sheikh', 'admin', 'attendance_officer', 'finance_officer', 'tasks_officer'],
    group: 'oversight',
  },
  { to: '/admin', label: 'الإدارة', icon: ShieldCheck, roles: ['admin'], group: 'admin' },
];

const GROUP_LABEL: Record<NavItem['group'], string> = {
  daily: 'العمل اليومي',
  oversight: 'الإشراف',
  admin: 'الإدارة',
};

/** أعلى دور يظهر تحت الاسم */
const ROLE_PRIORITY: RoleKey[] = [
  'admin',
  'sheikh',
  'contact_officer',
  'attendance_officer',
  'finance_officer',
  'tasks_officer',
  'transcription_officer',
  'member',
  'student',
];

const SIDEBAR_KEY = 'majales.sidebar';
const readCollapsed = () => {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === '1';
  } catch {
    return false;
  }
};

export default function Layout() {
  const { roles, circles, activeCircleId, setActiveCircle, profile, signOut, pendingSync, setPendingSync } =
    useApp();
  const [failed, setFailed] = useState(0);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [more, setMore] = useState(false);
  const [account, setAccount] = useState(false);
  const { installed } = useInstall();
  const enrolled = useApp((s) => !!s.activeCircleId && s.enrolledIn.includes(s.activeCircleId));

  useEffect(() => {
    const refresh = () => {
      void pendingCount().then(setPendingSync);
      void failedCount().then(setFailed);
    };
    const stop = startAutoSync(refresh);
    refresh();
    return stop;
  }, [setPendingSync]);

  function toggleCollapsed() {
    setCollapsed((c) => {
      try {
        localStorage.setItem(SIDEBAR_KEY, c ? '0' : '1');
      } catch {
        /* التفضيل اختياري */
      }
      return !c;
    });
  }

  async function showFailed() {
    const ops = await failedOps();
    const lines = ops.slice(0, 10).map((o) => `• ${o.table}: ${o.error}`).join('\n');
    if (
      await ask({
        title: `تعذّر رفع ${ops.length} تسجيلات`,
        body: `رفضتها قاعدة البيانات، غالبًا لأن الطالب خارج نطاقك أو أُغلق الكشف:\n${lines}`,
        confirm: 'إخفاء التنبيه',
        cancel: 'إبقاؤه',
      })
    ) {
      await clearFailed();
      setFailed(0);
    }
  }

  // القائمة تتبع أدواري في المجلس النشط (أو مجلسه الأب) لا في أي مجلس
  const active = circles.find((c) => c.id === activeCircleId);
  const here = roles.filter((r) => r.circle_id === activeCircleId || r.circle_id === active?.parent_circle_id);
  const steward = here.some((r) => r.role === 'admin' || r.role === 'sheikh');
  const isAdmin = here.some((r) => r.role === 'admin');
  const myRoles = new Set(here.map((r) => r.role));
  const staff = here.some((r) => r.role !== 'student');
  const visible = NAV.filter((n) =>
    // الإدارة (الأدوار والنطاقات) للمدير وحده؛ الشيخ يرى بقية الشاشات
    // حساب لم يُضمّ لأي مجلس بعد: الرئيسية وحدها (تشرح له ما ينتظره)
    !circles.length
      ? n.to === '/'
      : n.to === '/admin'
      ? isAdmin
      : n.to === '/me'
        ? // سجلّي لكل طالب منتسب، ولو كان في الفريق أيضًا (طالب ومسؤول تواصل مثلًا)
          enrolled || !staff
        : n.roles === 'all' || steward || n.roles.some((r) => myRoles.has(r)),
  );

  const topRole = ROLE_PRIORITY.find((r) => myRoles.has(r));
  const name = profile?.full_name ?? '';
  const initial = name.trim().charAt(0) || '؟';

  const sync = (
    <>
      {pendingSync > 0 && (
        <span className="chip bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200">
          {pendingSync} بانتظار المزامنة
        </span>
      )}
      {failed > 0 && (
        <button
          className="chip bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-200"
          onClick={() => void showFailed()}
        >
          {failed} تعذّر رفعها
        </button>
      )}
    </>
  );

  const circleSelect = circles.length > 0 && (
    <div className="relative" data-tour="circle">
      <Building2 size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-brand-500" />
      <select
        aria-label="المجلس"
        className="w-full appearance-none rounded-xl border border-line bg-brand-50/60 py-2.5 pe-3 ps-9 text-sm font-medium text-ink outline-none transition hover:border-brand-200 focus:border-brand-400"
        value={activeCircleId ?? ''}
        onChange={(e) => setActiveCircle(e.target.value)}
      >
        {circles.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  );

  // الشريط السفلي للهاتف: أول ٤ شاشات + «المزيد» إن زادت عن ٥
  // الشيخ والمدير: الإشراف أولًا (التقرير والتكاليف) لا شاشات المسؤولين التنفيذية
  const STEWARD_FIRST = ['/', '/report', '/tasks', '/attendance'];
  const ordered = steward
    ? [
        ...STEWARD_FIRST.map((to) => visible.find((n) => n.to === to)).filter((n): n is NavItem => !!n),
        ...visible.filter((n) => !STEWARD_FIRST.includes(n.to)),
      ]
    : visible;
  const bottomItems = ordered.length > 5 ? ordered.slice(0, 4) : ordered;
  const overflow = ordered.length > 5 ? ordered.slice(4) : [];

  const tourSteps = buildTourSteps({
    items: visible,
    overflow: overflow.map((n) => n.to),
    isStaff: staff,
    isAdmin,
    manyCircles: circles.length > 1,
    canInstall: !installed,
  });

  const helpButtons = (iconOnly: boolean) => (
    <>
      <button
        onClick={startTour}
        data-tour="help"
        aria-label="جولة تعريفية"
        title="جولة تعريفية"
        className={`flex items-center gap-2 rounded-lg text-sm text-ink-soft transition hover:bg-brand-50 hover:text-brand-700 ${
          iconOnly ? 'grid h-9 w-9 place-items-center' : 'flex-1 justify-center gap-1.5 whitespace-nowrap px-1.5 py-2 text-[13px]'
        }`}
      >
        <CircleHelp size={18} />
        {!iconOnly && 'جولة تعريفية'}
      </button>
      {!installed && (
        <button
          onClick={openInstall}
          data-tour="install"
          aria-label="تثبيت التطبيق"
          title="تثبيت التطبيق"
          className={`flex items-center gap-2 rounded-lg text-sm text-ink-soft transition hover:bg-brand-50 hover:text-brand-700 ${
            iconOnly ? 'grid h-9 w-9 place-items-center' : 'flex-1 justify-center gap-1.5 whitespace-nowrap px-1.5 py-2 text-[13px]'
          }`}
        >
          <Download size={18} />
          {!iconOnly && 'تثبيت التطبيق'}
        </button>
      )}
    </>
  );

  return (
    <div className="min-h-dvh">
      {/* ===== الشريط الجانبي (الشاشات الكبيرة) ===== */}
      <aside
        className={`fixed inset-y-0 start-0 z-40 hidden flex-col border-e border-line bg-side text-ink shadow-[0_0_30px_rgba(13,61,102,0.05)] transition-[width] duration-300 lg:flex ${
          collapsed ? 'w-[84px]' : 'w-[272px]'
        }`}
      >
        {/* نقش وإضاءة سماوية خفيفة أعلى الشريط */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(260px_160px_at_50%_0%,rgba(46,195,236,0.16),transparent_70%)]" />

        <div className="relative flex justify-center px-4 pb-3 pt-6">
          <Logo className={collapsed ? 'h-10' : 'h-[92px]'} />
          {!collapsed && (
            <button
              onClick={toggleCollapsed}
              aria-label="طيّ الشريط"
              className="absolute end-3 top-3 grid h-8 w-8 place-items-center rounded-lg text-ink-faint transition hover:bg-brand-50 hover:text-brand-700"
            >
              <ChevronsRight size={18} />
            </button>
          )}
        </div>

        {collapsed && (
          <button
            onClick={toggleCollapsed}
            aria-label="توسيع الشريط"
            className="relative mx-auto mb-2 grid h-8 w-8 place-items-center rounded-lg text-ink-faint transition hover:bg-brand-50 hover:text-brand-700"
          >
            <ChevronsRight size={18} className="rotate-180" />
          </button>
        )}

        {!collapsed && <div className="relative px-4 pb-2 pt-1">{circleSelect}</div>}

        <nav aria-label="التنقل الرئيسي" className="relative flex-1 overflow-y-auto px-3 pb-4">
          {(['daily', 'oversight', 'admin'] as const).map((g) => {
            const items = visible.filter((n) => n.group === g);
            if (!items.length) return null;
            return (
              <div key={g} className="mt-4 first:mt-2">
                {!collapsed ? (
                  <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wide text-ink-faint">{GROUP_LABEL[g]}</p>
                ) : (
                  <div className="mx-4 mb-2 h-px bg-line" />
                )}
                <ul className="space-y-0.5">
                  {items.map((n) => (
                    <li key={n.to}>
                      <NavLink
                        to={n.to}
                        end={n.to === '/'}
                        title={collapsed ? n.label : undefined}
                        data-tour={`nav:${n.to}`}
                        className={({ isActive }) =>
                          `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15.5px] transition ${
                            collapsed ? 'justify-center' : ''
                          } ${
                            isActive
                              ? 'bg-brand-50 font-semibold text-brand-700'
                              : 'text-ink-soft hover:bg-stone-50 hover:text-ink'
                          }`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            {isActive && <span className="absolute inset-y-2 start-0 w-[3px] rounded-full bg-gold-400" />}
                            <n.icon
                              size={20}
                              strokeWidth={isActive ? 2.1 : 1.7}
                              className={`shrink-0 ${isActive ? 'text-brand-600' : 'text-ink-faint group-hover:text-brand-500'}`}
                            />
                            <span className={collapsed ? 'sr-only' : ''}>{n.label}</span>
                          </>
                        )}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="relative border-t border-line p-3">
          {!collapsed && (pendingSync > 0 || failed > 0) && <div className="mb-2 flex flex-wrap gap-1.5 px-1">{sync}</div>}
          <div className={`mb-2 flex gap-1 ${collapsed ? 'flex-col items-center' : ''}`}>{helpButtons(collapsed)}</div>
          <div className={`flex items-center gap-1 rounded-xl p-1.5 ${collapsed ? 'flex-col' : 'bg-stone-50'}`}>
            <button
              onClick={() => setAccount(true)}
              aria-label="حسابي"
              data-tour="account"
              title="حسابي"
              className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-0.5 text-start transition hover:bg-white"
            >
              <Avatar initial={initial} />
              {!collapsed && (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{name || 'مستخدم'}</span>
                  <span className="block truncate text-xs text-ink-soft">{topRole ? ROLE_LABEL[topRole] : 'طالب'}</span>
                </span>
              )}
            </button>
            <button
              onClick={() => void signOut()}
              aria-label="تسجيل الخروج"
              title="تسجيل الخروج"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-ink-faint transition hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>

      <div className={`transition-[padding] duration-300 ${collapsed ? 'lg:ps-[84px]' : 'lg:ps-[272px]'}`}>
        {/* ===== الشريط العلوي (الهاتف) ===== */}
        <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur-md lg:hidden">
          <div className="flex items-center gap-2.5 px-4 py-2.5">
            <Logo className="h-10" />
            {circles.length > 0 && (
              <div className="min-w-0 flex-1" data-tour="circle">
                <select
                  aria-label="المجلس"
                  className="w-full truncate rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm text-ink outline-none focus:border-brand-500"
                  value={activeCircleId ?? ''}
                  onChange={(e) => setActiveCircle(e.target.value)}
                >
                  {circles.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex items-center gap-1.5">{sync}</div>
            <div className="flex items-center">{helpButtons(true)}</div>
            <button
              onClick={() => setAccount(true)}
              aria-label="حسابي"
              data-tour="account"
              className="display grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-600 text-base text-white ring-2 ring-brand-100"
            >
              {initial}
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-4 pb-28 pt-6 lg:px-10 lg:pb-14 lg:pt-10">
          <Suspense fallback={<Loading />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      {/* ===== الشريط السفلي (الهاتف) ===== */}
      <nav
        aria-label="التنقل السفلي"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/92 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_rgba(13,61,102,0.07)] backdrop-blur-md lg:hidden"
      >
        <ul className="mx-auto flex max-w-lg items-stretch justify-around px-1.5 py-1.5">
          {bottomItems.map((n) => (
            <li key={n.to} className="min-w-0 flex-1">
              <NavLink
                to={n.to}
                end={n.to === '/'}
                data-tour={`nav:${n.to}`}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] transition ${
                    isActive ? 'text-brand-700' : 'text-ink-faint hover:text-ink-soft'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`grid h-8 w-12 place-items-center rounded-full transition ${
                        isActive ? 'bg-brand-50 text-brand-600' : ''
                      }`}
                    >
                      <n.icon size={21} strokeWidth={isActive ? 2.1 : 1.7} />
                    </span>
                    <span className={`truncate ${isActive ? 'font-semibold' : ''}`}>{n.label}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
          {overflow.length > 0 && (
            <li className="min-w-0 flex-1">
              <button
                onClick={() => setMore(true)}
                data-tour="nav:more"
                className="flex w-full flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] text-ink-faint transition hover:text-ink-soft"
              >
                <span className="grid h-8 w-12 place-items-center">
                  <Ellipsis size={21} strokeWidth={1.7} />
                </span>
                <span>المزيد</span>
              </button>
            </li>
          )}
        </ul>
      </nav>

      <Sheet open={more} onClose={() => setMore(false)} title="المزيد">
        <ul className="space-y-1.5">
          {overflow.map((n) => (
            <li key={n.to}>
              <NavLink
                to={n.to}
                onClick={() => setMore(false)}
                className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-[15px] transition hover:bg-stone-50"
              >
                <n.icon size={20} className="text-brand-700" strokeWidth={1.8} />
                {n.label}
              </NavLink>
            </li>
          ))}
        </ul>
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          <button
            onClick={() => {
              setMore(false);
              setTimeout(startTour, 250);
            }}
            className="flex items-center justify-center gap-2 rounded-xl border border-line px-3 py-2.5 text-sm transition hover:bg-stone-50"
          >
            <CircleHelp size={17} className="text-brand-600" />
            جولة تعريفية
          </button>
          {!installed && (
            <button
              onClick={() => {
                setMore(false);
                openInstall();
              }}
              className="flex items-center justify-center gap-2 rounded-xl border border-line px-3 py-2.5 text-sm transition hover:bg-stone-50"
            >
              <Download size={17} className="text-brand-600" />
              تثبيت التطبيق
            </button>
          )}
        </div>
        <div className="mt-5 flex items-center gap-3 rounded-2xl bg-stone-50 p-3">
          <Avatar initial={initial} dark />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{name || 'مستخدم'}</p>
            <p className="text-xs text-ink-soft">{topRole ? ROLE_LABEL[topRole] : 'طالب'}</p>
          </div>
          <button onClick={() => void signOut()} className="btn-ghost px-3 py-2 text-xs">
            <LogOut size={15} />
            خروج
          </button>
        </div>
      </Sheet>

      {profile && <Tour uid={profile.id} steps={tourSteps} autoStart />}
      <InstallApp uid={profile?.id} />
      <AccountSheet open={account} onClose={() => setAccount(false)} />
    </div>
  );
}

function Avatar({ initial, dark = false }: { initial: string; dark?: boolean }): ReactNode {
  return (
    <span
      aria-hidden="true"
      className={`display grid h-10 w-10 shrink-0 place-items-center rounded-full text-lg ring-2 ${
        dark ? 'bg-brand-600 text-white ring-brand-200' : 'bg-white text-brand-700 ring-brand-100'
      }`}
    >
      {initial}
    </span>
  );
}
