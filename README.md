# Maventic Engineering Intelligence — V1 MVP

Internal knowledge platform for the **MDEW** project and its **Inbound** and **Outbound** applications. It brings business processes, functional and technical specifications, UI5 and ABAP code, APIs, function modules, tables, object relationships, and an AI assistant grounded in company knowledge into one place.

**Stack:** Next.js 16 (App Router, JavaScript only), Tailwind CSS v4, PostgreSQL with pgvector (Supabase), Prisma 6, Supabase Storage, the Groq API for the LLM, React Flow (`@xyflow/react`) and Lucide icons.

> **Out of scope by design:** this is not a replacement for SAP ECC or SAP Web IDE, and it is not an IDE. It never modifies or deploys ABAP code and never connects to SAP systems or production databases. Relationships are entered by hand or imported; in V1 the only "detection" is a list of names found in uploaded code, which is shown as unverified hints.

---

## 1. Quick start (local, no external services)

You need Node.js 20 or later.

```bash
npm install                      # also runs `prisma generate`
cp .env.example .env             # then edit .env (see section 2)
```

To run without Supabase, use the bundled local Postgres. It is PGlite with pgvector, served on port 54329, and stores its data in `./.pglite`:

```bash
# Terminal 1: keep this running
npm run db:local
```

Point `.env` at it:

```
DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:54329/postgres?sslmode=disable&connection_limit=5&pgbouncer=true"
DIRECT_URL="postgresql://postgres:postgres@127.0.0.1:54329/postgres?sslmode=disable&connection_limit=5&pgbouncer=true"
STORAGE_PROVIDER=local
AUTH_SECRET=<a random string of 32+ characters>
```

Then:

```bash
npm run db:setup    # creates the schema, the pgvector extension and full-text indexes
npm run db:seed     # MDEW project, Inbound/Outbound apps, demo users
npm run dev         # http://localhost:3000
```

Optionally, load the **demo** technical catalog. These objects are clearly labelled DEMO; they are not real Maventic objects. Sign in as admin, open **Technical Explorer → Import**, and upload `samples/demo-technical-import.json`.

### Seeded users

Every seeded user gets the password from `SEED_DEFAULT_PASSWORD` (default `Maventic@123`). **Change these passwords in Settings → Users before sharing the instance.**

| Email | Role |
|---|---|
| admin@mdew.local | Admin |
| developer@mdew.local | Developer |
| functional@mdew.local | Functional Consultant |
| tester@mdew.local | Tester |
| viewer@mdew.local | Viewer |

## 2. Environment variables

`.env.example` documents every variable. The important ones:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` / `DIRECT_URL` | Supabase pooled (6543, `?pgbouncer=true`) and direct (5432) Postgres URLs, or the local URLs above. |
| `AUTH_PROVIDER` | `local` (bcrypt passwords in the `User` table) or `supabase` (Supabase Auth; the user must also exist in `User`, which holds their role). |
| `AUTH_SECRET` | 32+ character secret that signs the HTTP-only session cookie (lasts 12 hours). |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_STORAGE_BUCKET` | Server-side only. A private bucket is created automatically if it is missing. |
| `STORAGE_PROVIDER` | `supabase` (production) or `local` (writes to `./storage`, development only). |
| `MAX_UPLOAD_MB` | Upload size limit per file (default 25). |
| `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_BASE_URL` | LLM provider, used only on the server. No model is hardcoded: set `GROQ_MODEL`, or pick one in **Settings → AI → Load models**. |
| `AI_MAX_CONTEXT_CHARS`, `AI_ANSWER_MAX_TOKENS` | Assistant context budget (default 14000 characters) and answer length (default 2600 tokens). The defaults fit Groq's free tier (8K tokens per minute, prompt and answer combined). Raise them on a paid tier. If a request is still too large, it is retried once with fewer sources. |
| `AI_ALLOW_SOURCE_CODE` | Default `false`: source code is **not** sent to Groq. Turn it on (or use the Settings toggle) only with company approval. |
| `EMBEDDING_PROVIDER` | `none` (keyword/full-text search) or `openai-compatible`. |
| `EMBEDDING_BASE_URL`, `EMBEDDING_API_KEY`, `EMBEDDING_MODEL`, `EMBEDDING_DIMENSIONS` | Any approved embedding API that exposes `POST /embeddings`, for example Ollama, LM Studio, TEI or an internal gateway. |

No variable uses the `NEXT_PUBLIC_` prefix, so none of these secrets is ever sent to the browser.

