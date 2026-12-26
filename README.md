# Campus Fair API

A NestJS 11 backend for a campus fair. Organizers publish events and sessions. Students view published events. Administrators manage everything. Resource-level authorization decides who may act on each event and session.

Storage is in memory (Maps inside services), as allowed by the brief. Data resets when the server restarts. Authentication uses JWT (Passport). The architecture follows the `Campus_Fair_Architecture.pdf` document: three roles, an ownership policy, guards, service-level rules, plus poster upload, email notification and rate limiting as extras.

---

## Authorization in short

There are three roles:

- `ADMIN` manages everything: any event, any session, any poster.
- `ORGANIZER` manages only events they own and the sessions of those events. They create events and become the owner.
- `STUDENT` can only view published events and their sessions. All write routes return `403`.

Ownership is checked by comparing `req.user.id` (set by the JWT strategy) with `event.organizerId`. It never comes from the request body: `organizerId` is set by the server from `req.user.id` on create, and `organizerId` or `id` sent in a body are rejected with `400` by the global validation pipe.

Two different denials are used:

- `403 Forbidden` when the user is signed in and the event is visible, but their role forbids the action (for example, a student editing an event or session). This is enforced by `RolesGuard` from the `@Roles('ADMIN', 'ORGANIZER')` decorator on the write routes.
- `404 Not Found` when an organizer reaches for someone else's event or session, or when a student views an unpublished event. The API does not confirm that the resource exists. Missing resources also return `404`.

Where the checks live:

| Component | Responsibility | Does not |
| --- | --- | --- |
| `JwtAuthGuard` | Verify the token and attach `req.user = { id, email, name, role }` | Check roles or ownership |
| `RolesGuard` | Coarse role gate from `@Roles()` | Look up events or check ownership |
| `EventPolicy` | Pure functions `canManage(user, event)` and `canView(user, event)` | Touch data, throw HTTP errors, or read the request |
| `EventsService` | Load the resource, call the policy, apply the change, send email | Skip the policy because a guard already ran |
| `EventsController` | Read params and body, call one service method, return the result | Contain ownership or role logic |

Sessions have no owner of their own. They reuse `canManage` on the parent event, and the service checks `session.eventId === event.id` before the policy check. A mismatch returns `404`, so the API never reveals that a session exists under another event.

The service checks the policy too, even though a guard runs first. The guard protects the HTTP route. The service protects the rule itself, so a future caller (a scheduled job or another module) cannot bypass ownership by skipping the controller.

---

## Modules

| Module | Responsibility |
| --- | --- |
| `auth` | Login, `/auth/me`, JWT strategy |
| `users` | Seed users (`user-1`, `user-10`, `user-20`, `user-30`) |
| `events` | Events and sessions, `EventPolicy`, poster upload, seed data |
| `mail` | `MailService` (Nodemailer) for "event updated" emails |
| `health` | Public, non-throttled health check |

## Request pipeline

```
Request
  -> Middleware (RequestIdMiddleware: request id + access log)
  -> Guards (AppThrottlerGuard -> JwtAuthGuard -> RolesGuard)
  -> Pipes (global ValidationPipe with DTOs)
  -> Interceptor on upload (FileInterceptor: parse, 5 MB limit, jpeg/png only)
  -> Controller -> Service (load, EventPolicy check, change, email)
  -> Interceptor (TransformInterceptor: consistent response shape)
Response
Errors go to AllExceptionsFilter and return one error shape.
```

## Prerequisites

- Node.js 20 or newer.

## Installation and run

```bash
cd campus-fair-api
npm install
cp .env.example .env    # then set JWT_SECRET (at least 16 characters)
npm run start:dev       # or: npm run build && npm run start:prod
```

Open:

- API: `http://127.0.0.1:3000/api`
- Swagger docs: `http://127.0.0.1:3000/docs`

## Seed data

Users (password for all four comes from `SEED_PASSWORD`, default `CampusFair@123`):

| User ID | Email | Role |
| --- | --- | --- |
| `user-1` | `admin@campusfair.local` | `ADMIN` |
| `user-10` | `organizer10@campusfair.local` | `ORGANIZER` |
| `user-20` | `organizer20@campusfair.local` | `ORGANIZER` |
| `user-30` | `student30@campusfair.local` | `STUDENT` |

Events and sessions:

| Event ID | Title | Organizer ID | Published |
| --- | --- | --- | --- |
| `evt-101` | Robotics Showcase | `user-10` | yes |
| `evt-102` | Student Art Exhibition | `user-20` | no (draft) |

| Session ID | Event ID | Title |
| --- | --- | --- |
| `ses-101` | `evt-101` | Opening Robot Parade |
| `ses-102` | `evt-102` | Painting Workshop |

`evt-102` is an unpublished draft so the view rules can be demonstrated: admin and owner see it, another organizer and students get `404`.

