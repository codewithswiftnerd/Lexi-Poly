# Lexi-Poly

**Indigenous language documentation and digital dictionary platform** — Phase 1 MVP.

Lexi-Poly lets communities document their languages through a structured, community-built dictionary. The first deployment targets the **Bidayuh** language cluster of Sarawak, Malaysia, with three dialects: **Bidayuh Jagoi**, **Bidayuh Singai** and **Bidayuh Broih**.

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
- Case-insensitive headword search; when nothing matches, **similar words** are suggested using PostgreSQL trigram similarity (`pg_trgm`).
- Language → dialect → dictionary browsing. Dialects come from the database, never from frontend code.
- Dictionary page per dialect: A–Z navigation (empty letters are dimmed), word list with filter, detail panel with collapsible sections, audio playback, images, contributor credit and previous/next navigation.
- Shareable direct links: `/dictionary/jagoi/<word-slug>`.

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
- Overview of pending work, users, contributor applications, submissions, entries, languages/dialects, archive and exports.
- Edit any submitted or published entry, add **IPA** (with an IPA symbol palette) and **part of speech**, manage media.
- Publish, archive (with reason, e.g. *rejected*) and restore. Archived and rejected entries are never deleted; every archive action keeps a snapshot.
- Create, edit and deactivate language clusters and dialects.
- Export a **dictionary PDF** for any dialect (classic two-column print layout with guide words, letter sections, IPA, part of speech, both definitions, examples, translations and optional images) plus **CSV/JSON** data exports.

**Entry status lifecycle**

```
draft ──(contributor submits)──▶ submitted ──(admin publishes)──▶ published
                                    │                                 │
                                    └────────(admin archives)─────────┴──▶ archived ──(restore)──▶ submitted / published
```
Only `published` entries appear in the public dictionary, search, suggestions and PDF exports.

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
│   │   └── exports/             PDF templates (pluggable) and data export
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

> The database starts with no dictionary words. Lexi-Poly does not ship invented Bidayuh vocabulary; all entries should come from community contributors.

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
| `SECURE_SSL_REDIRECT` | Redirect HTTP→HTTPS (only if not done by your proxy). | `False` |

### Frontend (`frontend/.env`)
| Variable | Description |
|---|---|
| `VITE_API_URL` | API base URL. `/api` in development; full URL in production, e.g. `https://api.lexipoly.org/api`. |

---

## 5. Deployment

The frontend and backend deploy separately.

### Backend (Render, Railway, Fly.io, a VPS, …)
1. Provision PostgreSQL and set `DATABASE_URL`.
2. Set the environment variables above with `DJANGO_DEBUG=False` and a real `DJANGO_SECRET_KEY`.
3. Set `CLOUDINARY_URL` — most hosts have ephemeral disks, so uploaded media must not live on local disk.
4. Build command: `./build.sh` (installs, collects static, migrates).
5. Start command: `gunicorn config.wsgi --bind 0.0.0.0:$PORT --workers 3` (also in `Procfile`).
6. Create an admin once: `python manage.py createsuperuser`.

### Frontend (Netlify, Vercel, Cloudflare Pages, any static host)
1. Build command `npm run build`, output directory `dist`.
2. Set `VITE_API_URL` to the backend's `/api` URL **before building**.
3. Configure a SPA fallback so deep links like `/dictionary/jagoi/word` load `index.html`:
   - Netlify: `public/_redirects` containing `/*  /index.html  200`
   - Vercel: a rewrite of `/(.*)` to `/index.html`
4. Add the frontend origin to the backend's `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS`.

### Single server with Nginx (alternative)
Serve `frontend/dist` as static files with `try_files $uri /index.html;`, proxy `/api/` and `/django-admin/` to Gunicorn, and keep `VITE_API_URL=/api`.

---

## 6. API overview

All endpoints are under `/api/`. Authenticated requests send `Authorization: Token <token>`.

| Area | Endpoints |
|---|---|
| Auth | `POST auth/register/`, `POST auth/login/`, `POST auth/logout/`, `GET/PATCH auth/me/`, `POST auth/change-password/` |
| Languages | `GET languages/clusters/`, `GET languages/dialects/`, `GET languages/dialects/<slug>/` |
| Dictionary (public, published only) | `GET dictionary/entries/?dialect=&letter=&q=`, `GET dictionary/entries/<dialect>/<slug>/`, `GET dictionary/letters/?dialect=`, `GET dictionary/suggest/?q=&dialect=`, `GET dictionary/search/?q=&dialect=` |
| Contributors | `GET/POST contributors/applications/`, `GET contributors/my-dialects/` |
| Workspace (approved contributors) | `GET/POST workspace/entries/`, `GET/PATCH/DELETE workspace/entries/<id>/`, `POST workspace/entries/<id>/images/`, `POST workspace/entries/<id>/audio/`, `PATCH/DELETE workspace/images/<id>/`, `PATCH/DELETE workspace/audio/<id>/`, `POST workspace/submit/`, `GET workspace/submissions/`, `GET workspace/summary/` |
| Admin (staff only) | `stats/`, `users/`, `applications/`, `applications/<id>/decision/`, `submissions/`, `entries/`, `entries/<id>/`, `entries/<id>/{publish,archive,restore}/`, `entries/bulk/`, `clusters/`, `dialects/`, `archive/`, `exports/templates/`, `exports/pdf/`, `exports/data/` |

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

- **Reviewer, editor, editor-in-chief roles** — add choices to `UserProfile.Role` and new permission classes next to `IsPlatformAdmin`.
- **Multiple reviewer approvals / editorial board** — add a `Review` model pointing at `LexicalEntry` (and optionally `Submission`). Status transitions live in `apps/dictionary/services.py`, so new steps (e.g. `in_review`, `approved_by_editor`) go there.
- **Additional languages** — add clusters and dialects in **Admin → Languages**. No frontend changes needed; each dialect can define its own alphabet for the A–Z bar.
- **More PDF templates** — create a module in `apps/exports/pdf_templates/`, subclass `DictionaryTemplate`, decorate it with `@register` and import it in that package's `__init__.py`. It appears in the export screen automatically.
- **Archive research / corpus analysis** — `ArchiveEntry.snapshot` keeps the text as it was at archive time, and the CSV/JSON export gives a starting point for corpus tools.
