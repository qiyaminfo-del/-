/**
 * رسائل وتأكيدات داخل التطبيق بدل نوافذ المتصفح (alert / confirm / prompt):
 * تظهر بهوية المنصة وبالعربية، ولا تتجمد بها الصفحة، وتعمل داخل تطبيق أندرويد كما في المتصفح.
 *
 *   toast('تم الحفظ')                         رسالة عابرة أسفل الشاشة
 *   toast(dbMessage(error), 'error')          رسالة خطأ تبقى أطول
 *   if (!(await ask({ title, body }))) return  تأكيد قبل عمل مؤثر
 *   const why = await askText({ title, label }) نص قصير (مثل سبب)، أو null عند الإلغاء
 *
 * <FeedbackHost /> يُركَّب مرة واحدة في جذر التطبيق. إن لم يُركَّب (كالاختبارات المعزولة) نرجع
 * لنوافذ المتصفح نفسها كي لا يتعطل أي مسار.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export type ToastTone = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  text: string;
  tone: ToastTone;
}

interface AskOptions {
  title: string;
  body?: string;
  /** نص زر التأكيد */
  confirm?: string;
  cancel?: string;
  /** زر أحمر لعمل لا يُتراجع عنه */
  danger?: boolean;
}

interface AskTextOptions extends AskOptions {
  label: string;
  placeholder?: string;
  initial?: string;
  /** أقل عدد حروف مقبول (بعد حذف المسافات) */
  minLength?: number;
  multiline?: boolean;
}

type Request =
  | { kind: 'ask'; opts: AskOptions; resolve: (ok: boolean) => void }
  | { kind: 'text'; opts: AskTextOptions; resolve: (v: string | null) => void };

let mounted = 0;
let nextId = 1;
let pushToast: ((t: ToastItem) => void) | null = null;
let pushRequest: ((r: Request) => void) | null = null;

export function toast(text: string, tone: ToastTone = 'success') {
  if (!pushToast) {
    if (tone === 'error') window.alert(text);
    return;
  }
  pushToast({ id: nextId++, text, tone });
}

export function ask(opts: AskOptions): Promise<boolean> {
  if (!pushRequest || !mounted) {
    return Promise.resolve(window.confirm([opts.title, opts.body].filter(Boolean).join('\n\n')));
  }
  return new Promise((resolve) => pushRequest!({ kind: 'ask', opts, resolve }));
}

export function askText(opts: AskTextOptions): Promise<string | null> {
  if (!pushRequest || !mounted) {
    const v = window.prompt([opts.title, opts.label].filter(Boolean).join('\n'), opts.initial ?? '');
    return Promise.resolve(v == null ? null : v.trim());
  }
  return new Promise((resolve) => pushRequest!({ kind: 'text', opts, resolve }));
}

const TONE_STYLE: Record<ToastTone, { box: string; Icon: typeof Info }> = {
  success: { box: 'bg-emerald-700 text-white', Icon: CheckCircle2 },
  error: { box: 'bg-rose-700 text-white', Icon: XCircle },
  info: { box: 'bg-brand-900 text-white', Icon: Info },
};

