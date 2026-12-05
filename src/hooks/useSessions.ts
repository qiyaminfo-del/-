import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useApp } from '@/store/session';
import type { Session, WaTemplate } from '@/lib/types';
import { pickCurrent, pickLastHeld, pickTasksSession } from '@/lib/sessions';

/** الجلسة القادمة أو الجارية في المجلس النشط. */
export function useCurrentSession() {
  const circleId = useApp((s) => s.activeCircleId);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!circleId) {
      setSession(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const since = new Date(Date.now() - 12 * 3600_000).toISOString();
    const { data } = await supabase
      .from('sessions')
      .select('*')
      .eq('circle_id', circleId)
      .gte('held_at', since)
      .order('held_at', { ascending: true })
      .limit(1);

    if (data && data.length) {
      setSession(data[0] as Session);
    } else {
      const { data: last } = await supabase
        .from('sessions')
        .select('*')
        .eq('circle_id', circleId)
        .order('held_at', { ascending: false })
        .limit(1);
      setSession((last?.[0] as Session) ?? null);
    }
    setLoading(false);
  }, [circleId]);

  useEffect(() => {
    void load();
  }, [load]);

  return { session, loading, reload: load };
}

export type SessionMode = 'current' | 'report' | 'tasks';

/**
 * جلسات المجلس النشط مع اختيار افتراضي مناسب للشاشة، ويمكن للمستخدم التبديل لغيرها.
 * current = الجارية/القادمة، report = آخر مجلس انعقد، tasks = جلسة التكاليف السارية.
 */
export function useSessionChoice(mode: SessionMode) {
  const circleId = useApp((s) => s.activeCircleId);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(
    async (keep?: string | null) => {
      if (!circleId) {
        setSessions([]);
        setChosenId(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      const { data } = await supabase
        .from('sessions')
        .select('*')
        .eq('circle_id', circleId)
        .order('held_at', { ascending: false })
        .limit(40);
      const list = (data ?? []) as Session[];

      let pick: Session | null;
      if (keep && list.some((s) => s.id === keep)) pick = list.find((s) => s.id === keep)!;
      else if (mode === 'current') pick = pickCurrent(list);
      else if (mode === 'report') pick = pickLastHeld(list);
      else {
        const ids = list.map((s) => s.id);
        const { data: t } = ids.length
          ? await supabase.from('tasks').select('session_id').in('session_id', ids)
          : { data: [] as { session_id: string }[] };
        pick = pickTasksSession(list, new Set((t ?? []).map((r) => r.session_id as string)));
      }
      setSessions(list);
      setChosenId(pick?.id ?? null);
      setLoading(false);
    },
    [circleId, mode],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const session = sessions.find((s) => s.id === chosenId) ?? null;
  return {
    sessions,
    session,
    loading,
    choose: setChosenId,
    /** يعيد التحميل ويُبقي الجلسة المختارة */
    reload: () => load(chosenId),
  };
}

export function useTemplates() {
  const circleId = useApp((s) => s.activeCircleId);
  const [templates, setTemplates] = useState<WaTemplate[]>([]);

  useEffect(() => {
    void (async () => {
      const { data } = await supabase
        .from('wa_templates')
        .select('*')
        .or(`circle_id.is.null,circle_id.eq.${circleId ?? '00000000-0000-0000-0000-000000000000'}`)
        .order('label');
      setTemplates((data ?? []) as WaTemplate[]);
    })();
  }, [circleId]);

  return templates;
}
