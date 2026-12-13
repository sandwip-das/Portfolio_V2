# Portfolio_V2

A modular, Dockerized full-stack platform built with **Django 6 / Django REST Framework** and **Next.js (App Router, strict TypeScript, Tailwind CSS, Redux Toolkit)**. It unifies three isolated business applications under one centralized 3NF backend:

1. **`core`**: Public SSR Personal Portfolio, Showcase, Services & Conflict-Aware Bookings, Moderated Reviews, Contact Inquiries, Visitor Analytics, Central `core_user` Authentication (HttpOnly JWT + Gmail OTP + OAuth), and Metadata-Driven Superuser CRM.
2. **`blog`**: Standalone Editorial Technical Blog with hybrid SSR SEO previews, frosted-glass Email Login Gate, paragraph-positioned media (`BlogPostImage`), scoped Dark/Light high-contrast reading modes, reactions, bookmarks, and nested threaded comments.
3. **`lms`**: Python-first Scientific, AI, and Physics Learning Management System (Python, NumPy, Pandas, Matplotlib, Seaborn, SciPy, Scikit-learn, ML/DL, Solid State & Quantum Physics) featuring Wishlist, Add-to-Cart with integrated Promo Code discounts, atomic Access-Code checkout, Course Navigation Pane, YouTube lectures, KaTeX math, Hybrid Python Playground, free exercises & explained quizzes, dynamic 3-retake paid exams with manual grading, My Progress tracker, and automatic verifiable certificates.

---

## Folder Structure (Separate-Server Ready)

```text
Portfolio_V2/
├── backend/                 # Django + DRF + Celery + Gunicorn container
│   ├── apps/
│   │   ├── common/          # DRY abstract models, CookieJWTAuth, sanitizers, throttles, email
│   │   ├── core/            # Central users, CoreSiteSettings, portfolio, Custom Admin CRM API
│   │   ├── blog/            # Standalone blog 3NF models, admin, DRF API
│   │   └── lms/             # Python-first LMS, Wishlist, Promo/Cart, Exams, Certificates API
│   ├── config/              # Django settings, Celery app, root URL routing
│   ├── Dockerfile
│   ├── docker-compose.prod.yml
│   └── .env.example
├── frontend/                # Next.js standalone container
│   ├── src/
│   ├── Dockerfile
│   ├── docker-compose.prod.yml
│   └── .env.example
├── docker-compose.yml       # Local development stack (Postgres, Redis, Backend, Celery, Frontend)
└── .github/workflows/ci.yml # Automated CI (SQLite + PostgreSQL 16 + Next.js build)
```

---

## Environment Configuration (`.env` Setup)

Never commit real `.env` files (`backend/.env` and `frontend/.env.local` are excluded in `.gitignore`). Create them from their templates before booting the project.

### 1. Backend Environment (`backend/.env`)

Copy `backend/.env.example` to `backend/.env`:

```bash
cp backend/.env.example backend/.env
```

