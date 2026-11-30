/**
 * الجولة التعريفية: تُضيء كل جزء من الواجهة وتشرح ماذا تفعل فيه، بحسب دور المستخدم.
 * تظهر تلقائيًا أول مرة فقط لكل حساب، وتُعاد في أي وقت من زر «جولة تعريفية».
 * الأهداف تُعلَّم في الواجهة بـ data-tour="..."؛ ونختار الظاهر منها (الشريط الجانبي أو السفلي).
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Sparkles, X, type LucideIcon } from 'lucide-react';

export interface TourStep {
  /** قيمة data-tour للعنصر المُضاء؛ بلا هدف تظهر البطاقة في المنتصف */
  target?: string;
  /** هدف بديل إن كان الأول مخفيًا (مثل «المزيد» على الهاتف) */
  fallback?: string;
  /** سطر يُضاف للشرح فقط حين يُستعمل الهدف البديل */
  fallbackNote?: string;
  title: string;
  body: string;
  icon?: LucideIcon;
}

const START_EVENT = 'qiyam:tour';

/** يفتح الجولة من أي مكان (زر «جولة تعريفية») */
export function startTour() {
  window.dispatchEvent(new Event(START_EVENT));
}

const CLOSED_EVENT = 'qiyam:tour-closed';
/** يُخبر من ينتظر انتهاء الجولة (مثل بطاقة التثبيت) */
export function onTourClosed(fn: () => void) {
  window.addEventListener(CLOSED_EVENT, fn);
  return () => window.removeEventListener(CLOSED_EVENT, fn);
}

const doneKey = (uid: string) => `qiyam.tour.v1.${uid}`;

export function isTourDone(uid: string): boolean {
  try {
    return localStorage.getItem(doneKey(uid)) === '1';
  } catch {
    return true; // التخزين ممنوع: لا نُزعج المستخدم بالجولة في كل فتح
  }
}

function markTourDone(uid: string) {
  try {
    localStorage.setItem(doneKey(uid), '1');
  } catch {
    /* اختياري */
  }
}

function findVisible(target?: string): HTMLElement | null {
  if (!target) return null;
  const all = document.querySelectorAll<HTMLElement>(`[data-tour="${CSS.escape(target)}"]`);
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && el.getClientRects().length > 0) return el;
  }
  return null;
}

