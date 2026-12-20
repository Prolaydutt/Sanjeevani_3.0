# Sanjeevani 2.0

A seven-layer integrative healthcare & Ayurvedic intelligence platform built with **Next.js 16 App Router**, **React 19**, **NextAuth.js v5**, **PostgreSQL + Drizzle ORM**, **Firebase Genkit + Gemini 2.5 Flash**, and a custom **node-nlp + PapaParse** Ayurvedic retrieval engine.

## Seven-Layer System Architecture

1. **Layer 1 · Client / Presentation Layer** (`src/app/**`, `src/components/**`)
   - Next.js 16 App Router, React 19, Tailwind CSS v4, shadcn/ui & Radix UI, Lucide React, Recharts, React Markdown (`remark-gfm`), Web Speech API (`VoiceInputButton` / `VoiceReadoutButton`), `@vis.gl/react-google-maps`.
2. **Layer 2 · Authentication & Security Layer** (`src/lib/auth.ts`, `src/lib/auth.config.ts`, `src/middleware.ts`)
   - NextAuth.js v5, Next.js Middleware protecting `/dashboard/*`, Google OAuth, Credentials Auth with `bcryptjs`, JWT sessions, and `@auth/drizzle-adapter`.
3. **Layer 3 · Application Backend Layer** (`src/app/api/**`, `src/app/actions/**`, `src/lib/validation/schemas.ts`)
   - Next.js 16 Server Actions & Node.js runtime API Routes, TypeScript, React Hook Form, Zod validation.
4. **Layer 4 · AI & Intelligence Processing Layer** (`src/lib/ai/**`)
   - **4A Generative AI Pipeline**: Firebase Genkit, Google Gemini 2.5 Flash, custom `webSearchTool`, Zod structured outputs (`medicalReportFlow`, `prescriptionParserFlow`, `medicineComparisonFlow`, `hospitalCostFlow`).
   - **4B Custom NLP & Local Retrieval Pipeline**: `node-nlp` + offline-trained `data/model.nlp`, parallel retrieval branches (`PapaParse` over `ayurgenix.csv` & `medicinal_plants.csv` || TypeScript JSON retrieval over `medicines.json` & `symptoms.json`).
5. **Layer 5 · External Services & Integrations** (`src/lib/services/**`)
   - **5A Health News**: Native Fetch API + RSS XML Scraper (`WebMD` & `ScienceDaily`) with static fallback.
   - **5B Location Services**: Google Maps & Places API via `@vis.gl/react-google-maps` for hospitals, pharmacies, and blood banks.
6. **Layer 6 · Database & Data Sources Layer** (`src/db/**`, `data/**`, `scripts/train-nlp.ts`, `docker-compose.yml`)
   - PostgreSQL + Drizzle ORM + Drizzle Kit (`User`, `Account`, `Session`, `VerificationToken`), Ayurvedic knowledge base CSV/JSON files, and offline `node-nlp` training script.
7. **Layer 7 · Response Processing & Presentation Layer**
   - Structured clinical/Ayurvedic responses rendered via React Markdown, Recharts visualizations, and the Sanjeevani Dashboard.

## Getting Started

1. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```
   Fill in `AUTH_SECRET`, `GOOGLE_GENAI_API_KEY`, and optionally `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, `GOOGLE_PLACES_API_KEY`, and `TAVILY_API_KEY`.

2. **Start PostgreSQL & push Drizzle schema**:
   ```bash
   docker compose up -d
   npm run db:push
   ```

3. **Train / refresh the offline NLP model (`data/model.nlp`)**:
   ```bash
   npm run train:nlp
   ```

4. **Run the development server**:
   ```bash
   npm run dev
   ```
