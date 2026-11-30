/**
 * «ثبّت تطبيق قيم»: بطاقة تظهر تلقائيًا أول مرة (وتعود بعد أسبوع إن أُغلقت)،
 * ونافذة بخطوات التثبيت المناسبة لجهاز المستخدم.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Download, LayoutGrid, MonitorDown, Share, SquarePlus, X, Zap } from 'lucide-react';
import { Sheet } from '@/components/ui';
import { isTourDone, onTourClosed } from '@/components/Tour';
import icon from '@/assets/app-icon.webp';
import {
  ANDROID_APK_URL,
  markDismissed,
  onOpenInstall,
  promptInstall,
  useInstall,
  type Platform,
} from '@/lib/install';

const NUDGE_TEXT: Record<Platform, string> = {
  android: 'تطبيق أندرويد يفتح بلمسة، ومعه ويدجت تعرض مهامك على الشاشة الرئيسية',
  ios: 'أضِفه إلى شاشتك الرئيسية ليفتح كتطبيق بلمسة واحدة',
  desktop: 'ثبّته على جهازك ليفتح في نافذته الخاصة بلا متصفح',
};

export function InstallApp({ placement = 'app', uid }: { placement?: 'app' | 'login'; uid?: string }) {
  const { platform, installed, canPrompt, shouldNudge } = useInstall();
  const [sheet, setSheet] = useState(false);
  const [nudge, setNudge] = useState(false);

  // البطاقة بعد لحظة من الفتح حتى لا تزاحم أول ما يراه المستخدم
  // ولا تظهر فوق الجولة التعريفية: ننتظر انتهاءها أولًا
  useEffect(() => {
    if (!shouldNudge) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const show = () => {
      clearTimeout(t);
      t = setTimeout(() => setNudge(true), 1200);
    };
    if (!uid || isTourDone(uid)) show();
    const off = onTourClosed(show);
    return () => {
      clearTimeout(t);
      off();
    };
  }, [shouldNudge, uid]);

  useEffect(() => onOpenInstall(() => setSheet(true)), []);

  if (installed) return null;

  function dismiss() {
    markDismissed();
    setNudge(false);
  }

  async function primary() {
    if (platform === 'desktop' && canPrompt) {
      if (await promptInstall()) dismiss();
      return;
    }
    setNudge(false);
    setSheet(true);
  }

  return (
    <>
      {nudge && !sheet && (
        <div
          role="region"
          aria-label="تثبيت التطبيق"
          className={`fixed inset-x-3 z-[45] mx-auto max-w-md animate-rise sm:inset-x-auto sm:end-6 sm:w-[380px] ${
            placement === 'app' ? 'bottom-[calc(84px+env(safe-area-inset-bottom))] lg:bottom-6' : 'bottom-4 sm:bottom-6'
          }`}
        >
          <div className="relative flex items-center gap-3 rounded-3xl border border-brand-100 bg-white p-3.5 shadow-lift">
            <img src={icon} alt="" width={52} height={52} className="h-[52px] w-[52px] shrink-0 rounded-2xl" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink">ثبّت تطبيق قيم</p>
              <p className="mt-0.5 text-xs leading-5 text-ink-soft">{NUDGE_TEXT[platform]}</p>
            </div>
            <div className="flex shrink-0 flex-col items-stretch gap-1">
              <button onClick={() => void primary()} className="btn-primary px-3.5 py-2 text-sm">
                <Download size={15} />
                تثبيت
              </button>
            </div>
            <button
              onClick={dismiss}
              aria-label="ليس الآن"
              className="absolute -end-2 -top-2 grid h-7 w-7 place-items-center rounded-full bg-white text-ink-faint shadow-card ring-1 ring-line hover:text-ink"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      <Sheet open={sheet} onClose={() => setSheet(false)} title="تثبيت تطبيق قيم">
        <div className="mb-5 flex items-center gap-3">
          <img src={icon} alt="" width={56} height={56} className="h-14 w-14 rounded-2xl" />
          <p className="text-sm leading-6 text-ink-soft">{NUDGE_TEXT[platform]}</p>
        </div>

        {platform === 'android' && <AndroidSteps canPrompt={canPrompt} onDone={() => setSheet(false)} />}
        {platform === 'ios' && <IosSteps />}
        {platform === 'desktop' && <DesktopSteps canPrompt={canPrompt} onDone={() => setSheet(false)} />}
      </Sheet>
    </>
  );
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">
        {n.toLocaleString('ar-EG')}
      </span>
      <span className="pt-0.5 text-[14.5px] leading-7 text-ink">{children}</span>
    </li>
  );
}

function AndroidSteps({ canPrompt, onDone }: { canPrompt: boolean; onDone: () => void }) {
  return (
    <>
      <a href={ANDROID_APK_URL} className="btn-primary w-full py-3 text-[15px]" rel="noopener">
        <Download size={18} />
        تحميل تطبيق أندرويد
      </a>
      <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-ink-soft">
        <LayoutGrid size={13} />
        يشمل ويدجت «مهامي» للشاشة الرئيسية
      </p>

      <ol className="mt-5 space-y-3">
        <Step n={1}>اضغط «تحميل» وانتظر حتى ينتهي التنزيل.</Step>
        <Step n={2}>افتح الملف من الإشعار أو من «التنزيلات».</Step>
        <Step n={3}>
          إن ظهر تنبيه الأمان اختر «الإعدادات» ثم فعّل «السماح من هذا المصدر»، وارجع واضغط «تثبيت».
        </Step>
        <Step n={4}>لإضافة الويدجت: اضغط مطوّلًا على الشاشة الرئيسية ← «أدوات» ← «قيم».</Step>
      </ol>

      {canPrompt && (
        <div className="mt-6 border-t border-line pt-4">
          <button
            onClick={() => void promptInstall().then((ok) => ok && onDone())}
            className="btn-ghost w-full py-2.5 text-sm"
          >
            <Zap size={16} />
            أو ثبّته كتطبيق خفيف بلمسة (بدون ويدجت)
          </button>
        </div>
      )}
    </>
  );
}

function IosSteps() {
  return (
    <>
      <ol className="space-y-3">
        <Step n={1}>افتح المنصة في متصفح Safari.</Step>
        <Step n={2}>
          اضغط زر المشاركة <Share size={16} className="mx-0.5 inline align-[-3px] text-brand-600" /> أسفل الشاشة.
        </Step>
        <Step n={3}>
          اختر «إضافة إلى الشاشة الرئيسية» <SquarePlus size={16} className="mx-0.5 inline align-[-3px] text-brand-600" />{' '}
          ثم «إضافة».
        </Step>
      </ol>
      <p className="mt-5 rounded-2xl bg-stone-50 p-3 text-xs leading-6 text-ink-soft">
        على آيفون يعمل التطبيق كاملًا من الشاشة الرئيسية، أما الويدجت فمتاحة حاليًا على أندرويد فقط.
      </p>
    </>
  );
}

function DesktopSteps({ canPrompt, onDone }: { canPrompt: boolean; onDone: () => void }) {
  return (
    <>
      {canPrompt ? (
        <button
          onClick={() => void promptInstall().then((ok) => ok && onDone())}
          className="btn-primary w-full py-3 text-[15px]"
        >
          <MonitorDown size={18} />
          تثبيت على هذا الجهاز
        </button>
      ) : (
        <ol className="space-y-3">
          <Step n={1}>افتح المنصة في Chrome أو Edge.</Step>
          <Step n={2}>
            اضغط أيقونة التثبيت <MonitorDown size={16} className="mx-0.5 inline align-[-3px] text-brand-600" /> في
            شريط العنوان، أو من القائمة اختر «تثبيت قيم».
          </Step>
        </ol>
      )}
      <div className="mt-6 border-t border-line pt-4">
        <p className="mb-2 text-xs text-ink-soft">على جوال أندرويد؟ حمّل التطبيق الكامل مع الويدجت:</p>
        <a href={ANDROID_APK_URL} className="btn-ghost w-full py-2.5 text-sm" rel="noopener">
          <Download size={16} />
          تطبيق أندرويد
        </a>
      </div>
    </>
  );
}