export function FeedbackHost() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [queue, setQueue] = useState<Request[]>([]);

  useEffect(() => {
    mounted += 1;
    pushToast = (t) => {
      setToasts((list) => [...list.slice(-2), t]);
      window.setTimeout(
        () => setToasts((list) => list.filter((x) => x.id !== t.id)),
        t.tone === 'error' ? 7000 : 3200,
      );
    };
    pushRequest = (r) => setQueue((q) => [...q, r]);
    return () => {
      mounted -= 1;
      if (!mounted) {
        pushToast = null;
        pushRequest = null;
      }
    };
  }, []);

  const current = queue[0];
  const done = () => setQueue((q) => q.slice(1));

  return (
    <>
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(88px+env(safe-area-inset-bottom))] z-[80] flex flex-col items-center gap-2 px-4 lg:bottom-6"
      >
        {toasts.map((t) => {
          const { box, Icon } = TONE_STYLE[t.tone];
          return (
            <div
              key={t.id}
              role={t.tone === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex w-full max-w-md items-start gap-2.5 rounded-2xl px-4 py-3 text-sm leading-6 shadow-lift animate-rise ${box}`}
            >
              <Icon size={18} className="mt-0.5 shrink-0 opacity-90" />
              <span className="flex-1">{t.text}</span>
              <button
                onClick={() => setToasts((list) => list.filter((x) => x.id !== t.id))}
                aria-label="إخفاء"
                className="-me-1 grid h-6 w-6 shrink-0 place-items-center rounded-full opacity-70 hover:opacity-100"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>

      {current?.kind === 'ask' && (
        <AskDialog
          key={queue.length}
          opts={current.opts}
          onDone={(ok) => {
            current.resolve(ok);
            done();
          }}
        />
      )}
      {current?.kind === 'text' && (
        <AskTextDialog
          key={queue.length}
          opts={current.opts}
          onDone={(v) => {
            current.resolve(v);
            done();
          }}
        />
      )}
    </>
  );
}

function DialogFrame({
  title,
  body,
  danger,
  onCancel,
  children,
}: {
  title: string;
  body?: string;
  danger?: boolean;
  onCancel: () => void;
  children: React.ReactNode;
}) {
  const titleId = useId();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCancel();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-brand-950/55 p-0 backdrop-blur-[3px] animate-fade sm:items-center sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full rounded-t-3xl bg-white p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-sheet animate-sheet sm:max-w-sm sm:rounded-3xl sm:pb-6"
      >
        <div className="flex items-start gap-3">
          <span
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${
              danger ? 'bg-rose-50 text-rose-600' : 'bg-brand-50 text-brand-600'
            }`}
          >
            {danger ? <AlertTriangle size={20} /> : <Info size={20} />}
          </span>
          <div className="min-w-0 flex-1 pt-1">
            <h2 id={titleId} className="display text-xl leading-snug">
              {title}
            </h2>
            {body && <p className="mt-1.5 whitespace-pre-line text-sm leading-7 text-ink-soft">{body}</p>}
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

function AskDialog({ opts, onDone }: { opts: AskOptions; onDone: (ok: boolean) => void }) {
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => okRef.current?.focus(), []);
  return (
    <DialogFrame title={opts.title} body={opts.body} danger={opts.danger} onCancel={() => onDone(false)}>
      <div className="mt-6 flex gap-2">
        <button
          ref={okRef}
          className={`flex-1 ${opts.danger ? 'btn bg-rose-600 text-white hover:bg-rose-700' : 'btn-primary'}`}
          onClick={() => onDone(true)}
        >
          {opts.confirm ?? 'تأكيد'}
        </button>
        <button className="btn-ghost flex-1" onClick={() => onDone(false)}>
          {opts.cancel ?? 'إلغاء'}
        </button>
      </div>
    </DialogFrame>
  );
}

function AskTextDialog({ opts, onDone }: { opts: AskTextOptions; onDone: (v: string | null) => void }) {
  const [value, setValue] = useState(opts.initial ?? '');
  const id = useId();
  const min = opts.minLength ?? 1;
  const ok = value.trim().length >= min;
  const submit = () => ok && onDone(value.trim());

  return (
    <DialogFrame title={opts.title} body={opts.body} danger={opts.danger} onCancel={() => onDone(null)}>
      <form
        className="mt-5"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="label" htmlFor={id}>
          {opts.label}
        </label>
        {opts.multiline ? (
          <textarea
            id={id}
            autoFocus
            className="field min-h-24"
            placeholder={opts.placeholder}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        ) : (
          <input
            id={id}
            autoFocus
            className="field"
            placeholder={opts.placeholder}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        )}
        <div className="mt-5 flex gap-2">
          <button
            type="submit"
            disabled={!ok}
            className={`flex-1 ${opts.danger ? 'btn bg-rose-600 text-white hover:bg-rose-700' : 'btn-primary'}`}
          >
            {opts.confirm ?? 'حفظ'}
          </button>
          <button type="button" className="btn-ghost flex-1" onClick={() => onDone(null)}>
            {opts.cancel ?? 'إلغاء'}
          </button>
        </div>
      </form>
    </DialogFrame>
  );
}
