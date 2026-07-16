import { toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase/client';

import { sm2Next } from '../lib/sm2';
import type {
  AiCard,
  AiDeck,
  AiQuiz,
  AiQuizDetail,
  QuizQuestion,
  ReviewGrade,
} from '../types/ai.types';
import { invokeError } from './documents.repository';

export interface GenerateInput {
  type: 'flashcards' | 'quiz';
  topic?: string;
  conversationId?: string;
  documentId?: string;
  count?: number;
}

export const studyRepository = {
  async generate(input: GenerateInput): Promise<{ id: string; type: string; title: string }> {
    const { data, error } = await supabase.functions.invoke('ai-generate', { body: input });
    if (error) throw await invokeError(error, 'ai.quotaExceeded');
    return data;
  },

  // ── Decks ─────────────────────────────────────────────────────────────────

  async listDecks(): Promise<AiDeck[]> {
    const { data, error } = await supabase
      .from('ai_decks')
      .select('id, title, card_count, created_at')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw toAppError(error);
    return data.map((row) => ({
      id: row.id,
      title: row.title,
      cardCount: row.card_count,
      createdAt: row.created_at,
    }));
  },

  async getCards(deckId: string): Promise<AiCard[]> {
    const { data, error } = await supabase
      .from('ai_cards')
      .select('id, deck_id, front, back, ease, interval_days, reps, lapses, due_at')
      .eq('deck_id', deckId)
      .order('due_at', { ascending: true });
    if (error) throw toAppError(error);
    return data.map((row) => ({
      id: row.id,
      deckId: row.deck_id,
      front: row.front,
      back: row.back,
      ease: row.ease,
      intervalDays: row.interval_days,
      reps: row.reps,
      lapses: row.lapses,
      dueAt: row.due_at,
    }));
  },

  /** Applies SM-2 locally, persists the new schedule, returns it for cache updates. */
  async reviewCard(card: AiCard, grade: ReviewGrade): Promise<AiCard> {
    const next = sm2Next(card, grade);
    const { error } = await supabase
      .from('ai_cards')
      .update({
        ease: next.ease,
        interval_days: next.intervalDays,
        reps: next.reps,
        lapses: next.lapses,
        due_at: next.dueAt.toISOString(),
      })
      .eq('id', card.id);
    if (error) throw toAppError(error);
    return {
      ...card,
      ease: next.ease,
      intervalDays: next.intervalDays,
      reps: next.reps,
      lapses: next.lapses,
      dueAt: next.dueAt.toISOString(),
    };
  },

  async deleteDeck(id: string): Promise<void> {
    const { error } = await supabase.from('ai_decks').delete().eq('id', id);
    if (error) throw toAppError(error);
  },

  // ── Quizzes ───────────────────────────────────────────────────────────────

  async listQuizzes(): Promise<AiQuiz[]> {
    const { data, error } = await supabase
      .from('ai_quizzes')
      .select('id, title, question_count, last_score, created_at')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw toAppError(error);
    return data.map((row) => ({
      id: row.id,
      title: row.title,
      questionCount: row.question_count,
      lastScore: row.last_score,
      createdAt: row.created_at,
    }));
  },

  async getQuiz(id: string): Promise<AiQuizDetail> {
    const { data, error } = await supabase
      .from('ai_quizzes')
      .select('id, title, questions, question_count, last_score, created_at')
      .eq('id', id)
      .single();
    if (error) throw toAppError(error);
    return {
      id: data.id,
      title: data.title,
      questions: data.questions as QuizQuestion[],
      questionCount: data.question_count,
      lastScore: data.last_score,
      createdAt: data.created_at,
    };
  },

  async saveQuizScore(id: string, score: number): Promise<void> {
    const { error } = await supabase.from('ai_quizzes').update({ last_score: score }).eq('id', id);
    if (error) throw toAppError(error);
  },

  async deleteQuiz(id: string): Promise<void> {
    const { error } = await supabase.from('ai_quizzes').delete().eq('id', id);
    if (error) throw toAppError(error);
  },
};
