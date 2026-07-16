// UniHub ai-generate — flashcard decks & MCQ quizzes (docs/07-ai-architecture.md §4)
// Auth → message quota → assemble source (topic | conversation | document
// chunks) → Gemini structured JSON output (responseSchema) → insert rows.
// Counts against the daily message quota like a chat turn.

import { createClient } from 'jsr:@supabase/supabase-js@2';

import { corsHeaders, corsPreflight, errorResponse } from '../_shared/cors.ts';
import { generate } from '../_shared/gemini.ts';

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY') ?? '';
const MODEL = Deno.env.get('AI_MODEL_CHAT') ?? 'gemini-2.5-flash';
const FREE_DAILY_MESSAGES = Number(Deno.env.get('AI_FREE_DAILY_MESSAGES') ?? '15');

interface GenerateBody {
  type: 'flashcards' | 'quiz';
  topic?: string;
  conversationId?: string;
  documentId?: string;
  count?: number;
}

const FLASHCARDS_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING', description: 'Short deck title in the source language' },
    cards: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          front: { type: 'STRING', description: 'Question / term / prompt' },
          back: { type: 'STRING', description: 'Answer / definition, concise' },
        },
        required: ['front', 'back'],
      },
    },
  },
  required: ['title', 'cards'],
};

const QUIZ_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING', description: 'Short quiz title in the source language' },
    questions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          question: { type: 'STRING' },
          options: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Exactly 4 options' },
          answerIndex: { type: 'INTEGER', description: '0-based index of the correct option' },
          explanation: { type: 'STRING', description: 'One-sentence why' },
        },
        required: ['question', 'options', 'answerIndex', 'explanation'],
      },
    },
  },
  required: ['title', 'questions'],
};

