# Free Courses Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish free, text-first courses anyone can read, with Google sign-in for marking lessons complete.

**Architecture:** Two new backend modules: `courses` (content) and `students` (sign-in, sessions, progress). Student sessions are random tokens stored hashed in the database, unrelated to the owner's JWTs. Public pages stay server-rendered and cached; the signed-in state and progress load in the browser afterwards.

**Tech Stack:** Express 5, TypeORM, PostgreSQL, express-validator, Jest + supertest; Next.js 16, React 19, antd (admin), Tailwind (public), Vitest. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-26-free-courses-design.md`

Paths starting with `BE/` are in `pms-backend`, `FE/` in `../pms-frontend`.

## Before starting

- `pms-frontend` has uncommitted work, including `menu.tsx`, `PageHeader.tsx` and `src/content/admin.json`, which Task 4 extends. The owner commits it first. Do not commit, stash or discard it for them.
- Work on a branch named `feat/free-courses` in each repository.
- The backend tests need the test database from `.env.test`.
- In the frontend, read the matching guide in `node_modules/next/dist/docs/` before writing Next.js code (`AGENTS.md`).

## Global Constraints

- No payment, price, enrollment or locked-lesson code or columns. No GitHub sign-in code.
- No image upload. No drag and drop. Interface text is English.
- Arrow functions, `const` over `let`, never `var`, early returns, JSDoc on every exported function.
- A student session must never open an admin route.
- Drafts never appear in a public response, including outlines, counts and minutes.
- A lesson is public only when both the lesson and its course are published.
- All new timestamps are `timestamptz`. Migrations only, never `synchronize` outside tests.
- `readingMinutes` = words / 200, rounded up, minimum 1.
- Student session: 30 days, extended when used after half its life. Sign-in state cookie: 10 minutes.
- `returnTo` starts with one `/`, has no backslash, is not under `/admin`; otherwise `/courses`.
- Backend checks before each commit: `pnpm lint:check && pnpm format:check && pnpm build`. Frontend: `pnpm lint && pnpm test && npx tsc --noEmit`.

## Review Focus

1. **Bangla slugs in URLs.** Next.js may pass `params` percent-encoded, so encoding again would give a 404. The course page must open from a Bangla slug (Task 6), and sign-in must return to it (Task 8).
2. **Two saves of the outline from an old tab.** A stale outline must be rejected, not drop a new lesson (Task 2).
3. **Completed lesson later unpublished or deleted.** Progress must never show more than 100% (Tasks 7 and 9).
4. **Pressing Complete twice quickly, or in two tabs.** One completion, no error (Task 7).
5. **Backend slow or down while reading.** The lesson stays readable and the header shows "Sign in" instead of an error (Task 9).

---

## Phase 1: Course content in the backend

### Task 1: Courses

**Files:**

- Create: `BE/src/common/slugify.ts` (moved from `src/modules/blogs/slugify.ts`), `BE/src/common/uniqueSlug.ts`
- Create: `BE/src/modules/courses/{course.entity,course-section.entity,lesson.entity,course.service,course.controller,course.validators,course.routes,reading-minutes}.ts`
- Modify: `BE/src/modules/blogs/{blog.service,blog.validators}.ts` (use the shared slug helpers), `BE/src/config/data-source.ts`, `BE/src/routes/{public,admin}.ts`
- Create: migration `AddCourses`
- Test: `BE/tests/courses/courses.spec.ts`, `BE/tests/courses/reading-minutes.spec.ts`

**Interfaces:**

- Produces:

```ts
// common/uniqueSlug.ts: tries base, base-2, base-3, ...
uniqueSlug(source: string, fallback: string, isTaken: (slug: string) => Promise<boolean>): Promise<string>

// reading-minutes.ts
readingMinutes(markdown: string): number

// course.entity.ts
export const PublishStatus = { DRAFT: 'draft', PUBLISHED: 'published' } as const

