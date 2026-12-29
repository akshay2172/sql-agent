# SQL Agent Studio

Studio runs from the repository root. Use Node.js 24 and configure Supabase and OpenRouter.

## Upgrading from studio/

Keep your existing studio/.env and its STUDIO_KEY. Back up any old root .env outside the repository, then copy studio/.env to .env at the root. Run npm ci and npm run prod. Skip the fresh setup and migration if you already configured Studio.


## Local setup on Windows

Use Node 24 LTS. From the repository root in Command Prompt:

```cmd
npm ci
copy .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

1. Save that random hex string as STUDIO_KEY in .env. Keep it private and backed up. Changing it makes previously saved connections and imports unreadable.
2. In a dedicated Supabase project with email/password sign-in enabled, run the contents of supabase/migrations/202612290001_studio.sql once in SQL Editor. Set Auth Site URL to http://localhost:3000 for local email confirmation. Use the project's Connect dialog for SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. No service-role key is needed.
3. Set LLM_API_KEY and LLM_MODEL in .env. Keep the OpenRouter key server-side. No API keys belong in Git.
4. Stop the old server on port 3000. Run npm run prod and open http://localhost:3000. Sign up, confirm your email if prompted, and sign in. Choose Add data → Sample and ask “Show revenue by product, calculated as quantity times price”. Expect Phone 440000, Laptop 400000 and Tablet 120000. Pin the result and run it again from Dashboard.
5. For the original PostgreSQL example run docker start dsensei-db. Use Add data → PostgreSQL, the default target, and the password for the read-only analyst role. No separate PostgreSQL server is required for file or sample mode.

## Data handling and scope

- PG_TARGETS is an operator-controlled comma-separated list of exact host:port/database/user entries. Only approve trusted read-only reporting roles. Remote hosts require verified TLS. Localhost refers to the server. Use a separate analytics database, never your Supabase application database. Only the first 200 public tables/views are loaded.
- CSV and XLSX use the first sheet, first row as unique headers, 5000 data rows, 50 columns, 2 MB file and JSON request limits. All file queries use an in-memory SQLite table named sales. Check normalized headers and inferred types in Schema. Large workbooks and complex formulas are outside this prototype's scope.
- Source credentials and uploaded rows are encrypted on the server before storage in Supabase. Questions, SQL and timings persist under per-user row policies. Dashboard pins save queries, not result snapshots. The interface shows the latest 500 questions per source. Removing a source cascades to its history.
- The model receives the question, up to four recent question/SQL pairs and up to twelve tables ranked by keyword overlap. Result rows and connection secrets are excluded from the model request. This version uses lexical retrieval, not vector embeddings. Avoid sensitive questions and SQL literals.
- Only a subset of SELECT is accepted. Use simple joins on PostgreSQL, basic aggregates and direct column references. Charts support two-column nonnegative measures with 2–30 rows. CSV exports the displayed rows (up to 200). Use the read-only database role even with query checks.
- Local prototype. Review database privileges, resource limits, network access, quotas and privacy before hosting. This version supports PostgreSQL and file imports.

## Checks

npm test runs offline checks. npm run benchmark sends five sample questions to OpenRouter and reports result matches and latency. This consumes provider quota. npm start serves the most recent build.

## Optional Docker build

From the repository root run `docker build -t sql-agent-studio .` and `docker run --rm --env-file .env -p 127.0.0.1:3000:3000 sql-agent-studio`. Use Sample or File to begin. The default 127.0.0.1 PostgreSQL target is for a native Node process, as the container has its own loopback.

## Attribution

This project grew out of [DSensei by empower-ai](https://github.com/empower-ai/sql-agent). The earlier application remains in Git history. See [GPL-3.0](LICENSE).
