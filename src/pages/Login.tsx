import { useState } from 'react';
import { BookOpenCheck, ClipboardCheck, Loader2, Trophy } from 'lucide-react';
import { supabase, isConfigured } from '@/lib/supabase';
import { authMessage } from '@/lib/errors';
import { toLoginEmail } from '@/lib/members';
import { Logo } from '@/components/Logo';
import { InstallApp } from '@/components/InstallApp';

const MIN_PASSWORD = 8;

const POINTS = [
  { icon: BookOpenCheck, text: 'أوراد يومية بمستويات تناسب كل طالب' },
  { icon: ClipboardCheck, text: 'حضور وغياب بالدقيقة، حتى بلا إنترنت' },
  { icon: Trophy, text: 'تقارير التزام واضحة للشيخ والفريق' },
];

/** رايات احتفالية تتدلّى أعلى اللوحة (رسم أصلي بروح لوحة البرنامج) */
function Bunting({ className = '' }: { className?: string }) {
  const colors = ['#ffffff', '#f48fbd', '#7fdcf6', '#ffd1e6', '#ffffff', '#2ec3ec', '#f48fbd', '#bfeefc'];
  const flags = Array.from({ length: 16 }, (_, i) => i);
  return (
    <svg viewBox="0 0 640 70" preserveAspectRatio="none" aria-hidden="true" className={className}>
      <path d="M0 8 Q320 46 640 8" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="1.5" />
      {flags.map((i) => {
        const x = 20 + i * 38.5;
        const t = x / 640;
        const y = 8 + 4 * 38 * t * (1 - t); // على منحنى الحبل
        return (
          <path
            key={i}
            d={`M${x - 13} ${y} L${x + 13} ${y} L${x} ${y + 26} Z`}
            fill={colors[i % colors.length]}
            fillOpacity={0.92}
          />
        );
      })}
    </svg>
  );
}