export interface CourseSummary { // no description
    id; title; slug; excerpt; coverImageUrl; status; publishedAt; createdAt; updatedAt
    lessonCount: number; totalMinutes: number
}
export interface OutlineLesson { id; title; slug; readingMinutes; status; position; hasVideo: boolean }
export interface OutlineSection { id; title; position; lessons: OutlineLesson[] }
export type CourseDetail = CourseSummary & { description: string | null; sections: OutlineSection[] }

// CourseService(dataSource: DataSource)
create(input): Promise<CourseDetail>
update(id, input): Promise<CourseDetail | null>
delete(id): Promise<boolean>
list(query: PaginationQuery & { q?; status? }, options: { publicOnly: boolean }): Promise<Paginated<CourseSummary>>
findDetailById(id): Promise<CourseDetail | null>
findPublishedDetailBySlug(slug): Promise<CourseDetail | null>
```

Create all three entities here, with the columns in the spec, so there is one content migration. Entity columns `courseId` and `sectionId` are explicit, as in `ExpenseItem`. Foreign keys use `ON DELETE CASCADE`. Lessons have a unique index on (`courseId`, `slug`).

- [ ] **Step 1: Write failing tests** for `readingMinutes`: `''` → 1, 200 words → 1, 201 words → 2, 201 Bangla words → 2.
- [ ] **Step 2: Write failing API tests** in `courses.spec.ts`, set up like `blogs.spec.ts`:
    - visitors get 401 on `GET` and `POST /admin/courses`
    - `POST { title: 'আমার কোর্স' }` → 201, `status: 'draft'`, `slug: 'আমার-কোর্স'`, `sections: []`; the same title again → slug ends in `-2`
    - missing title, `status: 'archived'`, `coverImageUrl: 'javascript:alert(1)'` → 400 naming the field. Cover URLs must be `https`. Title max 200, excerpt max 500.
    - `PATCH { status: 'published' }` sets `publishedAt`; unpublishing and publishing again keeps the first value
    - public list and `GET /courses/:slug` never show a draft course (404 on the slug)
    - public list is newest `publishedAt` first and supports `q`, as in blogs
    - with one published lesson of 2 minutes and one draft lesson of 5 minutes (insert through repositories): public `lessonCount` 1, `totalMinutes` 2, the draft is absent from the outline; a section holding only drafts is absent too; the admin detail shows both lessons and counts 2 and 7
    - `DELETE` → 204 and removes its sections and lessons
- [ ] **Step 3: Run** `pnpm test -- tests/courses`. Expected: FAIL, modules not found.
- [ ] **Step 4: Move the slug helpers** to `src/common` and use them from blogs. Run `pnpm test -- tests/blogs`. Expected: PASS, unchanged.
- [ ] **Step 5: Implement** the entities, service, validators, controller and routers. Mount `publicCourseRouter` at `/courses` and `adminCourseRouter` at `/admin/courses`. Compute counts in SQL, not by loading lesson content.
- [ ] **Step 6: Generate and run the migration:** `pnpm migration:generate src/migration/AddCourses`, then `pnpm migration:run`. Check that it only creates the three tables and their enum, indexes and keys.
- [ ] **Step 7: Run** `pnpm test`. Expected: PASS.
- [ ] **Step 8: Commit** `feat(courses): add courses with public and admin routes`

### Task 2: Sections, lessons and ordering

**Files:**

- Create: `BE/src/modules/courses/{outline.service,outline.controller,outline.validators,lesson.service,lesson.controller,lesson.validators,youtube}.ts`
- Modify: `BE/src/modules/courses/course.routes.ts`, `BE/src/routes/admin.ts`, `BE/README.md` (routes and structure)
- Test: `BE/tests/courses/outline.spec.ts`, `BE/tests/courses/lessons.spec.ts`, `BE/tests/courses/youtube.spec.ts`

**Interfaces:**

- Consumes: Task 1 entities, `CourseDetail`, `uniqueSlug`, `readingMinutes`.
- Produces:

```ts
parseYoutubeId(url: string): string | null

export interface OutlineInput { sections: { id: number; lessonIds: number[] }[] }

