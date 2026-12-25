# Sanjeevani — Integrative AI Healthcare & Ayurvedic Intelligence Platform

Sanjeevani is a decoupled, containerized healthcare and Ayurvedic intelligence platform built with **Next.js 16 (App Router)**, **React 19**, **Nginx**, **FastAPI**, **PostgreSQL (SQLAlchemy 2.0 async + Alembic)**, **Google Gemini (`google-genai`)**, and a custom **scikit-learn + pandas** Ayurvedic retrieval engine.

---

## 1. Architecture & How Everything Works in Unison

Sanjeevani follows a **strictly decoupled 8-layer architecture**. The Next.js frontend and FastAPI backend are independent deployables that share only the REST/OpenAPI contract over HTTP. Nginx sits in front of both on port `80` so cookies (`httpOnly` JWTs) work seamlessly on the same origin.

```mermaid
flowchart TD
    User["User Browser (Next.js 16 + React 19)"] -->|"HTTPS / REST (same-origin /api/*)"| Nginx["Layer 2: Nginx Reverse Proxy (:80)"]

    Nginx -->|"/* (UI routes)"| Frontend["Layer 1: sanjeevani-frontend (Next.js 16 Standalone :3000)"]
    Nginx -->|"/api/* (REST + strict rate limits)"| Backend["Layer 4: sanjeevani-backend (FastAPI + Gunicorn/Uvicorn :8000)"]

    Backend -->|"Layer 3: Auth & Security"| Auth["PyJWT httpOnly Cookies + bcrypt + Authlib Google OAuth + OTP"]
    Auth --> DB["Layer 7: PostgreSQL 16 (SQLAlchemy 2.0 asyncpg + Alembic)"]

    Backend -->|"Layer 5A: Generative AI"| GenAI["google-genai SDK (Gemini 3.5 Flash Lite + Google Search Grounding)"]
    Backend -->|"Layer 5B: Custom NLP"| NLP["scikit-learn (model.joblib) + Parallel pandas CSV & JSON Retrieval"]

    NLP -->|"Loads"| Datasets["data/AyurGenixAI_Dataset.csv, medicinal_plants_final.csv, medicines.json, symptoms.json"]

    Backend -->|"Layer 6A: Health News"| RSS["httpx + feedparser (WebMD & ScienceDaily RSS + fallback)"]
    Backend -->|"Layer 6B: Locations"| Geoapify["Geoapify Places API (server-side GEOAPIFY_KEY)"]
    Backend -->|"Layer 6C: Email"| SMTP["aiosmtplib + Jinja2 Templates (Mailpit in dev / SMTP in prod)"]
```

### How a Request Flows End-to-End
1. **Browser → Nginx (`nginx/nginx.conf`)**: Every browser request hits Nginx on `http://localhost` (port `80`).
   - Requests to `/*` are proxied to `sanjeevani-frontend:3000`.
   - Requests to `/api/*` are proxied to `sanjeevani-backend:8000` with `25M` max body size (for medical report/prescription uploads) and rate limiting (`api_limit` for general APIs; stricter `sensitive_auth_limit` for `/api/auth/forgot-password`, `/api/auth/verify-otp`, `/api/auth/reset-password`, and `/api/support/complaint`).
2. **Client Authentication Guard (`src/components/auth/auth-guard.tsx`)**:
   - Protected `/dashboard/*` routes call `apiClient.me()` (`GET /api/auth/me`) with `credentials: "include"`.
   - FastAPI verifies the `sanjeevani_access` `httpOnly` JWT cookie (including `token_version`) against PostgreSQL and returns the user profile, or `401` (triggering redirect to `/login`).
3. **Feature Execution (Two Independent AI Pipelines)**:
   - **Layer 5A (Generative AI)**: Report OCR/summarization, prescription parsing, medicine comparison (with Gemini Google Search grounding), and hospital cost estimation call `google-genai` with Pydantic v2 structured output schemas.
   - **Layer 5B (Custom NLP & Local Retrieval)**: Symptom checking runs locally on the backend using the pre-trained `data/model.joblib` (`TF-IDF` + `LogisticRegression`) and executes two parallel `asyncio.gather` retrieval branches:
     1. **CSV branch (`pandas`)**: Scores `AyurGenixAI_Dataset.csv` (446 diseases) and `medicinal_plants_final.csv`.
     2. **JSON branch**: Matches `symptoms.json` and `medicines.json`.
   - Both branches converge into a single structured response + Markdown summary rendered on the dashboard.
4. **Response Rendering (`Layer 8`)**: The frontend renders structured JSON with `react-markdown` (`remark-gfm`), `recharts`, and Geoapify static maps (`NEXT_PUBLIC_GEOAPIFY_API_KEY`).

---

