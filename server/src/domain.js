export const STATUSES = ['open', 'in_progress', 'resolved'];
export const PRIORITIES = ['low', 'medium', 'high'];
export const CATEGORIES = ['technical', 'access', 'billing', 'other'];
export const TRANSITIONS = {
  open: ['in_progress'],
  in_progress: ['open', 'resolved'],
  resolved: ['open']
};

export class AppError extends Error {
  constructor(status, code, message, field) {
    super(message);
    this.status = status;
    this.code = code;
    this.field = field;
  }
}

function objectBody(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(400, 'INVALID_INPUT', 'Send a JSON object.');
  }
  if (Object.keys(body).some(key => !allowed.includes(key))) {
    throw new AppError(400, 'INVALID_INPUT', 'The request contains an unknown field.');
  }
}

function text(value, field, min, max) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    throw new AppError(400, 'INVALID_INPUT', `${field} must contain ${min}–${max} characters.`, field);
  }
  return value.trim();
}

function choice(value, field, allowed) {
  if (!allowed.includes(value)) {
    throw new AppError(400, 'INVALID_INPUT', `Choose a valid ${field}.`, field);
  }
  return value;
}

export function ticketInput(body) {
  objectBody(body, ['title', 'description', 'requesterName', 'priority', 'category']);
  return {
    title: text(body.title, 'title', 5, 100),
    description: text(body.description, 'description', 10, 2000),
    requesterName: text(body.requesterName, 'requesterName', 2, 60),
    priority: choice(body.priority, 'priority', PRIORITIES),
    category: choice(body.category, 'category', CATEGORIES)
  };
}

export function transitionInput(body) {
  objectBody(body, ['status', 'version']);
  choice(body.status, 'status', STATUSES);
  if (!Number.isSafeInteger(body.version) || body.version < 0) {
    throw new AppError(400, 'INVALID_INPUT', 'version must be a non-negative integer.', 'version');
  }
  return { status: body.status, version: body.version };
}

export function listInput(query) {
  if (Object.keys(query).some(key => !['q', 'status', 'priority', 'page', 'limit'].includes(key))) {
    throw new AppError(400, 'INVALID_INPUT', 'Unknown filter.');
  }
  const result = { q: '', status: '', priority: '', page: 1, limit: 6 };
  if (query.q !== undefined) {
    if (typeof query.q !== 'string' || query.q.length > 80) {
      throw new AppError(400, 'INVALID_INPUT', 'Search must be at most 80 characters.', 'q');
    }
    result.q = query.q.trim();
  }
  for (const field of ['status', 'priority']) {
    if (query[field] !== undefined && query[field] !== '') {
      result[field] = choice(query[field], field, field === 'status' ? STATUSES : PRIORITIES);
    }
  }
  for (const field of ['page', 'limit']) {
    if (query[field] !== undefined) {
      const value = query[field];
      const maximum = field === 'page' ? 10000 : 50;
      if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || Number(value) > maximum) {
        throw new AppError(400, 'INVALID_INPUT', `${field} must be between 1 and ${maximum}.`, field);
      }
      result[field] = Number(value);
    }
  }
  return result;
}