// OutlineService(dataSource)
addSection(courseId, title): Promise<OutlineSection>          // 404 if no course
renameSection(id, title): Promise<OutlineSection>             // 404
deleteSection(id): Promise<boolean>
saveOutline(courseId, input: OutlineInput): Promise<CourseDetail> // 404, 409

// LessonService(dataSource)
create(sectionId, input: LessonInput): Promise<LessonDetail>  // 404 if no section
update(id, input: Partial<LessonInput>): Promise<LessonDetail | null>
delete(id): Promise<boolean>
findById(id): Promise<LessonDetail | null>
findPublic(courseSlug, lessonSlug): Promise<PublicLesson | null>
findPublicById(id): Promise<{ id: number; courseId: number } | null>

export interface LessonInput { title; slug?; content; youtubeUrl?: string | null; status? }
export interface LessonDetail { id; courseId; sectionId; title; slug; content; youtubeVideoId: string | null; readingMinutes; status; position; publishedAt; createdAt; updatedAt }
export type PublicLesson = Omit<LessonDetail, 'courseId' | 'sectionId' | 'position' | 'status'>
```

- [ ] **Step 1: Write failing `parseYoutubeId` tests.** All of these give `dQw4w9WgXcQ`: `https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5`, `https://youtu.be/dQw4w9WgXcQ?si=x`, `https://www.youtube.com/embed/dQw4w9WgXcQ`, `https://m.youtube.com/shorts/dQw4w9WgXcQ`. These give `null`: `https://evil.com/watch?v=dQw4w9WgXcQ`, `https://youtube.com.evil.com/embed/dQw4w9WgXcQ`, `https://youtu.be/short`, `not a url`.
- [ ] **Step 2: Write failing lesson tests:**
    - create in a section → 201, draft, appended at the end, slug from title, `readingMinutes` set
    - same title in the same course → `-2`; in another course → no suffix
    - updating `content` updates `readingMinutes`; `youtubeUrl: null` clears the video; a bad `youtubeUrl` → 400
    - `GET /courses/:slug/lessons/:lessonSlug` → content and `youtubeVideoId`; 404 when the lesson is a draft, when the course is a draft, and when the lesson belongs to another course
- [ ] **Step 3: Write failing outline tests:**
    - two sections are appended in order; rename; delete removes its lessons
    - `PUT /admin/courses/:id/outline` reorders sections and lessons and moves a lesson to another section; the response has the new order
    - 409 and an unchanged outline for: a missing lesson id, a missing section id, a duplicate id, an id from another course
    - stale tab: load the outline, add a lesson, then save the old outline → 409 and the new lesson still exists
- [ ] **Step 4: Run** `pnpm test -- tests/courses`. Expected: new tests FAIL.
- [ ] **Step 5: Implement.** `saveOutline` runs in one transaction and locks the course row (`pessimistic_write`) before comparing ids. `addSection` and `create` take the same lock before choosing the next position. 409 message: `The outline changed. Reload and try again.` Mount `/admin/course-sections` and `/admin/lessons` as in the spec.
- [ ] **Step 6: Run** `pnpm test`. Expected: PASS.
- [ ] **Step 7: Commit** `feat(courses): add sections, lessons and outline ordering`

---

## Phase 2: Writing courses in the admin panel

### Task 3: Frontend types, API and form values

**Files:**

- Create: `FE/src/types/course.ts`, `FE/src/lib/admin/courses-api.ts`, `FE/src/lib/slug.ts`, `FE/src/components/admin/courses/{course-form-values,lesson-form-values,outline-moves}.ts`
- Test: next to each of the last four

**Interfaces:**

- Consumes: the JSON shapes from Tasks 1 and 2.
- Produces: types `PublishStatus`, `CourseSummary`, `CourseDetail`, `OutlineSection`, `OutlineLesson`, `LessonDetail`, `PublicLesson`, and:

