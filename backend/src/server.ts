import http from 'http';
import { env } from './config/env';
import { createApp } from './app';
import { connectDatabase, prisma } from './services/prisma';
import { coordination } from './services/redis';
import { createSocketServer } from './socket';

async function bootstrap() {
  await connectDatabase();
  await coordination.init();

  const app = createApp();
  const httpServer = http.createServer(app);
  createSocketServer(httpServer);

  httpServer.listen(env.PORT, env.HOST, () => {
    console.log(
      `[GlassBoard] API & Socket.IO server listening on http://${env.HOST}:${env.PORT} (${env.NODE_ENV})`,
    );
  });

  const shutdown = async (signal: string) => {
    console.log(`[GlassBoard] Received ${signal}, shutting down gracefully...`);
    httpServer.close(async () => {
      await coordination.close();
      await prisma.$disconnect().catch(() => undefined);
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[GlassBoard] Fatal startup error:', err);
  process.exit(1);
});
