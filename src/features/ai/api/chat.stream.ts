import { fetch as expoFetch } from 'expo/fetch';

import { AppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase/client';

import type { AiMode, ChatStreamEvent } from '../types/ai.types';

const FUNCTION_PATH = '/functions/v1/ai-chat';

export interface StreamChatParams {
  message: string;
  conversationId?: string;
  mode?: AiMode;
  signal?: AbortSignal;
  onEvent: (event: ChatStreamEvent) => void;
}

function errorCodeToKey(code: string): string {
  switch (code) {
    case 'QUOTA_EXCEEDED':
      return 'ai.quotaExceeded';
    case 'RATE_LIMITED':
      return 'errors.rateLimited';
    case 'FORBIDDEN':
      return 'auth.guestGateBody';
    default:
      return 'errors.generic';
  }
}

/**
 * Streams a chat turn from the ai-chat Edge Function over SSE.
 * Uses expo/fetch — React Native's built-in fetch cannot stream bodies.
 */
export async function streamChat({
  message,
  conversationId,
  mode = 'chat',
  signal,
  onEvent,
}: StreamChatParams): Promise<void> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new AppError('AUTH_INVALID_CREDENTIALS', 'errors.generic');

  const base = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
  const response = await expoFetch(`${base}${FUNCTION_PATH}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ message, conversationId, mode }),
    signal,
  });

  if (!response.ok) {
    let code = 'INTERNAL';
    try {
      const parsed = await response.json();
      code = parsed?.error?.code ?? code;
    } catch {
      // non-JSON error body — keep generic code
    }
    throw new AppError('SERVER', errorCodeToKey(code));
  }

  if (!response.body) throw new AppError('SERVER', 'errors.generic');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    // SSE frames are separated by a blank line.
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';
    for (const frame of frames) {
      const data = frame.trim().replace(/^data: ?/, '');
      if (!data) continue;
      try {
        onEvent(JSON.parse(data) as ChatStreamEvent);
      } catch {
        // malformed frame — skip
      }
    }
  }
}
