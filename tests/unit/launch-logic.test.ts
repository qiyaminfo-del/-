import { describe, expect, it } from 'vitest';
import { pickCurrent, pickLastHeld, pickTasksSession, sessionTag, ONGOING_MS } from '@/lib/sessions';
import { resolveScope } from '@/lib/scope';
import { arDigits, firstName } from '@/lib/format';
import { parseSummary } from '@/components/SummaryView';
import { isSafeUrl, toLocalInput, weeklyDates } from '@/pages/admin/Sessions';
import { matchesName, normalizeAr } from '@/components/ui';
import type { Session } from '@/lib/types';

const NOW = new Date('2026-12-05T12:00:00Z').getTime();
const day = 86_400_000;
const s = (id: string, offsetDays: number, status: Session['status'] = 'scheduled'): Session => ({
  id,
  circle_id: 'c',
  title: id,
  held_at: new Date(NOW + offsetDays * day).toISOString(),
  status,
  recording_url: null,
});

const past2 = s('past2', -11, 'closed');
const past1 = s('past1', -4, 'closed');
const next1 = s('next1', 3);
const next2 = s('next2', 10);
const all = [next2, past2, next1, past1];

describe('أي جلسة تعرضها كل شاشة', () => {
  it('الجارية/القادمة للتواصل والحضور: أقرب قادمة', () => {
    expect(pickCurrent(all, NOW)?.id).toBe('next1');
  });

  it('الجلسة تبقى «جارية» ١٢ ساعة بعد موعدها ثم تنتقل للقادمة', () => {
    const today = s('today', 0);
    expect(pickCurrent([today, next1], NOW + ONGOING_MS - 1000)?.id).toBe('today');
    expect(pickCurrent([today, next1], NOW + ONGOING_MS + 1000)?.id).toBe('next1');
  });

  it('لا قادمة: آخر جلسة', () => {
    expect(pickCurrent([past1, past2], NOW)?.id).toBe('past1');
    expect(pickCurrent([], NOW)).toBeNull();
  });

  it('تقرير الشيخ: آخر مجلس انعقد، لا القادم', () => {
    expect(pickLastHeld(all, NOW)?.id).toBe('past1');
  });

  it('تقرير بلا أي مجلس منعقد: القادم بدل الفراغ', () => {
    expect(pickLastHeld([next1, next2], NOW)?.id).toBe('next1');
  });

  it('التكاليف السارية: آخر مجلس انعقد وعليه تكاليف', () => {
    expect(pickTasksSession(all, new Set(['past2', 'past1']), NOW)?.id).toBe('past1');
    // المجلس الأخير بلا تكاليف بعد: تبقى تكاليف الذي قبله سارية
    expect(pickTasksSession(all, new Set(['past2']), NOW)?.id).toBe('past2');
  });

  it('تكاليف وُضعت مسبقًا على مجلس قادم تظهر إن لم يكن قبلها شيء', () => {
    expect(pickTasksSession(all, new Set(['next2', 'next1']), NOW)?.id).toBe('next1');
  });

  it('لا تكاليف أصلًا: آخر مجلس انعقد (لتضاف عليه)', () => {
    expect(pickTasksSession(all, new Set(), NOW)?.id).toBe('past1');
  });

  it('وصف الجلسة في القائمة', () => {
    expect(sessionTag(next1, NOW)).toBe('قادم');
    expect(sessionTag(past1, NOW)).toBe('انعقد');
    expect(sessionTag(s('open', -4, 'scheduled'), NOW)).toContain('الكشف مفتوح');
  });
});