```ts
// courses-api.ts
listCourses(params), getCourse(id), createCourse(body), updateCourse(id, body), deleteCourse(id)
addSection(courseId, title), renameSection(id, title), deleteSection(id)
saveOutline(courseId, sections: OutlineSection[]): Promise<CourseDetail>
getLesson(id), createLesson(sectionId, body), updateLesson(id, body), deleteLesson(id)

// slug.ts: same pattern as the backend SLUG_PATTERN
SLUG_PATTERN: RegExp
decodeSlug(param: string): string // decodes once; returns the input if it is not valid encoding

// form values, same roles as blog-form-values.ts
toCourseFormValues, toCourseCreateBody, toCourseUpdateBody
toLessonFormValues, toLessonCreateBody, toLessonUpdateBody

// outline-moves.ts: pure, return a new array
moveSection(sections, sectionId, direction: 'up' | 'down'): OutlineSection[]
moveLesson(sections, lessonId, direction: 'up' | 'down'): OutlineSection[] // inside its section
moveLessonToSection(sections, lessonId, sectionId): OutlineSection[]       // added at the end
```

- [ ] **Step 1: Write failing tests:**
    - `SLUG_PATTERN` accepts `আমার-কোর্স` and `node-js`, rejects `a--b`, `-a`, `a b`
    - `decodeSlug('%E0%A6%86')` → `আ`; `decodeSlug('আ')` → `আ`; `decodeSlug('%')` → `%`
    - moves: up and down swap neighbours; the first item up and the last item down return the same order; moving to a section puts the lesson last there; the input is not mutated
    - update bodies hold only changed fields; a blank slug is left out; a cleared YouTube URL sends `youtubeUrl: null`; an unchanged video sends no `youtubeUrl`. The form shows a saved video as `https://youtu.be/<id>`.
- [ ] **Step 2: Run** `pnpm test`. Expected: new tests FAIL.
- [ ] **Step 3: Implement.** `saveOutline` sends `{ sections: [{ id, lessonIds }] }`.
- [ ] **Step 4: Run** `pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(courses): add course types, admin API and form helpers`

### Task 4: Course list and course editor

**Files:**

- Create: `FE/src/components/admin/courses/{CoursesList,CourseForm,CourseEditor,CourseOutline}.tsx`
- Create: `FE/src/app/admin/(panel)/courses/page.tsx`, `.../courses/new/page.tsx`, `.../courses/[id]/edit/page.tsx`
- Modify: `FE/src/content/admin.json` (nav item after Blogs, and `pages.courses`), `FE/src/components/admin/menu.tsx` (icon `courses`: `ReadOutlined`)
- Test: `CoursesList.test.tsx`, `CourseForm.test.tsx`, `CourseOutline.test.tsx`

**Interfaces:**

- Consumes: Task 3.
- Produces: `<CourseOutline course={CourseDetail} />`. Query keys `['courses', params]` and `['course', id]`. Lesson links: `/admin/courses/:courseId/lessons/:lessonId/edit` and `/admin/courses/:courseId/lessons/new?section=:sectionId`.

- [ ] **Step 1: Write failing tests**, mocking `courses-api` as `BlogForm.test.tsx` mocks `blogs-api`:
    - list: shows title, status and lesson count; empty state "No courses yet"
    - form: a Bangla slug is accepted; saving a new course goes to `/admin/courses/:id/edit`; a backend error on `coverImageUrl` shows on that field
    - outline: "Add section" calls `addSection`; "Move down" on a lesson calls `saveOutline` with the new order; a 409 shows `The outline changed. Reload and try again.` and refetches the course; delete section asks first with the text "This also deletes its lessons and student progress."
- [ ] **Step 2: Run** `pnpm test`. Expected: new tests FAIL.
- [ ] **Step 3: Implement**, following the blog components for layout, slug locking on published courses, unsaved-changes warning and phone view. The description field uses `MarkdownField`. The outline appears only after the course is first saved. Disable the move buttons while a save is running. Deleting a course uses the same warning text about lessons and progress.
- [ ] **Step 4: Run** `pnpm test`. Expected: PASS.
- [ ] **Step 5: Check in the browser** with the backend running: create a course with a Bangla title, add two sections, reorder them, reload; the order stays.
- [ ] **Step 6: Commit** `feat(admin): add course list, course form and outline editor`

