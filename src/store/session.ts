import { create } from 'zustand';
import type { Session as AuthSession } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { clearFailed, clearOutbox, flush, pendingCount } from '@/lib/offline';
import { clearWidget } from '@/lib/nativeApp';
import { ask } from '@/components/feedback';
import type { Circle, Profile, RoleKey } from '@/lib/types';

interface RoleRow {
  id: string;
  role: RoleKey;
  circle_id: string;
}

interface AppState {
  loading: boolean;
  auth: AuthSession | null;
  profile: Profile | null;
  roles: RoleRow[];
  circles: Circle[];
  /** المجالس التي أنا طالب منتسب فيها (قد أكون طالبًا وعضوًا في الفريق معًا) */
  enrolledIn: string[];
  activeCircleId: string | null;
  pendingSync: number;
  init: () => Promise<void>;
  refreshContext: () => Promise<void>;
  setActiveCircle: (id: string) => void;
  setPendingSync: (n: number) => void;
  signOut: () => Promise<void>;
}

// نسخة محفوظة من سياق المستخدم (ملفه وأدواره ومجالسه) لتفتح المنصة فورًا ثم تتحدّث من الخادم.
// الصلاحيات الحقيقية تفرضها القاعدة دائمًا؛ هذه النسخة للعرض فقط وتُمسح عند الخروج.
const CTX_KEY = 'qiyam.ctx';
interface CachedCtx {
  uid: string;
  profile: Profile | null;
  roles: RoleRow[];
  circles: Circle[];
  enrolledIn?: string[];
}
function readCtx(uid: string): CachedCtx | null {
  try {
    const c = JSON.parse(localStorage.getItem(CTX_KEY) ?? 'null') as CachedCtx | null;
    return c && c.uid === uid ? c : null;
  } catch {
    return null;
  }
}
function pickCircle(list: Circle[], roles: RoleRow[]): string | null {
  const stored = localStorage.getItem('majales.circle');
  return (stored && list.some((c) => c.id === stored) ? stored : null) ?? roles[0]?.circle_id ?? list[0]?.id ?? null;
}

export const useApp = create<AppState>((set, get) => ({
  loading: true,
  auth: null,
  profile: null,
  roles: [],
  circles: [],
  enrolledIn: [],
  activeCircleId: null,
  pendingSync: 0,

  init: async () => {
    const { data } = await supabase.auth.getSession();
    set({ auth: data.session });
    const cached = data.session ? readCtx(data.session.user.id) : null;
    if (cached) {
      set({ ...cached, enrolledIn: cached.enrolledIn ?? [], activeCircleId: pickCircle(cached.circles, cached.roles), loading: false });
      void get().refreshContext();
    } else {
      if (data.session) await get().refreshContext();
      set({ loading: false });
    }

    supabase.auth.onAuthStateChange((event, session) => {
      set({ auth: session });
      if (event === 'INITIAL_SESSION') return; // حمّلناه أعلاه للتو
      if (session) void get().refreshContext();
      else set({ profile: null, roles: [], circles: [], enrolledIn: [], activeCircleId: null });
    });
  },

  refreshContext: async () => {
    const uid = get().auth?.user.id;
    if (!uid) return;

    const [p, r, c, e] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
      supabase.from('roles').select('id, role, circle_id').eq('profile_id', uid).is('revoked_at', null),
      supabase.from('circles').select('*').eq('is_active', true).order('name'),
      supabase.from('enrollments').select('circle_id').eq('student_id', uid),
    ]);

    // تعذّر الاتصال: نُبقي ما هو معروض (أو المحفوظ) بدل تفريغه أو حفظ نسخة ناقصة
    if (p.error || r.error || c.error) return;
    const profile = p.data as Profile | null;
    const roles = r.data as RoleRow[] | null;
    const circles = c.data as Circle[] | null;
    const list = (circles ?? []) as Circle[];
    // تعذّر جلب الانتساب وحده لا يُسقط الباقي: نُبقي المعروف
    const enrolledIn = e.error
      ? get().enrolledIn
      : [...new Set(((e.data ?? []) as { circle_id: string }[]).map((x) => x.circle_id))];
    const active = pickCircle(list, (roles ?? []) as RoleRow[]);
    try {
      localStorage.setItem(
        CTX_KEY,
        JSON.stringify({ uid, profile: profile ?? null, roles: roles ?? [], circles: list, enrolledIn } satisfies CachedCtx),
      );
    } catch {
      /* التخزين ممتلئ أو ممنوع: نكمل بلا نسخة محفوظة */
    }

    set({
      profile: (profile as Profile) ?? null,
      roles: (roles ?? []) as RoleRow[],
      circles: list,
      enrolledIn,
      activeCircleId: active,
    });
  },

  setActiveCircle: (id) => {
    localStorage.setItem('majales.circle', id);
    set({ activeCircleId: id });
  },

  setPendingSync: (n) => set({ pendingSync: n }),

  signOut: async () => {
    // ارفع ما أمكن أولًا، ثم لا تترك عمليات هذا الحساب لمن يدخل بعده على الجهاز نفسه
    await flush();
    const left = await pendingCount();
    if (
      left > 0 &&
      !(await ask({
        title: 'تسجيلات لم تُرفع بعد',
        body: `لديك ${left} تسجيلات حضور لم تُرفع، وستُحذف من هذا الجهاز إن خرجت الآن.`,
        confirm: 'الخروج رغم ذلك',
        cancel: 'البقاء',
        danger: true,
      }))
    )
      return;
    await clearOutbox();
    await clearFailed();
    localStorage.removeItem('majales.circle');
    localStorage.removeItem(CTX_KEY);
    void clearWidget();
    set({ pendingSync: 0 });
    await supabase.auth.signOut();
    set({ auth: null, profile: null, roles: [], circles: [], enrolledIn: [], activeCircleId: null });
  },
}));

/** هل أنا «مدير» (لا شيخ) في المجلس النشط أو مجلسه الأب؟ يطابق is_circle_admin في القاعدة. */
export function useIsAdmin(): boolean {
  const roles = useApp((s) => s.roles);
  const circles = useApp((s) => s.circles);
  const circleId = useApp((s) => s.activeCircleId);
  const parent = circles.find((c) => c.id === circleId)?.parent_circle_id;
  return roles.some((r) => r.role === 'admin' && (r.circle_id === circleId || r.circle_id === parent));
}

/** هل أنا مدير أو شيخ في المجلس النشط أو مجلسه الأب؟ يطابق is_steward في القاعدة. */
export function useIsSteward(): boolean {
  const roles = useApp((s) => s.roles);
  const circles = useApp((s) => s.circles);
  const circleId = useApp((s) => s.activeCircleId);
  const parent = circles.find((c) => c.id === circleId)?.parent_circle_id;
  return roles.some(
    (r) => (r.role === 'admin' || r.role === 'sheikh') && (r.circle_id === circleId || r.circle_id === parent),
  );
}

/** هل أنا طالب منتسب في المجلس النشط؟ (مستقل عن أدوار الفريق: قد يجتمعان) */
export function useIsEnrolled(): boolean {
  const enrolledIn = useApp((s) => s.enrolledIn);
  const circleId = useApp((s) => s.activeCircleId);
  return !!circleId && enrolledIn.includes(circleId);
}