export default function Login() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);

    if (mode === 'signup') {
      if (!name.trim()) return setMsg('اكتب اسمك الكامل.');
      if (password.length < MIN_PASSWORD) return setMsg(`كلمة المرور ${MIN_PASSWORD} أحرف على الأقل.`);
    }

    setBusy(true);
    try {
      const cleanEmail = email.trim();
      const { error } =
        mode === 'signin'
          ? // العاملون يدخلون باسم المستخدم، والطلاب ببريدهم
            await supabase.auth.signInWithPassword({ email: toLoginEmail(cleanEmail), password })
          : await supabase.auth.signUp({
              email: cleanEmail,
              password,
              options: { data: { full_name: name.trim().slice(0, 120) } },
            });

      if (error) setMsg(authMessage(error));
      else if (mode === 'signup') setMsg('أُنشئ الحساب. تحقق من بريدك إن طُلب التفعيل.');
    } catch (err) {
      setMsg(authMessage(err as Error));
    } finally {
      setBusy(false);
    }
  }

  if (!isConfigured) {
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <div className="card max-w-md p-8">
          <Logo className="h-16" />
          <h1 className="display mt-4 text-3xl">خطوة إعداد واحدة</h1>
          <p className="mt-2 text-sm leading-7 text-ink-soft">
            لم تُضبط مفاتيح Supabase بعد. انسخ ملف <code>.env.example</code> إلى <code>.env</code> وضع فيه
            رابط مشروعك ومفتاح <span dir="ltr">anon</span>، ثم أعد تشغيل الخادم.
          </p>
        </div>
      </div>
    );
  }

  const isSignin = mode === 'signin';
  const isError = msg && !msg.startsWith('أُنشئ');

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      {/* ===== اللوحة التعريفية بهوية البرنامج ===== */}
      <section className="brand-panel relative hidden overflow-hidden text-white lg:flex lg:flex-col lg:items-center lg:justify-center lg:px-14 lg:pb-12 lg:pt-24">
        <Bunting className="absolute inset-x-0 top-0 h-16 w-full" />

        <div className="relative flex w-full max-w-lg flex-col items-center text-center">
          <Logo variant="white" lazy className="h-44 drop-shadow-[0_8px_24px_rgba(10,39,71,0.25)]" />

          <p className="display mt-6 text-[26px] leading-snug">
            برنامج تربوي يهدف إلى
            <br />
            <span className="text-gold-200">متابعة الأساسيات والتمسك بها</span>
          </p>

          <figure className="mt-8 w-full rounded-3xl bg-white/[0.12] px-7 py-6 ring-1 ring-inset ring-white/25 backdrop-blur-sm">
            <figcaption className="text-sm text-white/75">قال الإمام أبو عمرو الأوزاعي</figcaption>
            <blockquote className="mt-2 text-[22px] font-bold leading-relaxed">«ليس هذا زمان تعلم، هذا زمان تمسك»</blockquote>
            <p className="mt-2 text-xs leading-6 text-white/70">
              ومعنى كلامه: أن الناس أحوج إلى التمسك بما علموا منهم إلى معرفة المزيد
            </p>
          </figure>

          <ul className="mt-8 grid w-full gap-2.5 text-start">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-center gap-3 rounded-2xl bg-white/[0.08] px-4 py-3 ring-1 ring-inset ring-white/15">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-brand-600">
                  <p.icon size={18} strokeWidth={1.9} />
                </span>
                <span className="text-sm font-medium">{p.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ===== النموذج ===== */}
      <section className="flex flex-col justify-center px-6 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-sm animate-rise">
          <div className="mb-6 flex justify-center lg:hidden">
            <Logo lazy className="h-28" />
          </div>

          <h1 className="display text-[38px] leading-tight">{isSignin ? 'أهلًا بك في قيم' : 'إنشاء حساب'}</h1>
          <p className="mb-7 mt-1.5 text-sm text-ink-soft">
            {isSignin ? 'ادخل لمتابعة أورادك وحضورك، أو عملك في الفريق.' : 'أنشئ حسابك ثم يُسنِد لك المدير دورك.'}
          </p>

          <form onSubmit={submit} noValidate={false}>
            {mode === 'signup' && (
              <div className="mb-4">
                <label className="label" htmlFor="login-name">الاسم الكامل</label>
                <input
                  id="login-name"
                  autoComplete="name"
                  maxLength={120}
                  className="field"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            )}

            <div className="mb-4">
              <label className="label" htmlFor="login-email">
                {isSignin ? 'اسم المستخدم أو البريد الإلكتروني' : 'البريد الإلكتروني'}
              </label>
              <input
                id="login-email"
                autoComplete="email"
                className="field"
                type={isSignin ? 'text' : 'email'}
                autoCapitalize="none"
                spellCheck={false}
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="mb-5">
              <label className="label" htmlFor="login-password">كلمة المرور</label>
              <input
                id="login-password"
                className="field"
                type="password"
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                maxLength={72}
                autoComplete={isSignin ? 'current-password' : 'new-password'}
              />
            </div>

            {msg && (
              <p
                role="alert"
                className={`mb-4 rounded-xl px-3.5 py-2.5 text-sm ${
                  isError ? 'bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-200' : 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200'
                }`}
              >
                {msg}
              </p>
            )}

            <button className="btn-primary w-full py-3 text-[15px]" disabled={busy}>
              {busy ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  لحظة…
                </>
              ) : isSignin ? (
                'دخول'
              ) : (
                'إنشاء حساب'
              )}
            </button>

            <button
              type="button"
              className="mt-4 w-full text-sm text-ink-soft transition hover:text-brand-700"
              onClick={() => {
                setMode(isSignin ? 'signup' : 'signin');
                setMsg(null);
              }}
            >
              {isSignin ? 'ليس لديك حساب؟ أنشئ واحدًا' : 'لديك حساب؟ ادخل'}
            </button>
          </form>
        </div>
      </section>
      <InstallApp placement="login" />
    </div>
  );
}
