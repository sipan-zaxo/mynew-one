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

/** A retrieved-document citation attached to an assistant turn. */
export interface AiSource {
  title: string;
  page: number | null;
}

export type AiDocumentStatus = 'processing' | 'ready' | 'failed';

export interface AiDocument {
  id: string;
  title: string;
  status: AiDocumentStatus;
  pageCount: number;
  chunkCount: number;
  createdAt: string;
}

export interface AiDeck {
  id: string;
  title: string;
  cardCount: number;
  createdAt: string;
}

export interface AiCard {
  id: string;
  deckId: string;
  front: string;
  back: string;
  ease: number;
  intervalDays: number;
  reps: number;
  lapses: number;
  dueAt: string;
}

export type ReviewGrade = 'again' | 'hard' | 'good' | 'easy';

export interface QuizQuestion {
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export interface AiQuiz {
  id: string;
  title: string;
  questionCount: number;
  lastScore: number | null;
  createdAt: string;
}

export interface AiQuizDetail extends AiQuiz {
  questions: QuizQuestion[];
}

/** Events emitted by the ai-chat SSE stream. */
export type ChatStreamEvent =
  | { type: 'meta'; conversationId: string }
  | { type: 'sources'; sources: AiSource[] }
  | { type: 'token'; content: string }
  | { type: 'error'; code: string }
  | { type: 'done' };