## 3. Production setup with Supabase

1. Create a Supabase project. Copy the pooled and direct connection strings into `DATABASE_URL` and `DIRECT_URL`.
2. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, and set `STORAGE_PROVIDER=supabase`.
3. Run `npm run db:setup` (it enables `vector` and creates the indexes), then `npm run db:seed`.
4. Set `GROQ_API_KEY` and `GROQ_MODEL`. Open **Settings → AI → Test connection** to verify them.
5. Optional: configure embeddings, then use **Re-process** on existing documents so they get vectors. `db:setup` adds an HNSW index once embeddings are configured.
6. Run `npm run build && npm start`, or deploy to any Node host. Uploads and AI routes need Node runtime functions that can run for up to 300 s and 120 s respectively.

## 4. Features

- **Dashboard:** the MDEW project with Inbound and Outbound cards, totals, recent knowledge and activity, and quick AI access.
- **Projects and applications:** each application has 11 sections: Overview, Business Process, Functional Spec, Technical Spec, Frontend, Backend, APIs, Tables & Structures, Relationships, Documentation and AI Assistant.
- **Business Process Explorer:** a React Flow canvas. You can add, edit, connect, drag and delete steps; set step types, actors, inputs and outputs; and link steps to technical objects. Layout is saved. The process also has metadata (purpose, rules, validations, exceptions) and links to docs and objects. Seeded processes are **DEMO skeletons** that the functional team must replace or verify.
- **Technical Explorer:** catalogs for UI5 apps, views, controllers, models, data providers, OData services, APIs, function modules, BAPIs, classes, reports, tables and structures.
  - Type-specific forms: endpoint and payloads, FM parameters and exceptions, and table fields with keys and check tables.
  - Object detail pages show the object's code, relationships, a focused graph and a downstream trace.