## Environment variables

Copy `.env.example` to `.env`. `.env` is in `.gitignore` and must never be committed.

| Variable | Default | Description |
| --- | --- | --- |
| `APP_PORT` | `3000` | HTTP port |
| `NODE_ENV` | `development` | Node environment |
| `CORS_ORIGIN` | `*` | Allowed origins, comma-separated, or `*` |
| `JWT_SECRET` | — (required) | Secret used to sign JWTs, at least 16 characters |
| `JWT_EXPIRES_IN` | `1h` | Token lifetime |
| `BCRYPT_ROUNDS` | `10` | bcrypt cost factor for seed passwords |
| `SEED_PASSWORD` | `CampusFair@123` | Password for the four seed users |
| `UPLOAD_DIR` | `./uploads` | Folder for poster files |
| `SMTP_HOST` | — | SMTP host. Empty: emails are logged and skipped |
| `SMTP_PORT` | `587` | SMTP port (`465` uses TLS) |
| `SMTP_USER` / `SMTP_PASS` | — | SMTP credentials |
| `SMTP_FROM` | `Campus Fair <no-reply@campusfair.local>` | Sender address |

## Endpoints

All routes need `Authorization: Bearer <token>` unless marked **public**.
Success shape: `{ success, statusCode, data, timestamp, path }`.
Error shape: `{ success: false, statusCode, error, message, path, requestId, timestamp }`.

### Auth and health

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | public (5/min) | Log in, returns `accessToken` and `user` |
| GET | `/api/auth/me` | signed-in | Current user (`id`, `role`, ...) |
| GET | `/api/health` | public (no rate limit) | Health check |

### Events

| Method | Path | Who | Success | Errors |
| --- | --- | --- | --- | --- |
| GET | `/api/events` | Any signed-in user (visible events only) | 200 | 401, 429 |
| GET | `/api/events/:id` | Any signed-in user (published, or owner/admin) | 200 | 401, 404, 429 |
| POST | `/api/events` | ADMIN, ORGANIZER | 201 | 400, 401, 403, 429 |
| PATCH | `/api/events/:id` | ADMIN, owning ORGANIZER | 200 | 400, 401, 403, 404, 429 |
| DELETE | `/api/events/:id` | ADMIN, owning ORGANIZER | 200 | 401, 403, 404, 429 |
| POST | `/api/events/:id/poster` (extra) | ADMIN, owning ORGANIZER | 201 | 400, 401, 403, 404, 413, 429 |
| GET | `/api/events/:id/poster` (extra) | Any signed-in user who may view the event | 200 | 401, 404, 429 |

### Sessions

| Method | Path | Who | Success | Errors |
| --- | --- | --- | --- | --- |
| GET | `/api/events/:id/sessions` | Any signed-in user who may view the event | 200 | 401, 404, 429 |
| GET | `/api/events/:id/sessions/:sessionId` | Any signed-in user who may view the event | 200 | 401, 404, 429 |
| POST | `/api/events/:id/sessions` | ADMIN, owning ORGANIZER | 201 | 400, 401, 403, 404, 429 |
| PATCH | `/api/events/:id/sessions/:sessionId` | ADMIN, owning ORGANIZER | 200 | 400, 401, 403, 404, 429 |
| DELETE | `/api/events/:id/sessions/:sessionId` | ADMIN, owning ORGANIZER | 200 | 401, 403, 404, 429 |

Event fields: `title` (required), `location` (required), `eventDate` (ISO date-time, required), `category` (required), `description` (optional), `isPublished` (optional, default `false`).
Session fields: `title` (required), `description`, `startTime`, `endTime`, `location` (all optional).

## How EventPolicy works

`src/events/policies/event-policy.ts`:

- `canManage(user, event)`: ADMIN returns `true`; ORGANIZER returns `event.organizerId === user.id`; anything else returns `false`.
- `canView(user, event)`: published events are visible to everyone; unpublished events only to ADMIN or the owner.

Order in `PATCH /api/events/:id`:

