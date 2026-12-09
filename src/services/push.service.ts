import * as webpush from 'web-push';
import { Types } from 'mongoose';
import { env } from '../config/env';
import { PushSubscription, PushSent } from '../models/PushSubscription.model';

export interface PushPayload { title: string; body: string; url: string; tag?: string }

export const pushEnabled = Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
if (pushEnabled) webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);

export const publicKey = () => env.VAPID_PUBLIC_KEY;

export async function saveSubscription(
  user: Types.ObjectId,
  sub: { endpoint: string; keys: { p256dh: string; auth: string } },
  utcOffsetMinutes: number,
) {
  await PushSubscription.findOneAndUpdate(
    { endpoint: sub.endpoint },
    { $set: { user, keys: sub.keys, utcOffsetMinutes } },
    { upsert: true },
  );
}

export async function removeSubscription(endpoint: string) {
  await PushSubscription.deleteOne({ endpoint });
}

type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };

async function sendTo(subs: Sub[], payload: PushPayload) {
  const body = JSON.stringify(payload);
  let sent = 0;
  await Promise.all(subs.map(async s => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, body, { TTL: 60 * 60 });
      sent++;
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode;
      // The device unsubscribed or the app was uninstalled
      if (code === 404 || code === 410) await PushSubscription.deleteOne({ endpoint: s.endpoint });
    }
  }));
  return sent;
}

/** Push to every device of one user, or of everyone. */
export async function pushToUser(user: Types.ObjectId | string | null, payload: PushPayload) {
  if (!pushEnabled) return 0;
  const subs = await PushSubscription.find(user ? { user } : {}).lean();
  return sendTo(subs.filter((s): s is typeof s & Sub => !!s.keys), payload);
}

/** Same, but only the first time this key is seen. */
export async function pushOnce(key: string, user: Types.ObjectId | string | null, payload: PushPayload) {
  if (!pushEnabled) return 0;
  try {
    await PushSent.create({ key });
  } catch {
    return 0; // duplicate key: already sent
  }
  return pushToUser(user, payload);
}
