# UniHub — AI Architecture

> Deliverable covered: **15. AI Architecture** (RAG, embeddings, vector search, generation pipelines)

**Principle:** the Gemini key never touches the client. Every AI call flows through Edge Functions that authenticate, meter, moderate, retrieve, and stream.

> Provider switched from OpenAI to **Google Gemini** (2026-07-16, user decision) — generous free tier, strong multilingual quality. The Edge-Function relay pattern is provider-agnostic; only the fetch call and model IDs changed.

---

## 1. System Diagram

```
 App (StreamingText UI)
   │  POST /ai-chat  (JWT, SSE)
   ▼
 Edge Fn: ai-chat ──▶ quota check (ai_usage) ──▶ moderation (input)
   │
   ├─ if conversation has documents:
   │    embed(query) ──▶ pgvector match_chunks() ──▶ top-k context + citations
   ▼
 Gemini streamGenerateContent (SSE) ──▶ SSE relay ──▶ app renders tokens
   │
   └─ on done: persist ai_messages, update ai_usage, auto-title (first turn)

 Upload path:
 App ──▶ Storage (ai-uploads) ──▶ Edge Fn: process-upload
   ├─ PDF → pdf.js text per page          ├─ PPTX/DOCX → XML text extraction
   ├─ image → Gemini vision OCR
   ▼
 chunker (≈800 tokens, 15% overlap, page-anchored)
   ▼
 Edge Fn: embed-document ──▶ gemini-embedding-001 @ 1536 dims (batched)
   ▼
 ai_chunks (vector(1536), user_id, page)  → status: ready → push notify
```

## 2. Model Routing

| Task | Model | Why |
|---|---|---|
| Chat, explain, code, math | `gemini-2.5-flash` default → `gemini-2.5-pro` for premium tier | cost/quality balance |
| Summarize long docs | `gemini-2.5-flash` (map-reduce over chunk groups) | 1M context, cheap |
| Flashcards / MCQ / exam | `gemini-2.5-flash` + `responseSchema` (structured JSON output) | guaranteed parseable |
| Image understanding / OCR | `gemini-2.5-flash` vision | slides & handwriting |
| Translate / rewrite | `gemini-2.5-flash` | strong Kurdish/Arabic quality; custom glossary in system prompt |
| Embeddings | `gemini-embedding-001` @ `outputDimensionality: 1536` | fits existing `vector(1536)` schema |
| Input moderation | Gemini built-in `safetySettings` on the request | no separate call needed |

Model IDs live in Edge Function env (`AI_MODEL_CHAT`, `AI_MODEL_PREMIUM`…) — upgradeable without app release.

## 3. RAG Pipeline Details

**Chunking:** page-aware recursive splitter — never crosses page boundaries (keeps citations honest); target 800 tokens, 120-token overlap; slide decks = 1 chunk/slide; tables linearized.

**Retrieval:**

```sql
create or replace function match_chunks(
  p_user uuid, p_docs uuid[], p_query vector(1536),
  p_limit int default 8, p_threshold float default 0.72
) returns table (content text, page smallint, document_id uuid, similarity float)
language sql stable as $$
  select content, page, document_id, 1 - (embedding <=> p_query)
  from ai_chunks
  where user_id = p_user and document_id = any(p_docs)
    and 1 - (embedding <=> p_query) > p_threshold
  order by embedding <=> p_query
  limit p_limit;
$$;
```

- Hybrid boost: if < 3 chunks pass threshold, fall back to keyword `ILIKE` match over the same docs (handles Kurdish morphology gaps in embeddings).
- Context assembly: chunks sorted by page, capped at ~6k tokens, each tagged `[doc:{name} p.{page}]`; the model is instructed to cite as `【p.12】`, client renders citation chips that jump to the PDF page.
- Conversation memory: last 12 messages verbatim; older turns → one-line rolling summary stored on the conversation row.

**System prompt (core, per-mode variants appended):**
> You are UniHub Study Assistant for university students in Iraq & Kurdistan. Answer in the user's language (English, Sorani Kurdish, Kurmanji, or Arabic — mirror the question). When documents are provided, ground every claim in them and cite pages; say clearly when the answer is not in the material. For math show steps. For code use fenced blocks. Be concise, warm, exam-focused.

## 4. Generation Pipelines (`/ai-generate`)

All use Structured Outputs with strict JSON schemas:

- **Flashcards** — `{cards: [{front, back}]}`, 10–30 per request; map over chunk groups for whole-doc decks; dedupe by front-text similarity; insert deck + cards, return `deckId`.
- **MCQs** — `{questions: [{q, options[4], answerIdx, explanation, difficulty}]}`; validated (exactly 4 options, index in range) before insert.
- **Exam** — sections (MCQ + short answer + true/false), duration & marks per question; graded client-side for MCQ, model-graded for short answers on submit.
- **Summary** — map-reduce: per-page-group bullet summaries → final synthesis with headings; returns markdown.
- **Study planner** — input: subjects, exam dates, hours/day → `{days: [{date, blocks: [{subject, task, minutes}]}]}` → renders plan + one-tap "add to daily goals".

## 5. Voice

- **Input:** `expo-speech-recognition` (on-device, free, offline-capable) → text into composer; Gemini audio transcription fallback (`/transcribe`) for Kurdish where on-device fails.
- **Output:** `expo-speech` TTS per assistant message (play/pause button); Gemini TTS reserved for premium (natural voices) later.

## 6. Quotas, Cost & Abuse Control

| Tier | Messages/day | File uploads/day | Model |
|---|---|---|---|
| Guest | 0 (teaser screen) | 0 | — |
| Free | 15 | 2 (≤30 pages each) | gemini-2.5-flash |
| Plus | 200 | 20 (≤150 pages) | gemini-2.5-pro on demand |

- Enforced in `ai-chat` via `ai_usage` upsert inside the request (atomic `increment … returning`), before the Gemini call.
- Per-message caps: input ≤ 4k tokens, output ≤ 2k (flash) / 4k (premium); `maxOutputTokens` set server-side.
- Cost telemetry: tokens_in/out persisted per message → daily cost dashboard query; alert at $X/day via cron.
- Prompt-injection hygiene: document text is wrapped in delimiters and the system prompt instructs the model to treat it as data; retrieved chunks never contain other users' data (RLS + explicit `p_user` filter).
- Estimated unit cost at launch mix: ≈ $0.001/message (flash) → 15 free msgs/day ≈ $0.45/user/month worst-case — and $0 while inside the Gemini API free tier.

## 7. Failure & UX Contract

- SSE drop → client auto-retries once with `regenerate=true` (idempotent: server discards unpersisted partial).
- Gemini 429/5xx → typed `RATE_LIMITED`/`INTERNAL` → friendly retry UI, never a raw error.
- Document `failed` status → "We couldn't read this file" card with re-upload CTA.
- Processing states surfaced live: uploading → parsing → embedding (n%) → ready chip on the attachment.
