import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as service from '../services/emailLead.service';

const status = z.enum(service.EMAIL_LEAD_STATUSES);

const listSchema = z.object({
  status: status.optional(),
  search: z.string().max(200).optional(),
  page:   z.coerce.number().int().min(1).default(1),
  limit:  z.coerce.number().int().min(1).max(100).default(25),
});

const updateSchema = z.object({
  status:         status.optional(),
  notes:          z.string().max(2000).optional(),
  nextFollowUpAt: z.union([z.null(), z.coerce.date()]).optional(),
});

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json({ success: true, ...(await service.listEmailLeads(listSchema.parse(req.query))) });
  } catch (err) { next(err); }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json({ success: true, data: await service.updateEmailLead(req.params.id, updateSchema.parse(req.body)) });
  } catch (err) { next(err); }
}

export async function remove(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await service.deleteEmailLead(req.params.id);
    res.json({ success: true, message: 'Lead deleted' });
  } catch (err) { next(err); }
}
