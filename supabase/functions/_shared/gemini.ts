// Shared Gemini helpers for Edge Functions (docs/07-ai-architecture.md).
// Embeddings: gemini-embedding-001 truncated to 1536 dims to fit the
// vector(1536) schema — truncated outputs are NOT unit-norm, so we normalize.

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const EMBED_MODEL = Deno.env.get('AI_EMBED_MODEL') ?? 'gemini-embedding-001';
export const EMBED_DIMS = 1536;

function normalize(values: number[]): number[] {
  const norm = Math.sqrt(values.reduce((s, v) => s + v * v, 0)) || 1;
  return values.map((v) => v / norm);
}

/** pgvector text literal: '[0.1,0.2,...]' */
export function toVectorLiteral(values: number[]): string {
  return `[${values.join(',')}]`;
}

async function geminiPost(apiKey: string, path: string, body: unknown): Promise<Response> {
  return fetch(`${GEMINI_BASE}/${path}`, {
    method: 'POST',
    headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export async function embedQuery(apiKey: string, text: string): Promise<number[]> {
  const res = await geminiPost(apiKey, `models/${EMBED_MODEL}:embedContent`, {
    model: `models/${EMBED_MODEL}`,
    content: { parts: [{ text }] },
    taskType: 'RETRIEVAL_QUERY',
    outputDimensionality: EMBED_DIMS,
  });
  if (!res.ok) throw new Error(`embed query failed: ${res.status}`);
  const json = await res.json();
  return normalize(json.embedding?.values ?? []);
}

/** Batch document embeddings (Gemini caps batches at 100). */
export async function embedDocuments(apiKey: string, texts: string[]): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 100) {
    const batch = texts.slice(i, i + 100);
    const res = await geminiPost(apiKey, `models/${EMBED_MODEL}:batchEmbedContents`, {
      requests: batch.map((text) => ({
        model: `models/${EMBED_MODEL}`,
        content: { parts: [{ text }] },
        taskType: 'RETRIEVAL_DOCUMENT',
        outputDimensionality: EMBED_DIMS,
      })),
    });
    if (!res.ok) throw new Error(`embed batch failed: ${res.status}`);
    const json = await res.json();
    for (const e of json.embeddings ?? []) out.push(normalize(e.values ?? []));
  }
  return out;
}

interface GeneratePart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

/**
 * Non-streaming generation. When `responseSchema` is set, Gemini is forced
 * into JSON mode and the parsed object is returned.
 */
export async function generate(options: {
  apiKey: string;
  model: string;
  system: string;
  parts: GeneratePart[];
  responseSchema?: unknown;
  maxOutputTokens?: number;
}): Promise<string> {
  const { apiKey, model, system, parts, responseSchema, maxOutputTokens } = options;
  const generationConfig: Record<string, unknown> = {
    maxOutputTokens: maxOutputTokens ?? 8192,
  };
  if (responseSchema) {
    generationConfig.responseMimeType = 'application/json';
    generationConfig.responseSchema = responseSchema;
  }
  // 2.5-flash "thinks" by default, which delays and eats output tokens —
  // study-tool generation doesn't need it. (2.5-pro rejects a zero budget.)
  if (model.includes('2.5-flash')) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  const res = await geminiPost(apiKey, `models/${model}:generateContent`, {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts }],
    generationConfig,
  });
  if (!res.ok) throw new Error(`generate failed: ${res.status}`);
  const json = await res.json();
  const text = (json.candidates?.[0]?.content?.parts ?? [])
    .map((p: { text?: string }) => p.text ?? '')
    .join('');
  if (!text) throw new Error('generate returned empty output');
  return text;
}
