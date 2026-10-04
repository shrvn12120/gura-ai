# Explore Guraidhoo AI Guide

Explore Guraidhoo is an AI concierge for visitors and residents of Guraidhoo, Maldives. People can ask questions in natural language to find local accommodations, food, activities, services, transport, and other island information. Answers are grounded in the directory data maintained by the council team.

## Use Cases

- Visitors can find guesthouses, restaurants, cafes, shops, excursions, and transport by describing what they need.
- Residents can quickly look up local services, contact details, directions, and island information.
- The council team can maintain directory listings, review listing submissions, publish notices, configure listing metadata, and inspect chat conversations.
- Local organizations can embed the chat assistant on their website using the provided widget script.

Example questions:

- “Show me guesthouses near the beach.”
- “Where can I get breakfast in Guraidhoo?”
- “How do I get to the health centre?”
- “What transport options are available?”

The assistant is scoped to Guraidhoo information. Results depend on the accuracy and completeness of the directory data; users should confirm time-sensitive details such as opening hours and availability with the business.

## Features

- Chat interface with conversation history stored in the browser.
- Semantic listing search using OpenAI embeddings and PostgreSQL with pgvector.
- AI response generation and question routing using Gemini, OpenAI, and JEV services.
- Admin tools for listings, listing approvals, notices, metadata configuration, and conversations.
- Image uploads through ImageKit when configured.
- Embeddable chat widget with configurable title, theme, color, and position.

## Technology

- Next.js App Router, React, and TypeScript
- Tailwind CSS and Radix-based UI components
- PostgreSQL with the pgvector extension
- Gemini, OpenAI, and JEV APIs
- JWT cookie authentication for the admin area

## Run Locally

### Prerequisites

- Node.js 20.9 or newer
- npm
- A PostgreSQL database with pgvector and the application schema provisioned
- API credentials for Gemini, OpenAI, and JEV

The application expects tables including `listings`, `query_embeddings`, `meta_configs`, and `notices`, as well as its session and conversation data. This project does not currently include the complete application schema or migrations. The neighboring `../ai-vector-db/init.sql` file creates a generic `documents` table only; it is not sufficient to run this application by itself.

### Install and start

From the `aiguide` project directory:

```bash
npm install
touch .env.local
```

Add the required environment variables below to `.env.local`, then run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). For a production build, run `npm run build` followed by `npm run start`. Run the linter with `npm run lint`.

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `PG_LOCAL` | Yes in development | PostgreSQL connection URL used when `NODE_ENV=development`. |
| `PG_DATABASE_URL` | Yes outside development | PostgreSQL connection URL used in production. |
| `GEMINI_API_KEY` | Yes | Gemini API access for chat responses. |
| `OPENAI_API_KEY` | Yes | OpenAI API access for embeddings and related features. |
| `JEV_API_URL` | Yes | JEV endpoint used for chat routing. |
| `JEV_API_KEY` | Yes | JEV API authentication and listing retrieval. |
| `ADMIN_AUTH_PASS` | Yes | Shared answer used to sign in at `/auth`. |
| `JWT_SECRET` | Yes | Secret used to sign and verify admin and listing-access tokens. Use a long, random value. |
| `ALLOWED_ORIGINS` | For cross-origin embeds | Comma-separated origin allowlist for chat requests, for example `https://example.org`. |
| `IMAGEKIT_PRIVATE_KEY` | For image uploads | Private ImageKit key; keep it server-side. |
| `IMAGEKIT_PUBLIC_KEY` | For image uploads | ImageKit public key. |
| `NEXT_PUBLIC_URL` | For admin metadata requests | Base URL used by the metadata configuration UI. |
| `NEXT_PUBLIC_APP_URL` | For public listing links | Public base URL used when generating listing links. |

Use the database URL for the environment you are running. Do not commit `.env.local` or expose private API keys in client-side code.

## Using the App

### Visitor chat

1. Open the home page.
2. Ask a specific question about Guraidhoo, such as a place to stay, a service, an activity, transport, or directions.
3. Follow the listing links, phone numbers, and map links in the response to contact the provider or get directions.
4. Use the chat controls to copy an answer, retry a response, or start a fresh conversation.

The assistant uses the available listing data to answer. It cannot guarantee live availability or make a reliable recommendation when the directory does not contain enough information.

### Admin

1. Open `/auth` and enter the answer configured as `ADMIN_AUTH_PASS`.
2. Use the admin navigation to manage listings and approvals, notices, metadata configurations, and conversations.
3. Add accurate listing descriptions, contact details, map coordinates, and images so the assistant can return useful results.

### Embed the chat widget

Add this script to the page where the widget should appear. Replace the example URL with the deployed app URL, and allow the host site in `ALLOWED_ORIGINS` when it differs from the app origin.

```html
<script
  src="https://ai.devemm.com/widget.js"
  data-url="https://ai.devemm.com"
  data-agent="guraidhoo"
  data-title="Explore Guraidhoo"
  data-subtitle="How can I help?"
  data-icon-color="#03fcb1"
  data-position="bottom-right"
  data-mode="light"
></script>
```

Supported positions are `bottom-left` and `bottom-right`; `data-mode` accepts `light` or `dark`.