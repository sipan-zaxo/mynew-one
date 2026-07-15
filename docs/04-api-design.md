# UniHub — API Design

> Deliverable covered: **6. API Design**

Three API surfaces, each with a clear job:

1. **PostgREST via `supabase-js`** — all CRUD that RLS can safely authorize. Called only from repositories.
2. **Edge Functions (Deno)** — anything requiring secrets, server authority, or multi-step transactions.
3. **Realtime channels** — live chat, notifications, presence.

---

## 1. Repository Surface (client → PostgREST)

Every feature exposes repositories returning mapped domain types. Pagination is **keyset** everywhere: `Page<T> = { items: T[]; nextCursor: string | null }`, cursor = base64 of `(sort_value, id)`.

```ts
// Representative signatures (full set generated per feature during implementation)

authRepository:      signUp, signIn, signInWithOAuth(provider), signInAnonymously,
                     resetPassword(email), verifyOtp, signOut
profileRepository:   getByUsername, getMe, update, completeOnboarding(input),
                     follow/unfollow(userId), block/unblock(userId), searchUsers(q)
academicRepository:  getUniversities(countryId), getColleges(universityId),
                     getDepartments(collegeId), getSubjects(departmentId, stage?)

resourceRepository:  search(filters, cursor), getById, create(meta), myUploads,
                     rate(id, stars), toggleLike, toggleBookmark, registerDownload,
                     trending(departmentId), topContributors(scope, period)

communityRepository: listCommunities, join/leave, getFeed(scope, sort, cursor),
                     getPost(id), createPost(input), vote(postId, value),
                     votePoll(postId, optionId), acceptAnswer(commentId)
commentRepository:   list(entityType, entityId, cursor), create, like, delete

groupRepository:     discover(filters), myGroups, create, join(idOrInviteCode),
                     getMessages(groupId, cursor), sendMessage(input),
                     react(messageId, emoji), listFiles, listMembers, updateRole

dmRepository:        listConversations, getOrCreate(peerId, listingId?),
                     getMessages(conversationId, cursor), send, markRead

listingRepository:   search(filters, cursor), getById, create, update, markSold,
                     toggleFavorite, myListings, sellerProfile(id)

jobRepository:       search(filters, cursor), getById, apply(jobId, resumeId, note),
                     myApplications, toggleBookmark, getCompany(id)
resumeRepository:    list, upload(file), setDefault, delete

tutorRepository:     search(filters), getProfile(id), becomeTutor(input),
                     setAvailability(slots), requestBooking(input),
                     respondBooking(id, accept), myBookings(role), review(bookingId, input)

eventRepository:     upcoming(filters, cursor), getById, register(id),
                     myTickets, cancelRegistration

gamificationRepo:    getXpHistory, getAchievements, getLeaderboard(scope, period),
                     getDailyGoals, setDailyGoals(types)
focusRepository:     logSession(input), getStats(range)
gpaRepository:       listSemesters, saveSemester, deleteSemester   // + offline mirror

aiRepository:        listConversations, getMessages(id), createConversation(mode),
                     deleteConversation, listDocuments, listDecks, getDeck,
                     reviewCard(cardId, grade), listQuizzes, submitQuizAttempt

notificationRepo:    list(cursor), unreadCount, markRead(ids), markAllRead
settingsRepository:  get, update(patch), listBlocked, exportData, deleteAccount
searchRepository:    global(q) → { users, resources, posts, listings, jobs, groups }
```

**Search:** PostgREST `textSearch('search_tsv', q)` per entity; global search runs a `search_all(q)` Postgres function (union of top-5 per entity, single round-trip).

---

## 2. Edge Functions

All functions: JWT verification (except webhooks), Zod payload validation, CORS, structured error body `{ error: { code, message } }`, per-user rate limits (see Security doc). Base: `https://<project>.supabase.co/functions/v1/`.

### 2.1 AI