## 2. Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Layer 1 · Client / Presentation** | Next.js 16 (App Router, `standalone` output), React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Radix UI, Lucide React, Recharts, React Markdown, Web Speech API |
| **Layer 2 · Gateway & Infrastructure** | Nginx 1.27 (`nginx:1.27-alpine`), Docker & Docker Compose, Mailpit (dev SMTP) |
| **Layer 3 · Authentication & Security** | PyJWT (`httpOnly` access + refresh cookies, `tokenVersion` revocation), `bcrypt`, Authlib (Google OAuth 2.0), HMAC-SHA256 Email OTP, FastAPI `Depends` |
| **Layer 4 · Application Backend** | FastAPI, Gunicorn + Uvicorn workers, Pydantic v2, Python 3.11+ |
| **Layer 5A · Generative AI** | `google-genai` SDK (`gemini-3.5-flash-lite` + Google Search grounding + Pydantic structured outputs) |
| **Layer 5B · Custom NLP & Retrieval** | `scikit-learn` (`TfidfVectorizer` + `LogisticRegression`, `model.joblib`), `pandas`, `joblib` |
| **Layer 6 · External Integrations** | `httpx` + `feedparser` (WebMD & ScienceDaily RSS), Geoapify Places API (server-side) & Static Maps (client-side), `aiosmtplib` + Jinja2 email templates |
| **Layer 7 · Database & Knowledge Base** | PostgreSQL 16, SQLAlchemy 2.0 (`asyncpg`), Alembic migrations, `AyurGenixAI_Dataset.csv`, `medicinal_plants_final.csv`, `medicines.json`, `symptoms.json` |
| **Testing** | `pytest`, `pytest-asyncio`, `aiosqlite`, `tsc --noEmit` |

---

## 3. Repository Structure

```text
Sanjeevani_3.0/
├── docker-compose.yml                  # Orchestrates postgres, sanjeevani-backend, sanjeevani-frontend, nginx, mailpit (dev)
├── Dockerfile.frontend                 # Multi-stage Next.js 16 standalone build
├── .env.example                        # Root environment template
├── nginx/
│   └── nginx.conf                      # Reverse proxy, 25M upload limit, rate limiting
├── data/
│   ├── AyurGenixAI_Dataset.csv         # 446-disease Ayurvedic dataset
│   ├── medicinal_plants_final.csv      # Medicinal plants reference dataset
│   ├── medicines.json                  # Curated Ayurvedic formulations
│   ├── symptoms.json                   # Symptom clusters & red flags
│   └── model.joblib                    # Trained scikit-learn intent classifier artifact
├── public/                             # Static assets (logo, health feed images)
├── sanjeevani-backend/
│   ├── Dockerfile                      # Python 3.11 image; trains model.joblib during build
│   ├── Dockerfile.dockerignore
│   ├── requirements.txt
│   ├── alembic.ini & alembic/          # Async Alembic migrations (0001_initial_auth, 0002_password_reset_otp)
│   ├── scripts/train_nlp.py            # Offline NLP trainer -> data/model.joblib
│   ├── tests/test_auth_and_support.py  # Pytest suite (OTP, reset, revocation, complaints)
│   └── app/
│       ├── main.py                     # FastAPI app, CORS, SessionMiddleware, lifespan, /api/health
│       ├── core/
│       │   ├── config.py               # Pydantic Settings
│       │   └── security.py             # PyJWT, bcrypt, Authlib Google OAuth, OTP HMAC hashing
│       ├── db/
│       │   ├── models.py               # User, Account, Session, VerificationToken, PasswordResetOTP
│       │   └── session.py              # Async SQLAlchemy engine & get_db
│       ├── routers/                    # auth, symptoms, reports, prescriptions, medicines, cost, news, facilities, support
│       ├── schemas/all.py              # Pydantic v2 request/response schemas
│       ├── services/                   # genai_pipeline.py, nlp_pipeline.py, email_service.py, news_service.py, places_service.py
│       └── templates/email/            # Jinja2 HTML (table + inline CSS) & plain-text templates (otp, complaint)
└── src/
    ├── lib/api-client.ts               # Typed REST client for FastAPI
    ├── lib/validation/schemas.ts       # Client-side Zod schemas for React Hook Form
    ├── components/
    │   ├── auth/                       # auth-guard.tsx, auth-screen.tsx
    │   ├── layout/                     # dashboard-shell.tsx, app-sidebar.tsx, header.tsx, user-menu.tsx
    │   ├── dashboard/                  # dashboard-home.tsx, health-feed.tsx, symptom-checker.tsx, todays-medications.tsx
    │   ├── documents/, medications/, symptoms/, biodata/, shared/, ui/
    ├── context/                        # language-provider.tsx, layout-context.tsx, theme-provider.tsx
    ├── hooks/use-speech-recognition.ts
    └── app/
        ├── page.tsx                    # Landing page
        ├── login/ & register/ & auth/login/
        ├── forgot-password/            # 3-step email OTP password reset flow
        └── dashboard/                  # overview, symptoms, reports, prescriptions, medicines, cost-estimator, news, facilities, biodata, medications, profile, settings, support
```

