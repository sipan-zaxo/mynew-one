# UniHub — Screen List & Navigation Map

> Deliverables covered: **12. Screen List**, **13. Navigation Map**

---

## 1. Navigation Model

Expo Router file-based navigation, four zones:

```
Root Stack
├── (auth)         — no session
├── (onboarding)   — session but profile.onboarded_at is null
├── (tabs)         — main app: 5-tab bottom bar
│     Home · Community · [＋ FAB] · Library · Chats · Profile
└── stacks pushed over tabs (ai/, marketplace/, jobs/, events/… )
Modals (present over everything): create-post, upload, sheets, image viewer
```

- **Custom glass tab bar**, center **FAB** opens a context-aware create sheet (Post / Note / Listing / Group — the sheet highlights the action matching the active tab).
- Tab bar hides on scroll-down, reappears on scroll-up (Reanimated).
- Every entity screen is deep-linkable: `unihub://post/[id]`, `unihub://u/[username]`, `unihub://listing/[id]`, `unihub://event/[id]/ticket`…
- Android back + iOS swipe-back always work; modals dismiss by swipe-down.

## 2. Screen Inventory (74 screens)

### Zone: Auth (6)
| # | Screen | Key elements |
|---|---|---|
| 1 | Welcome | Animated gradient hero, logo, value carousel, auth buttons, guest link |
| 2 | Login | Email+password, social buttons, forgot link, error shake |
| 3 | Register | Name/email/password + strength meter, terms checkbox |
| 4 | Forgot Password | Email → success state |
| 5 | Verify Email | 6-digit OTP boxes, resend countdown |
| 6 | Reset Password | New password (deep-linked) |

### Zone: Onboarding (5)
| 7 | Choose University | Country selector, searchable university list w/ logos |
| 8 | Choose Department | College → department cascade, stage picker |
| 9 | Choose Interests | Animated selectable chips grid (≥3), progress dots |
| 10 | Profile Photo | Avatar picker/camera, skip |
| 11 | Notifications Ask | Contextual pre-permission screen |

### Tab 1: Home (5)
| 12 | Home Dashboard | Collapsible greeting header, streak flame, daily goal ring, quick-action grid, continue-studying rail, events rail, feed preview |
| 13 | Global Search | Debounced multi-entity results, recent searches |
| 14 | Notifications Center | Grouped by day, swipe actions, mark-all-read |
| 15 | Leaderboard | Dept/Uni/National tabs, podium top-3, my-rank sticky row |
| 16 | Achievements | Badge grid (locked = silhouette), rarity tiers, share card |

### Tab 2: Community (7)
| 17 | Feed | Top tabs: Home / Popular / Following; post cards, vote animations |
| 18 | Communities Browse | Joined + discover grid |
| 19 | Community Detail | Cover, join button, about, feed |
| 20 | Post Detail | Full post, poll voting UI, threaded comments, accepted-answer highlight |
| 21 | Create Post | Type switcher (text/image/video/question/poll), community picker, poll builder |
| 22 | User Profile (public) | Cover, stats, badges, tabs: Posts/Notes/Projects |
| 23 | Followers / Following | User rows w/ follow buttons |

### Tab 3: Library (8)
| 24 | Library Home | Type tiles, trending rail, recent by department, top contributors |
| 25 | Library Search/Filter | Facet sheet (type/subject/stage/year/language), results |
| 26 | Resource Detail | PDF preview, meta, rating breakdown, comments, download/bookmark |
| 27 | Upload Resource | File pick, metadata wizard, moderation notice |
| 28 | My Uploads | Status chips (pending/published), stats per upload |
| 29 | Bookmarks | Filter chips by entity type |
| 30 | Flashcard Decks | Deck grid w/ due counts |
| 31 | Deck Review | Card flip gestures, SM-2 grading buttons (Again/Hard/Good/Easy) |

### Tab 4: Chats (6)
| 32 | Chats Home | Top tabs: Groups / Messages; unread badges |
| 33 | Group Chat | Bubbles, reactions, reply, attachments, typing, announcement banner |
| 34 | Group Info | Members, files, notes, events, invite (QR/link), settings |
| 35 | Create Group | Name/avatar/privacy/subject |
| 36 | Discover Groups | Public groups by subject/university |
| 37 | DM Thread | 1:1 chat, listing card pinned (marketplace context) |

### Tab 5: Profile (8)
| 38 | My Profile | Header w/ level ring avatar, XP bar, stats grid, content tabs |
| 39 | Edit Profile | Photo/cover crop, bio, skills tags, portfolio |
| 40 | Projects & Certificates | CRUD list w/ images |
| 41 | Resume Manager | Upload, preview, set default |
| 42 | Saved (Jobs/Listings/Events) | Segmented |
| 43 | My Applications | Status timeline per application |
| 44 | My Tickets | QR ticket cards (wallet-style stack) |
| 45 | XP History | Transaction list, weekly chart |

