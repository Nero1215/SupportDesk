import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { MongoClient, ObjectId } from 'mongodb';
import { TicketRepository } from '../src/repository.js';
import { TicketService } from '../src/service.js';
import { createApp } from '../src/app.js';

const uri = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27028';
// This run owns this randomly named database; never use the demo database for cleanup.
const databaseName = `supportdesk_test_${randomUUID().replaceAll('-', '')}`;
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
let database, repository, server, base;
const valid = overrides => ({ title: 'Cannot open sample report', description: 'The sample report stops loading after selecting the date.',
  requesterName: 'Alex Demo', priority: 'medium', category: 'technical', ...overrides });

before(async () => {
  await client.connect();
  database = client.db(databaseName);
  repository = new TicketRepository(database);
  await repository.prepare();
  server = createApp(new TicketService(repository)).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}/api`;
});
beforeEach(async () => { await repository.collection.deleteMany({}); });
after(async () => {
  if (server) { server.closeIdleConnections(); await new Promise(resolve => server.close(resolve)); }
  if (database && /^supportdesk_test_[a-f0-9]{32}$/.test(databaseName)) await database.dropDatabase();
  await client.close();
});

async function api(path, method = 'GET', body) {
  const response = await fetch(base + path, { method,
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
  return { status: response.status, body: await response.json() };
}
async function create(overrides) { return (await api('/tickets', 'POST', valid(overrides))).body; }

test('create trims input, sets server-owned state and persists a creation event', async () => {
  const response = await api('/tickets', 'POST', valid({ title: '  A trimmed sample title  ' }));
  assert.equal(response.status, 201);
  assert.equal(response.body.title, 'A trimmed sample title');
  assert.equal(response.body.status, 'open');
  assert.equal(response.body.version, 0);
  assert.deepEqual(response.body.history.map(event => [event.from, event.to]), [[null, 'open']]);
  assert.ok(!Number.isNaN(Date.parse(response.body.createdAt)));
  assert.equal((await api(`/tickets/${response.body.id}`)).body.title, response.body.title);
});

test('invalid fields, injected objects and client-owned status are rejected without writing', async () => {
  for (const fields of [{ title: '   ' }, { description: 'short' }, { requesterName: 'X' },
    { priority: 'urgent' }, { category: 'unknown' }, { title: { $ne: null } }, { status: 'resolved' }]) {
    const response = await api('/tickets', 'POST', valid(fields));
    assert.equal(response.status, 400, JSON.stringify(fields));
    assert.equal(response.body.error.code, 'INVALID_INPUT');
  }
  assert.equal(await repository.collection.countDocuments(), 0);
});

test('status and priority filters combine; pagination has stable non-overlapping results', async () => {
  for (let i = 0; i < 8; i++) await create({ title: `Sample request ${i}`, priority: i < 7 ? 'high' : 'low' });
  const first = (await api('/tickets?status=open&priority=high&page=1&limit=3')).body;
  const second = (await api('/tickets?status=open&priority=high&page=2&limit=3')).body;
  assert.equal(first.total, 7);
  assert.equal(first.pages, 3);
  assert.equal(first.items.length, 3);
  assert.equal(new Set([...first.items, ...second.items].map(item => item.id)).size, 6);
  assert.equal(first.summary.open, 8); // Summary is workspace-wide, not filtered.
  assert.equal((await api('/tickets?page=99')).body.items.length, 0);
});

test('search treats regular-expression characters literally and searches the requester too', async () => {
  await create({ title: '[VIP] Report access', requesterName: 'Morgan Demo' });
  await create({ title: 'Other report access' });
  assert.equal((await api('/tickets?q=%5BVIP%5D')).body.total, 1);
  assert.equal((await api('/tickets?q=morgan')).body.total, 1);
  assert.equal((await api('/tickets?q=.*')).body.total, 0);
});

test('bad pagination, repeated filters and unknown query operators are rejected', async () => {
  for (const query of ['page=0', 'page=1.5', 'limit=51', 'status=unknown', 'status=open&status=resolved', '%24where=true', 'q=%7B%22%24ne%22%3Anull%7D&limit=-1']) {
    assert.equal((await api(`/tickets?${query}`)).status, 400, query);
  }
});

test('allowed lifecycle keeps each history event and revision in the same document', async () => {
  let ticket = await create();
  for (const status of ['in_progress', 'resolved', 'open']) {
    const response = await api(`/tickets/${ticket.id}/status`, 'PATCH', { status, version: ticket.version });
    assert.equal(response.status, 200);
    ticket = response.body;
  }
  assert.equal(ticket.version, 3);
  assert.equal(ticket.history.length, 4);
  assert.equal(ticket.status, 'open');
  assert.deepEqual(ticket.history.map(event => event.to), ['open', 'in_progress', 'resolved', 'open']);
});

test('skipping a workflow step and repeating the current state do not change history', async () => {
  const ticket = await create();
  for (const status of ['resolved', 'open']) {
    const response = await api(`/tickets/${ticket.id}/status`, 'PATCH', { status, version: 0 });
    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, 'INVALID_TRANSITION');
  }
  const stored = (await api(`/tickets/${ticket.id}`)).body;
  assert.equal(stored.version, 0);
  assert.equal(stored.history.length, 1);
});

test('stale browser revision is rejected and can recover after a fresh read', async () => {
  const ticket = await create();
  await api(`/tickets/${ticket.id}/status`, 'PATCH', { status: 'in_progress', version: 0 });
  const stale = await api(`/tickets/${ticket.id}/status`, 'PATCH', { status: 'resolved', version: 0 });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error.code, 'STALE_VERSION');
  const fresh = (await api(`/tickets/${ticket.id}`)).body;
  assert.equal((await api(`/tickets/${ticket.id}/status`, 'PATCH', { status: 'resolved', version: fresh.version })).status, 200);
});

test('12 simultaneous updates of one revision produce exactly one change and one event', async () => {
  const ticket = await create();
  const responses = await Promise.all(Array.from({ length: 12 }, () => api(`/tickets/${ticket.id}/status`, 'PATCH', { status: 'in_progress', version: 0 })));
  assert.equal(responses.filter(item => item.status === 200).length, 1);
  assert.equal(responses.filter(item => item.status === 409 && item.body.error.code === 'STALE_VERSION').length, 11);
  const stored = (await api(`/tickets/${ticket.id}`)).body;
  assert.equal(stored.version, 1);
  assert.equal(stored.history.length, 2);
  assert.equal(stored.status, 'in_progress');
});

test('missing ids, malformed ids and invalid versions return actionable errors', async () => {
  assert.equal((await api(`/tickets/${new ObjectId()}`)).status, 404);
  assert.equal((await api('/tickets/not-an-id')).status, 400);
  const ticket = await create();
  for (const version of [-1, '0', 1.2, null]) {
    assert.equal((await api(`/tickets/${ticket.id}/status`, 'PATCH', { status: 'in_progress', version })).status, 400);
  }
});

test('malformed JSON, oversized bodies and unknown API routes return JSON errors', async () => {
  const broken = await fetch(base + '/tickets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
  assert.equal(broken.status, 400);
  assert.equal((await broken.json()).error.code, 'INVALID_JSON');
  assert.equal((await api('/tickets', 'POST', valid({ description: 'x'.repeat(18000) }))).status, 413);
  assert.equal((await api('/missing')).status, 404);
});

test('a second independent MongoDB connection reads the persisted ticket and history', async () => {
  const ticket = await create();
  await api(`/tickets/${ticket.id}/status`, 'PATCH', { status: 'in_progress', version: 0 });
  const secondClient = new MongoClient(uri);
  try {
    await secondClient.connect();
    const secondRepository = new TicketRepository(secondClient.db(databaseName));
    const stored = await secondRepository.find(ticket.id);
    assert.equal(stored.title, ticket.title);
    assert.equal(stored.history.length, 2);
    assert.equal(stored.version, 1);
  } finally { await secondClient.close(); }
});
