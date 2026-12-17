# TODO — Maventic Engineering Intelligence V1

## Completed

### Phase 1: Foundation
- [x] Next.js 16 App Router scaffold, JavaScript only, Tailwind v4 light theme (navy/blue)
- [x] Prisma schema covering every model in the spec, plus ProjectMember, ProcessStepConnection and AppSetting; pgvector column; full-text (FTS) indexes
- [x] Configurable auth (`local` bcrypt or `supabase`) with signed session cookie; five roles enforced in every API route
- [x] Seed: MDEW project, Inbound and Outbound apps, DEMO process skeletons, placeholder specs, demo users
- [x] Local Postgres (PGlite + pgvector) for development without Supabase
- [x] App shell: sidebar, top bar, global search (Ctrl K), toasts, modals, reusable UI kit

### Phase 2: Projects and processes
- [x] Projects and applications with create/edit, plus 11 sections per application
- [x] React Flow process editor: create, edit, connect, drag (layout saved), delete steps and connections, auto-arrange
- [x] Process metadata, linked documents and objects, step ↔ object links
- [x] Functional and technical specification editors (versioned, review status)

### Phase 3: Technical catalog
- [x] Object CRUD with type-specific forms (API, FM/BAPI parameters, table fields)
- [x] API, Function Module and Table explorers
- [x] Relationship graph (layered, filters, verified-only toggle, create by dragging between nodes)
- [x] Verified, Suggested, Unverified and Demo statuses; developer edits forced to Suggested; admin verification
- [x] JSON import (idempotent) and a clearly labelled demo dataset
- [x] Object detail: focused graph, downstream trace, code and documents

### Phase 4: Knowledge Library
- [x] Supabase Storage (auto-created private bucket) or local storage; originals never stored in the database
- [x] Drag-and-drop multi-upload, category and role checks, confidentiality, versions, metadata editing, review status, delete
- [x] Extraction for PDF (per page), DOCX, XLSX (per sheet), TXT, MD, JSON, XML, ABAP, JS and ZIP (recursive, binary entries skipped)
- [x] Chunking that keeps page numbers, line ranges, sheet names and ZIP paths; code files with a line-anchored viewer
- [x] ABAP and UI5 reference hints (FM definitions and calls, SELECT/UPDATE, OData services, controllers and views)
- [x] Status flow PENDING → PROCESSING → INDEXED or FAILED (with reason); retry and re-process
- [x] Optional embeddings, written to pgvector

### Phase 5: AI
- [x] Groq provider abstraction, server-side only; model taken from env or Settings, never hardcoded; handles 429, 5xx, timeouts and auth errors
- [x] Hybrid retrieval: semantic (pgvector) + Postgres FTS + keyword, with permission filters inside the SQL query
- [x] Project, Application and Object context (object neighbours up to depth 2)
- [x] Grounded system prompt: cite [S#], never invent Maventic facts, state when knowledge is insufficient, keep general SAP knowledge in a separate section
- [x] Citations stored per message (cited vs retrieved), linking to document page, code lines, object, process or spec
- [x] Source code withheld from the LLM unless an admin approves it
- [x] Conversation history, per-user rate limit, clear message when the AI is not configured
- [x] Global search page and API grouped by type
- [x] Settings: AI config, model list, connectivity test, embedding/storage/auth status, user management

### Phase 6: Hardening
- [x] Loading, error and not-found states
- [x] End-to-end tests run on the local stack:
  - [x] Uploads of every format, including the image-only PDF failure case
  - [x] Role checks
  - [x] Search
  - [x] AI chat against an OpenAI-compatible test double, covering citations, history, code withholding and semantic mode
- [x] `npm run build` and `npm run lint` pass with no errors; 67 pages smoke-tested
- [x] README with setup, env, security model, and this TODO

### Phase 7: Demo data and AI-built graph
- [x] Rich DEMO dataset for Inbound and Outbound, loaded from Settings as a background job: 68 objects, 2 processes, 4 specs, 16 indexed documents
- [x] AI graph builder (code analysis plus Groq reading the docs). Results are stored as AI-suggested with evidence; Groq output is validated against the catalog; rejected suggestions are remembered; RESTRICTED docs and source code are never sent
- [x] Admin review (accept / reject, one at a time or all) and manual add, edit and delete
- [x] Graph redesign: swimlanes, icon cards, colour-coded animated edges, neighbourhood highlight, search, labels/documents toggles, minimap, stats and legend
- [x] Assistant fits Groq's free-tier limit of 8K tokens per minute (smaller context and a shrink-and-retry when the provider returns 413)
- [x] Verified live: demo load, AI build (26 document-based and 91 code-based suggestions, no unconnected objects), review endpoints and role checks, and an AI answer on the demo data

### Phase 8: Maventic branding
- [x] Maventic theme taken from maventic.com: primary blue #243d83, orange #f0a01f, Poppins headings with Inter body text
- [x] Official logos in `public/brand/` and a Maventic-style tab icon (`src/app/icon.svg`)
- [x] Redesigned blue gradient sidebar, sign-in page (split screen), dashboard hero, app cards, section tabs, top bar, buttons and cards

## Pending / next iterations

- [ ] **Durable jobs:** demo-load and graph-build jobs run inside the Node server process. They need a long-running server (`next start`, not serverless) and are lost on restart. Move them to a queue or worker.
- [ ] **Groq rate limits:** on the free tier a full AI graph build takes about 2–3 minutes because of rate-limit waits, and large assistant contexts are trimmed. A paid tier, or raising `AI_MAX_CONTEXT_CHARS`, gives richer answers.

- [x] Groq key verified; `GROQ_MODEL=openai/gpt-oss-120b`. Citation normaliser handles its `【S#】` style.
- [x] Supabase Storage verified (private `knowledge` bucket auto-created on first upload).
- [x] Database moved to Supabase Postgres (direct connection), with schema, pgvector, FTS indexes and seed. RLS is enabled on all public tables so the Data API cannot read them with the publishable key.
- [ ] **Latency:** about 230 ms per DB round trip, so pages take 2–5 s. Run more page queries in parallel, and/or host Supabase in a region close to the users and the app server.
- [ ] **Embeddings:** pick an approved embedding provider (Groq has none) and re-process documents.
- [ ] **Replace DEMO content:** the functional team must replace the DEMO process skeletons and placeholder specs with verified MDEW content, and delete the demo catalog import after real objects are entered.
- [ ] **Change seeded passwords:** change or disable the seeded user passwords before sharing the instance.
- [ ] **Background processing:** uploads currently process synchronously in the request (up to 300 s). Move this to a queue or worker (e.g. Supabase Edge Functions or pg-boss) for large files.
- [ ] **OCR:** OCR for scanned PDFs (not in V1 scope).
- [ ] **Streaming answers:** stream AI answers token by token (currently the full response is returned).
- [ ] **Shared rate limiting:** the rate limiter is in-memory per instance. Use Redis or Postgres when running several instances.
- [ ] **Supabase auth flows:** password reset and invitation emails when `AUTH_PROVIDER=supabase`.
- [ ] **Audit log page:** activity is recorded in `ActivityLog` but only shown on the dashboard.
- [ ] **Automated tests:** add a Playwright and unit test suite (current testing was scripted manually against the API).
- [ ] **Hint → relationship flow:** optional "promote hint to suggested relationship" button for detected code references. Out of V1 scope: no automatic dependency detection.
