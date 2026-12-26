# Free text courses with Google sign-in: design

Status: approved by the owner on 2026-12-26. Covers `pms-backend` and `pms-frontend`.

Items marked **(call)** were decided by the author of this document, not by the owner.

## Intent

The owner wants to publish their own courses. The courses are mainly text, like
algomaster.io, and a lesson can also have a video. For now every course is free.
Paid courses come later.

Anyone can read everything without an account. When a visitor tries to do
something (for example mark a lesson complete), they are sent to a login page
and sign in with Google. Sign in with GitHub will be added later.

## Goals

- The owner can write, order, publish and unpublish courses from the admin panel.
- Every published lesson is readable without login and can be found by Google.
- A student signs in with Google in one step. The first sign-in creates the account.
- A student's progress follows them across devices.
- Adding GitHub later does not change the tables or existing accounts.

## Non-goals

- Payment, prices, enrollment, locked lessons. No code or columns for these now.
- GitHub sign-in (the design leaves room for it), email and password sign-up.
- Comments, notes, highlights, bookmarks, quizzes, certificates, Ask AI, audio.
- Image upload **(call)**. Lessons use image URLs in Markdown, as the blog does.
- Student management screens in the admin panel **(call)**.

## Anti-goals

- A student session must never open an admin route.
- Reading must never be blocked or slowed down by sign-in.

## How things work today

- Any valid access token means admin (`src/common/middlewares/authenticate.ts`).
  Student access must therefore not use those tokens.
- Blog has the pattern to copy: draft/published, unicode slugs, public router and
  admin router, Markdown editor and one sanitized Markdown renderer.
- Public pages are server-rendered and cached for about a minute, and contain no
  user-specific data. Admin code is never loaded on public pages.
- The CSP has no `frame-src`, so YouTube embeds are blocked today.

## Approaches

**Where to build.** Chosen: a new module in the existing two projects, because the
editor, renderer, publishing pattern and SEO already exist. A separate project
isolates student data from the owner's expenses, but repeats all of that. The owner
was told this is the assumption and did not object.

**Who can do what.** The owner chose: open reading, sign-in only for actions.
Considered: no accounts at all (least work, progress is lost with the browser), and
mandatory login (drives readers away).

**How to sign in (call).**

1. _Backend redirect flow (chosen)._ The browser goes to the backend, then Google,
   then back to the backend, which starts the session. No Google script on the site,
   no CSP change, and GitHub works the same way.
2. _Google's button script with an ID token._ A little less backend work, but adds a
   third-party script and does not carry over to GitHub.
3. _An auth library._ More providers for free, but it brings its own tables and
   session model next to the existing auth.

**Student session (call).** One random session token in an httpOnly cookie, stored
hashed in the database. Admin routes only accept signed JWTs, so this token can never
pass them. It also needs no refresh flow. The alternative, a second JWT pair, adds
secrets and refresh logic for no benefit here.

## Data model

New tables. All timestamps are `timestamptz`.

| Table                | Columns                                                                                                                                                                                 |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `courses`            | id, title (200), slug (220, unique), excerpt, description (Markdown, nullable), coverImageUrl (nullable), status, publishedAt, createdAt, updatedAt                                     |
| `course_sections`    | id, courseId, title (200), position                                                                                                                                                     |
| `lessons`            | id, courseId, sectionId, title (200), slug (220, unique per course), content (Markdown), youtubeVideoId (nullable), readingMinutes, status, position, publishedAt, createdAt, updatedAt |
| `students`           | id, email (unique, lowercase), name, avatarUrl (nullable), createdAt, updatedAt                                                                                                         |
| `student_identities` | id, studentId, provider (`google`), providerUserId, unique (provider, providerUserId)                                                                                                   |
| `student_sessions`   | id, studentId, tokenHash (unique), expiresAt, createdAt                                                                                                                                 |
| `lesson_completions` | studentId + lessonId (primary key), completedAt                                                                                                                                         |

- Deleting a course deletes its sections, lessons and their completions. Same for a
  section or lesson. The admin UI asks for confirmation and says so.
- `readingMinutes` is computed on save: words / 200, rounded up, minimum 1.
- A lesson is public only when both the lesson and its course are published.
- Sections have no status. A section with no published lesson is hidden from visitors.
- A course can be published with no published lessons; it shows "Lessons coming soon".
- Changing a slug breaks the old URL, as in the blog.
- `students` is separate from `users`, which stays owner-only.

## Backend

Modules: `src/modules/courses/` (content) and `src/modules/students/` (sign-in,
sessions, progress).

### Public, no session

| Method | Path                                 | Returns                                                            |
| ------ | ------------------------------------ | ------------------------------------------------------------------ |
| GET    | `/courses?currentPage&perPage&q`     | published courses, newest first, with lesson count and minutes     |
| GET    | `/courses/:slug`                     | course and its outline (sections, lessons), without lesson content |
| GET    | `/courses/:slug/lessons/:lessonSlug` | one lesson with content                                            |

### Admin, under the existing `/admin` guard

| Method             | Path                                 | Notes                                                               |
| ------------------ | ------------------------------------ | ------------------------------------------------------------------- |
| GET, POST          | `/admin/courses`                     | same list and search behaviour as blogs                             |
| GET, PATCH, DELETE | `/admin/courses/:id`                 | GET includes the full outline, drafts too, without lesson content   |
| PUT                | `/admin/courses/:id/outline`         | saves the order of sections and lessons, and moves between sections |
| POST               | `/admin/courses/:id/sections`        | added at the end                                                    |
| PATCH, DELETE      | `/admin/course-sections/:id`         |                                                                     |
| POST               | `/admin/course-sections/:id/lessons` | added at the end                                                    |
| GET, PATCH, DELETE | `/admin/lessons/:id`                 | with content                                                        |

