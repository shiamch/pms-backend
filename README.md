# pms-backend

Backend for a personal management system (blog first, more features later).
It is a modular monolith built with Express 5, TypeScript, TypeORM and PostgreSQL.

## Authorization model

There is exactly **one admin: the owner**. Readers can sign in as **students**.

- Owner logged in = admin. Everyone else can only use the public and student routes.
- No roles, no permissions, no `/register` route.
- The owner account is created by `pnpm seed:admin` from the `ADMIN_*` env variables.
- Login is rate limited (5 failed attempts per 15 minutes per IP).

Students are kept in their own table, separate from the owner's `users`:

- Reading never needs an account. Signing in only saves which lessons are complete.
- They sign in with Google, or with an email and a password. The same email is the same student either way.
- Google: the first sign-in creates the student. An email that Google has not verified is refused.
- Password: a student is created only after the 6-digit code from the mail is entered in the same
  browser. A code lasts 15 minutes and 5 tries. At most 3 mails per request, 3 requests per email and visitor a day, and 10 mails per email a day.
- No answer tells whether an email has an account. A new password ends all sessions of the student.
- Their session is a random token in the `studentSession` cookie (30 days), stored hashed.
  Admin routes only accept the owner's JWTs, so a student session never opens one.
- Google sign-in, and signup with its codes, are each limited to 30 requests per 15 minutes per IP.
  Failed password sign-ins: 10 per email and IP, 50 per IP.

## Routes

