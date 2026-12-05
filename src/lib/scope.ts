/**
 * نطاق دور ما: من يغطيهم من الطلاب؟ نفس قاعدة covers() في القاعدة بالضبط:
 * «كل طلاب المجلس» (scope_all)، أو طلاب مُسندون بالاسم، أو أعضاء مجموعات مُسندة.
 * (كان الحساب القديم يكتفي بالمُسندين بالاسم، فتظهر قائمة من أُسند بمجموعة فارغة.)
 */
import { supabase } from '@/lib/supabase';
import { fetchAll, selectIn } from '@/lib/query';

export interface ScopeAssignment {
  student_id: string | null;
  group_id: string | null;
}

/** حساب خالص للاختبار: يجمع المُسندين بالاسم وأعضاء المجموعات، أو الجميع */
export function resolveScope(
  scopeAll: boolean,
  enrolled: string[],
  assignments: ScopeAssignment[],
  groupMembers: { group_id: string; student_id: string }[],
): string[] {
  if (scopeAll) return [...new Set(enrolled)];
  const inCircle = new Set(enrolled);
  const groups = new Set(assignments.map((a) => a.group_id).filter(Boolean) as string[]);
  const out = new Set<string>();
  for (const a of assignments) if (a.student_id && inCircle.has(a.student_id)) out.add(a.student_id);
  for (const m of groupMembers) if (groups.has(m.group_id) && inCircle.has(m.student_id)) out.add(m.student_id);
  return [...out];
}

/** طلاب المجلس الذين يغطيهم هذا الدور (roleId) */
export async function studentsInScope(roleId: string, circleId: string): Promise<string[]> {
  const [{ data: role }, enrolled, assignments] = await Promise.all([
    supabase.from('roles').select('scope_all').eq('id', roleId).maybeSingle(),
    fetchAll<{ student_id: string }>(() =>
      supabase.from('enrollments').select('id, student_id').eq('circle_id', circleId),
    ),
    fetchAll<ScopeAssignment & { id: string }>(() =>
      supabase.from('assignments').select('id, student_id, group_id').eq('role_id', roleId).is('revoked_at', null),
    ),
  ]);
  const groupIds = [...new Set(assignments.map((a) => a.group_id).filter(Boolean) as string[])];
  const members = await selectIn<{ group_id: string; student_id: string }>(
    'student_group_members',
    'group_id, student_id',
    'group_id',
    groupIds,
    (q) => q,
    'student_id', // الجدول بلا عمود id
  );
  return resolveScope(
    Boolean((role as { scope_all?: boolean } | null)?.scope_all),
    enrolled.map((e) => e.student_id),
    assignments,
    members,
  );
}
