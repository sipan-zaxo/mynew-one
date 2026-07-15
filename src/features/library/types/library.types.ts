export const RESOURCE_TYPES = [
  'book',
  'slides',
  'research',
  'lab_manual',
  'note',
  'past_exam',
] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];

export type ResourceSort = 'newest' | 'top_rated' | 'most_downloaded';

export interface Resource {
  id: string;
  uploaderId: string;
  uploaderName: string;
  uploaderAvatarUrl: string | null;
  type: ResourceType;
  title: string;
  description: string | null;
  departmentId: string | null;
  stage: number | null;
  language: string;
  year: number | null;
  filePath: string;
  fileType: 'pdf' | 'pptx' | 'docx' | 'image';
  fileSize: number;
  status: 'pending' | 'published' | 'rejected' | 'removed';
  avgRating: number;
  ratingsCount: number;
  downloadsCount: number;
  likesCount: number;
  commentsCount: number;
  createdAt: string;
}

export interface ResourceDetail extends Resource {
  /** Current user's relationship to the resource. */
  myRating: number | null;
  isLiked: boolean;
  isBookmarked: boolean;
}

export interface ResourceFilters {
  query?: string;
  type?: ResourceType;
  departmentId?: string;
  stage?: number;
  language?: string;
  sort: ResourceSort;
}

export interface CreateResourceInput {
  type: ResourceType;
  title: string;
  description?: string;
  stage?: number;
  language: string;
  year?: number;
  file: { uri: string; name: string; size: number; mimeType: string };
}

export interface ResourceComment {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  body: string;
  likesCount: number;
  createdAt: string;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface Contributor {
  id: string;
  username: string;
  fullName: string;
  avatarUrl: string | null;
  uploadsCount: number;
  level: number;
}
