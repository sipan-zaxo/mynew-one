import { toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase/client';

import type { AppNotification } from '@/features/chats/types/chats.types';

export const notificationsRepository = {
  async list(): Promise<AppNotification[]> {
    const { data, error } = await supabase
      .from('notifications')
      .select(
        'id, type, entity_type, entity_id, title, data, read_at, created_at, ' +
          'actor:profiles!notifications_actor_id_fkey(id, username, full_name, avatar_url)',
      )
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw toAppError(error);
    return (data as any[]).map((row) => ({
      id: row.id,
      type: row.type,
      actor: row.actor
        ? {
            id: row.actor.id,
            username: row.actor.username,
            fullName: row.actor.full_name,
            avatarUrl: row.actor.avatar_url,
          }
        : null,
      entityType: row.entity_type,
      entityId: row.entity_id,
      title: row.title,
      data: row.data ?? {},
      readAt: row.read_at,
      createdAt: row.created_at,
    }));
  },

  async unreadCount(): Promise<number> {
    const { count, error } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .is('read_at', null);
    if (error) throw toAppError(error);
    return count ?? 0;
  },

  async markAllRead(): Promise<void> {
    const { error } = await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .is('read_at', null);
    if (error) throw toAppError(error);
  },
};
