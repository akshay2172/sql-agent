# SQL Agent

Based on [DSensei by empower-ai](https://github.com/empower-ai/sql-agent). One web server serves the React interface and authenticated API. The API uses the TypeScript query cycle extracted from the original agent in `src/agent/`, with a separate source and conversation for each user. The web package in `studio/` contains the UI, server and tests.

## Run from the repository root

Use Node.js 24 and follow the [setup guide](studio/README.md). For an existing installation that lacks migration 002, keep your original STUDIO_KEY and apply [migration 002](studio/supabase/migrations/202612290002_sources.sql) once in the same Supabase project. The server reads `.env` and then `studio/.env`. Settings in the latter take precedence over the root file. Environment variables set in the shell take precedence over both.

```cmd
npm run setup
npm test
npm run prod
```

Open http://localhost:3000, select a source, and ask a question. Review the assumptions, change them and choose **Regenerate SQL**, or edit and run the SQL directly. Regeneration can make up to three OpenRouter calls. Manually supplied SQL runs once without model assistance.

## How the application works

- `studio/server.js` verifies the Supabase session, loads the owner's encrypted source, retrieves recent history for the thread and saves the result metadata.
- `src/agent/query-cycle.ts` parses assumptions and SQL and manages automatic correction. The web API validates every SQL attempt before execution.
- `studio/engine.js` handles OpenRouter, schema retrieval, uploads, SQLite and PostgreSQL. `src/datasource/reporting.mjs` handles approved database targets and per-request MySQL and BigQuery connections.