```
POST /ai-chat                    → text/event-stream (SSE)
  { conversationId, message, attachments?: documentId[], mode? }
  Pipeline: quota check → moderation → RAG retrieval (if docs) →
            Gemini stream → persist both messages → usage upsert
  SSE events: token · citation {docId,page} · usage · done · error

POST /ai-generate                → JSON (long-running, 202 + poll or direct ≤60s)
  { kind: 'flashcards'|'mcq'|'exam'|'summary'|'planner',
    documentId?, conversationId?, options: { count?, difficulty?, language? } }
  → { deckId } | { quizId } | { summary } | { plan }   (structured outputs, JSON schema)

POST /embed-document
  { documentId }                 -- invoked by process-upload; chunks → embeddings → ai_chunks
  → { status: 'ready', chunks: n }

POST /transcribe                 -- voice input fallback when on-device STT unavailable
  multipart audio → { text }
```

### 2.2 Content pipeline

```
POST /process-upload
  { bucket, path, kind: 'resource'|'ai'|'post'|'listing' }
  → parse (pdf/pptx/docx) → page count → thumbnail → moderation scan
  → for 'ai': invoke embed-document      → { ok, meta }

POST /moderate-content            -- also called by DB webhook on posts/comments insert
  { entityType, entityId }        → Gemini moderation + keyword rules
  → auto-remove + report row on flag; trusted users skip pre-checks
```

### 2.3 Gamification (server-authoritative)

```
POST /grant-xp                    -- ONLY path that writes xp_transactions
  { action, entityType?, entityId? }
  → validates action legitimacy (row existence, ownership, daily caps)
  → xp_transactions insert + profiles.xp/level update + achievement check
  → { xp, level, leveledUp, unlockedAchievements[] }

POST /complete-focus-session
  { sessionId }                   → validates duration vs started_at → XP + streak + daily goal
```

### 2.4 Events & tickets

```
POST /register-event   { eventId }        → capacity check (serializable) →
                                            ticket_code = HMAC(eventId:userId:nonce) → { ticket }
POST /verify-ticket    { ticketCode }     → organizer-only → validate + check-in → { attendee }
```

### 2.5 Notifications

```
POST /send-push                   -- internal (service role): batches Expo push API,
                                     handles receipts, prunes dead tokens
DB webhooks (notifications insert) → send-push
Cron: streak-cron (hourly) · digest-cron (daily) · event-reminder-cron (15 min)
```

### 2.6 Account

```
POST /delete-account              → anonymize content, purge storage, delete auth user
POST /export-data                 → zips user data → signed URL (24h) → email
```

---

## 3. Realtime Channels

| Channel | Events | Client behavior |
|---|---|---|
| `group:{groupId}` | postgres_changes on `group_messages` (INSERT/UPDATE) + presence + broadcast `typing` | append to React Query cache; typing indicator; presence = online members |
| `dm:{conversationId}` | postgres_changes on `messages` + broadcast `typing` | same pattern |
| `user:{userId}` (private) | postgres_changes on `notifications` INSERT, `bookings` UPDATE, `job_applications` UPDATE | toast + badge increment + cache invalidation |
| `post:{postId}` (only while open) | broadcast `comment_added`, counter updates | live comment count on detail screen |

Subscription discipline: max 3 concurrent channels; subscribe on screen focus, unsubscribe on blur (custom `useRealtimeChannel` hook); user channel persists app-wide.

---

## 4. Error Contract

Edge Functions return:

```json
{ "error": { "code": "QUOTA_EXCEEDED", "message": "Daily AI limit reached", "meta": { "resetAt": "…" } } }
```

Codes: `UNAUTHORIZED · FORBIDDEN · NOT_FOUND · VALIDATION_FAILED · QUOTA_EXCEEDED · RATE_LIMITED · CONTENT_FLAGGED · CAPACITY_FULL · CONFLICT · INTERNAL`. The client maps codes → localized messages + specific UI (e.g. `QUOTA_EXCEEDED` → upgrade sheet, not a toast).