describe('نطاق الدور يطابق covers() في القاعدة', () => {
  const enrolled = ['a', 'b', 'c', 'd'];
  const members = [
    { group_id: 'g1', student_id: 'c' },
    { group_id: 'g1', student_id: 'x' }, // ليس في هذا المجلس
    { group_id: 'g2', student_id: 'd' },
  ];

  it('«كل طلاب المجلس» يغطي الجميع بلا إسناد', () => {
    expect(resolveScope(true, enrolled, [], []).sort()).toEqual(enrolled);
  });

  it('بالاسم وبالمجموعة معًا، بلا تكرار ولا من هو خارج المجلس', () => {
    const got = resolveScope(
      false,
      enrolled,
      [
        { student_id: 'a', group_id: null },
        { student_id: null, group_id: 'g1' },
        { student_id: 'c', group_id: null },
      ],
      members,
    );
    expect(got.sort()).toEqual(['a', 'c']);
  });

  it('مسؤول أُسند بمجموعة فقط لا تظهر قائمته فارغة', () => {
    expect(resolveScope(false, enrolled, [{ student_id: null, group_id: 'g2' }], members)).toEqual(['d']);
  });

  it('بلا إسناد ولا «الكل»: لا أحد', () => {
    expect(resolveScope(false, enrolled, [], members)).toEqual([]);
  });
});

describe('أسماء وأرقام', () => {
  it('التحية بالاسم الأول مع اللقب و«عبد»', () => {
    expect(firstName('محمد أحمد علي')).toBe('محمد');
    expect(firstName('الشيخ عبد الله الأنصاري')).toBe('الشيخ عبد الله');
    expect(firstName('عبد الرحمن حسن')).toBe('عبد الرحمن');
    expect(firstName('د. خالد')).toBe('د. خالد');
    expect(firstName('')).toBe('');
    expect(firstName(null)).toBe('');
  });

  it('الأرقام اللاتينية تُعرض عربية', () => {
    expect(arDigits('80٪ و 12 من 30')).toBe('٨٠٪ و ١٢ من ٣٠');
  });

  it('البحث بالاسم يتجاهل الهمزات والتاء المربوطة والتشكيل', () => {
    expect(matchesName('إسلام مصطفى', 'اسلام')).toBe(true);
    expect(matchesName('أسامة', 'اسامه')).toBe(true);
    expect(matchesName('مُحَمَّد', 'محمد')).toBe(true);
    expect(matchesName('خالد', 'عمر')).toBe(false);
    expect(matchesName('أي اسم', '  ')).toBe(true);
    expect(normalizeAr('  أحمد   علي ')).toBe('احمد علي');
  });
});

describe('عرض الملخص للطالب', () => {
  it('عناوين ونقاط وتكاليف، ويُسقط بنود القالب الفارغة والعناوين بلا محتوى', () => {
    const blocks = parseSummary(
      '## المحاور\n- الإخلاص\n-\n\n## الأدلة\n\n## التكاليف المطلوبة\n- [عبادة] ورد يومي\n- [نشاط]\nفقرة ختامية',
    );
    expect(blocks).toEqual([
      { kind: 'h', text: 'المحاور' },
      { kind: 'ul', items: ['الإخلاص'] },
      { kind: 'h', text: 'التكاليف المطلوبة' },
      { kind: 'ul', items: ['[عبادة] ورد يومي'] },
      { kind: 'p', text: 'فقرة ختامية' },
    ]);
  });

  it('ملخص فارغ أو قالب لم يُملأ لا يعرض شيئًا', () => {
    expect(parseSummary('## المحاور\n\n-\n\n## الفوائد\n\n-')).toEqual([]);
  });
});

describe('الجلسات في الإدارة', () => {
  it('الجدولة الأسبوعية: نفس اليوم والوقت، بحد أقصى ٢٦ أسبوعًا', () => {
    const first = '2026-12-12T18:00:00.000Z';
    const dates = weeklyDates(first, 4);
    expect(dates).toHaveLength(4);
    expect(new Date(dates[3]).getTime() - new Date(dates[0]).getTime()).toBe(21 * day);
    expect(weeklyDates(first, 1)).toEqual([first]);
    expect(weeklyDates(first, 500)).toHaveLength(26);
    expect(weeklyDates(first, 0)).toHaveLength(1);
  });

  it('رابط التسجيل http/https فقط (كقيد القاعدة)', () => {
    expect(isSafeUrl('https://youtu.be/x')).toBe(true);
    expect(isSafeUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeUrl('ftp://x')).toBe(false);
    expect(isSafeUrl('https://a b')).toBe(false);
  });

  it('حقل الموعد يعرض الوقت المحلي ويعود لنفس اللحظة', () => {
    const iso = '2026-12-12T18:30:00.000Z';
    expect(new Date(toLocalInput(iso)).toISOString()).toBe(iso);
  });
});
