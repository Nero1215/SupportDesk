# HTTP API

Base: `http://127.0.0.1:8088/api`. JSON requests and responses. Data is synthetic; no authentication is implemented. Object ids are 24 hexadecimal characters. UTC dates use ISO 8601 strings.

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | process liveness; does not separately ping MongoDB |
| GET | `/tickets` | search/filter/page and workspace summary |
| GET | `/tickets/:id` | full detail, history, current version |
| POST | `/tickets` | create a request |
| PATCH | `/tickets/:id/status` | change state with expected version |

## Create

```json
{
  "title": "Cannot open sample report",
  "description": "The report stops loading after selecting the date.",
  "requesterName": "Alex Demo",
  "priority": "medium",
  "category": "technical"
}
```

Returns `201` with a ticket containing `id`, input fields, `status: "open"`, `version: 0`, `createdAt`, `updatedAt`, and `history: [{from: null, to: "open", at: "..."}]`.

Title: 5–100 trimmed characters. Description: 10–2000. Requester name: 2–60. Priority: `low/medium/high`. Category: `technical/access/billing/other`. Unknown fields and object-valued text are rejected. Maximum JSON body: 16 KiB.

## List

`GET /tickets?q=alex&status=open&priority=medium&page=1&limit=6`

- `q`: optional, max 80 characters, literal case-insensitive title/requester substring.
- `status`, `priority`: optional, same enumerations as above; empty means all.
- `page`: 1–10000, default 1. `limit`: 1–50, default 6.
- Sorted newest first, then by id for ties. Offset pagination is not a frozen snapshot across multiple requests.
- Unknown/repeated query fields are rejected. Query input is never passed directly as a MongoDB filter.

Response: `{items: [...], total, page, limit, pages, summary: {open, in_progress, resolved}}`. Items omit description/history. `total` and `pages` use the filters; `summary` counts the whole workspace. An empty result has `pages: 0` and an empty items array.

## Change status

```json
{"status": "in_progress", "version": 0}
```

`PATCH /tickets/:id/status` returns `200` with the updated full ticket. A non-negative integer version is required. Refresh via GET after a stale-version conflict, then decide whether the intended action still makes sense.

## Errors

```json
{"error": {"code": "STALE_VERSION", "message": "This ticket changed. Refresh it before trying again."}}
```

| Status | Codes |
|---|---|
| 400 | `INVALID_INPUT`, `INVALID_ID`, `INVALID_JSON` |
| 404 | `NOT_FOUND` |
| 409 | `STALE_VERSION`, `INVALID_TRANSITION` |
| 413 | `BODY_TOO_LARGE` |
| 500 | `INTERNAL_ERROR` (no stack traces sent to browser) |

Validation errors may include `error.field`. No automatic client retry is performed on POST or PATCH.
