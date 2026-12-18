import { connectDatabase } from './database.js';
import { TicketService } from './service.js';
import { createApp } from './app.js';

const port = Number(process.env.PORT || 8088);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be 1–65535.');
try {
  const { client, repository } = await connectDatabase();
  const server = createApp(new TicketService(repository)).listen(port, '127.0.0.1', () => {
    console.log(`SupportDesk: http://127.0.0.1:${port}/`);
  });
  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    server.close(async () => { await client.close(); process.exitCode = 0; });
    server.closeIdleConnections();
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  server.on('error', async error => {
    console.error('Server could not start:', error.code);
    await client.close();
    process.exitCode = 1;
  });
} catch (error) {
  console.error('Database connection failed. Start MongoDB and check MONGODB_URI.');
  console.error(error.name);
  process.exitCode = 1;
}
