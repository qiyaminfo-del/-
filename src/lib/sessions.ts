/**
 * أي جلسة نعرض؟ قواعد صريحة ومختبرة بدل «الجلسة القادمة» لكل الشاشات:
 *  - الجارية/القادمة: للتواصل والحضور (ما نستعد له الآن).
 *  - آخر مجلس انعقد: لتقرير الشيخ (لا معنى لتقرير مجلس لم يحدث).
 *  - تكاليف سارية: تُستخرج من ملخص المجلس بعد انعقاده، فتُربط به؛ فهي تكاليف آخر مجلس انعقد
 *    وعليه تكاليف، لا تكاليف المجلس القادم (الذي لم يُكلَّف فيه أحد بعد).
 */
import type { Session } from '@/lib/types';

/** الجلسة تُعدّ «جارية» حتى ١٢ ساعة بعد موعدها */
export const ONGOING_MS = 12 * 3600_000;

const t = (s: Session) => new Date(s.held_at).getTime();

/** الجارية أو أقرب قادمة؛ وإن لم توجد فآخر جلسة */
export function pickCurrent(sessions: Session[], now = Date.now()): Session | null {
  const upcoming = sessions.filter((s) => t(s) >= now - ONGOING_MS).sort((a, b) => t(a) - t(b));
  if (upcoming.length) return upcoming[0];
  return latest(sessions);
}

/** آخر جلسة بدأت فعلًا؛ وإن لم تنعقد أي جلسة بعد فالقادمة */
export function pickLastHeld(sessions: Session[], now = Date.now()): Session | null {
  const held = sessions.filter((s) => t(s) <= now);
  return latest(held) ?? pickCurrent(sessions, now);
}

/** جلسة التكاليف السارية: آخر جلسة انعقدت ولها تكاليف، ثم أقرب قادمة لها تكاليف، ثم آخر جلسة انعقدت */
export function pickTasksSession(sessions: Session[], withTasks: Set<string>, now = Date.now()): Session | null {
  const has = sessions.filter((s) => withTasks.has(s.id));
  const heldWith = latest(has.filter((s) => t(s) <= now));
  if (heldWith) return heldWith;
  const nextWith = has.filter((s) => t(s) > now).sort((a, b) => t(a) - t(b))[0];
  return nextWith ?? pickLastHeld(sessions, now);
}

function latest(list: Session[]): Session | null {
  return list.reduce<Session | null>((best, s) => (!best || t(s) > t(best) ? s : best), null);
}

/** وصف قصير بجوار اسم الجلسة في القائمة */
export function sessionTag(s: Session, now = Date.now()): string {
  const d = t(s);
  if (d > now) return 'قادم';
  if (d >= now - ONGOING_MS) return 'اليوم';
  return s.status === 'closed' ? 'انعقد' : 'انعقد (الكشف مفتوح)';
}
