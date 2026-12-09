import { Schema, model } from 'mongoose';

/** One browser / installed app that agreed to receive push notifications. */
const pushSubscriptionSchema = new Schema(
  {
    user:     { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    endpoint: { type: String, required: true, unique: true },
    keys:     { p256dh: { type: String, required: true }, auth: { type: String, required: true } },
    // Minutes east of UTC on the device, so "9:00" tasks fire at 9:00 where the user is
    utcOffsetMinutes: { type: Number, default: 0 },
  },
  { timestamps: true, collection: 'push_subscriptions' },
);

export const PushSubscription = model('PushSubscription', pushSubscriptionSchema);

/** Remembers what was already pushed so nothing is sent twice. */
const pushSentSchema = new Schema(
  { key: { type: String, required: true, unique: true }, createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 7 } },
  { collection: 'push_sent' },
);
export const PushSent = model('PushSent', pushSentSchema);