The outline request must list every section and lesson of the course exactly once,
otherwise it is rejected with 409 and nothing changes. It runs in one transaction.

The admin sends a YouTube URL (`watch`, `youtu.be`, `embed`, `shorts`). The backend
stores only the video id and rejects anything else with 400.

### Students

| Method      | Path                              | Notes                                                                           |
| ----------- | --------------------------------- | ------------------------------------------------------------------------------- |
| GET         | `/student-auth/google?returnTo`   | redirects to Google                                                             |
| GET         | `/student-auth/google/callback`   | starts the session, redirects to the site                                       |
| GET         | `/student/self`                   | always 200: `{ student: null }` or name, email, avatar                          |
| POST        | `/student/logout`                 | deletes the session and cookie                                                  |
| GET         | `/student/courses/:slug/progress` | completed lesson ids; 401 without a session                                     |
| PUT, DELETE | `/student/lessons/:id/completion` | mark or unmark; repeating is harmless; 401 without a session, 404 if not public |

### Sign-in flow

1. The start route creates `state` and a PKCE verifier and stores them with `returnTo`
   in an httpOnly cookie that lives 10 minutes. This cookie is `sameSite: lax`, because
   `strict` cookies are not sent when Google redirects back.
2. The callback checks `state`, exchanges the code, and reads the Google user id, email,
   `email_verified`, name and picture. Scopes: `openid email profile`. Google tokens are
   not stored.
3. An unverified email is refused.
4. Known Google id: sign in. Otherwise, same verified email as an existing student: link
   the new identity to that student. Otherwise: create the student. GitHub will follow
   the same rule.
5. Create a session valid for 30 days, set the `studentSession` cookie (httpOnly, `lax`,
   secure in production, same domain as today's cookies) and redirect to `returnTo`.
   A session past half its life is extended when used. Expired sessions of a student are
   removed at their next sign-in.
6. Cancel or failure redirects to `/login?error=google` with the same `returnTo`.

`returnTo` must be a path on the site: it starts with one `/`, has no backslash, and is
not under `/admin`. Anything else becomes `/courses`.

New env: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`,
`FRONTEND_URL`. The Google values are optional **(call)**: without them the site still
works and the start route redirects to `/login?error=unavailable`. The sign-in routes
are rate limited per IP.

## Frontend

### Public

| Page                           | Content                                                                                                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `/courses`                     | course cards: cover, title, excerpt, lesson count, total minutes                                                                |
| `/courses/[slug]`              | title, description, outline, "Start reading" button, progress when signed in                                                    |
| `/courses/[slug]/[lessonSlug]` | outline on the left (a drawer on phones), title, minutes, updated date, video if any, content, previous / next, Complete button |
| `/login`                       | "Sign in with Google", plus an error message when sign-in failed                                                                |
| `/privacy`                     | short page saying what is stored; the Google consent screen links to it                                                         |

- The header gets a "Courses" link and, when signed in, the avatar with a log-out menu.
  Signed-out visitors see "Sign in".
- Lessons are server-rendered and cached like blog posts. Progress and the signed-in
  state load in the browser afterwards, so cached pages stay the same for everyone.
- Pressing Complete while signed out goes to `/login?returnTo=<lesson>`. After sign-in
  the student is back on the lesson and presses Complete again **(call)**.
- Progress is completed published lessons / published lessons.
- Video uses `youtube-nocookie.com`; add only that host to `frame-src`.
- The lesson page needs a wider layout than today's `max-w-3xl`.
- Student requests use a small `fetch` client, not the admin axios client.
- Published courses and lessons are added to the sitemap and get Open Graph metadata.
- Interface text is English, as on the current site **(call)**. Courses can be in Bangla.

### Admin

- "Courses" in the menu: list with search and status filter, like blogs.
- Course page: details form, and the outline where sections and lessons are added,
  renamed, reordered and deleted. Reordering uses up / down buttons and a "move to
  section" choice, not drag and drop **(call)**.
- Course and lesson slugs accept Bangla letters, like the backend. The blog form's slug
  field allows only English letters, so its rule is not copied.
- Lesson page: title, slug, YouTube URL, status, and the existing Markdown editor with
  the unsaved-changes warning.

## Errors

- Backend unreachable: public pages show the existing `LoadError`.
- Unknown or unpublished course or lesson: not-found page.
- Session expired when pressing Complete: treated as signed out, goes to `/login`.
- Saving a completion fails: the button returns to its old state with a short message.

## Testing

Backend tests against the test database, with Google's HTTP calls faked:

- drafts never appear in any public response, including outline and counts
- a student session cookie, also when sent as a Bearer token, gets 401 on admin routes
- sign-in: new student, returning student, email link, unverified email, wrong `state`,
  cancelled, unsafe `returnTo`
- completion: mark twice, unmark, unpublished lesson, no session
- outline: reorder, move, missing or foreign ids rejected with no change

Frontend component tests: signed-out Complete goes to login, progress display, course
and lesson forms, video only when set.

## Order of work

1. Backend: courses, sections, lessons
2. Admin panel: write and order courses
3. Public course pages. **Courses can go live here.**
4. Google sign-in and progress

## What the owner must do

Create a Google Cloud OAuth client and put its id and secret in the env files. Needed
only for step 4.

## Left to the builder

File layout inside the modules, component structure, exact styling within the current
look, icons, rate-limit numbers, and the text of messages and the privacy page.
