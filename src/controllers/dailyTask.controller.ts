import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { isValidObjectId } from 'mongoose';
import { DailyTask, expiryFor } from '../models/DailyTask.model';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(v => !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v), 'Invalid date');

const createSchema = z.object({
  title: z.string().trim().min(1).max(300),
  date:  day.refine(v => expiryFor(v) > new Date(), 'Tasks older than 3 months are not kept'),
  time:  z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).or(z.literal('')).default(''),
  focus: z.boolean().default(false),
});

const updateSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  focus: z.boolean().optional(),
  done:  z.boolean().optional(),
});

function notFound() {
  return Object.assign(new Error('Task not found'), { statusCode: 404 });
}

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const date = day.parse(req.query.date);
    const data = await DailyTask.find({ user: req.user!._id, date }).sort({ time: 1, createdAt: 1 }).lean();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/** Past days up to `to` (the user's own today), newest first, with what got done. */
export async function history(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const to = day.parse(req.query.to);
    const data = await DailyTask.aggregate([
      { $match: { user: req.user!._id, date: { $lte: to } } },
      { $sort: { time: 1, createdAt: 1 } },
      {
        $group: {
          _id: '$date',
          total: { $sum: 1 },
          done: { $sum: { $cond: ['$done', 1, 0] } },
          tasks: { $push: { _id: '$_id', title: '$title', time: '$time', done: '$done', doneAt: '$doneAt' } },
        },
      },
      { $sort: { _id: -1 } },
      { $project: { _id: 0, date: '$_id', total: 1, done: 1, tasks: 1 } },
    ]);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = createSchema.parse(req.body);
    const task = await DailyTask.create({ ...input, user: req.user!._id, expiresAt: expiryFor(input.date) });
    res.status(201).json({ success: true, data: task });
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!isValidObjectId(req.params.id)) throw notFound();
    const changes = updateSchema.parse(req.body);
    const task = await DailyTask.findOne({ _id: req.params.id, user: req.user!._id });
    if (!task) throw notFound();
    // Record when it was completed; reopening clears it
    if (changes.done !== undefined && changes.done !== task.done) {
      task.doneAt = changes.done ? new Date() : undefined;
    }
    task.set(changes);
    await task.save();
    res.json({ success: true, data: task });
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!isValidObjectId(req.params.id)) throw notFound();
    const task = await DailyTask.findOneAndDelete({ _id: req.params.id, user: req.user!._id });
    if (!task) throw notFound();
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
