/**
 * «سجلّي»: ما يخص الطالب وحده في المجلس النشط: حضوره مجلسًا مجلسًا، ورسومه وإيصالاته.
 * القاعدة لا تُرجع له إلا صفوفه هو (student_id = auth.uid())، فلا يرى أحدًا غيره.
 */
import { useCallback, useEffect, useState } from 'react';
import { CalendarCheck2, Receipt, Wallet } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useApp } from '@/store/session';
import { Bar, Card, Chip, Empty, Loading, PageHead, Stat } from '@/components/ui';
import { formatDate, formatDateTime, formatMoney, formatNumber, formatTime, percent } from '@/lib/format';
import { DUE_TONE } from '@/lib/fees';
import {
  ATTENDANCE_LABEL,
  DUE_STATUS_LABEL,
  METHOD_LABEL,
  type AttendanceState,
  type FeeDue,
  type Payment,
  type Session,
} from '@/lib/types';

const STATE_TONE: Record<AttendanceState, 'good' | 'warn' | 'info' | 'bad'> = {
  present: 'good',
  late: 'warn',
  excused: 'info',
  absent: 'bad',
};

interface Line {
  session: Session;
  state: AttendanceState | null;
  arrived_at: string | null;
}

export default function Me() {
  const { profile, activeCircleId } = useApp();
  const [lines, setLines] = useState<Line[] | null>(null);
  const [dues, setDues] = useState<FeeDue[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);

  const load = useCallback(async () => {
    if (!profile || !activeCircleId) return setLines([]);
    setLines(null);
    const now = new Date().toISOString();
    const [{ data: sessions }, { data: enr }] = await Promise.all([
      supabase
        .from('sessions')
        .select('*')
        .eq('circle_id', activeCircleId)
        .lte('held_at', now)
        .order('held_at', { ascending: false })
        .limit(40),
      supabase.from('enrollments').select('id').eq('circle_id', activeCircleId).eq('student_id', profile.id),
    ]);
    const list = (sessions ?? []) as Session[];
    const enrollmentIds = (enr ?? []).map((e) => e.id as string);

    const [{ data: att }, { data: d }, { data: p }] = await Promise.all([
      list.length
        ? supabase
            .from('attendance')
            .select('session_id, state, arrived_at')
            .eq('student_id', profile.id)
            .in(
              'session_id',
              list.map((s) => s.id),
            )
        : Promise.resolve({ data: [] as { session_id: string; state: AttendanceState; arrived_at: string | null }[] }),
      enrollmentIds.length
        ? supabase.from('v_fee_dues').select('*').in('enrollment_id', enrollmentIds).order('period_start')
        : Promise.resolve({ data: [] as FeeDue[] }),
      enrollmentIds.length
        ? supabase.from('payments').select('*').in('enrollment_id', enrollmentIds).order('paid_at', { ascending: false })
        : Promise.resolve({ data: [] as Payment[] }),
    ]);
    const byS = new Map(
      ((att ?? []) as { session_id: string; state: AttendanceState; arrived_at: string | null }[]).map((a) => [
        a.session_id,
        a,
      ]),
    );
    setLines(
      list.map((s) => ({ session: s, state: byS.get(s.id)?.state ?? null, arrived_at: byS.get(s.id)?.arrived_at ?? null })),
    );
    setDues(((d ?? []) as FeeDue[]).map((x) => ({ ...x, net: Number(x.net), paid: Number(x.paid), remaining: Number(x.remaining) })));
    setPayments(((p ?? []) as Payment[]).map((x) => ({ ...x, amount: Number(x.amount) })));
  }, [profile, activeCircleId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (lines === null) return <Loading />;

  const marked = lines.filter((l) => l.state);
  const attended = marked.filter((l) => l.state === 'present' || l.state === 'late').length;
  const late = marked.filter((l) => l.state === 'late').length;
  const rate = percent(attended, marked.length);
  const remaining = dues.reduce((s, x) => s + Math.max(0, x.remaining), 0);

  return (
    <>
      <PageHead title="سجلّي" sub="حضورك ورسومك في هذا المجلس، لا يراها غيرك وغير المسؤولين" />

      <section className="mb-8">
        <h2 className="display mb-3 flex items-center gap-2 text-2xl">
          <CalendarCheck2 size={22} className="text-brand-600" />
          حضوري
        </h2>
        {marked.length === 0 ? (
          <Empty title="لم يُسجَّل لك حضور بعد" hint="بعد أول مجلس تحضره يظهر هنا سجلك ونسبة التزامك." />
        ) : (
          <>
            <div className="mb-3 grid grid-cols-3 gap-2">
              <Stat label="نسبة الحضور" value={`${formatNumber(rate)}٪`} tone={rate >= 75 ? 'good' : rate >= 50 ? 'warn' : 'bad'} />
              <Stat label="مجلسًا حضرت" value={`${formatNumber(attended)}/${formatNumber(marked.length)}`} />
              <Stat label="مرات التأخر" value={formatNumber(late)} tone={late ? 'warn' : 'neutral'} />
            </div>
            <div className="mb-4">
              <Bar value={rate} tone={rate >= 75 ? 'good' : rate >= 50 ? 'warn' : 'bad'} />
            </div>
            <div className="card divide-y divide-line p-0">
              {lines.slice(0, 12).map((l) => (
                <div key={l.session.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{l.session.title || 'مجلس'}</p>
                    <p className="text-xs text-ink-soft">
                      {formatDate(l.session.held_at)}
                      {l.arrived_at && ` · وصلت ${formatTime(l.arrived_at)}`}
                    </p>
                  </div>
                  {l.state ? (
                    <Chip tone={STATE_TONE[l.state]}>{ATTENDANCE_LABEL[l.state]}</Chip>
                  ) : (
                    <Chip>لم يُسجَّل</Chip>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      <section>
        <h2 className="display mb-3 flex items-center gap-2 text-2xl">
          <Wallet size={22} className="text-brand-600" />
          رسومي
        </h2>
        {dues.length === 0 ? (
          <Empty title="لا رسوم مسجّلة عليك" hint="إن كان للمجلس رسوم ستظهر هنا مع كل دفعة وإيصالها." />
        ) : (
          <>
            {remaining > 0 ? (
              <Card className="mb-3 border-amber-200 bg-amber-50/60">
                <p className="text-sm text-amber-900">
                  المتبقي عليك <span className="display text-lg">{formatMoney(remaining)}</span>
                </p>
              </Card>
            ) : (
              <Card className="mb-3 border-emerald-200 bg-emerald-50/60">
                <p className="text-sm font-medium text-emerald-800">لا متبقي عليك. جزاك الله خيرًا</p>
              </Card>
            )}
            <div className="space-y-2">
              {dues.map((d) => (
                <Card key={d.id}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{d.label}</span>
                    <Chip tone={DUE_TONE[d.status]}>{DUE_STATUS_LABEL[d.status]}</Chip>
                  </div>
                  <p className="mt-1 text-sm text-ink-soft">
                    دفعت {formatMoney(d.paid)} من {formatMoney(d.net)}
                    {d.remaining > 0 && ` · المتبقي ${formatMoney(d.remaining)}`}
                  </p>
                  {d.net > 0 && (
                    <div className="mt-2">
                      <Bar value={percent(d.paid, d.net)} tone={d.remaining > 0 ? 'warn' : 'good'} />
                    </div>
                  )}
                </Card>
              ))}
            </div>

            {payments.length > 0 && (
              <>
                <h3 className="mb-2 mt-6 flex items-center gap-2 font-semibold text-ink-soft">
                  <Receipt size={17} />
                  إيصالاتي
                </h3>
                <div className="card divide-y divide-line p-0">
                  {payments.map((p) => (
                    <div key={p.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                      <span className="font-mono text-xs text-ink-faint" dir="ltr">
                        #{p.receipt_no}
                      </span>
                      <span className="flex-1 text-ink-soft">
                        {formatDateTime(p.paid_at)} · {METHOD_LABEL[p.method]}
                      </span>
                      <span className={`font-semibold ${p.amount < 0 ? 'text-rose-700' : 'text-ink'}`}>
                        {formatMoney(p.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </section>
    </>
  );
}
