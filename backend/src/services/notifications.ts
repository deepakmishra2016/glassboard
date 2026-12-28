import { NotificationType } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from './prisma';

interface PushDispatchInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

const PREF_KEY_MAP: Record<NotificationType, string> = {
  FRIEND_REQUEST: 'friendRequests',
  FRIEND_ACCEPTED: 'friendRequests',
  GAME_INVITE: 'gameInvites',
  ROOM_INVITE: 'gameInvites',
  YOUR_TURN: 'yourTurn',
  FRIEND_ONLINE: 'friendOnline',
  GAME_RESULT: 'gameResults',
  DAILY_REWARD: 'dailyRewards',
  ACHIEVEMENT: 'gameResults',
};

/**
 * Persists an in-app notification and dispatches an Expo push notification
 * respecting the user's notification preferences.
 */
export async function sendNotification(input: PushDispatchInput): Promise<void> {
  try {
    const profile = await prisma.userProfiles.findUnique({
      where: { userId: input.userId },
      select: { notifyPreferences: true },
    });

    await prisma.notifications.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body,
        data: (input.data ?? {}) as object,
      },
    });

    const prefs = (profile?.notifyPreferences ?? {}) as Record<string, boolean>;
    const prefKey = PREF_KEY_MAP[input.type];
    if (prefKey && prefs[prefKey] === false) {
      return;
    }

    const tokens = await prisma.pushToken.findMany({
      where: { userId: input.userId },
      select: { expoToken: true },
    });
    if (tokens.length === 0) return;

    const messages = tokens.map((t) => ({
      to: t.expoToken,
      sound: 'default',
      title: input.title,
      body: input.body,
      data: { type: input.type, ...(input.data ?? {}) },
    }));

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (env.EXPO_ACCESS_TOKEN) {
      headers.Authorization = `Bearer ${env.EXPO_ACCESS_TOKEN}`;
    }

    // Fire-and-forget Expo Push API request
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers,
      body: JSON.stringify(messages),
    }).catch((err) => {
      console.warn('[Push] Expo dispatch error:', (err as Error).message);
    });
  } catch (err) {
    console.warn('[Notification] Failed to store/dispatch:', (err as Error).message);
  }
}
