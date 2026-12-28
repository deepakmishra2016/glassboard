import Redis from 'ioredis';
import { env } from '../config/env';

export interface PresenceEntry {
  userId: string;
  socketId: string;
  status: 'ONLINE' | 'IN_LOBBY' | 'IN_GAME';
  roomCode?: string;
  updatedAt: number;
}

/**
 * Redis coordination service for presence, matchmaking queues, and Socket.IO scaling.
 * Gracefully falls back to in-memory structures if REDIS_URL is omitted or unreachable in local dev.
 */
class CoordinationService {
  private pubClient: Redis | null = null;
  private subClient: Redis | null = null;
  private connected = false;

  private memoryPresence = new Map<string, PresenceEntry>();

  async init(): Promise<void> {
    if (!env.REDIS_URL) {
      console.log('[Redis] No REDIS_URL configured — using in-memory coordination adapter.');
      return;
    }

    try {
      this.pubClient = new Redis(env.REDIS_URL, {
        maxRetriesPerRequest: 2,
        lazyConnect: true,
        retryStrategy: (times) => (times > 3 ? null : Math.min(times * 250, 1500)),
      });
      this.subClient = this.pubClient.duplicate();

      await this.pubClient.connect();
      await this.subClient.connect();
      this.connected = true;
      console.log('[Redis] Connected for presence, matchmaking & Socket.IO pub/sub.');
    } catch (err) {
      console.warn('[Redis] Unavailable, falling back to in-memory adapter:', (err as Error).message);
      this.pubClient?.disconnect();
      this.subClient?.disconnect();
      this.pubClient = null;
      this.subClient = null;
      this.connected = false;
    }
  }

  isRedisReady(): boolean {
    return this.connected && this.pubClient !== null && this.subClient !== null;
  }

  getAdapterClients(): { pubClient: Redis; subClient: Redis } | null {
    if (!this.isRedisReady()) return null;
    return { pubClient: this.pubClient!, subClient: this.subClient! };
  }

  async setPresence(entry: PresenceEntry): Promise<void> {
    this.memoryPresence.set(entry.userId, entry);
    if (this.connected && this.pubClient) {
      await this.pubClient.hset('gb:presence', entry.userId, JSON.stringify(entry));
    }
  }

  async removePresence(userId: string, socketId?: string): Promise<void> {
    const existing = this.memoryPresence.get(userId);
    if (socketId && existing && existing.socketId !== socketId) {
      return;
    }
    this.memoryPresence.delete(userId);
    if (this.connected && this.pubClient) {
      await this.pubClient.hdel('gb:presence', userId);
    }
  }

  async getPresence(userId: string): Promise<PresenceEntry | null> {
    if (this.connected && this.pubClient) {
      const raw = await this.pubClient.hget('gb:presence', userId);
      if (raw) return JSON.parse(raw) as PresenceEntry;
    }
    return this.memoryPresence.get(userId) ?? null;
  }

  async getBulkPresence(userIds: string[]): Promise<Record<string, PresenceEntry | null>> {
    const out: Record<string, PresenceEntry | null> = {};
    if (userIds.length === 0) return out;

    if (this.connected && this.pubClient) {
      const values = await this.pubClient.hmget('gb:presence', ...userIds);
      userIds.forEach((id, i) => {
        out[id] = values[i] ? (JSON.parse(values[i]!) as PresenceEntry) : null;
      });
      return out;
    }

    for (const id of userIds) {
      out[id] = this.memoryPresence.get(id) ?? null;
    }
    return out;
  }

  async close(): Promise<void> {
    if (this.pubClient) await this.pubClient.quit().catch(() => undefined);
    if (this.subClient) await this.subClient.quit().catch(() => undefined);
    this.connected = false;
  }
}

export const coordination = new CoordinationService();
