const dateFmt = new Intl.DateTimeFormat('ar-EG', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

const timeFmt = new Intl.DateTimeFormat('ar-EG', { hour: 'numeric', minute: '2-digit' });

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return dateFmt.format(new Date(iso));
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${dateFmt.format(d)} · ${timeFmt.format(d)}`;
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return timeFmt.format(new Date(iso));
}

export function formatMoney(n: number, currency = 'EGP'): string {
  return new Intl.NumberFormat('ar-EG', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('ar-EG').format(n);
}

export function percent(part: number, total: number): number {
  if (!total) return 0;
  return Math.round((part / total) * 100);
}

export function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null;
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

/** عدد مع تمييزه بالعربية: «أسبوع» «أسبوعين» «٣ أسابيع» «١١ أسبوعًا» */
function countAr(n: number, one: string, two: string, few: string, many: string): string {
  if (n === 1) return one;
  if (n === 2) return two;
  return `${formatNumber(n)} ${n >= 3 && n <= 10 ? few : many}`;
}
const days = (n: number) => countAr(n, 'يوم', 'يومين', 'أيام', 'يومًا');
const weeks = (n: number) => countAr(n, 'أسبوع', 'أسبوعين', 'أسابيع', 'أسبوعًا');
const months = (n: number) => countAr(n, 'شهر', 'شهرين', 'أشهر', 'شهرًا');

export function relativeDay(iso: string | null | undefined): string {
  if (!iso) return 'لم يحدث بعد';
  const diff = new Date(iso).getTime() - Date.now();

  // المستقبل: «بعد ٣ أيام». التقريب بالأعلى كي لا يُقال «اليوم» لموعد بعد ٢٠ ساعة
  if (diff > 0) {
    const d = Math.ceil(diff / 86_400_000);
    if (d <= 1) return 'اليوم أو غدًا';
    if (d < 7) return `بعد ${days(d)}`;
    if (d < 30) return `بعد ${weeks(Math.ceil(d / 7))}`;
    return `بعد ${months(Math.ceil(d / 30))}`;
  }

  const d = daysSince(iso) ?? 0;
  if (d === 0) return 'اليوم';
  if (d === 1) return 'أمس';
  if (d < 7) return `منذ ${days(d)}`;
  if (d < 30) return `منذ ${weeks(Math.floor(d / 7))}`;
  return `منذ ${months(Math.floor(d / 30))}`;
}

export function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/** أرقام لاتينية داخل نص ← أرقام عربية (٠١٢…) لتتسق مع بقية الواجهة */
export function arDigits(s: string): string {
  return s.replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
}

const TITLES = new Set(['الشيخ', 'شيخ', 'د.', 'د', 'دكتور', 'الدكتور', 'أ.', 'أستاذ', 'الأستاذ', 'م.', 'مهندس', 'المهندس']);

/** الاسم الأول للتحية؛ ويُبقي اللقب معه («الشيخ عبد الله» لا «الشيخ») */
export function firstName(full: string | null | undefined): string {
  const parts = (full ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  let i = 0;
  const out: string[] = [];
  if (TITLES.has(parts[0]) && parts.length > 1) out.push(parts[i++]);
  // «عبد» يتبعه ما بعده: عبد الله، عبد الرحمن
  if (parts[i] === 'عبد' && parts[i + 1]) out.push(parts[i++]);
  out.push(parts[i]);
  return out.join(' ');
}
