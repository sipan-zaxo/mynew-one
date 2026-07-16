import { useEffect } from 'react';

import { supabase } from '@/lib/supabase/client';

/**
 * Subscribes to Realtime INSERTs on a table (RLS-filtered server-side) and
 * calls back with each new row. `filter` is a postgres_changes filter like
 * `conversation_id=eq.<uuid>`; pass enabled=false while ids are unknown.
 */
export function useRealtimeInserts(
  table: string,
  filter: string,
  onInsert: (row: Record<string, unknown>) => void,
  enabled = true,
): void {
  useEffect(() => {
    if (!enabled) return;
    const channel = supabase
      .channel(`rt:${table}:${filter}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table, filter },
        (payload) => onInsert(payload.new as Record<string, unknown>),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // onInsert is intentionally not a dep — parents pass inline closures.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, filter, enabled]);
}
