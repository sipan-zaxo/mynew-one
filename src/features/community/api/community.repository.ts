import { AppError, toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase/client';

import type {
  Community,
  CreatePostInput,
  FeedPage,
  FeedSort,
  Post,
  PostComment,
  ReportReason,
} from '../types/community.types';

const PAGE_SIZE = 15;

const POST_SELECT =
  'id, community_id, author_id, type, title, body, is_answered, poll_ends_at, upvotes, ' +
  'downvotes, comments_count, hot_score, status, created_at, ' +
  'author:profiles!posts_author_id_fkey(id, username, full_name, avatar_url), ' +
  'community:communities(id, name, icon), ' +
  'media:post_media(path, position)';

function encodeCursor(sortValue: string | number, id: string): string {
  return btoa(`${sortValue}|${id}`);
}
function decodeCursor(cursor: string): { sortValue: string; id: string } {
  const [sortValue, id] = atob(cursor).split('|');
  return { sortValue, id };
}

async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

async function requireUserId(): Promise<string> {
  const userId = await currentUserId();
  if (!userId) throw new AppError('AUTH_INVALID_CREDENTIALS', 'errors.generic');
  return userId;
}

function publicImageUrl(path: string): string {
  return supabase.storage.from('post-media').getPublicUrl(path).data.publicUrl;
}

function mapPost(row: any): Post {
  const media = [...(row.media ?? [])].sort(
    (a: { position: number }, b: { position: number }) => a.position - b.position,
  );
  return {
    id: row.id,
    communityId: row.community_id,
    communityName: row.community?.name ?? {},
    communityIcon: row.community?.icon ?? null,
    author: {
      id: row.author?.id ?? row.author_id,
      username: row.author?.username ?? '',
      fullName: row.author?.full_name ?? '',
      avatarUrl: row.author?.avatar_url ?? null,
    },
    type: row.type,
    title: row.title,
    body: row.body,
    isAnswered: row.is_answered,
    upvotes: row.upvotes,
    downvotes: row.downvotes,
    myVote: 0,
    commentsCount: row.comments_count,
    imageUrls: media.map((m: { path: string }) => publicImageUrl(m.path)),
    poll: null,
    createdAt: row.created_at,
  };
}

/** Attach my votes + poll state to a page of mapped posts (batched queries). */
async function enrichPosts(posts: Post[]): Promise<Post[]> {
  if (posts.length === 0) return posts;
  const ids = posts.map((p) => p.id);
  const pollIds = posts.filter((p) => p.type === 'poll').map((p) => p.id);

  const [votesRes, optionsRes, pollVotesRes] = await Promise.all([
    supabase.from('post_votes').select('post_id, value').in('post_id', ids),
    pollIds.length > 0
      ? supabase
          .from('poll_options')
          .select('id, post_id, label, votes, position')
          .in('post_id', pollIds)
          .order('position', { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    pollIds.length > 0
      ? supabase.from('poll_votes').select('post_id, option_id').in('post_id', pollIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const myVotes = new Map<string, -1 | 1>(
    (votesRes.data ?? []).map((v: { post_id: string; value: -1 | 1 }) => [v.post_id, v.value]),
  );
  const myPollVotes = new Map<string, string>(
    (pollVotesRes.data ?? []).map((v: { post_id: string; option_id: string }) => [
      v.post_id,
      v.option_id,
    ]),
  );

  return posts.map((post) => {
    const enriched = { ...post, myVote: myVotes.get(post.id) ?? (0 as const) };
    if (post.type === 'poll') {
      const options = (optionsRes.data ?? [])
        .filter((o: { post_id: string }) => o.post_id === post.id)
        .map((o: { id: string; label: string; votes: number }) => ({
          id: o.id,
          label: o.label,
          votes: o.votes,
        }));
      const endsAtRaw = (post.poll?.endsAt ?? null) as string | null;
      enriched.poll = {
        options,
        totalVotes: options.reduce((s: number, o: { votes: number }) => s + o.votes, 0),
        myOptionId: myPollVotes.get(post.id) ?? null,
        endsAt: endsAtRaw,
        isEnded: endsAtRaw ? new Date(endsAtRaw) < new Date() : false,
      };
    }
    return enriched;
  });
}

export const communityRepository = {
  async listCommunities(): Promise<Community[]> {
    const userId = await currentUserId();
    const [communitiesRes, membershipsRes] = await Promise.all([
      supabase
        .from('communities')
        .select('id, slug, name, description, icon, members_count')
        .order('members_count', { ascending: false })
        .limit(100),
      userId
        ? supabase.from('community_members').select('community_id').eq('user_id', userId)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (communitiesRes.error) throw toAppError(communitiesRes.error);
    const joined = new Set(
      (membershipsRes.data ?? []).map((m: { community_id: string }) => m.community_id),
    );
    return communitiesRes.data.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      icon: row.icon,
      membersCount: row.members_count,
      isJoined: joined.has(row.id),
    }));
  },

  async join(communityId: string): Promise<void> {
    const userId = await requireUserId();
    const { error } = await supabase
      .from('community_members')
      .upsert(
        { community_id: communityId, user_id: userId },
        { onConflict: 'community_id,user_id', ignoreDuplicates: true },
      );
    if (error) throw toAppError(error);
  },

  async leave(communityId: string): Promise<void> {
    const userId = await requireUserId();
    const { error } = await supabase
      .from('community_members')
      .delete()
      .eq('community_id', communityId)
      .eq('user_id', userId);
    if (error) throw toAppError(error);
  },

  async feed(
    options: { communityId?: string; sort: FeedSort },
    cursor?: string,
  ): Promise<FeedPage> {
    const sortCol = options.sort === 'hot' ? 'hot_score' : 'created_at';
    let q = supabase
      .from('posts')
      .select(POST_SELECT)
      .eq('status', 'published')
      .order(sortCol, { ascending: false })
      .order('id', { ascending: false })
      .limit(PAGE_SIZE);

    if (options.communityId) q = q.eq('community_id', options.communityId);
    if (cursor) {
      const { sortValue, id } = decodeCursor(cursor);
      q = q.or(`${sortCol}.lt.${sortValue},and(${sortCol}.eq.${sortValue},id.lt.${id})`);
    }

    const { data, error } = await q;
    if (error) throw toAppError(error);
    // supabase-js can't infer types for this joined select — treat rows as raw.
    const rows = data as any[];

    // poll_ends_at rides along for enrichment before mapping drops raw fields.
    const posts = await enrichPosts(
      rows.map((row) => {
        const post = mapPost(row);
        if (post.type === 'poll') {
          post.poll = {
            options: [],
            totalVotes: 0,
            myOptionId: null,
            endsAt: row.poll_ends_at,
            isEnded: false,
          };
        }
        return post;
      }),
    );

    const lastRow = rows[rows.length - 1];
    const nextCursor =
      rows.length === PAGE_SIZE && lastRow
        ? encodeCursor(
            sortCol === 'hot_score' ? lastRow.hot_score : lastRow.created_at,
            lastRow.id,
          )
        : null;
    return { posts, nextCursor };
  },

  async getPost(id: string): Promise<Post> {
    const { data, error } = await supabase.from('posts').select(POST_SELECT).eq('id', id).single();
    if (error) throw toAppError(error);
    const row = data as any;
    const post = mapPost(row);
    if (post.type === 'poll') {
      post.poll = {
        options: [],
        totalVotes: 0,
        myOptionId: null,
        endsAt: row.poll_ends_at,
        isEnded: false,
      };
    }
    const [enriched] = await enrichPosts([post]);
    return enriched;
  },

  async createPost(input: CreatePostInput): Promise<string> {
    const userId = await requireUserId();

    // Posting requires membership; joining is one tap so do it transparently.
    await this.join(input.communityId);

    const { data: post, error } = await supabase
      .from('posts')
      .insert({
        community_id: input.communityId,
        author_id: userId,
        type: input.type,
        title: input.title.trim(),
        body: input.body?.trim() || null,
        poll_ends_at:
          input.type === 'poll'
            ? new Date(
                Date.now() + (input.pollDurationDays ?? 3) * 86_400_000,
              ).toISOString()
            : null,
      })
      .select('id')
      .single();
    if (error || !post) throw toAppError(error);

    try {
      if (input.type === 'poll') {
        const labels = (input.pollOptions ?? []).map((l) => l.trim()).filter(Boolean);
        if (labels.length < 2) throw new AppError('VALIDATION', 'community.pollNeedsOptions');
        const { error: optError } = await supabase.from('poll_options').insert(
          labels.map((label, position) => ({ post_id: post.id, label, position })),
        );
        if (optError) throw toAppError(optError);
      }

      if (input.type === 'image') {
        const images = input.images ?? [];
        if (images.length === 0) throw new AppError('VALIDATION', 'community.imageRequired');
        for (let i = 0; i < images.length; i++) {
          const image = images[i];
          const ext = image.mimeType === 'image/png' ? 'png' : image.mimeType === 'image/webp' ? 'webp' : 'jpg';
          const path = `${userId}/${post.id}-${i}.${ext}`;
          const response = await fetch(image.uri);
          const body = await response.arrayBuffer();
          const { error: uploadError } = await supabase.storage
            .from('post-media')
            .upload(path, body, { contentType: image.mimeType });
          if (uploadError) throw toAppError(uploadError);
          const { error: mediaError } = await supabase
            .from('post_media')
            .insert({ post_id: post.id, path, position: i });
          if (mediaError) throw toAppError(mediaError);
        }
      }
    } catch (stepError) {
      // Don't leave a half-created post behind.
      await supabase.from('posts').delete().eq('id', post.id);
      throw stepError;
    }

    return post.id;
  },

  /** value 0 clears the vote; ±1 upserts it. */
  async vote(postId: string, value: -1 | 0 | 1): Promise<void> {
    const userId = await requireUserId();
    if (value === 0) {
      const { error } = await supabase
        .from('post_votes')
        .delete()
        .eq('post_id', postId)
        .eq('user_id', userId);
      if (error) throw toAppError(error);
      return;
    }
    const { error } = await supabase
      .from('post_votes')
      .upsert({ post_id: postId, user_id: userId, value }, { onConflict: 'post_id,user_id' });
    if (error) throw toAppError(error);
  },

  async votePoll(postId: string, optionId: string): Promise<void> {
    const userId = await requireUserId();
    const { error } = await supabase
      .from('poll_votes')
      .upsert(
        { post_id: postId, option_id: optionId, user_id: userId },
        { onConflict: 'post_id,user_id' },
      );
    if (error) throw toAppError(error);
  },

  async deletePost(postId: string): Promise<void> {
    const { error } = await supabase.from('posts').update({ status: 'removed' }).eq('id', postId);
    if (error) throw toAppError(error);
  },

  // ── Comments (polymorphic comments table, entity_type 'post') ─────────────

  async getComments(postId: string): Promise<PostComment[]> {
    const userId = await currentUserId();
    const { data, error } = await supabase
      .from('comments')
      .select(
        'id, author_id, parent_id, body, likes_count, is_accepted, created_at, ' +
          'author:profiles!comments_author_id_fkey(id, username, full_name, avatar_url)',
      )
      .eq('entity_type', 'post')
      .eq('entity_id', postId)
      .order('created_at', { ascending: true })
      .limit(300);
    if (error) throw toAppError(error);
    // supabase-js can't infer types for this joined select — treat rows as raw.
    const rows = data as any[];

    let myLikes = new Set<string>();
    if (userId && rows.length > 0) {
      const { data: likes } = await supabase
        .from('comment_likes')
        .select('comment_id')
        .eq('user_id', userId)
        .in(
          'comment_id',
          rows.map((c) => c.id),
        );
      myLikes = new Set((likes ?? []).map((l: { comment_id: string }) => l.comment_id));
    }

    const map = (row: any): PostComment => ({
      id: row.id,
      author: {
        id: row.author?.id ?? row.author_id,
        username: row.author?.username ?? '',
        fullName: row.author?.full_name ?? '',
        avatarUrl: row.author?.avatar_url ?? null,
      },
      body: row.body,
      parentId: row.parent_id,
      likesCount: row.likes_count,
      myLike: myLikes.has(row.id),
      isAccepted: row.is_accepted,
      createdAt: row.created_at,
      replies: [],
    });

    // One-level threading: replies group under their top-level ancestor.
    const topLevel: PostComment[] = [];
    const byId = new Map<string, PostComment>();
    for (const row of rows) {
      const comment = map(row);
      byId.set(comment.id, comment);
      if (!comment.parentId) topLevel.push(comment);
    }
    for (const row of rows) {
      if (!row.parent_id) continue;
      const comment = byId.get(row.id)!;
      const parent = byId.get(row.parent_id);
      const host = parent && !parent.parentId ? parent : parent && byId.get(parent.parentId!);
      (host ?? topLevel[0])?.replies.push(comment);
    }
    // Accepted answer floats to the top.
    topLevel.sort((a, b) => Number(b.isAccepted) - Number(a.isAccepted));
    return topLevel;
  },

  async addComment(postId: string, body: string, parentId?: string): Promise<void> {
    const userId = await requireUserId();
    const { error } = await supabase.from('comments').insert({
      author_id: userId,
      entity_type: 'post',
      entity_id: postId,
      parent_id: parentId ?? null,
      body: body.trim(),
    });
    if (error) throw toAppError(error);
  },

  async setCommentLiked(commentId: string, liked: boolean): Promise<void> {
    const userId = await requireUserId();
    if (liked) {
      const { error } = await supabase
        .from('comment_likes')
        .upsert(
          { comment_id: commentId, user_id: userId },
          { onConflict: 'comment_id,user_id', ignoreDuplicates: true },
        );
      if (error) throw toAppError(error);
    } else {
      const { error } = await supabase
        .from('comment_likes')
        .delete()
        .eq('comment_id', commentId)
        .eq('user_id', userId);
      if (error) throw toAppError(error);
    }
  },

  async acceptAnswer(commentId: string, accept: boolean): Promise<void> {
    const { error } = await supabase.rpc('accept_answer', {
      p_comment: commentId,
      p_accept: accept,
    });
    if (error) throw toAppError(error);
  },

  async report(
    entityType: 'post' | 'comment' | 'listing',
    entityId: string,
    reason: ReportReason,
  ): Promise<void> {
    const userId = await requireUserId();
    const { error } = await supabase.from('reports').insert({
      reporter_id: userId,
      entity_type: entityType,
      entity_id: entityId,
      reason,
    });
    if (error) throw toAppError(error);
  },
};