| Method | Path                                                               | Auth                            |
| ------ | ------------------------------------------------------------------ | ------------------------------- |
| POST   | `/api/v1/auth/login`                                               | public                          |
| GET    | `/api/v1/auth/self`                                                | owner                           |
| POST   | `/api/v1/auth/refresh`                                             | refresh cookie                  |
| POST   | `/api/v1/auth/logout`                                              | owner                           |
| GET    | `/api/v1/student-auth/google?returnTo`                             | public, redirects to Google     |
| GET    | `/api/v1/student-auth/google/callback`                             | public, redirects to the site   |
| POST   | `/api/v1/student-auth/signup`                                      | public, mails a code            |
| POST   | `/api/v1/student-auth/signup/verify`                               | code cookie, signs in           |
| POST   | `/api/v1/student-auth/code/resend`                                 | code cookie                     |
| POST   | `/api/v1/student-auth/signin`                                      | public                          |
| POST   | `/api/v1/student-auth/password/forgot`                             | public, mails a code            |
| POST   | `/api/v1/student-auth/password/reset`                              | code cookie, signs in           |
| GET    | `/api/v1/student/self`                                             | public, `null` when signed out  |
| POST   | `/api/v1/student/logout`                                           | public                          |
| GET    | `/api/v1/student/courses/:slug/progress`                           | student                         |
| PUT    | `/api/v1/student/lessons/:id/completion`                           | student                         |
| DELETE | `/api/v1/student/lessons/:id/completion`                           | student                         |
| GET    | `/api/v1/blogs?currentPage&perPage&q`                              | public, published only          |
| GET    | `/api/v1/blogs/:slug`                                              | public, published only          |
| GET    | `/api/v1/admin/blogs?currentPage&perPage&q&status`                 | owner                           |
| GET    | `/api/v1/admin/blogs/:id`                                          | owner                           |
| POST   | `/api/v1/admin/blogs`                                              | owner                           |
| PATCH  | `/api/v1/admin/blogs/:id`                                          | owner                           |
| DELETE | `/api/v1/admin/blogs/:id`                                          | owner                           |
| GET    | `/api/v1/courses?currentPage&perPage&q`                            | public, published only          |
| GET    | `/api/v1/courses/:slug`                                            | public, outline without content |
| GET    | `/api/v1/courses/:slug/lessons/:lessonSlug`                        | public, published only          |
| GET    | `/api/v1/admin/courses?currentPage&perPage&q&status`               | owner                           |
| GET    | `/api/v1/admin/courses/:id`                                        | owner, full outline             |
| POST   | `/api/v1/admin/courses`                                            | owner                           |
| PATCH  | `/api/v1/admin/courses/:id`                                        | owner, 409 if changed elsewhere |
| DELETE | `/api/v1/admin/courses/:id`                                        | owner, to the trash             |
| PUT    | `/api/v1/admin/courses/:id/outline`                                | owner, 409 if outline changed   |
| POST   | `/api/v1/admin/courses/:id/sections`                               | owner                           |
| PATCH  | `/api/v1/admin/course-sections/:id`                                | owner                           |
| DELETE | `/api/v1/admin/course-sections/:id`                                | owner, to the trash             |
| POST   | `/api/v1/admin/course-sections/:id/lessons`                        | owner                           |
| GET    | `/api/v1/admin/lessons/:id`                                        | owner                           |
| PATCH  | `/api/v1/admin/lessons/:id`                                        | owner, 409 if changed elsewhere |
| DELETE | `/api/v1/admin/lessons/:id`                                        | owner, to the trash             |
| POST   | `/api/v1/admin/courses/:id/lessons/bulk`                           | owner, all lessons or none      |
| GET    | `/api/v1/admin/trash?currentPage&perPage`                          | owner                           |
| POST   | `/api/v1/admin/trash/:type/:id/restore`                            | owner, 409 if parent is trashed |
| DELETE | `/api/v1/admin/trash/:type/:id`                                    | owner, deletes forever          |
| GET    | `/api/v1/admin/expense-categories?isActive`                        | owner                           |
| POST   | `/api/v1/admin/expense-categories`                                 | owner                           |
| PATCH  | `/api/v1/admin/expense-categories/:id`                             | owner                           |
| DELETE | `/api/v1/admin/expense-categories/:id`                             | owner, 409 if in use            |
| GET    | `/api/v1/admin/products?currentPage&perPage&q&categoryId&isActive` | owner                           |
| GET    | `/api/v1/admin/products/:id`                                       | owner                           |
| POST   | `/api/v1/admin/products`                                           | owner                           |
| PATCH  | `/api/v1/admin/products/:id`                                       | owner                           |
| DELETE | `/api/v1/admin/products/:id`                                       | owner, 409 if in use            |
| GET    | `/api/v1/admin/expenses?currentPage&perPage&month`                 | owner                           |
| GET    | `/api/v1/admin/expenses/:id`                                       | owner                           |
| POST   | `/api/v1/admin/expenses`                                           | owner                           |
| PATCH  | `/api/v1/admin/expenses/:id`                                       | owner                           |
| DELETE | `/api/v1/admin/expenses/:id`                                       | owner                           |
| GET    | `/api/v1/admin/recurring-expenses?isActive`                        | owner                           |
| GET    | `/api/v1/admin/recurring-expenses/:id`                             | owner                           |
| POST   | `/api/v1/admin/recurring-expenses`                                 | owner                           |
| PATCH  | `/api/v1/admin/recurring-expenses/:id`                             | owner                           |
| DELETE | `/api/v1/admin/recurring-expenses/:id`                             | owner                           |
| POST   | `/api/v1/admin/recurring-expenses/:id/pay`                         | owner, 409 if month answered    |
| POST   | `/api/v1/admin/recurring-expenses/:id/skip`                        | owner, 409 if month answered    |
| DELETE | `/api/v1/admin/recurring-expenses/:id/occurrences/:month`          | owner, undo a skip              |
| GET    | `/api/v1/admin/budgets?month`                                      | owner                           |
| PUT    | `/api/v1/admin/budgets/:month`                                     | owner, replaces the month       |
| POST   | `/api/v1/admin/budgets/:month/copy-previous`                       | owner                           |
| GET    | `/api/v1/admin/expense-reports/dashboard?month`                    | owner                           |
| GET    | `/api/v1/admin/expense-reports/weekly?month`                       | owner, weeks start Saturday     |

Everything under `/api/v1/admin` is protected once, at group level, in `src/app.ts`.
Lists return `{ data, total, currentPage, perPage }`.
Expense amounts are integers in poisha (৳125.50 = `12550`). "Today" and "this month" use `APP_TIMEZONE` (default `Asia/Dhaka`).

