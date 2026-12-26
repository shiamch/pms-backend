# pms-backend

Backend for a personal management system (blog first, more features later).
It is a modular monolith built with Express 5, TypeScript, TypeORM and PostgreSQL.

## Authorization model

There is exactly **one user: the owner**, who is the admin.

- Logged in = admin. Not logged in = public visitor.
- No roles, no permissions, no `/register` route.
- The owner account is created by `pnpm seed:admin` from the `ADMIN_*` env variables.
- Login is rate limited (5 failed attempts per 15 minutes per IP).

## Routes

| Method | Path                                                               | Auth                            |
| ------ | ------------------------------------------------------------------ | ------------------------------- |
| POST   | `/api/v1/auth/login`                                               | public                          |
| GET    | `/api/v1/auth/self`                                                | owner                           |
| POST   | `/api/v1/auth/refresh`                                             | refresh cookie                  |
| POST   | `/api/v1/auth/logout`                                              | owner                           |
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
| PATCH  | `/api/v1/admin/courses/:id`                                        | owner                           |
| DELETE | `/api/v1/admin/courses/:id`                                        | owner, with its lessons         |
| PUT    | `/api/v1/admin/courses/:id/outline`                                | owner, 409 if outline changed   |
| POST   | `/api/v1/admin/courses/:id/sections`                               | owner                           |
| PATCH  | `/api/v1/admin/course-sections/:id`                                | owner                           |
| DELETE | `/api/v1/admin/course-sections/:id`                                | owner, with its lessons         |
| POST   | `/api/v1/admin/course-sections/:id/lessons`                        | owner                           |
| GET    | `/api/v1/admin/lessons/:id`                                        | owner                           |
| PATCH  | `/api/v1/admin/lessons/:id`                                        | owner                           |
| DELETE | `/api/v1/admin/lessons/:id`                                        | owner                           |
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