### Stack: AI Assistant (5)
| 46 | AI Home | New chat, mode tiles (Summarize/Flashcards/MCQ/Exam/Math/Code/Planner/Translate), recent chats, suggested prompts |
| 47 | AI Chat | Streaming markdown, attachment chips, voice input waveform, TTS play per message, citations, stop/regenerate |
| 48 | Conversation History | Search, pin, swipe-delete |
| 49 | Quiz Player | Timed MCQ/exam, progress bar, per-question feedback, results + review screen |
| 50 | Study Planner Result | Generated weekly plan, add-to-goals |

### Stack: Marketplace (6)
| 51 | Marketplace Home | Category tiles, search, listing masonry grid |
| 52 | Listing Detail | Image gallery (pinch), price, seller card, chat/favorite CTA |
| 53 | Create Listing | Photo grid manager, category/price/condition/city form |
| 54 | My Listings | Active/sold tabs, renew/mark-sold actions |
| 55 | Favorites | Grid |
| 56 | Seller Profile | Rating, member-since, active listings |

### Stack: Jobs (5)
| 57 | Jobs Home | Filter chips (type/city), job cards |
| 58 | Job Detail | Rich description, company card, apply CTA |
| 59 | Apply Sheet | Resume select, cover note, submit success animation |
| 60 | Company Profile | About, open roles |
| 61 | Job Search/Filters | Full filter sheet |

### Stack: Tutoring (5)
| 62 | Tutors Browse | Subject filter, tutor cards (rating, rate) |
| 63 | Tutor Profile | About, subjects, reviews, availability preview |
| 64 | Book Session | Week calendar → slot grid → note → confirm |
| 65 | My Sessions | Upcoming/past, status chips, join link |
| 66 | Become a Tutor | Multi-step: subjects, rate, availability editor |

### Stack: Events (4)
| 67 | Events Home | Featured carousel, date-grouped list, type filter |
| 68 | Event Detail | Cover parallax, info rows, register CTA, attendee avatars |
| 69 | Ticket | Full-screen QR, brightness boost, add-to-calendar |
| 70 | Organizer Scanner | Camera QR scan → attendee confirm card |

### Stack: Tools & Settings (4+)
| 71 | GPA Calculator | Mode tabs (Quick/Semester/CGPA), animated result dial, grade-scale picker |
| 72 | Focus Mode | Full-screen timer ring, sound picker, subject tag, session complete celebration; stats tab (weekly chart, totals) |
| 73 | Settings Hub | Grouped rows → Appearance / Language / Notifications / Privacy / Blocked / Support / About |
| 74 | Blocked Users, Support Form, About | Sub-screens |

Every list screen ships with: skeleton loader, empty state (custom illustration + CTA), error state (retry), pull-to-refresh, infinite scroll. Every mutation has optimistic UI + haptic + toast/success animation.

## 3. Navigation Map

```
                          ┌────────────┐
        no session ──────▶│   (auth)   │──▶ signup ──▶ (onboarding) ─┐
                          └────────────┘                             │
                                ▲  guest / login                     ▼
                                │                          ┌──────────────────┐
┌───────────────────────────────┴──────────────────────────┤      (tabs)      │
│                                                          └──────────────────┘
│   Home ──▶ Search · Notifications · Leaderboard · Achievements
│     └─▶ quick actions ──▶ AI stack · Library · GPA · Focus · Events · Jobs · Marketplace · Groups
│   Community ──▶ Post detail ──▶ User profile ──▶ Followers
│     └─▶ Community detail        └─▶ DM thread
│   [FAB] ──▶ create sheet ──▶ Create Post / Upload Note / Create Listing / Create Group
│   Library ──▶ Resource detail ──▶ uploader profile
│     └─▶ Decks ──▶ Review
│   Chats ──▶ Group chat ──▶ Group info        Chats ──▶ DM thread
│   Profile ──▶ Edit · Saved · Applications · Tickets ──▶ Ticket QR
│                └─▶ Settings ──▶ sub-screens
│
│   Cross-links: Listing ──▶ "Chat seller" ──▶ DM (listing pinned)
│                Job ──▶ Apply ──▶ Resume manager
│                Event ──▶ Register ──▶ Ticket
│                AI chat ──▶ "Save deck" ──▶ Decks
│                Push notification ──▶ deep link to any entity screen
└──────────────────────────────────────────────────────────────────────────────
```

**Auth gating:** guests can view Home, Community (read), Library (read), Events, Jobs, Marketplace (read). Any write/DM/AI action → `useGuestGate` → "Create your account" bottom sheet with social-auth shortcuts.
