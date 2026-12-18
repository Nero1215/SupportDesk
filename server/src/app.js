import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AppError } from './domain.js';

export function createApp(service) {
  const app = express();
  app.disable('x-powered-by');
  app.set('query parser', 'simple');
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'no-referrer');
    res.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
    next();
  });
  app.use(express.json({ limit: '16kb' }));
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  app.get('/api/tickets', async (req, res) => res.json(await service.list(req.query)));
  app.get('/api/tickets/:id', async (req, res) => res.json(await service.get(req.params.id)));
  app.post('/api/tickets', async (req, res) => res.status(201).json(await service.create(req.body)));
  app.patch('/api/tickets/:id/status', async (req, res) => res.json(await service.transition(req.params.id, req.body)));
  app.use('/api', (req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Unknown API route.' } }));
  const frontend = fileURLToPath(new URL('../../client/dist/', import.meta.url));
  if (existsSync(frontend)) app.use(express.static(frontend));
  app.use((req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Page not found. Build the client first.' } }));
  app.use((error, req, res, next) => {
    if (error.type === 'entity.parse.failed') error = new AppError(400, 'INVALID_JSON', 'The JSON body is malformed.');
    if (error.type === 'entity.too.large') error = new AppError(413, 'BODY_TOO_LARGE', 'The request is too large.');
    if (error instanceof AppError) {
      return res.status(error.status).json({ error: { code: error.code, message: error.message, ...(error.field ? { field: error.field } : {}) } });
    }
    console.error('Request failed:', error.name);
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' } });
  });
  return app;
}