### Task 5: Lesson editor

**Files:**

- Create: `FE/src/components/admin/courses/{LessonForm,LessonEditor}.tsx`, `FE/src/app/admin/(panel)/courses/[id]/lessons/new/page.tsx`, `.../lessons/[lessonId]/edit/page.tsx`
- Test: `LessonForm.test.tsx`

**Interfaces:**

- Consumes: Task 3 API and form values; Task 4 links and query keys.
- Produces: `<LessonForm courseId={number} sectionId={number} lesson?={LessonDetail} />`

- [ ] **Step 1: Write failing tests:** creating calls `createLesson(sectionId, body)` and goes to the edit page; editing sends only changed fields; a backend error on `youtubeUrl` shows on that field; unsaved edits set the unsaved flag.
- [ ] **Step 2: Run** `pnpm test`. Expected: new tests FAIL.
- [ ] **Step 3: Implement**, following `BlogForm`. Fields: title, content, status, slug, YouTube URL (hint: "Optional. Shown above the text."). Add a "Back to course" link. A missing or invalid `section` on the new page shows "Section not found". After saving, invalidate `['course', courseId]`.
- [ ] **Step 4: Run** `pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): add lesson editor`

---

## Phase 3: Public course pages

### Task 6: Course list, course page and lesson page

**Files:**

- Create: `FE/src/lib/public-courses.ts`, `FE/src/lib/course-nav.ts`
- Create: `FE/src/components/public/courses/{CourseCard,CourseOutlineNav,OutlineDrawer,LessonVideo,LessonPager}.tsx`
- Create: `FE/src/app/(public)/courses/page.tsx`, `FE/src/app/(public)/courses/[slug]/{page,not-found,opengraph-image}.tsx`
- Create: `FE/src/app/(reader)/layout.tsx`, `FE/src/app/(reader)/courses/[slug]/[lessonSlug]/{page,not-found,opengraph-image}.tsx`
- Modify: `FE/src/lib/public-api.ts` (export `getJson`), `FE/src/components/public/SiteHeader.tsx`, `FE/src/app/sitemap.ts`, `FE/next.config.ts`, `FE/README.md`
- Test: `public-courses.test.ts`, `course-nav.test.ts`, `LessonVideo.test.tsx`, `CourseOutlineNav.test.tsx`

**Interfaces:**

- Consumes: public endpoints from Tasks 1 and 2, `decodeSlug`, `Markdown`, `toDescription`, `LoadError`, `OgCard`.
- Produces:

```ts
listPublishedCourses({ page?: number; q?: string }): Promise<Paginated<CourseSummary> | null>
getPublishedCourse(slug): Promise<CourseDetail | null | 'error'>
getPublishedLesson(courseSlug, lessonSlug): Promise<PublicLesson | null | 'error'>

lessonHref(courseSlug, lessonSlug): string // each part passed through encodeURIComponent
flattenLessons(course: CourseDetail): OutlineLesson[]
neighbours(course: CourseDetail, lessonSlug): { previous: OutlineLesson | null; next: OutlineLesson | null }

<CourseOutlineNav course={CourseDetail} currentSlug?={string} />
```

The `(reader)` route group gives lessons a wide layout without touching `max-w-3xl` elsewhere.

- [ ] **Step 1: Write failing tests:**
    - fetchers: request paths, `null` on 404, `'error'` on failure, following `public-api.test.ts`; a Bangla slug is encoded exactly once
    - `neighbours`: crosses section borders; first lesson has no previous, last has no next
    - `LessonVideo`: with an id renders an iframe with `https://www.youtube-nocookie.com/embed/<id>`; with `null` renders nothing
    - `CourseOutlineNav`: the current lesson has `aria-current="page"`
