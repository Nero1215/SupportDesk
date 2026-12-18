import { AppError, TRANSITIONS, ticketInput, transitionInput, listInput } from './domain.js';

export class TicketService {
  constructor(repository, clock = () => new Date()) {
    this.repository = repository;
    this.clock = clock;
  }

  list(query) {
    return this.repository.list(listInput(query));
  }

  async get(id) {
    const ticket = await this.repository.find(id);
    if (!ticket) throw new AppError(404, 'NOT_FOUND', 'This ticket does not exist.');
    return ticket;
  }

  async create(body) {
    const input = ticketInput(body);
    const at = this.clock();
    return this.repository.insert({ ...input, status: 'open', version: 0,
      createdAt: at, updatedAt: at, history: [{ from: null, to: 'open', at }] });
  }

  async transition(id, body) {
    const { status, version } = transitionInput(body);
    const current = await this.get(id);
    if (current.version !== version) {
      throw new AppError(409, 'STALE_VERSION', 'This ticket changed. Refresh it before trying again.');
    }
    if (!TRANSITIONS[current.status].includes(status)) {
      throw new AppError(409, 'INVALID_TRANSITION', `Cannot move from ${current.status} to ${status}.`);
    }
    const changed = await this.repository.changeStatus(id, version, status,
      { from: current.status, to: status, at: this.clock() });
    if (!changed) throw new AppError(409, 'STALE_VERSION', 'This ticket changed. Refresh it before trying again.');
    return changed;
  }
}
