// UniHub process-document — RAG ingestion (docs/07-ai-architecture.md §1,3)
// Auth → quota → create doc row → respond 202 → background: download from
// storage, extract text (PDF/DOCX/PPTX/TXT/image-OCR), chunk (page-anchored),
// embed (gemini-embedding-001 @ 1536), insert ai_chunks, mark ready.
// Client polls the ai_documents row for status.

import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import { encodeBase64 } from 'jsr:@std/encoding@1/base64';
import JSZip from 'npm:jszip@3.10.1';
import { extractText, getDocumentProxy } from 'npm:unpdf';

import { corsHeaders, corsPreflight, errorResponse } from '../_shared/cors.ts';
import { embedDocuments, generate, toVectorLiteral } from '../_shared/gemini.ts';

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY') ?? '';
const OCR_MODEL = Deno.env.get('AI_MODEL_CHAT') ?? 'gemini-2.5-flash';
const FREE_DAILY_UPLOADS = Number(Deno.env.get('AI_FREE_DAILY_UPLOADS') ?? '2');
const MAX_PAGES = Number(Deno.env.get('AI_MAX_DOC_PAGES') ?? '30');
const MAX_TOTAL_CHARS = 240_000;
const CHUNK_CHARS = 3200;
const CHUNK_OVERLAP = 400;

interface ProcessBody {
  storagePath: string;
  title: string;
  mimeType: string;
  conversationId?: string;
}

interface PageText {
  page: number | null;
  text: string;
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

async function extractPdf(bytes: Uint8Array): Promise<PageText[]> {
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: false });
  return (text as string[]).map((t, i) => ({ page: i + 1, text: t }));
}

async function extractDocx(bytes: Uint8Array): Promise<PageText[]> {
  const zip = await JSZip.loadAsync(bytes);
  const xml = await zip.file('word/document.xml')?.async('string');
  if (!xml) return [];
  const text = decodeXmlEntities(
    xml.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, ''),
  );
  return [{ page: null, text }];
}

async function extractPptx(bytes: Uint8Array): Promise<PageText[]> {
  const zip = await JSZip.loadAsync(bytes);
  const slides = zip
    .file(/^ppt\/slides\/slide\d+\.xml$/)
    .sort(
      (a, b) =>
        Number(a.name.match(/slide(\d+)/)?.[1] ?? 0) -
        Number(b.name.match(/slide(\d+)/)?.[1] ?? 0),
    );
  const pages: PageText[] = [];
  for (let i = 0; i < slides.length; i++) {
    const xml = await slides[i].async('string');
    const text = decodeXmlEntities(
      xml.replace(/<\/a:p>/g, '\n').replace(/<[^>]+>/g, ' '),
    );
    pages.push({ page: i + 1, text });
  }
  return pages;
}

async function extractImage(bytes: Uint8Array, mimeType: string): Promise<PageText[]> {
  const text = await generate({
    apiKey: GEMINI_API_KEY,
    model: OCR_MODEL,
    system:
      'You are an OCR engine. Transcribe ALL text in the image faithfully, preserving structure with markdown. Output only the transcription — no commentary.',
    parts: [{ inlineData: { mimeType, data: encodeBase64(bytes) } }],
    maxOutputTokens: 8192,
  });
  return [{ page: null, text }];
}

function splitChunks(text: string): string[] {
  const clean = text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(start + CHUNK_CHARS, clean.length);
    if (end < clean.length) {
      const ws = clean.lastIndexOf(' ', end);
      if (ws > start + CHUNK_CHARS / 2) end = ws;
    }
    chunks.push(clean.slice(start, end).trim());
    if (end >= clean.length) break;
    start = end - CHUNK_OVERLAP;
  }
  return chunks.filter((c) => c.length >= 40);
}

