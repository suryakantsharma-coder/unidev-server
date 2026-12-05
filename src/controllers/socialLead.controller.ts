import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as service from '../services/socialLead.service';
import { chatAboutLead, DRAFT_TONES, DRAFT_FORMATS } from '../services/socialLeadDraft.service';

const platform = z.enum(service.PLATFORMS);
const status = z.enum(service.LEAD_STATUSES);

const listSchema = z.object({
  platform: platform.optional(),
  status:   status.optional(),
  search:   z.string().max(200).optional(),
  from:     z.coerce.date().optional(),
  to:       z.coerce.date().optional(),
  page:     z.coerce.number().int().min(1).default(1),
  limit:    z.coerce.number().int().min(1).max(100).default(50),
});

const updateSchema = z.object({
  status:         status.optional(),
  notes:          z.string().max(2000).optional(),
  nextFollowUpAt: z.union([z.null(), z.coerce.date()]).optional(),
});

const createSchema = z.object({
  platform,
  title:  z.string().trim().min(1).max(300),
  author: z.string().max(100).optional(),
  url:    z.string().url().max(1000).regex(/^https?:\/\//i, 'URL must start with http(s)').optional(),
  text:   z.string().max(5000).optional(),
});

const chatSchema = z.object({
  tone:     z.enum(DRAFT_TONES).default('professional'),
  format:   z.enum(DRAFT_FORMATS).default('comment'),
  messages: z.array(z.object({
    role:    z.enum(['user', 'assistant']),
    content: z.string().min(1).max(4000),
  })).min(1).max(20),
});

export async function chat(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const options = chatSchema.parse(req.body);
    const reply = await chatAboutLead(platform.parse(req.params.platform), req.params.externalId, {
      tone: options.tone,
      format: options.format,
      messages: options.messages.map(m => ({ role: m.role, content: m.content })),
    });
    res.json({ success: true, data: { reply } });
  } catch (err) {
    next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await service.listSocialLeads(listSchema.parse(req.query));
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const lead = await service.createSocialLead(createSchema.parse(req.body));
    res.status(201).json({ success: true, data: lead });
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const lead = await service.updateSocialLead(
      platform.parse(req.params.platform),
      req.params.externalId,
      updateSchema.parse(req.body),
      req.user?._id as never,
    );
    res.json({ success: true, data: lead });
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await service.deleteSocialLead(platform.parse(req.params.platform), req.params.externalId);
    res.json({ success: true, message: 'Lead deleted' });
  } catch (err) {
    next(err);
  }
}