---

## 4. API Endpoints

| Router | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| **Health** | `GET /api/health` | Public | DB, `model.joblib`, Gemini, and Geoapify readiness check |
| **Auth** | `POST /api/auth/register` | Public | Create user (`bcrypt`) & issue `httpOnly` access/refresh cookies |
| | `POST /api/auth/login` | Public | Verify password & issue `httpOnly` cookies |
| | `POST /api/auth/refresh` | Cookie | Refresh access token (checks `tokenVersion`) |
| | `POST /api/auth/logout` | Public | Clear auth cookies |
| | `GET /api/auth/me` | Required | Return current authenticated user |
| | `POST /api/auth/forgot-password` | Public | Send 6-digit OTP (or Google-account notice) via `BackgroundTasks` |
| | `POST /api/auth/verify-otp` | Public | Verify 6-digit OTP (max 5 attempts) & issue single-use 10-min `reset_token` |
| | `POST /api/auth/reset-password` | Reset JWT | Update password, consume `reset_token`, revoke old sessions (`tokenVersion += 1`) |
| | `GET /api/auth/google/login` & `/callback` | Public | Google OAuth 2.0 flow; links to existing email account without duplicating users |
| **AI / NLP** | `POST /api/symptoms` | Required | Layer 5B `model.joblib` + parallel CSV/JSON Ayurvedic retrieval |
| | `POST /api/reports` | Required | Layer 5A Gemini OCR & biomarker extraction |
| | `POST /api/prescriptions` | Required | Layer 5A Gemini prescription parsing & safety checks |
| | `POST /api/medicines` | Required | Layer 5A Gemini + Google Search grounding for Indian alternatives |
| | `POST /api/cost-estimate` | Required | Layer 5A Gemini hospital cost estimation across Indian tiers |
| **External** | `GET /api/news` | Required | WebMD & ScienceDaily RSS aggregation with static fallback |
| | `POST /api/facilities` | Required | Server-side Geoapify Places lookup (hospitals, pharmacies, blood banks) |
| **Support** | `POST /api/support/complaint` | Required | Send escaped confirmation email to user & copy to `SUPPORT_EMAIL` |

---

## 5. Environment Variables

Copy `.env.example` to `.env` before running:

```bash
cp .env.example .env
```

- **Required Security**:
  - `JWT_SECRET` — Strong random secret (e.g. `python -c "import secrets; print(secrets.token_urlsafe(32))"`). No default value.
- **AI & Location**:
  - `GOOGLE_GENAI_API_KEY` — Gemini API key (server-side only).
  - `GEOAPIFY_KEY` — Geoapify API key for server-side Places lookups (never exposed to browser).
  - `NEXT_PUBLIC_GEOAPIFY_API_KEY` — Separate **domain-restricted** Geoapify key baked into the frontend for static map tiles.
- **Email / SMTP**:
  - **Local testing with Mailpit**: `SMTP_HOST=mailpit`, `SMTP_PORT=1025`, `SMTP_SECURE=false`, `FROM_EMAIL=noreply@sanjeevani.local`, `SUPPORT_EMAIL=support@sanjeevani.local`.
  - **Production SMTP**: Set `SMTP_USER`, `SMTP_PASS`, `FROM_EMAIL`, `SUPPORT_EMAIL` (host presets exist for `gmail.com`, `outlook.com`/`hotmail.com`/`live.com`, `yahoo.com`; all other domains require `SMTP_HOST`).
- **Google OAuth (Optional)**:
  - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI=http://localhost/api/auth/google/callback`, `FRONTEND_URL=http://localhost`, `CORS_ORIGINS=http://localhost,http://localhost:3000`.
  - In Google Cloud Console, add `http://localhost` as an **Authorized JavaScript origin** and `http://localhost/api/auth/google/callback` as an **Authorized redirect URI**.

---

## 6. Running Locally

### Option A: Full Stack with Docker Compose + Mailpit (Recommended)
```bash
docker compose --profile dev up --build -d
```
- **App (via Nginx)**: `http://localhost`
- **Mailpit Inbox (dev emails)**: `http://localhost:8025`
- **PostgreSQL**: bound to `127.0.0.1:5432` (Alembic migrations run automatically on backend startup).

To run without Mailpit (production-style):
```bash
docker compose up --build -d
```

### Retrain the NLP Intent Classifier
If you update `data/AyurGenixAI_Dataset.csv`, retrain `data/model.joblib`:
```bash
python sanjeevani-backend/scripts/train_nlp.py
```

---

## 7. Verification & Tests

- **Frontend TypeScript Check**:
  ```bash
  npm run typecheck
  ```
- **Backend Auth & Support Pytest Suite** (uses async SQLite + mocked SMTP):
  ```bash
  python -m pytest sanjeevani-backend/tests/test_auth_and_support.py -v
  ```
