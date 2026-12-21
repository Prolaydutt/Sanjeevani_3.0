# Sanjeevani 2.0

A decoupled eight-layer integrative healthcare & Ayurvedic intelligence platform built with **Next.js 16 App Router**, **React 19**, **Nginx**, **FastAPI**, **PostgreSQL + SQLAlchemy 2.0**, **google-genai (Gemini 2.5 Flash)**, and a custom **scikit-learn + pandas** Ayurvedic retrieval engine.

## Eight-Layer System Architecture

1. **Layer 1 · Client / Presentation Layer** (`src/app/**`, `src/components/**`, `src/lib/api-client.ts`)
   - Next.js 16 App Router, React 19, Tailwind CSS v4, shadcn/ui & Radix UI, Lucide React, Recharts, React Markdown (`remark-gfm`), Web Speech API (`VoiceInputButton` / `VoiceReadoutButton`), Geoapify static maps.
2. **Layer 2 · Gateway & Infrastructure Layer** (`nginx/nginx.conf`, `docker-compose.yml`)
   - Nginx reverse proxy in Docker handling rate limiting, request-size limits (`25M`), and routing `/api/*` to FastAPI and `/*` to Next.js.
3. **Layer 3 · Authentication & Security Layer** (`sanjeevani-backend/app/core/security.py`, `sanjeevani-backend/app/routers/auth.py`)
   - Authlib (Google OAuth), PyJWT (access & refresh tokens in `httpOnly` cookies), `bcrypt`, and FastAPI `Depends` route protection.
4. **Layer 4 · Application Backend Layer** (`sanjeevani-backend/app/routers/**`, `sanjeevani-backend/app/schemas/all.py`)
   - FastAPI, Uvicorn/Gunicorn, Pydantic v2, and one `APIRouter` per feature.
5. **Layer 5 · AI & Intelligence Processing Layer** (`sanjeevani-backend/app/services/**`)
   - **5A Generative AI Pipeline**: `google-genai` SDK + Gemini 2.5 Flash + Google Search grounding + Pydantic structured outputs (`analyze_medical_report`, `parse_prescription`, `compare_medicine`, `estimate_hospital_cost`).
   - **5B Custom NLP & Local Retrieval Pipeline**: `scikit-learn` (`model.joblib`) + parallel `pandas` CSV retrieval (`ayurgenix.csv`, `medicinal_plants.csv`) and JSON retrieval (`medicines.json`, `symptoms.json`).
6. **Layer 6 · External Integrations Layer** (`news_service.py`, `places_service.py`)
   - **6A Health News**: `httpx` + `feedparser` over WebMD & ScienceDaily RSS with static curated fallback.
   - **6B Location Services**: Server-side Geoapify Places API (`GEOAPIFY_KEY`) for hospitals, pharmacies, and blood banks, paired with Geoapify static maps (`NEXT_PUBLIC_GEOAPIFY_API_KEY`) on the frontend.
7. **Layer 7 · Database & Data Sources Layer** (`sanjeevani-backend/app/db/**`, `sanjeevani-backend/alembic/**`, `data/**`)
   - PostgreSQL + SQLAlchemy 2.0 (`asyncpg`) + Alembic migrations (`User`, `Account`, `Session`, `VerificationToken`), Ayurvedic CSV/JSON datasets, and offline `train_nlp.py`.
8. **Layer 8 · Response Processing & Presentation Layer**
   - Structured JSON + Markdown responses rendered via React Markdown, Recharts visualizations, and the Sanjeevani Dashboard.

## Getting Started

1. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```
   Set a strong `JWT_SECRET`, `GOOGLE_GENAI_API_KEY`, `GEOAPIFY_KEY` (server-side Geoapify Places), and a domain-restricted `NEXT_PUBLIC_GEOAPIFY_API_KEY` (client-side Geoapify static maps).

2. **Run with Docker**:
   ```bash
   docker compose up --build -d
   ```
   Open `http://localhost`. Alembic database migrations run automatically when `sanjeevani-backend` starts.

3. **Retrain the offline NLP intent classifier (`data/model.joblib`)**:
   ```bash
   python sanjeevani-backend/scripts/train_nlp.py
   ```
