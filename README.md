# SQL Agent

Ask questions about your data in plain English. SQL Agent turns a question into SQL, shows the assumptions it made, runs the query, and shows the result as a table or chart.

It is based on [DSensei by empower-ai](https://github.com/empower-ai/sql-agent).

## Features

- Connect a sample dataset, a CSV or XLSX file, or a PostgreSQL, MySQL or BigQuery database.
- Review the assumptions before the SQL runs. Change them and regenerate the SQL, or edit the SQL directly in the CodeMirror editor.
- See the result as a table or a chart. Copy the result or export it as CSV.
- Pin a question to the Dashboard and run it again later.
- Each user has their own sources and history. Sign-in and data storage use Supabase.

## Requirements

- Node.js 24 (LTS).
- A Supabase project with email/password sign-in enabled.
- An OpenRouter API key and model name.
- Optional: PostgreSQL, MySQL 8 or BigQuery, for the reporting database sources.

## Setup on Windows

Run all commands from the repository root.

```cmd
npm run setup
copy studio\.env.example studio\.env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

1. Put the random hex string in `studio/.env` as `STUDIO_KEY`. Keep it private and back it up. If it changes, saved connections and uploaded rows cannot be read again.
2. In Supabase SQL Editor, run [001](studio/supabase/migrations/202612290001_studio.sql) and then [002](studio/supabase/migrations/202612290002_sources.sql). Set the Auth Site URL to `http://localhost:3000`.
3. Fill `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the Supabase Connect dialog. No service-role key is needed.
4. Set `LLM_API_KEY` and `LLM_MODEL` in `studio/.env`. Keep the key on the server. Do not commit keys or `.env` files.
5. Run `npm run prod` and open <http://localhost:3000>. Sign up, confirm your email if asked, and sign in.
6. Choose **Add data** and then **Sample**. Ask: *Show revenue by product, calculated as quantity times price*. The result is Phone 440000, Laptop 400000 and Tablet 120000.

### Existing installs

Keep your original Supabase project and `STUDIO_KEY`. If you ran only migration 001, apply [002](studio/supabase/migrations/202612290002_sources.sql) once. It adds MySQL and BigQuery as source types and an optional assumptions field for history. It keeps existing rows.

## Environment variables

The server reads `.env` in the root, then `studio/.env`. Values in `studio/.env` win. Shell variables win over both.

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | URL of your Supabase project. |
| `SUPABASE_PUBLISHABLE_KEY` | Public Supabase key. Safe for the browser. |
| `STUDIO_KEY` | Random secret. Encrypts source credentials and uploaded rows on the server. |
| `LLM_API_KEY` | OpenRouter API key. Server only. |
| `LLM_MODEL` | OpenRouter model name. |
| `PORT` | HTTP port. Default is 3000. |
| `PG_TARGETS` | Approved PostgreSQL targets. Example: `127.0.0.1:5432/salesdb/analyst`. |
| `MYSQL_TARGETS` | Approved MySQL 8 targets. Example: `127.0.0.1:3306/salesdb/analyst`. |
| `BQ_TARGETS` | Approved BigQuery targets. Example: `project-id/dataset_id/reader@project-id.iam.gserviceaccount.com`. |

Target lists contain no passwords. Use comma-separated entries. Use credentials that can only read the tables you need.

## Scripts

Run these from the root. The scripts in `studio/package.json` forward to the root, so they also work from `studio/`.

| Command | What it does |
| --- | --- |
| `npm run setup` | Installs packages with `npm ci`. |
| `npm run prod` | Builds the UI and starts the server. |
| `npm run build` | Builds the UI into `studio/dist`. |
| `npm start` | Starts the server without a new build. |
| `npm test` | Runs the offline tests. |
| `npm run benchmark` | Sends five sample questions to OpenRouter and reports match and latency. This uses quota. |

## Data sources

- **Sample** - a small built-in sales dataset. No database is needed.
- **File** - upload a CSV or XLSX file. The first sheet is used, the first row is the header, up to 5000 data rows and 50 columns. The file size limit is 2 MB. File queries run in an in-memory SQLite table named `sales`.
- **PostgreSQL** - set `PG_TARGETS` in `studio/.env` and restart. Remote hosts need verified TLS. Only the first 200 public tables and views are loaded.
- **MySQL 8** - set `MYSQL_TARGETS`. Supply the matching user name and password in **Add data**.
- **BigQuery** - set `BQ_TARGETS`. Supply the dataset ID and a service account JSON key. Each query has a 100 MB maximum bytes billed limit. Queries can cost money.

MySQL and BigQuery show up to 5000 columns. Use simple table names and portable SELECT syntax.

## Safety and limits

- Source credentials and uploaded rows are encrypted on the server before they are stored in Supabase. Questions, assumptions, SQL and timings are stored under per-user row rules.
- Dashboard pins save the query, not the result rows.
- The interface shows the latest 500 questions for each source.
- The model receives the question, assumptions, rejected SQL from retries, up to four recent question/SQL pairs, and up to twelve tables chosen by keyword match. Result rows and secrets are not sent to the model. Avoid sensitive text in questions.
- Only a subset of SELECT is accepted. Use simple joins on PostgreSQL, basic aggregates and direct column values.
- Charts need two columns with non-negative measures and 2 to 30 rows. CSV export saves the shown rows, up to 200.
- Questions are sent to OpenRouter. Answers may be wrong. Check each SQL query before you trust the result.
- This is a local prototype. Review database rights, limits, network access and privacy before hosting.

## How the code is organized

| Path | Role |
| --- | --- |
| `studio/server.js` | Web server. Checks the Supabase session, loads the user's source, and serves the API and the built UI. |
| `studio/engine.js` | Calls OpenRouter, loads schemas, handles file uploads, and runs SQL on SQLite and PostgreSQL. |
| `studio/app.jsx` | React interface: chat, assumptions, Dashboard, History and Schema. |
| `studio/QueryEditor.jsx` | SQL editor built on CodeMirror. |
| `studio/style.css` | Styles for the interface. |
| `src/agent/query-cycle.ts` | TypeScript logic for assumptions, SQL parsing and automatic correction. |
| `src/datasource/reporting.mjs` | Approved database targets and MySQL and BigQuery connections. |
| `studio/supabase/migrations/` | SQL migrations for Supabase tables and rules. |

The web server imports shared code from `src/`. Keep `src/` and `studio/` together.

## Docker

From the repository root:

```cmd
docker build -t sql-agent-studio .
docker run --rm --env-file studio/.env -p 127.0.0.1:3000:3000 sql-agent-studio
```

In a container, `127.0.0.1` is the container itself. Use a real host for `PG_TARGETS` and the other target lists.

## License

GPL-3.0. See [LICENSE](LICENSE).