Tokens: an HS256 access token and a refresh token, both sent as httpOnly cookies.
The access token is also accepted as `Authorization: Bearer <token>`.
Refresh tokens are stored in the database and rotated on every refresh.

A course or lesson `PATCH` may send `expectedUpdatedAt`, the `updatedAt` of the copy that was
edited. If the stored one differs, the answer is 409 and nothing changes. Without the field there
is no check. A lesson needs text or a video to be published.

Deleting a course, section or lesson sets its `deletedAt`, and that of everything in it to the same
value. Trashed rows keep their slug and their student progress. Restoring brings back the rows with
that same `deletedAt`, so a lesson that was trashed earlier on its own stays in the trash. Nothing
leaves the trash by itself; only `DELETE /admin/trash/:type/:id` removes rows. It also removes what
was trashed from that item earlier; the list counts those as `separateItems`. Reverting the
`AddCourseTrash` migration would bring everything in the trash back as live content.

## Project structure

```
src/
  app.ts, server.ts
  config/            env, logger, TypeORM data source
  common/            shared types and middlewares
  modules/
    auth/            login, refresh, logout, tokens
    users/           owner account
    blogs/           blog posts (draft | published)
    courses/         text courses: sections, lessons and their order
    students/        student sessions and lesson progress
      oauth/         sign in with Google
      password/      signup, sign-in and reset with email and password
    expenses/        personal expenses
      catalog/       expense categories and products
      expenses/      expenses and their items (money in poisha)
      recurring/     monthly costs (rent, bills): paid or skipped per month
      budgets/       monthly budget per category
      reports/       dashboard and weekly report (read only, no tables)
      shared/        units and other helpers shared by the expense sub-modules
  routes/
    public.ts        mounts public module routers
    admin.ts         mounts admin module routers
  migration/
scripts/seed-admin.ts
tests/
```

To add a feature, create `src/modules/<feature>/` (entity, service, controller,
validators, routes), register the entity in `src/config/data-source.ts`, mount its
routers in `src/routes/public.ts` and/or `src/routes/admin.ts`, then generate a migration.

## Getting started

```bash
pnpm install
cp .env.example .env.dev    # fill in the values
cp .env.example .env.test   # use a separate test database
pnpm migration:run
pnpm seed:admin
pnpm dev
```

Env files are picked by `NODE_ENV` (`.env.dev`, `.env.test`, `.env.prod`).

With `NODE_ENV=prod` the server, the migrations and `seed:admin` stop at startup if
`FRONTEND_URL` is missing, or if `GOOGLE_CLIENT_ID` is set without `GOOGLE_REDIRECT_URI`.
In dev and test both fall back to localhost.

### Google sign-in (optional)

Without these values everything else works, and signing in shows "unavailable".

1. In Google Cloud, create an OAuth client of type "Web application".
2. Add the value of `GOOGLE_REDIRECT_URI` to its authorized redirect URIs, exactly as written.
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
4. Set `FRONTEND_URL` to the address of the site (always required in production). The API host
   must be inside `MAIN_DOMAIN`, or the browser drops the sign-in cookie.

### Mail (needed for email signup and forgotten passwords)

Any SMTP service works. Prove your domain there first (SPF and DKIM), or the mails end up in spam.
Then set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and `MAIL_FROM`. With only some of
them the server stops at startup.

Without them, `NODE_ENV=dev` prints every mail in the terminal of the server. In production, signup
and password reset answer 503, while Google and existing passwords keep working.

Reverting the `AddStudentPasswords` migration deletes every student password.

## Scripts

| Script                                         | What it does                                                 |
| ---------------------------------------------- | ------------------------------------------------------------ |
| `pnpm dev`                                     | Run with nodemon                                             |
| `pnpm build` / `pnpm start`                    | Compile to `dist/` and run it                                |
| `pnpm test`                                    | Jest + supertest integration tests (needs the test database) |
| `pnpm lint:check` / `pnpm format:check`        | ESLint / Prettier                                            |
| `pnpm migration:generate src/migration/<Name>` | Generate a migration from entity changes                     |
| `pnpm migration:run` / `pnpm migration:revert` | Apply / undo migrations                                      |
| `pnpm seed:admin`                              | Create the owner account (once)                              |
