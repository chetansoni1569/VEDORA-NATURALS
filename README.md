# VEDORA NATURALS

VEDORA NATURALS is a premium, AI-first Ayurvedic wellness platform. Its Next.js storefront brings together wellness information, a product catalogue, and VEDA AI, an educational conversational assistant. Catalogue entries currently shown in the local demo are clearly marked as samples and are not for sale.

## Features

- Responsive storefront with four collections, subcategory navigation, product detail pages, cart, and demo-only checkout.
- VEDA AI chat with conversational history, Hindi/Hinglish/English support, image analysis, structured wellness responses, and friendly product-aware guidance.
- Gemini as the primary model and Groq as the structured-response fallback.
- Optional trusted-domain Tavily search for questions that need current information or requested sources.
- Supabase-backed authentication, catalogue APIs, opt-in private chat history, cart persistence, knowledge ingestion, and verified knowledge retrieval when configured.
- Verified-only product recommendations. The local demo catalogue is unpublished/unverified and excluded from recommendations.
- Locally stored, optimized product concept images with an explicit demo / not-for-sale label. See [`public/images/products/ATTRIBUTION.md`](public/images/products/ATTRIBUTION.md) for stock-photo sources and license information.
- ESLint, TypeScript, unit tests, and production build scripts.

## VEDA AI architecture

Chat requests go to the server-side `/api/veda` route. API keys are read only on the server and are not exposed through `NEXT_PUBLIC_` variables.

1. The route validates the message and optional image, applies rate limits and safety checks, and detects intent.
2. For relevant wellness questions, it can retrieve approved, verified knowledge from Supabase. Retrieval uses Gemini embeddings with the `match_verified_knowledge_chunks` RPC and a verified keyword-search fallback.
3. Tavily is queried only when intent detection identifies a need for current information or source links. Results are restricted to a trusted health/research domain list and can be provided as context to the model.
4. Gemini generates the normal structured response. If Gemini fails, Groq receives the conversation, matching VEDA instructions, and available evidence and generates the same response shape.
5. Verified Supabase catalogue queries—not model memory—supply product names, images, prices, ingredients, and availability. Demo/unverified products are excluded.

The knowledge pipeline supports approved-source registration, PDF/TXT/HTML extraction, chunking, Gemini embeddings, explicit document review, and verified-only retrieval. Retrieval only works when the matching Supabase migrations, project configuration, verified documents, and approved sources are in place. VEDA AI is educational, not a medical service; it does not diagnose or prescribe.

## Technology

- Next.js 15 App Router, React 19, TypeScript
- Gemini via `@google/genai`; Groq and Tavily server APIs
- Supabase JS and `@supabase/ssr`, PostgreSQL, pgvector, Row Level Security, and Storage policies
- ESLint, `tsx`/Node test runner, and npm

## Project structure

```text
src/
  app/                  Pages, layouts, and API routes
    api/                VEDA AI, catalog, account, cart, and knowledge APIs
  components/           Storefront, cart, chat, and response components
  lib/                  AI providers, safety, intent, catalog, Supabase, and RAG logic
public/
  images/               VEDA AI brand assets and optimized product concept photos
  products/             Legacy local product illustrations
  wellness/             Local wellness illustrations
supabase/
  migrations/           Database schema, RLS, Storage, and seed migrations
  tests/                SQL assertions for the database foundation
tests/                  Node test-runner unit tests
middleware.ts           Supabase SSR session refresh
```

## Local setup

Requirements: Node.js 20.9 or later and npm.

```bash
git clone https://github.com/chetansoni1569/VEDORA-NATURALS.git
cd VEDORA-NATURALS
npm install
cp .env.example .env.local
```

Edit `.env.local` on your machine and add the provider credentials and Supabase values you intend to use. Do not commit this file. Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment variables

