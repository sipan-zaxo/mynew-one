/**
 * Single query-key factory — no string-literal keys anywhere else in the app.
 * Grows one namespace per feature as phases land (docs/02-architecture.md §3).
 */
export const qk = {
  academic: {
    universities: ['academic', 'universities'] as const,
    colleges: (universityId: string) => ['academic', 'colleges', universityId] as const,
    departments: (collegeId: string) => ['academic', 'departments', collegeId] as const,
    interests: ['academic', 'interests'] as const,
  },
  profile: {
    me: ['profile', 'me'] as const,
    byUsername: (username: string) => ['profile', 'byUsername', username] as const,
  },
  library: {
    all: ['library'] as const,
    list: (filters: unknown) => ['library', 'list', filters] as const,
    detail: (id: string) => ['library', 'detail', id] as const,
    comments: (id: string) => ['library', 'comments', id] as const,
    contributors: ['library', 'contributors'] as const,
    bookmarked: ['library', 'bookmarked'] as const,
    myUploads: ['library', 'myUploads'] as const,
    recent: (departmentId: string | null) => ['library', 'recent', departmentId] as const,
  },
  community: {
    communities: ['community', 'communities'] as const,
    feed: (filters: unknown) => ['community', 'feed', filters] as const,
    post: (postId: string) => ['community', 'post', postId] as const,
    comments: (postId: string) => ['community', 'comments', postId] as const,
  },
  jobs: {
    list: (filters: unknown) => ['jobs', 'list', filters] as const,
    detail: (jobId: string) => ['jobs', 'detail', jobId] as const,
    mine: ['jobs', 'mine'] as const,
    applications: ['jobs', 'applications'] as const,
    applicants: (jobId: string) => ['jobs', 'applicants', jobId] as const,
  },
  events: {
    list: (type: string | null) => ['events', 'list', type] as const,
    detail: (eventId: string) => ['events', 'detail', eventId] as const,
    tickets: ['events', 'tickets'] as const,
  },
  tutoring: {
    list: (filters: unknown) => ['tutoring', 'list', filters] as const,
    detail: (tutorId: string) => ['tutoring', 'detail', tutorId] as const,
    reviews: (tutorId: string) => ['tutoring', 'reviews', tutorId] as const,
    me: ['tutoring', 'me'] as const,
    bookings: ['tutoring', 'bookings'] as const,
  },
  marketplace: {
    list: (filters: unknown) => ['marketplace', 'list', filters] as const,
    detail: (listingId: string) => ['marketplace', 'detail', listingId] as const,
    mine: ['marketplace', 'mine'] as const,
    favorites: ['marketplace', 'favorites'] as const,
  },
  chats: {
    conversations: ['chats', 'conversations'] as const,
    dmMessages: (conversationId: string) => ['chats', 'dmMessages', conversationId] as const,
    dmOther: (conversationId: string) => ['chats', 'dmOther', conversationId] as const,
    userSearch: (query: string) => ['chats', 'userSearch', query] as const,
    myGroups: ['chats', 'myGroups'] as const,
    groupsDiscover: (query: string) => ['chats', 'groupsDiscover', query] as const,
    group: (groupId: string) => ['chats', 'group', groupId] as const,
    groupMessages: (groupId: string) => ['chats', 'groupMessages', groupId] as const,
  },
  notifications: {
    list: ['notifications', 'list'] as const,
    unread: ['notifications', 'unread'] as const,
  },
  ai: {
    conversations: ['ai', 'conversations'] as const,
    messages: (conversationId: string) => ['ai', 'messages', conversationId] as const,
    usage: ['ai', 'usage'] as const,
    documents: (conversationId: string) => ['ai', 'documents', conversationId] as const,
    decks: ['ai', 'decks'] as const,
    deckCards: (deckId: string) => ['ai', 'deckCards', deckId] as const,
    quizzes: ['ai', 'quizzes'] as const,
    quiz: (quizId: string) => ['ai', 'quiz', quizId] as const,
  },
} as const;