Deno.serve(async (req) => {
  const preflight = corsPreflight(req);
  if (preflight) return preflight;

  if (!GEMINI_API_KEY) {
    return errorResponse('INTERNAL', 'GEMINI_API_KEY is not configured', 500);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const userClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const {
    data: { user },
  } = await userClient.auth.getUser();
  if (!user) return errorResponse('UNAUTHORIZED', 'Sign in required', 401);
  if (user.is_anonymous) return errorResponse('FORBIDDEN', 'Guests cannot use the assistant', 403);

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  let body: GenerateBody;
  try {
    body = await req.json();
  } catch {
    return errorResponse('VALIDATION_FAILED', 'Invalid JSON body', 400);
  }
  if (body.type !== 'flashcards' && body.type !== 'quiz') {
    return errorResponse('VALIDATION_FAILED', 'type must be flashcards or quiz', 400);
  }
  const count =
    body.type === 'flashcards'
      ? Math.min(Math.max(body.count ?? 12, 4), 30)
      : Math.min(Math.max(body.count ?? 8, 3), 20);

  const { data: usage } = await admin
    .from('ai_usage')
    .select('messages')
    .eq('user_id', user.id)
    .eq('day', new Date().toISOString().slice(0, 10))
    .maybeSingle();
  if ((usage?.messages ?? 0) >= FREE_DAILY_MESSAGES) {
    return errorResponse('QUOTA_EXCEEDED', 'Daily message limit reached', 429);
  }

  // ── Source material ───────────────────────────────────────────────────────
  let source = '';
  if (body.documentId) {
    const { data: doc } = await admin
      .from('ai_documents')
      .select('id, user_id, title, status')
      .eq('id', body.documentId)
      .single();
    if (!doc || doc.user_id !== user.id) {
      return errorResponse('NOT_FOUND', 'Document not found', 404);
    }
    if (doc.status !== 'ready') {
      return errorResponse('VALIDATION_FAILED', 'Document is still processing', 400);
    }
    const { data: chunks } = await admin
      .from('ai_chunks')
      .select('content, page')
      .eq('document_id', doc.id)
      .order('chunk_index', { ascending: true })
      .limit(40);
    source = `Document: ${doc.title}\n\n${(chunks ?? [])
      .map((c) => (c.page ? `[p.${c.page}] ${c.content}` : c.content))
      .join('\n\n')}`.slice(0, 60_000);
  } else if (body.conversationId) {
    const { data: conv } = await admin
      .from('ai_conversations')
      .select('id, user_id, title')
      .eq('id', body.conversationId)
      .single();
    if (!conv || conv.user_id !== user.id) {
      return errorResponse('NOT_FOUND', 'Conversation not found', 404);
    }
    const { data: msgs } = await admin
      .from('ai_messages')
      .select('role, content')
      .eq('conversation_id', conv.id)
      .order('created_at', { ascending: false })
      .limit(20);
    source = `Conversation about: ${conv.title}\n\n${(msgs ?? [])
      .reverse()
      .map((m) => `${m.role === 'user' ? 'Student' : 'Assistant'}: ${m.content}`)
      .join('\n\n')}`.slice(0, 30_000);
  } else {
    const topic = (body.topic ?? '').trim();
    if (!topic || topic.length > 500) {
      return errorResponse('VALIDATION_FAILED', 'topic, conversationId or documentId required', 400);
    }
    source = `Topic: ${topic}`;
  }

  // ── Generate ──────────────────────────────────────────────────────────────
  const system =
    body.type === 'flashcards'
      ? `You create study flashcards for university students. Write in the same language as the source material. Each card: a focused prompt on the front, a concise accurate answer on the back. Cover the most exam-relevant points. Produce exactly ${count} cards.`
      : `You create multiple-choice quizzes for university students. Write in the same language as the source material. Each question has exactly 4 plausible options with ONE correct answer, mixed difficulty, exam-style. Produce exactly ${count} questions.`;

  let parsed: {
    title?: string;
    cards?: { front?: string; back?: string }[];
    questions?: { question?: string; options?: string[]; answerIndex?: number; explanation?: string }[];
  };
  try {
    const raw = await generate({
      apiKey: GEMINI_API_KEY,
      model: MODEL,
      system,
      parts: [{ text: source }],
      responseSchema: body.type === 'flashcards' ? FLASHCARDS_SCHEMA : QUIZ_SCHEMA,
      maxOutputTokens: 8192,
    });
    parsed = JSON.parse(raw);
  } catch {
    return errorResponse('INTERNAL', 'Generation failed — try again', 502);
  }

  const title = (parsed.title ?? 'Study set').slice(0, 120);
  let resultId: string;

  if (body.type === 'flashcards') {
    const cards = (parsed.cards ?? [])
      .filter((c) => c.front?.trim() && c.back?.trim())
      .slice(0, count);
    if (cards.length < 3) return errorResponse('INTERNAL', 'Generation failed — try again', 502);

    const { data: deck, error } = await admin
      .from('ai_decks')
      .insert({ user_id: user.id, title })
      .select('id')
      .single();
    if (error || !deck) return errorResponse('INTERNAL', 'Could not save deck', 500);
    const { error: cardsError } = await admin.from('ai_cards').insert(
      cards.map((c) => ({
        deck_id: deck.id,
        user_id: user.id,
        front: c.front!.trim(),
        back: c.back!.trim(),
      })),
    );
    if (cardsError) {
      await admin.from('ai_decks').delete().eq('id', deck.id);
      return errorResponse('INTERNAL', 'Could not save deck', 500);
    }
    resultId = deck.id;
  } else {
    const questions = (parsed.questions ?? [])
      .filter(
        (q) =>
          q.question?.trim() &&
          Array.isArray(q.options) &&
          q.options.length === 4 &&
          typeof q.answerIndex === 'number' &&
          q.answerIndex >= 0 &&
          q.answerIndex <= 3,
      )
      .slice(0, count)
      .map((q) => ({
        question: q.question!.trim(),
        options: q.options!.map((o) => String(o)),
        answerIndex: q.answerIndex!,
        explanation: (q.explanation ?? '').trim(),
      }));
    if (questions.length < 3) return errorResponse('INTERNAL', 'Generation failed — try again', 502);

    const { data: quiz, error } = await admin
      .from('ai_quizzes')
      .insert({
        user_id: user.id,
        title,
        questions,
        question_count: questions.length,
      })
      .select('id')
      .single();
    if (error || !quiz) return errorResponse('INTERNAL', 'Could not save quiz', 500);
    resultId = quiz.id;
  }

  await admin.rpc('increment_ai_usage', { p_user: user.id });

  return new Response(JSON.stringify({ id: resultId, type: body.type, title }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
