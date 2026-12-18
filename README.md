# SupportDesk

A small full-stack support-request workspace. Create a ticket, find it again, and move it through a clear lifecycle without silently overwriting another person's change.

**Stack:** Node.js 24 · Express 5 · MongoDB · React 19 / JSX · JavaScript · HTML/CSS · Vite 8

![SupportDesk browser walkthrough](docs/screenshots/desktop.jpg)

## Run locally

Prerequisites: **Node.js 24** with npm, and a local **MongoDB Community Server 8 or 9**. The repository includes a lockfile; it does not include dependencies, MongoDB binaries, or database files.

From the project root, install dependencies:

```powershell
npm ci
```

In a separate PowerShell terminal, keep a dedicated local MongoDB process running:

```powershell
.\scripts\start-mongo.ps1 -MongoExecutable "C:\Program Files\MongoDB\Server\9.0\bin\mongod.exe"
```

Use your actual MongoDB executable path. If `mongod` is on PATH, simply run `.\scripts\start-mongo.ps1`. The script uses this project's ignored `data/mongo/` directory, port **27028**, and loopback only. It does not change an installed MongoDB service or reuse its database directory. Stop the process with Ctrl+C when finished.

On Linux/macOS, the equivalent separate terminal is:

```sh
mkdir -p data/mongo
mongod --dbpath ./data/mongo --port 27028 --bind_ip 127.0.0.1
```

In the first terminal:

```powershell
npm run seed
npm run build
npm start
```

Open **http://127.0.0.1:8088/**. The Express server serves both the API and the built React app. Seeding is explicit and repeatable: it inserts eight sample tickets if absent, preserves existing tickets, and does not reset statuses.

Optional: copy `.env.example` to `.env` and adjust `MONGODB_URI`, `MONGODB_DB`, or `PORT`. Keep `.env` private. Defaults already match the commands above. If port 27028 is occupied, choose a different port for both the MongoDB command and `MONGODB_URI`; do not start a second server on the same data directory.

For frontend development, run `npm run dev:server` and `npm run dev:client` in separate terminals after starting MongoDB. Open http://127.0.0.1:5174/. Vite proxies `/api` to port 8088; adjust `client/vite.config.js` if you change that API port. Run commands from the repository root.

## Walkthrough

1. Create a request using synthetic details, such as **Demo report access needs review / Avery Demo**. Its initial state is Open.
2. Search by `Avery`, filter by High priority, and open the request details.
3. Click **Start working**, then **Resolve request**. Show the activity timeline and revision number. Reopen the request if more work is needed.
4. Open the same ticket in two browser tabs. Change it in the first, then try a change in the second. The second tab displays a conflict and asks you to refresh; its old revision cannot overwrite the first change.

Summary cards count the whole workspace; table totals reflect the current search/filters. Dates are stored as UTC instants and displayed in Toronto time. Search checks title and requester name, treating punctuation literally.

## Structure and request flow

```text
package.json + package-lock.json   npm workspaces, commands, reproducible dependencies
server/src/index.js               startup and dependency wiring
server/src/database.js            MongoDB connection and indexes
server/src/app.js                 Express routes and HTTP error mapping
server/src/domain.js              input validation and allowed transitions
server/src/service.js             business operations and conflicts
server/src/repository.js          MongoDB queries and atomic updates
server/src/seed.js                non-destructive synthetic demo seed
server/test/tickets.test.js        real HTTP + MongoDB integration tests
client/index.html                 browser document and React entry script
client/src/main.jsx               mount React
client/src/App.jsx                workspace, filters, details, create dialog
client/src/api.js                 fetch and API error handling
client/src/styles.css             desktop and narrow-screen layouts
scripts/start-mongo.ps1           dedicated local MongoDB process
docs/                            API documentation and examples
```

```mermaid
flowchart LR
  UI[React form / controls] --> HTTP[Express routes]
  HTTP --> Service[TicketService]
  Service --> Repo[TicketRepository]
  Repo --> Mongo[(MongoDB ticket document)]
  Mongo --> Repo --> Service --> HTTP --> UI
```

The repository and service receive their dependencies explicitly through constructors. There is one implementation of each; extra interface layers would add little here. The browser uses native `fetch`; the backend uses the official MongoDB Node.js driver.

## Business rules

- Allowed transitions: `open → in_progress`, `in_progress → open/resolved`, `resolved → open`.
- Creating a ticket always assigns `open`, revision `0`, and a creation event on the server. Clients cannot submit those fields.
- Updates require the revision the browser read. A single `findOneAndUpdate` matches both id and revision, then sets status/time, increments revision, and appends history atomically. Exactly one writer can update a given revision.
- A stale revision returns `409 STALE_VERSION`; an invalid workflow step returns `409 INVALID_TRANSITION`. Neither appends history.
- There is no delete action. Duplicate titles are permitted because separate requests may describe the same issue. Create requests have no idempotency key; a retry after an uncertain network outcome can create another ticket. This is a documented limitation, not an exactly-once guarantee.

See the [API](docs/api.md) and [design notes](docs/design.md).

## Verification

With the dedicated MongoDB process running:

```powershell
npm test
npm run build
```

Tests create a randomly named `supportdesk_test_<uuid>` database and clean up only that database. They never use `MONGODB_DB` or delete the demo database. `TEST_MONGODB_URI` can point to a disposable local/CI MongoDB instance. The GitHub workflow supplies a MongoDB 8.0 service and builds the React client after running the tests. 

## Scope and limits

This is a local, single-workspace demo. It has no login, permissions, staff assignment, attachments, email delivery, SLA engine, or cloud deployment. The API binds to loopback, but any local process that can reach the port can use it. Do not expose it publicly with real customer data. No paid cloud resources are created.

History is embedded for a small portfolio dataset. It is unbounded and would need a limit or a different storage model for long-lived production tickets. Literal substring search and offset pagination suit the small dataset; do not infer large-scale search performance from this demo. The global-summary aggregation is designed for clarity, not a claim of production tuning.

## Project scope

This is an AI-assisted portfolio project for local use with sample data.