async function processDocument(
  admin: SupabaseClient,
  documentId: string,
  userId: string,
  body: ProcessBody,
): Promise<void> {
  try {
    const { data: blob, error: dlError } = await admin.storage
      .from('ai-uploads')
      .download(body.storagePath);
    if (dlError || !blob) throw new Error('download failed');
    const bytes = new Uint8Array(await blob.arrayBuffer());

    let pages: PageText[];
    if (body.mimeType === 'application/pdf') {
      pages = await extractPdf(bytes);
    } else if (body.mimeType.endsWith('wordprocessingml.document')) {
      pages = await extractDocx(bytes);
    } else if (body.mimeType.endsWith('presentationml.presentation')) {
      pages = await extractPptx(bytes);
    } else if (body.mimeType.startsWith('image/')) {
      pages = await extractImage(bytes, body.mimeType);
    } else {
      pages = [{ page: null, text: new TextDecoder().decode(bytes) }];
    }

    pages = pages.slice(0, MAX_PAGES);
    let budget = MAX_TOTAL_CHARS;
    const chunks: { page: number | null; content: string }[] = [];
    for (const p of pages) {
      if (budget <= 0) break;
      for (const content of splitChunks(p.text.slice(0, budget))) {
        chunks.push({ page: p.page, content });
      }
      budget -= p.text.length;
    }
    if (chunks.length === 0) throw new Error('no readable text in file');

    const embeddings = await embedDocuments(
      GEMINI_API_KEY,
      chunks.map((c) => c.content),
    );

    const rows = chunks.map((c, i) => ({
      document_id: documentId,
      user_id: userId,
      chunk_index: i,
      page: c.page,
      content: c.content,
      embedding: toVectorLiteral(embeddings[i]),
    }));
    for (let i = 0; i < rows.length; i += 50) {
      const { error } = await admin.from('ai_chunks').insert(rows.slice(i, i + 50));
      if (error) throw new Error(`chunk insert failed: ${error.message}`);
    }

    await admin
      .from('ai_documents')
      .update({ status: 'ready', page_count: pages.length, chunk_count: chunks.length })
      .eq('id', documentId);
    // Quota counts successful ingestions only — failed files don't burn it.
    await admin.rpc('increment_ai_upload', { p_user: userId });
  } catch (e) {
    await admin
      .from('ai_documents')
      .update({ status: 'failed', error: e instanceof Error ? e.message : 'unknown' })
      .eq('id', documentId);
  }
}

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
  if (user.is_anonymous) return errorResponse('FORBIDDEN', 'Guests cannot upload documents', 403);

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  let body: ProcessBody;
  try {
    body = await req.json();
  } catch {
    return errorResponse('VALIDATION_FAILED', 'Invalid JSON body', 400);
  }
  const title = (body.title ?? '').trim().slice(0, 120);
  if (!body.storagePath || !title || !body.mimeType) {
    return errorResponse('VALIDATION_FAILED', 'storagePath, title and mimeType are required', 400);
  }
  // Storage RLS scopes uploads to the user's folder; enforce it here too.
  if (!body.storagePath.startsWith(`${user.id}/`)) {
    return errorResponse('FORBIDDEN', 'Invalid storage path', 403);
  }

  const { data: usage } = await admin
    .from('ai_usage')
    .select('uploads')
    .eq('user_id', user.id)
    .eq('day', new Date().toISOString().slice(0, 10))
    .maybeSingle();
  if ((usage?.uploads ?? 0) >= FREE_DAILY_UPLOADS) {
    return errorResponse('QUOTA_EXCEEDED', 'Daily upload limit reached', 429);
  }

  // Attach to an existing conversation, or start one named after the document.
  let conversationId = body.conversationId ?? null;
  if (conversationId) {
    const { data: conv } = await admin
      .from('ai_conversations')
      .select('id, user_id')
      .eq('id', conversationId)
      .single();
    if (!conv || conv.user_id !== user.id) {
      return errorResponse('NOT_FOUND', 'Conversation not found', 404);
    }
  } else {
    const { data: conv, error } = await admin
      .from('ai_conversations')
      .insert({ user_id: user.id, mode: 'chat', title })
      .select('id')
      .single();
    if (error || !conv) return errorResponse('INTERNAL', 'Could not create conversation', 500);
    conversationId = conv.id;
  }

  const { data: doc, error: docError } = await admin
    .from('ai_documents')
    .insert({
      user_id: user.id,
      conversation_id: conversationId,
      title,
      storage_path: body.storagePath,
      mime_type: body.mimeType,
      size_bytes: 0,
      status: 'processing',
    })
    .select('id')
    .single();
  if (docError || !doc) return errorResponse('INTERNAL', 'Could not create document', 500);

  // Heavy work continues after the response; the client polls the doc row.
  const task = processDocument(admin, doc.id, user.id, body);
  const runtime = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } })
    .EdgeRuntime;
  if (runtime?.waitUntil) {
    runtime.waitUntil(task);
  } else {
    await task;
  }

  return new Response(JSON.stringify({ documentId: doc.id, conversationId }), {
    status: 202,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
