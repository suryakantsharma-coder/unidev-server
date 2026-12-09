import cron from 'node-cron';
import { PushSubscription } from '../models/PushSubscription.model';
import { DailyTask } from '../models/DailyTask.model';
import { LeadTracking } from '../models/SocialLead.model';
import { EmailLead } from '../models/EmailLead.model';
import { pushEnabled, pushOnce } from '../services/push.service';

const LATE_MINUTES = 60;
const pad = (n: number) => String(n).padStart(2, '0');

/** Wall-clock date and minutes-of-day on a device that is `offset` minutes east of UTC. */
function localClock(offset: number) {
  const d = new Date(Date.now() + offset * 60_000);
  return {
    date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
  };
}

const PLATFORM_PAGE: Record<string, string> = { reddit: '/reddit', hackernews: '/hacker-news', x: '/x-leads' };

export async function notifyDue() {
  const subs = await PushSubscription.find().lean();
  if (!subs.length) return;
  const now = new Date();
  const dayAgo = new Date(now.getTime() - 24 * 3600_000);

  // Tasks: each user's own clock decides when "9:00" arrives
  const offsetByUser = new Map<string, number>();
  for (const s of subs) offsetByUser.set(String(s.user), s.utcOffsetMinutes ?? 0);
  for (const [user, offset] of offsetByUser) {
    const { date, minutes } = localClock(offset);
    const tasks = await DailyTask.find({ user, date, done: false, time: { $ne: '' } }).lean();
    for (const t of tasks) {
      const at = Number(t.time.slice(0, 2)) * 60 + Number(t.time.slice(3));
      if (minutes < at || minutes - at > LATE_MINUTES) continue;
      await pushOnce(`task:${t._id}:${t.date}:${t.time}`, user, {
        title: 'Task due', body: `${t.time} · ${t.title}`, url: '/tasks', tag: `task-${t._id}`,
      });
    }
  }

  // Lead follow-ups that came due in the last day
  const followUps = await LeadTracking.find({
    deletedAt: null,
    nextFollowUpAt: { $lte: now, $gte: dayAgo },
    status: { $nin: ['won', 'rejected', 'closed'] },
  }).lean();
  for (const l of followUps) {
    await pushOnce(`followup:${l.platform}:${l.externalId}:${l.nextFollowUpAt?.getTime()}`, null, {
      title: 'Follow-up due', body: l.title || l.author || 'A lead is waiting',
      url: PLATFORM_PAGE[l.platform] ?? '/follow-ups', tag: `followup-${l.externalId}`,
    });
  }

  // Email leads that arrived in the last two hours and are still new
  const emails = await EmailLead.find({
    deletedAt: null, status: 'new', receivedAt: { $gte: new Date(now.getTime() - 2 * 3600_000) },
  }).lean();
  for (const e of emails) {
    await pushOnce(`email:${e._id}`, null, {
      title: 'New email lead', body: `${e.fromName || e.fromEmail || ''} · ${e.subject || '(no subject)'}`,
      url: '/email-leads', tag: `email-${e._id}`,
    });
  }
}

export function startPushNotifierJob() {
  if (!pushEnabled) return;
  cron.schedule('* * * * *', () => { notifyDue().catch(() => { /* try again next minute */ }); });
}