const PAD = 6;
const GAP = 14;
const MARGIN = 16;

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function Tour({ uid, steps, autoStart }: { uid: string; steps: TourStep[]; autoStart: boolean }) {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [usedFallback, setUsedFallback] = useState(false);
  const [cardPos, setCardPos] = useState<{ top: number; left: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  // أول دخول لهذا الحساب على هذا الجهاز
  useEffect(() => {
    if (autoStart && uid && steps.length && !isTourDone(uid)) {
      const t = setTimeout(() => {
        setI(0);
        setOpen(true);
      }, 600);
      return () => clearTimeout(t);
    }
  }, [autoStart, uid, steps.length]);

  useEffect(() => {
    const onStart = () => {
      setI(0);
      setOpen(true);
    };
    window.addEventListener(START_EVENT, onStart);
    return () => window.removeEventListener(START_EVENT, onStart);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    if (uid) markTourDone(uid);
    window.dispatchEvent(new Event(CLOSED_EVENT));
  }, [uid]);

  const step = steps[Math.min(i, steps.length - 1)];
  const last = i >= steps.length - 1;
  const next = useCallback(() => (last ? close() : setI((n) => n + 1)), [last, close]);
  const prev = useCallback(() => setI((n) => Math.max(0, n - 1)), []);

  // قياس الهدف وتتبّعه مع التمرير وتغيّر المقاس
  const measure = useCallback(() => {
    if (!open || !step) return;
    const main = findVisible(step.target);
    const el = main ?? findVisible(step.fallback);
    setUsedFallback(!main && !!el);
    if (!el) {
      setBox(null);
      return;
    }
    const r = el.getBoundingClientRect();
    setBox({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 });
  }, [open, step]);

  useEffect(() => {
    if (!open || !step) return;
    const el = findVisible(step.target) ?? findVisible(step.fallback);
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, step, measure]);

  // موضع البطاقة: بجوار الهدف إن اتسع المكان، وإلا تحته أو فوقه، وفي المنتصف بلا هدف
  useLayoutEffect(() => {
    if (!open) return;
    const card = cardRef.current;
    if (!card) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    const clampX = (x: number) => Math.min(Math.max(x, MARGIN), vw - cw - MARGIN);
    const clampY = (y: number) => Math.min(Math.max(y, MARGIN), vh - ch - MARGIN);

    if (!box) {
      setCardPos({ top: clampY((vh - ch) / 2), left: clampX((vw - cw) / 2) });
      return;
    }
    const midY = box.top + box.height / 2 - ch / 2;
    // الشريط الجانبي في الجهة اليمنى (RTL): البطاقة على يساره
    if (box.left - GAP - cw >= MARGIN && box.left > vw / 2) {
      setCardPos({ top: clampY(midY), left: box.left - GAP - cw });
      return;
    }
    if (box.left + box.width + GAP + cw <= vw - MARGIN && box.left + box.width < vw / 2) {
      setCardPos({ top: clampY(midY), left: box.left + box.width + GAP });
      return;
    }
    const centerX = clampX(box.left + box.width / 2 - cw / 2);
    const below = box.top + box.height + GAP;
    if (below + ch <= vh - MARGIN) setCardPos({ top: below, left: centerX });
    else setCardPos({ top: clampY(box.top - GAP - ch), left: centerX });
  }, [open, box, i]);

  // لوحة المفاتيح: Esc للإغلاق، والأسهم للتنقل (اليسار = التالي في العربية)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft') next();
      else if (e.key === 'ArrowRight') prev();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, close, next, prev]);

  useEffect(() => {
    if (open) nextRef.current?.focus({ preventScroll: true });
  }, [open, i]);

  if (!open || !step) return null;
  const Icon = step.icon ?? Sparkles;

  return createPortal(
    <div className="fixed inset-0 z-[70]" aria-live="polite">
      {/* التعتيم: يحجب النقر على ما خلفه حتى لا تتحرك الصفحة أثناء الجولة */}
      {box ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed rounded-2xl ring-2 ring-white/90 motion-safe:transition-all motion-safe:duration-300"
          style={{
            top: box.top,
            left: box.left,
            width: box.width,
            height: box.height,
            boxShadow: '0 0 0 9999px rgba(10, 39, 71, 0.58)',
          }}
        />
      ) : (
        <div aria-hidden="true" className="fixed inset-0 bg-brand-950/60 backdrop-blur-[2px]" />
      )}
      <div className="fixed inset-0" onMouseDown={(e) => e.preventDefault()} />

      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        className="fixed w-[min(360px,calc(100vw-32px))] rounded-3xl bg-white p-5 shadow-sheet motion-safe:transition-[top,left] motion-safe:duration-300"
        style={cardPos ?? { top: -9999, left: -9999 }}
      >
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
            <Icon size={22} strokeWidth={1.9} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-brand-500">
              {(i + 1).toLocaleString('ar-EG')} من {steps.length.toLocaleString('ar-EG')}
            </p>
            <h2 id="tour-title" className="display text-xl leading-snug text-ink">
              {step.title}
            </h2>
          </div>
          <button
            onClick={close}
            aria-label="إنهاء الجولة"
            className="-me-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-ink-faint hover:bg-stone-100 hover:text-ink"
          >
            <X size={18} />
          </button>
        </div>

        <p id="tour-body" className="mt-3 text-[14.5px] leading-7 text-ink-soft">
          {step.body}
          {usedFallback && step.fallbackNote && <span className="mt-1 block text-[13px] text-brand-600">{step.fallbackNote}</span>}
        </p>

        <div className="mt-4 flex gap-1" aria-hidden="true">
          {steps.map((_, n) => (
            <span
              key={n}
              className={`h-1.5 flex-1 rounded-full transition-colors ${n <= i ? 'bg-brand-500' : 'bg-brand-100'}`}
            />
          ))}
        </div>

        <div className="mt-4 flex items-center gap-2">
          <button ref={nextRef} onClick={next} className="btn-primary flex-1 py-2.5 text-sm">
            {i === 0 ? 'ابدأ الجولة' : last ? 'تمام، لنبدأ' : 'التالي'}
            {!last && <ArrowLeft size={16} />}
          </button>
          {i > 0 && (
            <button onClick={prev} className="btn-ghost px-3 py-2.5 text-sm" aria-label="السابق">
              <ArrowRight size={16} />
            </button>
          )}
          {i === 0 && (
            <button onClick={close} className="btn-ghost px-3 py-2.5 text-sm">
              لاحقًا
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
