# Pikamus

**Indigenous language documentation and digital dictionary platform** — Phase 1 MVP.

Pikamus lets communities document their languages through a structured, community-built dictionary. The first deployment targets the **Bidayuh** language cluster of Sarawak, Malaysia, with three dialects: **Bidayuh Jagoi**, **Bidayuh Singai** and **Bidayuh Broih**.

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, Tailwind CSS 3, React Router 6, Lucide icons |
| Backend | Python 3.11+, Django 5, Django REST Framework |
| Database | PostgreSQL 14+ (with the `pg_trgm` extension) |
| Media storage | Local disk in development, **Cloudinary** in production |
| PDF | ReportLab, with bundled DejaVu fonts for IPA symbols |

---

## 1. What the MVP does

**Public (no account needed)**
- Homepage with word search, dialect selector and type-ahead suggestions (searches all dialects when none is selected).
- Search also finds words by their **English or Malay meaning** (whole words only), listed after headword matches and marked "Found in the meaning".
- Case-insensitive headword search; when nothing matches, **similar words** are suggested using PostgreSQL trigram similarity (`pg_trgm`).
- Language → dialect → dictionary browsing. Dialects come from the database, never from frontend code.
- Dictionary page per dialect: A–Z navigation (empty letters are dimmed), word list with filter, detail panel with collapsible sections, audio playback, images, contributor credit and previous/next navigation.
- Shareable direct links: `/dictionary/jagoi/<word-slug>`.
- **Compare dialects** (`/compare`): type a meaning and see how each dialect says it. Every word page also lists the words with the same first meaning in the other dialects.
- **Practise** (`/practise`): ten questions made from published words, by reading or by listening, with meanings in English or Malay.
- **Saved words** (`/saved`): kept on the visitor's device, no account needed.
- **Today's word** on the homepage: the same word for everyone all day, preferring words with a recording.
- **Ask for a word**: when a search finds nothing, a visitor can ask for the word. Contributors see the requests in their workspace, and administrators under **Admin → Requested words**. No personal data is stored.

**Accounts**
- Register (first name, last name, email, password), log in, log out, profile editing, password change.
- Passwords are hashed with Django's PBKDF2-SHA256; API calls use token authentication.

**Contributors**
- *Be a Contributor* application (requires an account) with optional assisting persons (child, grandchild, great-grandchild, general helper).
- Administrators approve or reject. Approval grants contributor access **for that dialect**.
- Personal workspace: add words, save incomplete drafts, edit and delete drafts, upload multiple images, record audio in the browser or upload audio files.
- Drafts are stored on the server; in-progress typing is also autosaved in the browser, so a refresh or closed tab does not lose work.
- Submit selected complete drafts with a confirmation step. Submitted entries are locked, timestamped, grouped into a *Submission* and visible to administrators — **not** to the public.

**Administrators**
- A separate full-width admin with a grouped menu that shows how much is waiting. On phones, the main pages are in a bar at the bottom.
- Overview: what is waiting, where the words are on their way to publication, and what each dialect still lacks (recordings, IPA, part of speech, pictures, reviewers).
- Find any word, person or page with Ctrl K. In the word editor, Ctrl S saves, unsaved changes are protected, and *Next word* follows the list you came from.
- Select several words to publish or archive them together.
- **Administrators:** under **Admin → Users**, an owner (an account made with `createsuperuser`) can make someone an administrator or remove them. Administrators can use the whole admin but cannot choose other administrators, and owners cannot be changed from the website.
- Edit any submitted or published entry, add **IPA** (with an IPA symbol palette) and **part of speech**, manage media.
- Publish, archive (with reason, e.g. *rejected*) and restore. Archived and rejected entries are never deleted; every archive action keeps a snapshot.
- Create, edit and deactivate language clusters and dialects.
- Export a dictionary as **PDF or Word (.docx)** for any dialect (classic two-column print layout with guide words, letter sections, IPA, part of speech, both definitions, examples, translations and optional images) plus **CSV/JSON** data exports. The Word file has a cover page and a back page, so the editorial board can add front pages and acknowledgements.

**Reviewers, editors and the Editor-in-Chief**

Administrators appoint people by email under **Admin → Reviewers and editors**, one dialect at a time (a person can hold several roles). Once a dialect has them, its words go through:

1. **Reviewers** (menu → *Review words*) read each submitted word and approve or reject it. Two approvals send it on. Three rejections archive it. They never see each other's votes, and cannot review their own words.
2. **Editors** (menu → *Editorial desk → For review*) read the word, may change it, and approve or reject. Only the first editor to touch a word may change it; after that only the Editor-in-Chief can. Every change and every vote is visible to all editors. Two approvals send it on, three rejections archive it.
3. **Editor-in-Chief** gives final approval (*Final approval*), which publishes the word, or rejects it. The Editor-in-Chief can also restore archived words for another review.
4. Editors also decide on *Be a Contributor* applications (two approvals, then the Editor-in-Chief), under *Applications*.
5. Anything nobody decides on within a month (`EDITORIAL_WINDOW_DAYS`) is archived or rejected automatically by `python manage.py process_editorial_deadlines` (see section 5). This only happens in dialects that have reviewers or editors, so a dialect run by administrators alone never expires.

Administrators can still publish or archive any word directly from **Admin → Words**, so a new dialect works from day one with no reviewers at all.

**Private libraries.** Untick *Show its words to the public* on a dialect (Admin → Languages) for a person documenting a dialect with no organisation behind them. Its words are hidden from the website, search and exports until you decide otherwise; the contributors and administrators still see them.

**Entry status lifecycle**

```
draft ──(contributor submits, up to 20 at a time)──▶ submitted ──(2 reviewers)──▶ reviewed ──(2 editors)──▶ approved ──(Editor-in-Chief)──▶ published
                                                         │                           │                          │                              │
                                                         └──(3 rejections, or a month with too few approvals)───┴──(Editor-in-Chief rejects)──┴──▶ archived ──(restore)──▶ submitted
```
Administrators can move a word to `published` or `archived` from any stage. Only `published` entries appear in the public dictionary, search, suggestions and exports.

