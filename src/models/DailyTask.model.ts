import { Schema, model } from 'mongoose';

const dailyTaskSchema = new Schema(
  {
    user:  { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true },
    // Calendar day and clock time as the user typed them, so timezones cannot shift them
    date:  { type: String, required: true },   // YYYY-MM-DD
    time:  { type: String, default: '' },      // HH:mm, empty = any time
    focus: { type: Boolean, default: false },
    done:  { type: Boolean, default: false },
    doneAt: { type: Date },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, collection: 'daily_tasks' },
);

dailyTaskSchema.index({ user: 1, date: 1, time: 1 });
// MongoDB deletes each task by itself once expiresAt passes
dailyTaskSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const DailyTask = model('DailyTask', dailyTaskSchema);

export const RETENTION_MONTHS = 3;

/** Three calendar months after the task's own day (end of that day, UTC). */
export function expiryFor(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m - 1 + RETENTION_MONTHS + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + RETENTION_MONTHS, Math.min(d, lastDay), 23, 59, 59));
}
