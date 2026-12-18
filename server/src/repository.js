import { ObjectId } from 'mongodb';
import { AppError } from './domain.js';

function objectId(id) {
  if (!/^[a-f\d]{24}$/i.test(id)) throw new AppError(400, 'INVALID_ID', 'Invalid ticket id.');
  return new ObjectId(id);
}

export function ticketView(document) {
  if (!document) return null;
  const { _id, ...ticket } = document;
  return { id: _id.toHexString(), ...ticket };
}

export class TicketRepository {
  constructor(database) {
    this.collection = database.collection('tickets');
  }

  async prepare() {
    await this.collection.createIndex({ status: 1, createdAt: -1, _id: -1 });
    await this.collection.createIndex({ createdAt: -1, _id: -1 });
    await this.collection.createIndex({ demoKey: 1 }, { unique: true, sparse: true });
  }

  async insert(ticket) {
    const result = await this.collection.insertOne(ticket);
    return ticketView({ ...ticket, _id: result.insertedId });
  }

  async find(id) {
    return ticketView(await this.collection.findOne({ _id: objectId(id) }));
  }

  async list({ q, status, priority, page, limit }) {
    const filter = {};
    if (status) filter.status = status;
    if (priority) filter.priority = priority;
    if (q) {
      // Escape user text: search is literal, never a user-supplied regular expression.
      const literal = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = ['title', 'requesterName'].map(field => ({ [field]: { $regex: literal, $options: 'i' } }));
    }
    const [result] = await this.collection.aggregate([
      { $facet: {
        items: [{ $match: filter }, { $sort: { createdAt: -1, _id: -1 } },
          { $skip: (page - 1) * limit }, { $limit: limit }, { $project: { description: 0, history: 0, demoKey: 0 } }],
        count: [{ $match: filter }, { $count: 'total' }],
        summary: [{ $group: { _id: '$status', count: { $sum: 1 } } }]
      } }
    ]).toArray();
    const total = result.count[0]?.total ?? 0;
    const summary = { open: 0, in_progress: 0, resolved: 0 };
    for (const item of result.summary) summary[item._id] = item.count;
    return { items: result.items.map(ticketView), total, page, limit,
      pages: Math.ceil(total / limit), summary };
  }

  async changeStatus(id, expectedVersion, status, event) {
    const updated = await this.collection.findOneAndUpdate(
      { _id: objectId(id), version: expectedVersion },
      { $set: { status, updatedAt: event.at }, $inc: { version: 1 }, $push: { history: event } },
      { returnDocument: 'after' }
    );
    return ticketView(updated);
  }
}