- **Relationship graph:** CALLS / INVOKES / READS / UPDATES / USES / BELONGS_TO / DESCRIBES, laid out from frontend to tables.
  - Edge styles show status: **Verified**, Suggested, Unverified and Demo.
  - You can filter by type, show verified edges only, and create a relationship by dragging between nodes.
  - Developers' edits are stored as *Suggested*; only admins can verify them. Relationships can also be bulk-imported from JSON.
  - The design uses swimlanes (Frontend → Services → Backend → Data). Nodes are cards with type icons and in/out counts, and edges are coloured by type. Hovering a node highlights its flow with animated edges; you can also search for an object, toggle labels and show document links.
  - **AI-built graph:** admins click **Build graph with AI**, which runs as a background job with a progress log.
    1. Local code analysis maps CALL FUNCTION, SELECT/UPDATE, OData and view/controller references found in indexed code.
    2. Groq reads the indexed non-code documents (specs, API guides, test cases, troubleshooting, mappings) and may only name objects that exist in the catalog.
    3. Every finding is stored as **AI-suggested** with its evidence, and Groq output is validated before storing (both names must appear in the excerpt, the type must be plausible, confidence must be ≥ 0.5).
    4. In the **Review AI** drawer, admins accept findings (they become Verified) or reject them (deleted, and remembered so they aren't proposed again). Any relationship can also be edited, added or deleted by hand.
    5. Verified relationships are never changed by the AI. Source code is never sent to Groq for this, and RESTRICTED documents are skipped.
- **Knowledge Library:**
  - Drag-and-drop upload of several files at once: PDF, DOCX, XLSX, TXT, MD, JSON, XML, ABAP, JS and ZIP.
  - Each upload has a category, application, linked processes and objects, and a confidentiality level.
  - Originals are stored in Supabase Storage and the database holds only metadata.
  - You can create new versions, preview files (PDFs inline), edit metadata, set review status, and retry or re-process.
  - Processing pipeline: extract, chunk, extract metadata, store in PostgreSQL, then embed if configured. Page numbers, sheet names, file paths inside ZIPs and line numbers are preserved.
  - A file is marked **Indexed** only after every step succeeds. Image-only PDFs fail with a clear message, because OCR is not part of V1.
  - Code files open in a line-numbered viewer with `#L10-L20` anchors. ABAP and UI5 references found in code (CALL FUNCTION, SELECT FROM, OData services and so on) are listed as hints and are never turned into verified relationships automatically.
- **AI Assistant:** chat at the **Project**, **Application** or **Object** level, with conversation history.
  - Retrieval covers documents, code, processes and steps, specifications, and objects with their relationships (graph neighbours for Object AI).
  - Each answer cites sources as `[S#]` chips that link to the exact document page, code lines, API, FM, table or process.
  - General SAP knowledge appears in a separate, labelled section. When the knowledge base doesn't hold enough to answer, the assistant says so.
- **Demo dataset** (Settings → Demo dataset, admin):
  - It loads rich, clearly labelled DEMO content into MDEW Inbound (Receiving Cockpit) and Outbound (Dispatch Cockpit):
    - 68 objects: UI5 apps, views, controllers and models; OData services and REST APIs with payloads; ABAP classes and reports; function modules with parameters; BAPIs; tables with fields.
    - 2 process flows with 19 steps.
    - Functional and technical specs.
    - 16 indexed documents: FS, TS, API guides, test cases, troubleshooting, XLSX field mappings, and ABAP and UI5 source ZIPs.
  - It can then trigger the AI graph build.
  - Documents are titled `[DEMO]` and objects use the `ZDEMO_*` prefix or standard SAP names. None of it is real Maventic logic, and **Remove demo data** deletes all of it.
- **Global search** (Ctrl K): results grouped into projects, applications, processes and steps, technical objects (including endpoints and table field names), documents, source files (with line number) and content passages.
- **Settings:** AI model, temperature, number of sources and the source-code approval toggle; a Groq model list and connectivity test; embedding, storage, auth and database status; and user management (role, active flag, password, project membership).

## 5. Security model

- **Roles** are enforced in every API route through `requireApiUser(permission)` (`src/lib/permissions.js`), not only in the UI:

  | Capability | Admin | Developer | Functional | Tester | Viewer |
  |---|---|---|---|---|---|
  | Read accessible knowledge | ✓ | ✓ | ✓ | ✓ | ✓ |
  | Edit processes and functional specs | ✓ | | ✓ | | |
  | Edit technical specs, objects and relationships | ✓ | ✓ (saved as *Suggested*) | | | |
  | Verify, delete and import objects and relationships | ✓ | | | | |
  | Upload documents | ✓ (all) | code and technical | functional and test | test and bugs | |
  | Ask the AI | ✓ | ✓ | ✓ | ✓ | |
  | Manage users and settings | ✓ | | | | |

- **Project membership** decides which projects a non-admin can see. Documents marked `RESTRICTED` are visible only to admins and the person who uploaded them.
- **Retrieval** applies these filters inside the SQL query, before any text reaches the LLM.
- **Groq** is called only from server routes. Its key is read from `process.env` on the server.
- **Source code** is withheld from the LLM unless an admin approves it. The model sees only file names, line ranges and object metadata.
- **Rate limits and failures:**
  - Users get 20 AI questions per minute and 120 searches per minute.
  - Groq 429 responses are retried once after the `retry-after` delay (up to 8 s), and 5xx errors are retried once.
  - Timeouts, configuration errors and authentication errors produce a clear message in the chat, and the failure is stored with the conversation.

## 6. Project layout

```
prisma/            schema.prisma, seed.mjs
scripts/           local-db.mjs (PGlite + pgvector), post-setup.mjs (extension + indexes)
samples/           demo-technical-import.json (DEMO data only)
src/proxy.js       auth redirect (Next 16's renamed middleware)
src/lib/           auth/, ai/ (llm, embeddings, retrieval, assistant), ingest/ (extract, chunk, metadata, pipeline),
                   services/ (objects, graph, documents), access.js, permissions.js, validators.js (zod), search.js, storage.js
src/app/(app)/     pages: dashboard, projects/[projectKey]/[app]/*, processes, technical, apis, function-modules,
                   tables, library, code, assistant, search, settings
src/app/api/       REST routes (JSON; validated with zod; errors as { error, details })
src/components/    ui kit, shell, process editor, technical catalog and graph, library, assistant, settings
```

## 7. Scripts

| Script | What it does |
|---|---|
| `npm run dev` / `build` / `start` / `lint` | Standard Next.js commands. |
| `npm run db:local` | Starts the local PGlite + pgvector server on port 54329. |
| `npm run db:setup` | Runs `prisma db push`, then creates the extension and indexes. |
| `npm run db:seed` | Seeds the MDEW project, applications, demo skeletons and users. Safe to re-run. |
| `npm run db:studio` | Opens Prisma Studio. |

On Windows, stop the dev server before running `prisma generate` or `npm install`, because it locks the Prisma engine DLL.