- [ ] **Step 2: Run** `pnpm test`. Expected: new tests FAIL.
- [ ] **Step 3: Implement the fetchers and helpers** with the same caching as blog posts and tags `courses`, `course:<slug>`.
- [ ] **Step 4: Implement the pages**, following `blog/[slug]/page.tsx` for `generateStaticParams`, `instant`, metadata and errors. Pass every slug param through `decodeSlug` first. A course with no lessons shows "Lessons coming soon" and no "Start reading" button. The video iframe has a title, `loading="lazy"`, `allowFullScreen` and `referrerPolicy="strict-origin-when-cross-origin"` (YouTube refuses embeds without a referrer).
- [ ] **Step 5: Update the site:** "Courses" in the header; `frame-src https://www.youtube-nocookie.com` in the CSP and nothing else; published courses and lessons in the sitemap; routes and folders in the README.
- [ ] **Step 6: Run** `pnpm test && pnpm build`. Expected: PASS, with the backend stopped during the build.
- [ ] **Step 7: Check in the browser** at desktop and 375px width: a course and lesson with Bangla slugs open directly by URL; the video plays; the outline drawer works on the phone size; a wide code block scrolls inside itself; a draft lesson shows not found.
- [ ] **Step 8: Commit** `feat(courses): add public course and lesson pages`

**Courses can go live after this task.**

---

## Phase 4: Google sign-in and progress

### Task 7: Student sessions and progress

**Files:**

- Create: `BE/src/modules/students/{student.entity,student-identity.entity,student-session.entity,lesson-completion.entity,session.service,student-cookies,loadStudent,progress.service,student.controller,student.validators,student.routes}.ts`
- Modify: `BE/src/config/data-source.ts`, `BE/src/app.ts` (mount `/api/v1/student` before the public router), `BE/tests/utils/index.ts`
- Create: migration `AddStudents`
- Test: `BE/tests/students/{session,progress}.spec.ts`

**Interfaces:**

- Consumes: `LessonService.findPublicById`, `CourseService.findPublishedDetailBySlug`.
- Produces:

```ts
// session.service.ts
SESSION_TTL_MS = 30 days
SessionService(dataSource)
    create(studentId): Promise<string>            // returns the raw token, removes the student's expired sessions
    findStudent(token): Promise<{ student: Student; extended: boolean } | null>
    delete(token): Promise<void>

// student-cookies.ts
setStudentCookie(res, token), clearStudentCookie(res) // name: studentSession

// loadStudent.ts
export interface StudentRequest extends Request { student?: Student }
loadStudent   // sets req.student when the cookie is valid, never fails the request
requireStudent // 401 'Sign in to continue' without req.student

// tests/utils
createStudentSession(connection, overrides?: Partial<Student>): Promise<{ student: Student; cookies: string[] }>
```

- [ ] **Step 1: Write failing session tests:**
    - `GET /student/self`: `{ student: null }` with 200 for no cookie, an unknown token and an expired session; `{ student: { name, email, avatarUrl } }` for a valid one
    - the database holds a SHA-256 hash, not the token from the cookie
    - with 14 days left, using the session sets `expiresAt` to 30 days and sends the cookie again; with 20 days left nothing changes
    - logout deletes the session; the old cookie then gives `{ student: null }`
    - **the student token gets 401 on `GET /admin/blogs` as `studentSession`, as `accessToken` cookie and as a Bearer token**
- [ ] **Step 2: Write failing progress tests:**
    - `PUT /student/lessons/:id/completion` twice, and twice in parallel (`Promise.all`) → 204 each time and one row
    - `DELETE` → 204, also when not completed
    - 401 without a session; 404 for a draft lesson and for a lesson in a draft course
    - `GET /student/courses/:slug/progress` → `{ completedLessonIds: [...] }`, without a lesson that was unpublished after completion, and without other students' rows; 404 for a draft course
    - deleting a lesson removes its completions
