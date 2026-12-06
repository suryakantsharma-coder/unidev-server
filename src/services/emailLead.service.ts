import { isValidObjectId } from 'mongoose';
import { EmailLead, EMAIL_LEAD_STATUSES, EmailLeadStatus } from '../models/EmailLead.model';

export { EMAIL_LEAD_STATUSES };

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, (c) => `\\${c}`);

export async function listEmailLeads(f: { status?: EmailLeadStatus; search?: string; page: number; limit: number }) {
  const base: Record<string, unknown> = { deletedAt: null };
  if (f.search) {
    const re = new RegExp(escapeRegex(f.search), 'i');
    base.$or = [{ subject: re }, { fromEmail: re }, { fromName: re }, { summary: re }, { body: re }];
  }
  const filter = f.status ? { ...base, status: f.status } : base;

  const [data, total, grouped] = await Promise.all([
    EmailLead.find(filter).sort({ receivedAt: -1, _id: -1 }).skip((f.page - 1) * f.limit).limit(f.limit).lean(),
    EmailLead.countDocuments(filter),
    EmailLead.aggregate([{ $match: base }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);

  const counts = Object.fromEntries(EMAIL_LEAD_STATUSES.map(s => [s, 0])) as Record<string, number>;
  for (const row of grouped) counts[row._id ?? 'new'] = (counts[row._id ?? 'new'] ?? 0) + row.n;
  return { data, total, page: f.page, limit: f.limit, pages: Math.ceil(total / f.limit), counts };
}

function assertId(id: string) {
  if (!isValidObjectId(id)) throw Object.assign(new Error('Lead not found'), { statusCode: 404 });
}

export async function updateEmailLead(
  id: string,
  changes: { status?: EmailLeadStatus; notes?: string; nextFollowUpAt?: Date | null },
) {
  assertId(id);
  const lead = await EmailLead.findOneAndUpdate({ _id: id, deletedAt: null }, { $set: changes }, { new: true }).lean();
  if (!lead) throw Object.assign(new Error('Lead not found'), { statusCode: 404 });
  return lead;
}

export async function deleteEmailLead(id: string) {
  assertId(id);
  const res = await EmailLead.updateOne({ _id: id, deletedAt: null }, { $set: { deletedAt: new Date() } });
  if (!res.matchedCount) throw Object.assign(new Error('Lead not found'), { statusCode: 404 });
}
