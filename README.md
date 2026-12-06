# CivicTrack — Public Infrastructure Asset Monitoring System

> **Assistive Civic-Tech Platform for Infrastructure Asset Lifecycle Monitoring, Citizen Incident Reporting & Maintenance Coordination**
> 
> *Semester Project Prototype & Homingo Hack Days (21 Nov – 06 Dec 2026)*  
> *Operating Mode:* **Independent / Community Mode** (Assistive technology; no claim of official municipal endorsement or authority status unless legally documented).

---

## 1. Overview & Architecture

CivicTrack is an **asset-centred** platform designed to track physical public infrastructure assets (e.g., streetlamps, roadway segments, drainage culverts) throughout their lifecycles. Rather than isolating citizen reports as throwaway tickets, all reports, evidence, issues, work orders, and repairs link back to persistent infrastructure asset entities.

The application is structured as a **Modular Monolith** using Next.js App Router, TypeScript, and Tailwind CSS.

### Strict Module Boundaries (`src/modules/`)
- `auth`: Identity, Supabase Auth integration, role-based access control (`CITIZEN`, `ADMIN`, `FIELD_OFFICER`).
- `assets`: Persistent asset registry (`AST-LMP-XXXX`), spatial coordinates, and cumulative maintenance ledgers.
- `reports`: Citizen incident reporting, photo upload handling, atomic outbox persistence (`ai_jobs`), and tracking reference IDs (`REP-YYYY-XXXX`).
- `operations`: Admin triage cockpit, duplicate report linking, work order dispatch, and field repair verification.
- `ai`: Asynchronous multimodal AI analysis pipeline (Gemini API adapter), defensive prompts, and runtime schema enforcement.
- `audit`: Append-only activity and state-transition audit logging.

---

## 2. Technology Stack

- **Frontend & App Shell:** Next.js 15 (App Router, React 18), Tailwind CSS, Lucide Icons
- **Language:** TypeScript (strict mode)
- **Validation Engine:** Zod
- **Testing:** Vitest, React Testing Library, JSDOM
- **Code Quality:** ESLint (`next/core-web-vitals`), Prettier
- **Database & Storage (Stage 02+):** PostgreSQL (Supabase), Prisma ORM, Supabase Storage
- **Background Jobs (Stage 07+):** `pg-boss` (durable queue on session-compatible Supabase PostgreSQL connection)
- **AI Integration (Stage 08+):** Google Gemini Multimodal API via abstract provider adapter

---

## 3. Getting Started

### Prerequisites
- Node.js `v20+` (tested on Node.js v26)
- npm `v10+`

### Installation
Clone the repository and install dependencies:
```bash
npm install
```

### Environment Configuration
Copy `.env.example` to `.env.local` to configure local variables:
```bash
cp .env.example .env.local
```
> **Security Note:** All values in `.env.example` are placeholders. Never commit secrets, service role keys, or production database credentials to version control. At Stage 01, the application shell runs and builds without live database credentials.

---

## 4. Development & Verification Commands

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Starts the Next.js local development server (`http://localhost:3000`) |
| `npm run build` | Compiles an optimized production build |
| `npm run start` | Starts the built production server |
| `npm run type-check` | Runs TypeScript compiler checks (`tsc --noEmit`) |
| `npm run lint` | Runs Next.js ESLint checks |
| `npm run format:check` | Verifies code formatting via Prettier |
| `npm run format` | Auto-formats code via Prettier |
| `npm run test` | Executes the Vitest test suite |
| `npm run test:watch` | Runs tests in interactive watch mode |

---

## 5. Architecture Guardrails & Stage Discipline

In strict accordance with `AGENTS.md` and committed architecture decisions (`docs/DECISIONS.md`):
- **Stage 01 Gate:** Focuses exclusively on the frontend application shell, TypeScript configurations, linting, formatting, environment contracts, and basic component testing.
- **No Database Scaffolding:** No database models, Prisma schemas, migrations, or `pg-boss` queue tables are created during this stage. Active connectivity verification between Prisma, Supabase PostgreSQL, and `pg-boss` advisory locks will be conducted in **Stage 02**.
- **Human-in-the-Loop:** Multimodal AI assistance (Stage 08) is strictly advisory; authorized human administrators retain sole authority over categorization, prioritization, assignment, and closure.
