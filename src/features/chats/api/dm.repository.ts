import { AppError, toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase/client';

import type { ChatUser, DmConversation, DmMessage, MessagesPage } from '../types/chats.types';

const MESSAGES_PAGE = 50;

async function requireUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new AppError('AUTH_INVALID_CREDENTIALS', 'errors.generic');
  return userId;
}

export const dmRepository = {
  async conversations(): Promise<DmConversation[]> {
    const userId = await requireUserId();
    const { data: mine, error } = await supabase
      .from('conversation_participants')
      .select('conversation_id, last_read_at, conversation:conversations(id, last_message_at)')
      .eq('user_id', userId)
      .eq('is_archived', false);
    if (error) throw toAppError(error);

    const rows = (mine as any[]).filter((row) => row.conversation);
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.conversation_id);

    const [othersRes, lastMsgsRes] = await Promise.all([
      supabase
        .from('conversation_participants')
        .select(
          'conversation_id, profile:profiles!conversation_participants_user_id_fkey(id, username, full_name, avatar_url)',
        )
        .in('conversation_id', ids)
        .neq('user_id', userId),
      supabase
        .from('messages')
        .select('conversation_id, body, sender_id, created_at, deleted_at')
        .in('conversation_id', ids)
        .order('created_at', { ascending: false })
        .limit(200),
    ]);

    const otherByConversation = new Map<string, ChatUser>();
    for (const row of (othersRes.data ?? []) as any[]) {
      if (!row.profile || otherByConversation.has(row.conversation_id)) continue;
      otherByConversation.set(row.conversation_id, {
        id: row.profile.id,
        username: row.profile.username,
        fullName: row.profile.full_name,
        avatarUrl: row.profile.avatar_url,
      });
    }

    const lastByConversation = new Map<
      string,
      { body: string | null; senderId: string; createdAt: string }
    >();
    for (const row of (lastMsgsRes.data ?? []) as any[]) {
      if (lastByConversation.has(row.conversation_id)) continue;
      lastByConversation.set(row.conversation_id, {
        body: row.deleted_at ? null : row.body,
        senderId: row.sender_id,
        createdAt: row.created_at,
      });
    }

    return rows
      .map((row) => {
        const lastMessage = lastByConversation.get(row.conversation_id) ?? null;
        return {
          id: row.conversation_id,
          otherUser:
            otherByConversation.get(row.conversation_id) ??
            ({ id: '', username: '', fullName: '', avatarUrl: null } as ChatUser),
          lastMessage,
          lastMessageAt: row.conversation.last_message_at,
          unread: lastMessage
            ? new Date(lastMessage.createdAt) > new Date(row.last_read_at) &&
              lastMessage.senderId !== userId
            : false,
        };
      })
      .sort((a, b) => (a.lastMessageAt < b.lastMessageAt ? 1 : -1));
  },

  /** Users I can start a DM with (username / name search). */
  async searchUsers(query: string): Promise<ChatUser[]> {
    const userId = await requireUserId();
    const trimmed = query.trim();
    if (!trimmed) return [];
    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, full_name, avatar_url')
      .or(`username.ilike.%${trimmed}%,full_name.ilike.%${trimmed}%`)
      .neq('id', userId)
      .limit(12);
    if (error) throw toAppError(error);
    return (data as any[]).map((row) => ({
      id: row.id,
      username: row.username,
      fullName: row.full_name,
      avatarUrl: row.avatar_url,
    }));
  },

  async startDm(otherUserId: string): Promise<string> {
    const { data, error } = await supabase.rpc('get_or_create_dm', { p_other: otherUserId });
    if (error) {
      const message = (error as { message?: string }).message ?? '';
      if (message.includes('dms')) throw new AppError('VALIDATION', 'chats.dmsRestricted', error);
      throw toAppError(error);
    }
    return data as string;
  },

  async otherParticipant(conversationId: string): Promise<ChatUser | null> {
    const userId = await requireUserId();
    const { data, error } = await supabase
      .from('conversation_participants')
      .select(
        'profile:profiles!conversation_participants_user_id_fkey(id, username, full_name, avatar_url)',
      )
      .eq('conversation_id', conversationId)
      .neq('user_id', userId)
      .maybeSingle();
    if (error) throw toAppError(error);
    const profile = (data as any)?.profile;
    return profile
      ? {
          id: profile.id,
          username: profile.username,
          fullName: profile.full_name,
          avatarUrl: profile.avatar_url,
        }
      : null;
  },

  /** Newest-first keyset page; render in an inverted list. */
  async messages(conversationId: string, cursor?: string): Promise<MessagesPage<DmMessage>> {
    let q = supabase
      .from('messages')
      .select('id, conversation_id, sender_id, body, created_at, deleted_at')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(MESSAGES_PAGE);
    if (cursor) q = q.lt('created_at', cursor);
    const { data, error } = await q;
    if (error) throw toAppError(error);
    const rows = data as any[];
    const items = rows.map((row) => ({
      id: row.id,
      conversationId: row.conversation_id,
      senderId: row.sender_id,
      body: row.deleted_at ? null : row.body,
      createdAt: row.created_at,
    }));
    return {
      items,
      nextCursor: rows.length === MESSAGES_PAGE ? rows[rows.length - 1].created_at : null,
    };
  },

  async send(conversationId: string, body: string): Promise<void> {
    const userId = await requireUserId();
    const { error } = await supabase.from('messages').insert({
      conversation_id: conversationId,
      sender_id: userId,
      body: body.trim(),
    });
    if (error) throw toAppError(error);
  },

  async markRead(conversationId: string): Promise<void> {
    const userId = await requireUserId();
    await supabase
      .from('conversation_participants')
      .update({ last_read_at: new Date().toISOString() })
      .eq('conversation_id', conversationId)
      .eq('user_id', userId);
  },
};
