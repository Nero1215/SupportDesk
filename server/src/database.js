import { MongoClient } from 'mongodb';
import { TicketRepository } from './repository.js';

export async function connectDatabase() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27028';
  const name = process.env.MONGODB_DB || 'supportdesk_demo';
  if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw new Error('Use a simple MongoDB database name.');
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    const repository = new TicketRepository(client.db(name));
    await repository.prepare();
    return { client, repository };
  } catch (error) {
    await client.close();
    throw error;
  }
}