1. Throttler (429) -> JWT guard (401) -> RolesGuard (STUDENT gets 403 before any lookup) -> validation pipe (400).
2. Controller calls `eventsService.update(user, id, dto)`.
3. Service finds the event; missing -> `404 Event not found`.
4. Service calls `policy.canManage(user, event)`; false -> same `404 Event not found`.
5. Service copies only allowed DTO fields (never `id` or `organizerId`).
6. After saving, if `user.id !== event.organizerId` (an admin edited someone else's event), the service calls `mail.sendEventUpdated(organizerEmail, event.title)` inside `try/catch`.

Order in `PATCH /api/events/:id/sessions/:sessionId`:

1. Role gate: STUDENT -> 403.
2. Find event by `:id`; missing -> 404.
3. Find session by `:sessionId`; missing -> 404.
4. `session.eventId === event.id`; mismatch -> 404.
5. `policy.canManage(user, event)` on the parent event; false -> 404.
6. Apply DTO fields and return the session.

## Extras

### Poster upload

- `POST /api/events/:id/poster` uses the same policy as event update.
- Multer saves to `UPLOAD_DIR` under a server-generated name (`timestamp-random.ext`). The original name is never used as a path.
- Only `image/jpeg` and `image/png` are accepted (other MIME types -> 400). Size limit is 5 MB (larger -> 413). The real file signature is checked too; a forged file is deleted and rejected with 400.
- The service applies `canManage` after Multer has written the file. If authorization fails, the file is deleted, so no orphan remains.
- Replacing a poster and deleting an event delete the old poster file.
- `GET /api/events/:id/poster` uses `canView`, so posters of unpublished events stay private. The upload folder is not served as static files.

### Email notification

- `MailService` builds a Nodemailer transporter from `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`.
- Trigger: a successful update where the editor is not the event owner (an admin edited an organizer's event). The organizer's email is looked up from the user record.
- The mail send is wrapped in `try/catch` and logged. A mail outage does not undo a saved update or change the HTTP status.
- The email contains only the event title and a short message. User text is HTML-escaped.
- For testing, use a sandbox inbox such as Mailtrap or Ethereal and put its settings in `.env`.
- When `SMTP_HOST` is empty, the send is skipped and logged (no crash, no network call).

### Rate limiting (`@nestjs/throttler`)

| Scope | Limit |
| --- | --- |
| Global default | 100 requests / 60 s |
| Login route | 5 / 60 s |
| Write routes (POST, PATCH, DELETE) | 30 / 60 s |
| Upload route | 10 / 60 s |
| Health check | skipped with `@SkipThrottle()` |

Exceeding a limit returns `429 Too Many Requests` with a `Retry-After` header (set by `AppThrottlerGuard`). Counters are per client IP, in memory, and reset on restart.

## Tests

```bash
cd campus-fair-api
npm test            # EventPolicy unit tests (all role/owner combinations)
npm run test:e2e    # authorization e2e tests, checklist 1 to 13
npm run test:all    # both
```

The e2e suite starts the real app and covers the test checklist:

| No. | Test | Expected |
| --- | --- | --- |
| 1 | ADMIN updates `evt-102` | 200 |
| 2 | Organizer `user-10` updates own `evt-101` | 200 |
| 3 | Organizer `user-10` updates `evt-102` (owner `user-20`) | 404 |
| 4 | STUDENT updates `evt-101` | 403 |
| 5 | Organizer updates a session under own `evt-101` | 200 |
| 6 | Organizer `user-10` updates a session under `evt-102` | 404 |
| 7 | STUDENT updates a session | 403 |
| 8 | Event ID does not exist (allowed role) | 404 |
| 9 | Session belongs to a different event than the URL | 404 |
| 10 (extra) | Organizer uploads a poster to own event / another event | 201 / 404 |
| 11 (extra) | Upload a 10 MB file / a .exe / a forged image | 413 / 400 / 400 |
| 12 (extra) | Six login attempts in one minute | 429 on the 6th |
| 13 (extra) | ADMIN updates an organizer's event | 200 + one email sent |

### Manual demo (for screenshots)

1. Start the server (`npm run start:dev`). Open `/docs`.
2. `POST /api/auth/login` with `organizer10@campusfair.local` / `CampusFair@123`, copy the token, click **Authorize**.
3. `PATCH /api/events/evt-101` with `{ "title": "New title" }` -> 200.
4. `PATCH /api/events/evt-102` with the same body -> 404 (another organizer's event).
5. Log in as `student30@campusfair.local` (use a second client or Postman tab to keep the login limit in mind), then `PATCH /api/events/evt-101` -> 403.
6. `PATCH /api/events/evt-102/sessions/ses-102` with the `user-10` token -> 404.
7. `POST /api/events/evt-101/poster` with a PNG in field `file` -> 201; try a 10 MB file -> 413; try a `.exe` -> 400.
8. Send 6 login requests in one minute -> 429 on the 6th.

Note: the login route allows 5 requests per minute per IP. If you get 429 while logging in for the demo, wait a minute or restart the server.

## Project structure

```
src/
  main.ts                      bootstrap, /api prefix, helmet, CORS, Swagger
  app.module.ts                config, throttler, global guards/pipe/filter/interceptor, middleware
  config/                      env validation
  common/                      decorators, guards (JWT, roles, throttler), filter, interceptor, middleware
  auth/                        login, /auth/me, JWT strategy
  users/                       seed users (user-1, user-10, user-20, user-30)
  events/                      events + sessions controller/service, EventPolicy, DTOs, poster upload
  mail/                        MailModule + MailService (Nodemailer)
  health/                      public health check
test/
  authorization.e2e-spec.ts    checklist 1 to 13
```