- [ ] **Step 3: Run** `pnpm test -- tests/students`. Expected: FAIL.
- [ ] **Step 4: Implement.** Token: 32 random bytes, base64url. Cookie: httpOnly, `sameSite: 'lax'`, `secure` in prod, domain `Config.MAIN_DOMAIN`. Insert completions with `ON CONFLICT DO NOTHING`.
- [ ] **Step 5: Generate and run the migration** `AddStudents`; check that it only creates the four tables.
- [ ] **Step 6: Run** `pnpm test`. Expected: PASS.
- [ ] **Step 7: Commit** `feat(students): add student sessions and lesson progress`

### Task 8: Sign in with Google

**Files:**

- Create: `BE/src/modules/students/oauth/{oauth-provider,google.provider,pkce,return-to,oauth.controller,oauth.routes}.ts`, `BE/src/modules/students/student.service.ts`
- Modify: `BE/src/config/index.ts`, `BE/.env.example`, `BE/src/app.ts` (mount `/api/v1/student-auth`), `BE/src/common/middlewares/rateLimiters.ts`, `BE/README.md` (the "exactly one user" section, routes, env)
- Test: `BE/tests/students/{google,return-to}.spec.ts`

**Interfaces:**

- Consumes: `SessionService`, `setStudentCookie`.
- Produces:

```ts
export interface OAuthProfile { providerUserId: string; email: string; emailVerified: boolean; name: string; avatarUrl: string | null }
export interface OAuthProvider {
    name: 'google'
    isConfigured(): boolean
    authorizationUrl(input: { state: string; codeChallenge: string }): string
    fetchProfile(input: { code: string; codeVerifier: string }): Promise<OAuthProfile>
}
safeStudentReturnTo(value: unknown): string
StudentService(dataSource).signIn(provider: string, profile: OAuthProfile): Promise<Student>
```

Config: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (default `''`), `GOOGLE_REDIRECT_URI` (default `http://localhost:5600/api/v1/student-auth/google/callback`), `FRONTEND_URL` (default `http://localhost:5173`). Read them at request time, so tests can set them on `Config`.

Google endpoints: authorize `https://accounts.google.com/o/oauth2/v2/auth`, token `https://oauth2.googleapis.com/token`, profile `https://openidconnect.googleapis.com/v1/userinfo`. Use `fetch` with a 10 second timeout.

- [ ] **Step 1: Write failing `safeStudentReturnTo` tests.** Kept: `/courses/a/b`, `/courses?page=2`, `/courses/%E0%A6%86`. Become `/courses`: `undefined`, `''`, `https://evil.com`, `//evil.com`, `/\evil.com`, `/admin`, `/admin/blogs`, `/%61dmin`, `/courses/../admin`, an array.
- [ ] **Step 2: Write failing sign-in tests**, faking Google with `jest.spyOn(globalThis, 'fetch')`:
    - start: 302 to Google with `scope=openid email profile`, `state`, `code_challenge_method=S256`; the state cookie is httpOnly, `SameSite=Lax`, 10 minutes
    - not configured: 302 to `FRONTEND_URL/login?error=unavailable&returnTo=...`
    - callback, new student: one student, one identity, `studentSession` cookie, state cookie cleared, 302 to `FRONTEND_URL` + `returnTo`; a Bangla `returnTo` comes back to the same page
    - returning student: no new rows; name and avatar are refreshed, email is kept
    - existing student with the same email in other letter case: identity linked, still one student
    - `/login?error=google` with the same `returnTo`, no session and no student for: unverified email, wrong `state`, missing state cookie, `error=access_denied`, a failed token request
