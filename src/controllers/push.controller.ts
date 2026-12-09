import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as push from '../services/push.service';

const subscribeSchema = z.object({
  subscription: z.object({
    endpoint: z.string().url().max(1000),
    keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
  }),
  utcOffsetMinutes: z.number().int().min(-840).max(840).default(0),
});

export function publicKey(_req: Request, res: Response): void {
  res.json({ success: true, data: { publicKey: push.publicKey(), enabled: push.pushEnabled } });
}

export async function subscribe(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { subscription, utcOffsetMinutes } = subscribeSchema.parse(req.body);
    await push.saveSubscription(req.user!._id as never, subscription, utcOffsetMinutes);
    res.status(201).json({ success: true });
  } catch (err) { next(err); }
}

export async function unsubscribe(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { endpoint } = z.object({ endpoint: z.string().url() }).parse(req.body);
    await push.removeSubscription(endpoint);
    res.json({ success: true });
  } catch (err) { next(err); }
}

export async function test(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sent = await push.pushToUser(req.user!._id as never, {
      title: 'UniDev Solutions', body: 'Notifications are on. You will see alerts here.', url: '/', tag: 'test',
    });
    res.json({ success: true, data: { sent } });
  } catch (err) { next(err); }
}