Copy `.env.example` to `.env.local`. Values in the example file are placeholders, except the embedding dimension, which must match the database vector column.

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Server-only Gemini credential; required for primary chat, image analysis, and embeddings. |
| `GEMINI_MODEL` | Optional Gemini chat model override. The code has a default. |
| `GROQ_API_KEY` | Server-only Groq credential for text fallback. |
| `GROQ_MODEL` | Optional Groq model override. The code has a default. |
| `TAVILY_API_KEY` | Server-only Tavily credential; optional, used for selected current-information/source requests. |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key (safe for browser use with RLS). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional legacy publishable/anon-key fallback if the project does not use the newer key name. |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Public contact email shown by the site. |
| `GEMINI_EMBEDDING_MODEL` | Embedding model used by document and query embeddings. |
| `GEMINI_EMBEDDING_DIMENSIONS` | Vector size; keep at `768` to match the supplied migrations. |

Never put provider secrets, a Supabase service-role key, or passwords in a `NEXT_PUBLIC_` variable. This application does not need a service-role key for its normal browser/server client setup. `.env`, `.env.local`, and other environment files are ignored by Git; only `.env.example` is intended for version control.

## Supabase setup

Supabase is optional for the local UI demo, but required for live authentication, catalogue APIs, private chat history, persisted carts, and knowledge retrieval.

1. Create or select the intended Supabase project. Configure the local Auth site URL and callback URL for `http://localhost:3000` and `http://localhost:3000/auth/callback`.
2. Set the project URL and publishable key in the untracked `.env.local` file.
3. Review the migrations in `supabase/migrations/` and confirm the linked project before applying any schema changes. To apply reviewed migrations with the Supabase CLI:

   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```

   `db push` changes the database for the project currently linked in the CLI. Confirm the project and migration plan before running it. Vercel builds do not apply migrations.
4. Enable email OTP if using account sign-in. Keep RLS enabled and use trusted server-side `app_metadata` for administrator roles; never grant admin through user-editable metadata.
5. Register sources only after reviewing source access/licensing. Ingested knowledge is not retrievable until an administrator reviews and verifies the document. The retrieval functions filter to verified active documents and approved sources.
6. Keep `GEMINI_EMBEDDING_DIMENSIONS=768` to match the pgvector schema.

The seed migration contains unpublished sample catalogue records for development. Do not treat the samples as real inventory or product advice.

## Development commands

```bash
npm run dev        # Next.js development server
npm run lint       # ESLint
npm run typecheck  # TypeScript check
npm test           # Unit tests
npm run build      # Optimized production build
npm start          # Serve the production build
```

## Preparing a Vercel deployment

This repository is prepared as a Next.js App Router project with the default build output. After reviewing the repository and authorizing deployment separately:

1. Import the GitHub repository into Vercel and use the repository root as the Root Directory.
2. Add the required server-only provider keys and the Supabase URL/publishable key in Vercel Project Settings → Environment Variables. Add `NEXT_PUBLIC_CONTACT_EMAIL` if a real contact address is ready.
3. Set optional `GEMINI_MODEL`, `GROQ_MODEL`, and embedding variables only when overriding the code defaults. Keep all provider credentials server-only.
4. Configure Supabase Auth production redirect URLs if sign-in is enabled.
5. Apply reviewed database migrations to the intended Supabase project separately; deployments do not run them.
6. Run a production build and verify live authentication, RLS, catalog, storage, AI provider limits, and verified knowledge retrieval before launch.

No Vercel deployment is performed by this project setup.

## Demo and safety notes

- Demo catalogue records are unpublished, unavailable, unverified, and not for sale. Displayed demo prices are illustrative.
- Product photos are unbranded stock-photo concept mockups; they do not depict manufactured VEDORA goods. Each image carries a visible concept/not-for-sale label.
- Checkout does not process payments or create real orders.
- Uploaded images are prepared in the browser and sent only when submitted for analysis; the app does not persist them.
- VEDA AI provides educational information, not diagnosis or treatment. It must not delay urgent medical care.
