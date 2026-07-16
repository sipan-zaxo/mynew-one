import { FunctionsHttpError } from '@supabase/supabase-js';

import { AppError, toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase/client';

import type { AiDocument } from '../types/ai.types';

export interface PickedDocument {
  uri: string;
  name: string;
  mimeType: string;
}

/** Pulls the typed error code out of a failed functions.invoke call. */
export async function invokeError(error: unknown, quotaKey: string): Promise<AppError> {
  if (error instanceof FunctionsHttpError) {
    try {
      const body = await error.context.json();
      const code = body?.error?.code as string | undefined;
      if (code === 'QUOTA_EXCEEDED') return new AppError('SERVER', quotaKey);
      if (code === 'RATE_LIMITED') return new AppError('SERVER', 'errors.rateLimited');
    } catch {
      // non-JSON error body — fall through to generic mapping
    }
  }
  return toAppError(error);
}

function mapRow(row: {
  id: string;
  title: string;
  status: string;
  page_count: number;
  chunk_count: number;
  created_at: string;
}): AiDocument {
  return {
    id: row.id,
    title: row.title,
    status: row.status as AiDocument['status'],
    pageCount: row.page_count,
    chunkCount: row.chunk_count,
    createdAt: row.created_at,
  };
}

export const documentsRepository = {
  /**
   * Upload to the user's ai-uploads folder, then hand off to the
   * process-document function (which may open a new conversation).
   */
  async upload(
    file: PickedDocument,
    conversationId?: string,
  ): Promise<{ documentId: string; conversationId: string }> {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) throw new AppError('AUTH_INVALID_CREDENTIALS', 'errors.generic');

    const safeName = file.name.replace(/[^\w.-]+/g, '_').slice(-80);
    const path = `${userId}/${Date.now()}-${safeName}`;

    const response = await fetch(file.uri);
    const body = await response.arrayBuffer();
    const { error: uploadError } = await supabase.storage
      .from('ai-uploads')
      .upload(path, body, { contentType: file.mimeType });
    if (uploadError) throw toAppError(uploadError);

    const { data, error } = await supabase.functions.invoke('process-document', {
      body: {
        storagePath: path,
        title: file.name.replace(/\.[^.]+$/, ''),
        mimeType: file.mimeType,
        conversationId,
      },
    });
    if (error) {
      // Don't strand the uploaded file if ingestion couldn't start.
      await supabase.storage.from('ai-uploads').remove([path]);
      throw await invokeError(error, 'ai.uploadQuotaExceeded');
    }
    return { documentId: data.documentId, conversationId: data.conversationId };
  },

  async listForConversation(conversationId: string): Promise<AiDocument[]> {
    const { data, error } = await supabase
      .from('ai_documents')
      .select('id, title, status, page_count, chunk_count, created_at')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });
    if (error) throw toAppError(error);
    return data.map(mapRow);
  },
};
