export const AI_MODES = ['chat', 'translate', 'rewrite', 'code', 'math', 'planner'] as const;
export type AiMode = (typeof AI_MODES)[number];

export interface AiConversation {
  id: string;
  title: string;
  mode: AiMode;
  isPinned: boolean;
  lastMessageAt: string;
}

export interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface AiUsage {
  messages: number;
  limit: number;
}

/** Events emitted by the ai-chat SSE stream. */
export type ChatStreamEvent =
  | { type: 'meta'; conversationId: string }
  | { type: 'token'; content: string }
  | { type: 'error'; code: string }
  | { type: 'done' };
