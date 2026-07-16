import { AppError, toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase/client';

import type { GroupMessage, GroupSummary, MessagesPage } from '../types/chats.types';

const MESSAGES_PAGE = 50;

async function requireUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new AppError('AUTH_INVALID_CREDENTIALS', 'errors.generic');
  return userId;
}

function mapGroup(row: any, myRole: GroupSummary['myRole']): GroupSummary {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isPrivate: row.is_private,
    inviteCode: row.invite_code ?? null,
    membersCount: row.members_count,
    myRole,
    createdBy: row.created_by,
  };
}

export const groupsRepository = {
  async myGroups(): Promise<GroupSummary[]> {
    const userId = await requireUserId();
    const { data, error } = await supabase
      .from('group_members')
      .select(
        'role, group:groups(id, name, description, is_private, invite_code, members_count, created_by)',
      )
      .eq('user_id', userId)
      .order('joined_at', { ascending: false });
    if (error) throw toAppError(error);
    return (data as any[])
      .filter((row) => row.group)
      .map((row) => mapGroup(row.group, row.role));
  },

  async discover(query: string): Promise<GroupSummary[]> {
    let q = supabase
      .from('groups')
      .select('id, name, description, is_private, members_count, created_by')
      .eq('is_private', false)
      .order('members_count', { ascending: false })
      .limit(30);
    if (query.trim()) q = q.ilike('name', `%${query.trim()}%`);
    const { data, error } = await q;
    if (error) throw toAppError(error);
    return (data as any[]).map((row) => mapGroup(row, null));
  },

  async getGroup(id: string): Promise<GroupSummary> {
    const userId = await requireUserId();
    const [groupRes, memberRes] = await Promise.all([
      supabase
        .from('groups')
        .select('id, name, description, is_private, invite_code, members_count, created_by')
        .eq('id', id)
        .single(),
      supabase
        .from('group_members')
        .select('role')
        .eq('group_id', id)
        .eq('user_id', userId)
        .maybeSingle(),
    ]);
    if (groupRes.error) throw toAppError(groupRes.error);
    return mapGroup(groupRes.data, (memberRes.data?.role as GroupSummary['myRole']) ?? null);
  },

  async createGroup(input: {
    name: string;
    description?: string;
    isPrivate: boolean;
  }): Promise<string> {
    const { data, error } = await supabase.rpc('create_group', {
      p_name: input.name,
      p_description: input.description ?? null,
      p_is_private: input.isPrivate,
    });
    if (error) throw toAppError(error);
    return data as string;
  },

  async joinPublic(groupId: string): Promise<void> {
    const userId = await requireUserId();
    const { error } = await supabase
      .from('group_members')
      .upsert(
        { group_id: groupId, user_id: userId },
        { onConflict: 'group_id,user_id', ignoreDuplicates: true },
      );
    if (error) throw toAppError(error);
  },

  async joinByCode(code: string): Promise<string> {
    const { data, error } = await supabase.rpc('join_group_by_code', { p_code: code });
    if (error) {
      throw new AppError('NOT_FOUND', 'chats.invalidInvite', error);
    }
    return data as string;
  },

  async leave(groupId: string): Promise<void> {
    const userId = await requireUserId();
    const { error } = await supabase
      .from('group_members')
      .delete()
      .eq('group_id', groupId)
      .eq('user_id', userId);
    if (error) throw toAppError(error);
  },

  /** Newest-first keyset page; render in an inverted list. */
  async messages(groupId: string, cursor?: string): Promise<MessagesPage<GroupMessage>> {
    let q = supabase
      .from('group_messages')
      .select(
        'id, group_id, kind, body, created_at, deleted_at, ' +
          'sender:profiles!group_messages_sender_id_fkey(id, username, full_name, avatar_url)',
      )
      .eq('group_id', groupId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(MESSAGES_PAGE);
    if (cursor) q = q.lt('created_at', cursor);
    const { data, error } = await q;
    if (error) throw toAppError(error);
    const rows = data as any[];
    const items = rows.map((row) => ({
      id: row.id,
      groupId: row.group_id,
      sender: {
        id: row.sender?.id ?? '',
        username: row.sender?.username ?? '',
        fullName: row.sender?.full_name ?? '',
        avatarUrl: row.sender?.avatar_url ?? null,
      },
      kind: row.kind,
      body: row.deleted_at ? null : row.body,
      createdAt: row.created_at,
    }));
    return {
      items,
      nextCursor: rows.length === MESSAGES_PAGE ? rows[rows.length - 1].created_at : null,
    };
  },

  async sendMessage(groupId: string, body: string, kind: 'text' | 'announcement'): Promise<void> {
    const userId = await requireUserId();
    const { error } = await supabase.from('group_messages').insert({
      group_id: groupId,
      sender_id: userId,
      kind,
      body: body.trim(),
    });
    if (error) throw toAppError(error);
  },

  async markRead(groupId: string): Promise<void> {
    const userId = await requireUserId();
    await supabase
      .from('group_members')
      .update({ last_read_at: new Date().toISOString() })
      .eq('group_id', groupId)
      .eq('user_id', userId);
  },
};
