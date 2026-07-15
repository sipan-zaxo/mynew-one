import * as Crypto from 'expo-crypto';

import { AppError, toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase/client';

import type {
  Contributor,
  CreateResourceInput,
  Page,
  Resource,
  ResourceComment,
  ResourceDetail,
  ResourceFilters,
} from '../types/library.types';

const PAGE_SIZE = 20;

const LIST_SELECT =
  'id, uploader_id, type, title, description, department_id, stage, language, year, ' +
  'file_path, file_type, file_size, status, avg_rating, ratings_count, downloads_count, ' +
  'likes_count, comments_count, created_at, uploader:profiles!resources_uploader_id_fkey(full_name, avatar_url)';

function mapRow(row: any): Resource {
  return {
    id: row.id,
    uploaderId: row.uploader_id,
    uploaderName: row.uploader?.full_name ?? '',
    uploaderAvatarUrl: row.uploader?.avatar_url ?? null,
    type: row.type,
    title: row.title,
    description: row.description,
    departmentId: row.department_id,
    stage: row.stage,
    language: row.language,
    year: row.year,
    filePath: row.file_path,
    fileType: row.file_type,
    fileSize: row.file_size,
    status: row.status,
    avgRating: Number(row.avg_rating),
    ratingsCount: row.ratings_count,
    downloadsCount: row.downloads_count,
    likesCount: row.likes_count,
    commentsCount: row.comments_count,
    createdAt: row.created_at,
  };
}

/** Keyset cursor: base64("<sortValue>|<id>"). */
function encodeCursor(sortValue: string | number, id: string): string {
  return btoa(`${sortValue}|${id}`);
}
function decodeCursor(cursor: string): { sortValue: string; id: string } {
  const [sortValue, id] = atob(cursor).split('|');
  return { sortValue, id };
}

async function requireUserId(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new AppError('AUTH_INVALID_CREDENTIALS', 'errors.generic');
  return data.user.id;
}

export const resourceRepository = {
  async search(filters: ResourceFilters, cursor?: string): Promise<Page<Resource>> {
    const sortCol =
      filters.sort === 'top_rated'
        ? 'avg_rating'
        : filters.sort === 'most_downloaded'
          ? 'downloads_count'
          : 'created_at';

    let q = supabase
      .from('resources')
      .select(LIST_SELECT)
      .eq('status', 'published')
      .order(sortCol, { ascending: false })
      .order('id', { ascending: false })
      .limit(PAGE_SIZE);

    if (filters.type) q = q.eq('type', filters.type);
    if (filters.departmentId) q = q.eq('department_id', filters.departmentId);
    if (filters.stage) q = q.eq('stage', filters.stage);
    if (filters.language) q = q.eq('language', filters.language);
    if (filters.query?.trim())
      q = q.textSearch('search_tsv', filters.query.trim(), { type: 'plain', config: 'simple' });

    if (cursor) {
      const { sortValue, id } = decodeCursor(cursor);
      // Keyset: strictly-less rows, plus equal-sort rows with smaller id.
      q = q.or(`${sortCol}.lt.${sortValue},and(${sortCol}.eq.${sortValue},id.lt.${id})`);
    }

    const { data, error } = await q;
    if (error) throw toAppError(error);

    const items = data.map(mapRow);
    const last = items[items.length - 1];
    const nextCursor =
      items.length === PAGE_SIZE && last
        ? encodeCursor(
            sortCol === 'created_at'
              ? last.createdAt
              : sortCol === 'avg_rating'
                ? last.avgRating
                : last.downloadsCount,
            last.id,
          )
        : null;

    return { items, nextCursor };
  },

  async getById(id: string): Promise<ResourceDetail> {
    const userId = await requireUserId();
    const [resourceRes, ratingRes, likeRes, bookmarkRes] = await Promise.all([
      supabase.from('resources').select(LIST_SELECT).eq('id', id).single(),
      supabase
        .from('resource_ratings')
        .select('stars')
        .eq('resource_id', id)
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('resource_likes')
        .select('resource_id')
        .eq('resource_id', id)
        .eq('user_id', userId)
        .maybeSingle(),
      supabase
        .from('bookmarks')
        .select('entity_id')
        .eq('entity_type', 'resource')
        .eq('entity_id', id)
        .eq('user_id', userId)
        .maybeSingle(),
    ]);
    if (resourceRes.error) throw toAppError(resourceRes.error);

    return {
      ...mapRow(resourceRes.data),
      myRating: ratingRes.data?.stars ?? null,
      isLiked: !!likeRes.data,
      isBookmarked: !!bookmarkRes.data,
    };
  },

  async create(input: CreateResourceInput): Promise<Resource> {
    const userId = await requireUserId();

    // Upload first (storage path is RLS-scoped to the user's folder), then insert the row.
    const fileExt = input.file.name.split('.').pop()?.toLowerCase() ?? 'pdf';
    const fileType =
      fileExt === 'pdf' ? 'pdf' : fileExt === 'pptx' ? 'pptx' : fileExt === 'docx' ? 'docx' : 'image';
    const path = `${userId}/${Crypto.randomUUID()}/${encodeURIComponent(input.file.name)}`;

    const response = await fetch(input.file.uri);
    const body = await response.arrayBuffer();
    const { error: uploadError } = await supabase.storage
      .from('resources')
      .upload(path, body, { contentType: input.file.mimeType });
    if (uploadError) throw toAppError(uploadError);

    const { data: me } = await supabase
      .from('profiles')
      .select('department_id, university_id')
      .eq('id', userId)
      .single();

    const { data, error } = await supabase
      .from('resources')
      .insert({
        uploader_id: userId,
        type: input.type,
        title: input.title,
        description: input.description || null,
        department_id: me?.department_id ?? null,
        university_id: me?.university_id ?? null,
        stage: input.stage ?? null,
        language: input.language,
        year: input.year ?? null,
        file_path: path,
        file_type: fileType,
        file_size: input.file.size,
      })
      .select(LIST_SELECT)
      .single();
    if (error) {
      // Don't strand the uploaded file if the row insert failed.
      await supabase.storage.from('resources').remove([path]);
      throw toAppError(error);
    }
    return mapRow(data);
  },

  /** Signed URL for viewing/downloading (1h). */
  async getFileUrl(resource: Resource): Promise<string> {
    const { data, error } = await supabase.storage
      .from('resources')
      .createSignedUrl(resource.filePath, 3600);
    if (error) throw toAppError(error);
    return data.signedUrl;
  },

  async registerDownload(resourceId: string): Promise<void> {
    const userId = await requireUserId();
    // Idempotent: PK(resource_id, user_id); ignore duplicate errors.
    await supabase.from('downloads').upsert({ resource_id: resourceId, user_id: userId });
  },

  async rate(resourceId: string, stars: number): Promise<void> {
    const userId = await requireUserId();
    const { error } = await supabase
      .from('resource_ratings')
      .upsert({ resource_id: resourceId, user_id: userId, stars });
    if (error) throw toAppError(error);
  },

  async setLiked(resourceId: string, liked: boolean): Promise<void> {
    const userId = await requireUserId();
    const { error } = liked
      ? await supabase.from('resource_likes').upsert({ resource_id: resourceId, user_id: userId })
      : await supabase
          .from('resource_likes')
          .delete()
          .eq('resource_id', resourceId)
          .eq('user_id', userId);
    if (error) throw toAppError(error);
  },

  async setBookmarked(resourceId: string, bookmarked: boolean): Promise<void> {
    const userId = await requireUserId();
    const { error } = bookmarked
      ? await supabase
          .from('bookmarks')
          .upsert({ user_id: userId, entity_type: 'resource', entity_id: resourceId })
      : await supabase
          .from('bookmarks')
          .delete()
          .eq('user_id', userId)
          .eq('entity_type', 'resource')
          .eq('entity_id', resourceId);
    if (error) throw toAppError(error);
  },

  async getComments(resourceId: string): Promise<ResourceComment[]> {
    const { data, error } = await supabase
      .from('comments')
      .select(
        'id, author_id, body, likes_count, created_at, author:profiles!comments_author_id_fkey(full_name, avatar_url)',
      )
      .eq('entity_type', 'resource')
      .eq('entity_id', resourceId)
      .is('deleted_at', null)
      .order('created_at', { ascending: true })
      .limit(100);
    if (error) throw toAppError(error);
    return data.map((row: any) => ({
      id: row.id,
      authorId: row.author_id,
      authorName: row.author?.full_name ?? '',
      authorAvatarUrl: row.author?.avatar_url ?? null,
      body: row.body,
      likesCount: row.likes_count,
      createdAt: row.created_at,
    }));
  },

  async addComment(resourceId: string, body: string): Promise<void> {
    const userId = await requireUserId();
    const { error } = await supabase.from('comments').insert({
      author_id: userId,
      entity_type: 'resource',
      entity_id: resourceId,
      body,
    });
    if (error) throw toAppError(error);
  },

  async topContributors(limit = 10): Promise<Contributor[]> {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, full_name, avatar_url, uploads_count, level')
      .gt('uploads_count', 0)
      .order('uploads_count', { ascending: false })
      .limit(limit);
    if (error) throw toAppError(error);
    return data.map((row) => ({
      id: row.id,
      username: row.username,
      fullName: row.full_name,
      avatarUrl: row.avatar_url,
      uploadsCount: row.uploads_count,
      level: row.level,
    }));
  },

  /** Bookmarked resources, newest bookmark first. Polymorphic table → two-step fetch. */
  async bookmarked(): Promise<Resource[]> {
    const userId = await requireUserId();
    const { data: marks, error: marksError } = await supabase
      .from('bookmarks')
      .select('entity_id')
      .eq('user_id', userId)
      .eq('entity_type', 'resource')
      .order('created_at', { ascending: false })
      .limit(100);
    if (marksError) throw toAppError(marksError);
    if (marks.length === 0) return [];

    const ids = marks.map((m) => m.entity_id);
    const { data, error } = await supabase.from('resources').select(LIST_SELECT).in('id', ids);
    if (error) throw toAppError(error);

    const byId = new Map(data.map((row: any) => [row.id, mapRow(row)]));
    return ids.map((id) => byId.get(id)).filter((r): r is Resource => !!r);
  },

  async myUploads(): Promise<Resource[]> {
    const userId = await requireUserId();
    const { data, error } = await supabase
      .from('resources')
      .select(LIST_SELECT)
      .eq('uploader_id', userId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw toAppError(error);
    return data.map(mapRow);
  },

  /** Recent published resources for the user's department (falls back to newest overall). */
  async recentForDepartment(departmentId: string | null, limit = 10): Promise<Resource[]> {
    let q = supabase
      .from('resources')
      .select(LIST_SELECT)
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (departmentId) q = q.eq('department_id', departmentId);
    const { data, error } = await q;
    if (error) throw toAppError(error);
    return data.map(mapRow);
  },
};
