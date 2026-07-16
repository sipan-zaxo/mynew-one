export const POST_TYPES = ['text', 'image', 'question', 'poll'] as const;
export type PostType = (typeof POST_TYPES)[number];

export type FeedSort = 'hot' | 'new';

export interface Community {
  id: string;
  slug: string;
  /** Localized via pickLocalized() at render time. */
  name: Record<string, string>;
  description: Record<string, string> | null;
  icon: string | null;
  membersCount: number;
  isJoined: boolean;
}

export interface PostAuthor {
  id: string;
  username: string;
  fullName: string;
  avatarUrl: string | null;
}

export interface PollOption {
  id: string;
  label: string;
  votes: number;
}

export interface PostPoll {
  options: PollOption[];
  totalVotes: number;
  myOptionId: string | null;
  endsAt: string | null;
  isEnded: boolean;
}

export interface Post {
  id: string;
  communityId: string;
  communityName: Record<string, string>;
  communityIcon: string | null;
  author: PostAuthor;
  type: PostType;
  title: string;
  body: string | null;
  isAnswered: boolean;
  upvotes: number;
  downvotes: number;
  myVote: -1 | 0 | 1;
  commentsCount: number;
  imageUrls: string[];
  poll: PostPoll | null;
  createdAt: string;
}

export interface PostComment {
  id: string;
  author: PostAuthor;
  body: string;
  parentId: string | null;
  likesCount: number;
  myLike: boolean;
  isAccepted: boolean;
  createdAt: string;
  replies: PostComment[];
}

export interface CreatePostInput {
  communityId: string;
  type: PostType;
  title: string;
  body?: string;
  pollOptions?: string[];
  pollDurationDays?: number;
  images?: { uri: string; mimeType: string }[];
}

export interface FeedPage {
  posts: Post[];
  nextCursor: string | null;
}

export type ReportReason = 'spam' | 'harassment' | 'inappropriate' | 'copyright' | 'scam' | 'other';