| Variable | Purpose | Local Dev Example | Production Guidance |
| :--- | :--- | :--- | :--- |
| `SECRET_KEY` | Cryptographic signing key | Long random 50+ char string | Unique secret injected by host/Vault |
| `DEBUG` | Django debug mode | `True` | Always `False` |
| `ALLOWED_HOSTS` | Accepted Host headers | `localhost,127.0.0.1,backend` | `api.yourdomain.com` |
| `DJANGO_ADMIN_URL` | Hidden Django Admin URL path | `secret-django-admin/` | Unique unguessable path (never `/admin/`) |
| `CUSTOM_ADMIN_API_PREFIX` | Hidden Custom Admin CRM API prefix | `api/v1/secret-portal-ops/` | Unique unguessable prefix |
| `DATABASE_URL` | Empty = SQLite; URL = PostgreSQL | Leave blank for local Windows SQLite | `postgres://user:pass@host:5432/db` |
| `CORS_ALLOWED_ORIGINS` | Allowed frontend origins | `http://localhost:3000,http://127.0.0.1:3000` | `https://yourdomain.com,https://blog.yourdomain.com,https://lms.yourdomain.com` |
| `CSRF_TRUSTED_ORIGINS` | Trusted CSRF origins | `http://localhost:3000,http://127.0.0.1:3000` | Production HTTPS origins |
| `COOKIE_DOMAIN` | Shared cookie domain for subdomains | Leave empty for localhost | `.yourdomain.com` |
| `JWT_ACCESS_MINUTES` | Access cookie lifetime | `30` | `15` to `30` |
| `JWT_REFRESH_DAYS` | Refresh cookie lifetime | `7` | `7` |
| `REDIS_URL` | Redis cache & throttling backend | `redis://redis:6379/0` | Managed Redis / container URL |
| `CELERY_BROKER_URL` | Async OTP & email queue broker | `redis://redis:6379/1` | Separate Redis DB index |
| `EMAIL_HOST` / `PORT` / `USE_TLS` | SMTP gateway | `smtp.gmail.com` / `587` / `True` | Keep TLS enabled |
| `EMAIL_HOST_USER` | Gmail sender address | Empty prints emails to console | Your Gmail address |
| `EMAIL_HOST_PASSWORD` | Gmail 16-char App Password | Empty prints emails to console | Gmail App Password |
| `DEFAULT_FROM_EMAIL` | Sender display string | `Portfolio V2 <noreply@example.com>` | Verified sender identity |
| `GOOGLE_OAUTH_CLIENT_ID` | Optional Google OAuth client ID | Leave blank if unused | Web Client ID |
| `FACEBOOK_APP_ID` / `_SECRET` | Optional Facebook OAuth keys | Leave blank if unused | App ID & Secret |
| `CLOUDINARY_URL` / split keys | Production cloud media storage (`STORAGES['default']`) | Leave blank for local `media/` | `cloudinary://key:secret@cloud` |

### 2. Frontend Environment (`frontend/.env.local`)

Copy `frontend/.env.example` to `frontend/.env.local`:

```bash
cp frontend/.env.example frontend/.env.local
```

| Variable | Purpose | Local Dev Example |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_API_BASE_URL` | Browser-visible Backend API URL | `http://localhost:8000` |
| `NEXT_PUBLIC_SITE_URL` | Canonical frontend URL | `http://localhost:3000` |
| `NEXT_PUBLIC_BLOG_HOST` | Optional `blog.*` subdomain host for middleware rewrite | `blog.localhost` |
| `NEXT_PUBLIC_LMS_HOST` | Optional `lms.*` subdomain host for middleware rewrite | `lms.localhost` |
| `INTERNAL_API_BASE_URL` | Container/SSR internal backend URL | `http://backend:8000` (Docker) or `http://localhost:8000` (local) |
| `CUSTOM_ADMIN_ROUTE` | Server-only hidden Next.js route for Custom Admin CRM | Secret route slug (never prefix with `NEXT_PUBLIC_`) |

---

## Running Locally & Testing

### Option A: Full Local Docker Compose Stack (PostgreSQL + Redis + Celery + Backend + Frontend)

```bash
docker compose up -d --build
docker compose ps
```

### Option B: Local Windows/Linux Virtual Environment (SQLite Dev)

```powershell
cd backend
.\venv\Scripts\python.exe manage.py migrate
.\venv\Scripts\python.exe manage.py seed_initial_data
.\venv\Scripts\python.exe manage.py check
.\venv\Scripts\python.exe manage.py test config apps.core apps.blog apps.lms -v 2
.\venv\Scripts\python.exe manage.py runserver
```

And for the Next.js frontend:

```bash
cd frontend
npm install
npm run typecheck
npm run build
npm run dev
```

### Separate-Server Production Deployment

* **Backend Host:** Deploy using `backend/docker-compose.prod.yml` (`postgres`, `redis`, `backend` Gunicorn + healthcheck, `celery` worker) with `DEBUG=False` and production `.env`.
* **Frontend Host:** Deploy using `frontend/docker-compose.prod.yml` with `NEXT_PUBLIC_API_BASE_URL` pointing to `https://api.yourdomain.com`.

---

## GitHub Repository Protection

Enable branch protection for `main` in **GitHub Repository Settings -> Branches -> Add branch protection rule**:
* Branch name pattern: `main`
* Enable **Require a pull request before merging**
* Enable **Require status checks to pass before merging** (select `Portfolio V2 CI` jobs after the first workflow run)
