# Design decisions

## One useful workflow

The scope is creating, finding, and progressing a request. React displays state and sends actions; the server owns validation, initial status, lifecycle rules, and history. Hiding a button in the browser does not enforce a business rule, so the same rule is checked in the service.

## Constructor dependencies

`index.js` connects MongoDB, obtains `TicketRepository`, constructs `TicketService(repository)`, and passes the service into `createApp(service)`. This makes responsibility and dependency direction visible. JavaScript classes are used where a stable dependency belongs to an instance; validation uses ordinary functions.

## Concurrency without a multi-document transaction

A ticket contains status, version, and history. The service reads and validates the requested transition. The repository then updates with `{_id, version: expectedVersion}`. MongoDB performs `$set`, `$inc`, and `$push` on that document atomically. If another writer wins between the read and write, the filter no longer matches and the loser receives a conflict. Updating only by id would allow a stale browser to overwrite a newer change.

The history entry records the transition, not a verified human identity. No user authentication exists. This is not a general audit/compliance system.

## Document model and indexes

MongoDB is appropriate for this deliberately small aggregate because the history belongs to one request and updates together with its state. This is a modelling choice, not a claim that MongoDB is generally better than SQL. The previous Java project demonstrates relational modelling instead.

Indexes support status/newest ordering and newest ordering; a sparse unique demoKey index makes the sample seed repeatable. List uses a facet to return a filtered page, filtered count, and global summary. The facet over the collection and case-insensitive substring regex can scan; these indexes are not a claim that every listing/filter is index-only. Larger datasets need measured query plans, different search/pagination, and bounded history.

## Browser behaviour

Inputs use real labels and native form validation. Server validation remains mandatory. List/detail requests use AbortController to avoid a slow, obsolete response replacing newer state. Mutation buttons disable while saving. A conflict remains visible until refresh. The native dialog supports keyboard focus and Escape; no browser confirmation popup is used. Small screens place details below the list.

## Deliberate limits

No login, attachments, assignment, payments, public deployment, websocket syncing, or exactly-once ticket creation. Two tabs learn about a conflict on update or explicit refresh; this is not real-time collaboration. A next extension should address one concrete need and include its own verification.
