import { toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase/client';

import type { AiConversation, AiMessage, AiUsage } from '../types/ai.types';

const FREE_DAILY_LIMIT = 15;

export const aiRepository = {
  async listConversations(): Promise<AiConversation[]> {
    const { data, error } = await supabase
      .from('ai_conversations')
      .select('id, title, mode, is_pinned, last_message_at')
      .order('is_pinned', { ascending: false })
      .order('last_message_at', { ascending: false })
      .limit(50);
    if (error) throw toAppError(error);
    return data.map((row) => ({
      id: row.id,
      title: row.title,
      mode: row.mode,
      isPinned: row.is_pinned,
      lastMessageAt: row.last_message_at,
    }));
  },

  async getMessages(conversationId: string): Promise<AiMessage[]> {
    const { data, error } = await supabase
      .from('ai_messages')
      .select('id, role, content, created_at')
      .eq('conversation_id', conversationId)
      .in('role', ['user', 'assistant'])
      .order('created_at', { ascending: true })
      .limit(200);
    if (error) throw toAppError(error);
    return data.map((row) => ({
      id: row.id,
      role: row.role as 'user' | 'assistant',
      content: row.content,
      createdAt: row.created_at,
    }));
  },

  async deleteConversation(id: string): Promise<void> {
    const { error } = await supabase.from('ai_conversations').delete().eq('id', id);
    if (error) throw toAppError(error);
  },

  async togglePin(id: string, pinned: boolean): Promise<void> {
    const { error } = await supabase
      .from('ai_conversations')
      .update({ is_pinned: pinned })
      .eq('id', id);
    if (error) throw toAppError(error);
  },

  async todayUsage(): Promise<AiUsage> {
    const { data, error } = await supabase
      .from('ai_usage')
      .select('messages')
      .eq('day', new Date().toISOString().slice(0, 10))
      .maybeSingle();
    if (error) throw toAppError(error);
    return { messages: data?.messages ?? 0, limit: FREE_DAILY_LIMIT };
  },
};
