/**
 * «حسابي»: يفتح من صورة الاسم (الشريط العلوي على الهاتف، وأسفل الشريط الجانبي على الكمبيوتر).
 * بياناتي تُحفظ تلقائيًا، وتغيير كلمة المرور، وتسجيل الخروج. متاح لكل الأدوار بلا استثناء،
 * فلا يبقى أحد على الهاتف بلا طريق للخروج أو لتصحيح رقمه.
 */
import { useState } from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useApp } from '@/store/session';
import { AutoField, Chip, Sheet } from '@/components/ui';
import { toast } from '@/components/feedback';
import { authMessage, dbMessage } from '@/lib/errors';
import { ROLE_LABEL, type Profile } from '@/lib/types';

type Editable = 'full_name' | 'phone' | 'university' | 'major' | 'city';

export function AccountSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { profile, roles, circles, activeCircleId, signOut, refreshContext } = useApp();
  const [pw, setPw] = useState(false);

  if (!open || !profile) return null;

  const here = roles.filter((r) => r.circle_id === activeCircleId);
  const labels = [...new Set(here.map((r) => ROLE_LABEL[r.role]))];
  const circle = circles.find((c) => c.id === activeCircleId);

  async function save(field: Editable, raw: string) {
    const value = raw.trim();
    if (field === 'full_name' && value.length < 2) {
      toast('الاسم حرفان على الأقل', 'error');
      return;
    }
    const { error } = await supabase
      .from('profiles')
      .update({ [field]: value ? value.slice(0, field === 'phone' ? 30 : 120) : null } satisfies Partial<Profile>)
      .eq('id', profile!.id);
    if (error) toast(dbMessage(error), 'error');
    else if (field === 'full_name') void refreshContext();
  }

  return (
    <Sheet open onClose={onClose} title="حسابي">
      <div className="mb-5 flex items-center gap-3 rounded-2xl bg-brand-50/70 p-3.5">
        <span className="display grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-600 text-xl text-white">
          {profile.full_name.trim().charAt(0) || '؟'}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{profile.full_name}</p>
          <p className="truncate text-xs text-ink-soft">
            {profile.username ? (
              <span dir="ltr">@{profile.username}</span>
            ) : (
              (circle?.name ?? '')
            )}
          </p>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap gap-1.5">
        {(labels.length ? labels : ['طالب']).map((l) => (
          <Chip key={l} tone="info">
            {l}
          </Chip>
        ))}
      </div>

      <div className="space-y-3">
        <AutoField label="الاسم الكامل" value={profile.full_name} onSave={(v) => save('full_name', v)} />
        <AutoField label="رقم الهاتف (واتساب)" type="tel" dir="ltr" value={profile.phone} onSave={(v) => save('phone', v)} />
        <div className="grid grid-cols-2 gap-3">
          <AutoField label="الجامعة" value={profile.university} onSave={(v) => save('university', v)} />
          <AutoField label="التخصص" value={profile.major} onSave={(v) => save('major', v)} />
        </div>
        <AutoField label="المدينة" value={profile.city} onSave={(v) => save('city', v)} />
      </div>
      <p className="mt-2 text-xs text-ink-faint">كل تعديل يُحفظ تلقائيًا.</p>

      <div className="mt-6 space-y-2 border-t border-line pt-5">
        {pw ? (
          <PasswordForm onDone={() => setPw(false)} />
        ) : (
          <button className="btn-ghost w-full" onClick={() => setPw(true)}>
            <KeyRound size={16} />
            تغيير كلمة المرور
          </button>
        )}
        <button
          className="btn w-full text-rose-700 hover:bg-rose-50"
          onClick={() => {
            onClose();
            void signOut();
          }}
        >
          <LogOut size={16} />
          تسجيل الخروج
        </button>
      </div>
    </Sheet>
  );
}

function PasswordForm({ onDone }: { onDone: () => void }) {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (a.length < 8) return setErr('كلمة المرور ٨ أحرف على الأقل.');
    if (a !== b) return setErr('الكلمتان غير متطابقتين.');
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: a });
    setBusy(false);
    if (error) return setErr(authMessage(error));
    toast('غُيّرت كلمة المرور');
    onDone();
  }

  return (
    <form
      className="rounded-2xl border border-line p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label className="label" htmlFor="pw-new">
        كلمة المرور الجديدة
      </label>
      <input
        id="pw-new"
        type="password"
        autoComplete="new-password"
        dir="ltr"
        className="field"
        value={a}
        onChange={(e) => setA(e.target.value)}
      />
      <label className="label mt-3" htmlFor="pw-again">
        أعد كتابتها
      </label>
      <input
        id="pw-again"
        type="password"
        autoComplete="new-password"
        dir="ltr"
        className="field"
        value={b}
        onChange={(e) => setB(e.target.value)}
      />
      {err && <p className="mt-2 text-sm text-rose-700">{err}</p>}
      <div className="mt-3 flex gap-2">
        <button type="submit" className="btn-primary flex-1" disabled={busy}>
          {busy ? 'جارٍ الحفظ…' : 'حفظ كلمة المرور'}
        </button>
        <button type="button" className="btn-ghost" onClick={onDone}>
          إلغاء
        </button>
      </div>
    </form>
  );
}