**Emails.** People are emailed when it matters: contributors when a word is published or not accepted (reviewers' comments are not included) and when their application is decided; editors when a word reaches them or a new application arrives; the Editor-in-Chief when a word needs final approval; reviewers when new words are submitted. With no `EMAIL_HOST` set, emails are printed to the server log instead of sent.

**Reading comfort.** The menu has a text size control (normal, large, larger) for older readers; the choice is remembered on that device.

---

## 2. Project structure

```
lexi-poly/
├── backend/                     Django project
│   ├── config/                  settings, root URLs, admin URL aggregator
│   ├── apps/
│   │   ├── accounts/            User (email login), UserProfile (role), auth API, permissions
│   │   ├── languages/           LanguageCluster, Dialect (+ seed migration for Bidayuh)
│   │   ├── contributors/        ContributorApplication, ContributorHelper
│   │   ├── dictionary/          LexicalEntry, LexicalImage, LexicalAudio, Submission, ArchiveEntry,
│   │   │                        public / workspace / admin APIs, upload validation, workflow services
│   │   ├── editorial/           Reviewer / editor / Editor-in-Chief roles, votes, edit history, deadlines
│   │   └── exports/             PDF templates (pluggable), Word export and data export
│   ├── assets/fonts/            DejaVu fonts used for IPA in PDFs
│   └── requirements.txt
├── frontend/                    React + Vite app
│   └── src/
│       ├── api/                 fetch client (token auth, errors, uploads, downloads)
│       ├── context/             auth + toast providers
│       ├── components/          layout, sidebar, search, audio, media manager, UI kit
│       └── pages/               public pages, workspace, admin/*
└── docker-compose.yml           optional local PostgreSQL
```

---

## 3. Local installation

### Prerequisites
- Python 3.11 or newer
- Node.js 18 or newer
- PostgreSQL 14 or newer (or Docker)

### 3.1 Database

Using Docker:
```bash
docker compose up -d db
```

Or with an existing PostgreSQL server:
```sql
CREATE USER lexipoly WITH PASSWORD 'lexipoly';
CREATE DATABASE lexipoly OWNER lexipoly;
```

The first migration runs `CREATE EXTENSION pg_trgm`. If your database user is not allowed to create extensions, run this once as a superuser:
```sql
\c lexipoly
CREATE EXTENSION IF NOT EXISTS pg_trgm;
```

### 3.2 Backend
```bash
cd backend
python -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                 # then edit values
python manage.py migrate             # creates tables and seeds the 3 Bidayuh dialects
python manage.py createsuperuser     # your administrator account (email + password)
python manage.py runserver           # http://localhost:8000
```

### 3.3 Frontend
```bash
cd frontend
npm install
cp .env.example .env
npm run dev                          # http://localhost:5173
```
In development Vite proxies `/api` and `/media` to Django, so no CORS configuration is needed.

### 3.4 Try the full workflow
1. Log in at `http://localhost:5173/login` with the superuser — the *Admin Dashboard* appears in the menu.
2. In a private window, register a normal account and submit a contributor application.
3. As admin, approve it under **Admin → Applications**.
4. As the contributor, open **My Workspace → Add word**, fill the form, add an image and a recording, tick the declaration and click **Add**. Then **Submit**.
5. As admin, open **Submissions**, open the entry, add IPA and part of speech, then **Save & publish**.
6. Search for the word on the homepage, and export the dialect under **Admin → Export**.

> The database starts with no dictionary words. Pikamus does not ship invented Bidayuh vocabulary; all entries should come from community contributors.

### 3.5 Tests
```bash
cd backend
python manage.py test
```
The tests need PostgreSQL (they use `pg_trgm`). They cover registration, application approval, draft → submit → publish, locking after submission, public visibility rules, trigram suggestions, archiving, same headword in two dialects, fake-image rejection and PDF export.

---

## 4. Environment variables

### Backend (`backend/.env`)
| Variable | Description | Example |
|---|---|---|
| `DJANGO_SECRET_KEY` | Long random secret. **Required** when `DJANGO_DEBUG=False`. | `python -c "import secrets;print(secrets.token_urlsafe(50))"` |
| `DJANGO_DEBUG` | `True` for development only. | `False` |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated hostnames serving the API. | `api.lexipoly.org` |
| `DATABASE_URL` | PostgreSQL connection URL. | `postgres://user:pass@host:5432/lexipoly` |
| `CORS_ALLOWED_ORIGINS` | Origins of the React app. | `https://lexipoly.org` |
| `CSRF_TRUSTED_ORIGINS` | Same origins (used by Django admin). | `https://lexipoly.org` |
| `CLOUDINARY_URL` | Empty = local disk. Set to use Cloudinary for images and audio. | `cloudinary://key:secret@cloud` |
| `MAX_IMAGE_UPLOAD_MB` | Max image size. | `5` |
| `MAX_AUDIO_UPLOAD_MB` | Max audio size. | `10` |
| `MAX_IMAGES_PER_ENTRY` / `MAX_AUDIO_PER_ENTRY` | Per-entry limits. | `6` / `3` |
| `EDITORIAL_APPROVALS_REQUIRED` | Approvals that move a word or application on. | `2` |
| `EDITORIAL_REJECTIONS_TO_ARCHIVE` | Rejections that archive a word or reject an application. | `3` |
| `EDITORIAL_WINDOW_DAYS` | Days reviewers/editors have before a word is archived automatically. | `30` |
| `MAX_ENTRIES_PER_SUBMISSION` | Words a contributor can submit in one batch. | `20` |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS` | SMTP server for emails. Leave `EMAIL_HOST` empty to print emails to the log. | `smtp.example.com` |
| `DEFAULT_FROM_EMAIL` | Sender shown on emails. | `Pikamus <no-reply@pikamus.org>` |
| `SITE_URL` | The website's address, used for links in emails. | `https://pikamus.org` |
| `NUM_PROXIES` | Reverse proxies in front of Django (1 on Railway/Render). Needed so rate limits cannot be dodged with a fake `X-Forwarded-For`. | `1` |
| `SECURE_SSL_REDIRECT` | Redirect HTTP→HTTPS (only if not done by your proxy). | `False` |

### Frontend
There are no frontend environment variables. The website always calls the API at the relative path `/api`, so it works on whatever domain serves it. (In development Vite proxies `/api` to Django.)

---

## 5. Deployment (one service, one domain)

Django serves the API (`/api/`), the Django admin (`/django-admin/`) and the built React app. Nothing is cross-origin, so no CORS setup is needed. The root `Dockerfile` builds the React app, copies it into the Django image and starts gunicorn after running migrations. `railway.toml` points Railway at it and sets the health check (`/api/health/`).

### Railway
1. Create one service from this repository (root directory `/`, so Railway finds the `Dockerfile`). Do not set a custom build or start command.
2. Add or keep a PostgreSQL service and add this variable to the web service, using the reference syntax: `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`.
3. Set the variables: `DJANGO_SECRET_KEY` (long random string), `DJANGO_DEBUG=False`, `NUM_PROXIES=1`, and `CLOUDINARY_URL` for uploads. Optional: the `EMAIL_*` variables and `DEFAULT_FROM_EMAIL`. `RAILWAY_PUBLIC_DOMAIN` is set by Railway itself and is used for allowed hosts, CSRF origins and email links.
4. Under Settings, Networking, generate a public domain.
5. Create an admin once: `railway run python manage.py createsuperuser` (or run it in the service shell).
6. Run `python manage.py process_editorial_deadlines` once a day from a scheduler.

To check a deployment from your own machine: `python scripts/smoke_test.py https://your-app.up.railway.app` registers a test account through the real endpoint, logs in, calls `/auth/me/`, logs out and checks that the website's pages load.

### Other hosts
Build the image from the `Dockerfile` and pass the same variables. Set `DJANGO_ALLOWED_HOSTS` to your domain and `CSRF_TRUSTED_ORIGINS` to `https://your-domain`.

### Local development
Run Django on port 8000 and `npm run dev` in `frontend/`. Vite proxies `/api` and `/media` to Django.

---

## 6. API overview

All endpoints are under `/api/`. Authenticated requests send `Authorization: Token <token>`.

| Area | Endpoints |
|---|---|
| Auth | `POST auth/register/`, `POST auth/login/`, `POST auth/logout/`, `GET/PATCH auth/me/`, `POST auth/change-password/` |
| Languages | `GET languages/clusters/`, `GET languages/dialects/`, `GET languages/dialects/<slug>/` |
| Dictionary (public, published only) | `GET dictionary/entries/?dialect=&letter=&q=`, `GET dictionary/entries/<dialect>/<slug>/`, `GET dictionary/letters/?dialect=`, `GET dictionary/suggest/?q=&dialect=`, `GET dictionary/search/?q=&dialect=`, `GET dictionary/compare/?q=`, `GET dictionary/today/`, `GET dictionary/cards/?dialect=` or `?ids=`, `POST dictionary/requests/` |
| Contributors | `GET/POST contributors/applications/`, `GET contributors/my-dialects/` |
| Workspace (approved contributors) | `GET/POST workspace/entries/`, `GET/PATCH/DELETE workspace/entries/<id>/`, `POST workspace/entries/<id>/images/`, `POST workspace/entries/<id>/audio/`, `PATCH/DELETE workspace/images/<id>/`, `PATCH/DELETE workspace/audio/<id>/`, `POST workspace/submit/`, `GET workspace/submissions/`, `GET workspace/summary/`, `GET workspace/wanted/` |
| Reviewers (`editorial/review/`) | `GET queue/`, `GET entries/<id>/`, `POST entries/<id>/decision/` |
| Editors and Editor-in-Chief (`editorial/editor/`) | `GET summary/`, `GET for-review/`, `GET for-final/`, `GET/PATCH entries/<id>/`, `POST entries/<id>/{decision,final,restore}/`, `GET archive/`, `GET applications/`, `POST applications/<id>/{decision,final}/` |
| Admin (staff only) | `stats/`, `overview/`, `requests/`, `requests/<id>/`, `entries/<id>/neighbours/`, `users/`, `applications/`, `applications/<id>/decision/`, `submissions/`, `entries/`, `entries/<id>/`, `entries/<id>/{publish,archive,restore}/`, `entries/bulk/`, `clusters/`, `dialects/`, `archive/`, `roles/`, `roles/<id>/`, `exports/templates/`, `exports/pdf/`, `exports/docx/`, `exports/data/` |

Errors are always JSON: `{"detail": "...", "errors": {"field": ["..."]}}`.

---

## 7. Security notes
- Every protected endpoint checks permissions on the server (`IsPlatformAdmin`, `IsApprovedContributor`); the React route guards are only for convenience.
- Contributors can only see and change their own entries, only while they are drafts, and only in dialects they were approved for.
- Uploads are checked for size, extension and real file content (Pillow decode for images, magic bytes for audio). Images are re-encoded, which strips metadata and any embedded payload, and are given random filenames.
- Login, registration and password change are rate-limited.
- In production, cookies are secure, HSTS is enabled and `DEBUG` must be off.
- Public contributor credit shows only name, village/district and helpers; age, phone and email are only visible to administrators.

---

## 8. Extending in Phase 2

The Phase 1 code was structured so these can be added without reshaping it:

- **Reviewer, editor, editor-in-chief roles** — built (`apps/editorial`). Roles are `EditorialRole` rows (user + role + dialect), checked in `apps/editorial/access.py`. The pipeline rules live in `apps/editorial/services.py`.
- **Notifications** — built (`apps/accounts/notifications.py`). Contributors are not emailed when a word merely moves from reviewers to editors; add that in `apps/editorial/services.py` if you want it.
- **Additional languages** — add clusters and dialects in **Admin → Languages**. No frontend changes needed; each dialect can define its own alphabet for the A–Z bar.
- **More PDF templates** — create a module in `apps/exports/pdf_templates/`, subclass `DictionaryTemplate`, decorate it with `@register` and import it in that package's `__init__.py`. It appears in the export screen automatically.
- **Archive research / corpus analysis** — `ArchiveEntry.snapshot` keeps the text as it was at archive time, and the CSV/JSON export gives a starting point for corpus tools.