- [ ] **Step 3: Run** `pnpm test -- tests/students`. Expected: new tests FAIL.
- [ ] **Step 4: Implement.** Check `returnTo` at the start route and again in the callback. `signIn` runs in one transaction. Compare `state` with `timingSafeEqual`. Log failures without codes, tokens or emails. `studentAuthRateLimiter`: 30 requests per 15 minutes per IP, 1000 in tests.
- [ ] **Step 5: Run** `pnpm test`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(students): add Google sign-in`

### Task 9: Sign-in page, header and Complete button

**Files:**

- Create: `FE/src/lib/student/{student-api,StudentProvider,login-href,progress}.ts(x)`
- Create: `FE/src/components/public/{AccountMenu,GoogleButton}.tsx`, `FE/src/components/public/courses/{CompleteButton,CourseProgress}.tsx`
- Create: `FE/src/app/(public)/login/page.tsx`, `FE/src/app/(public)/privacy/page.tsx`
- Modify: `FE/src/app/(public)/layout.tsx`, `FE/src/app/(reader)/layout.tsx`, `SiteHeader.tsx`, `SiteFooter.tsx` (privacy link), `CourseOutlineNav.tsx` (check marks), course and lesson pages, `FE/src/app/robots.ts` (disallow `/login`), `FE/README.md`
- Test: `student-api.test.ts`, `login-href.test.ts`, `progress.test.ts`, `AccountMenu.test.tsx`, `CompleteButton.test.tsx`

**Interfaces:**

- Consumes: Tasks 6, 7 and 8.
- Produces:

```ts
// student-api.ts: fetch with credentials: 'include'
class SignedOutError extends Error {} // thrown on 401
getStudent(): Promise<Student | null>, logoutStudent(), getProgress(slug): Promise<number[]>
completeLesson(id), uncompleteLesson(id)
googleSignInUrl(returnTo: string): string

useStudent(): { student: Student | null; ready: boolean; signOut: () => Promise<void> }
useCourseProgress(slug): { completed: Set<number>; setCompleted: (id: number, done: boolean) => Promise<void> }
loginHref(returnTo: string): string
progressOf(lessonIds: number[], completed: Set<number>): { done: number; total: number; percent: number }
```

- [ ] **Step 1: Write failing tests:**
    - `progressOf([1,2], new Set([1,2,99]))` → 2, 2, 100; `progressOf([], new Set())` → 0, 0, 0
    - `loginHref('/courses/আ?x=1')` round-trips through `URLSearchParams`
    - `AccountMenu`: signed out shows "Sign in"; signed in shows the name and "Log out"; a failed `getStudent` shows "Sign in" and no error
    - `CompleteButton`: signed out goes to `/login?returnTo=<this lesson>`; signed in switches to "Completed" at once; pressing again unmarks; it is disabled while saving; a failed save switches back and shows "Couldn't save. Please try again."; a 401 goes to login
- [ ] **Step 2: Run** `pnpm test`. Expected: new tests FAIL.
- [ ] **Step 3: Implement.** Do not import anything from `lib/admin` or antd. Student data never enters the cached server functions. The avatar image uses `referrerPolicy="no-referrer"`. Login page messages: `error=google` → "Sign-in didn't work. Please try again."; `error=unavailable` → "Sign-in isn't available right now." The login page is `noindex`.
- [ ] **Step 4: Write `/privacy`:** what is stored (name, email, picture link, Google account id, completed lessons), why, that one session cookie is used, that YouTube videos load from YouTube, and that a student can ask the owner to delete their data. Leave the contact address for the owner to provide; do not invent one.
- [ ] **Step 5: Run** `pnpm test && pnpm build`. Expected: PASS.
- [ ] **Step 6: Check in the browser** with the owner's Google client configured; the owner signs in themselves. Complete while signed out → sign in → back on the same Bangla-slug lesson → Complete → reload keeps it → log out hides it. Stop the backend: an already loaded lesson stays readable.
- [ ] **Step 7: Commit** `feat(courses): add student sign-in and lesson progress`

---

## What the owner provides

| When          | What                                                                                                                                                                   |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Before Task 4 | Commit the current `pms-frontend` changes                                                                                                                              |
| Before Task 9 | A Google Cloud OAuth client (type: Web application) with redirect URI `http://localhost:5600/api/v1/student-auth/google/callback`; put the id and secret in `.env.dev` |
| Before Task 9 | A contact address for the privacy page                                                                                                                                 |
| At launch     | The production redirect URI in the Google client, and the production env values                                                                                        |
