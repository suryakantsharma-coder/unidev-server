import { randomUUID } from 'crypto';
import { PipelineStage, Types } from 'mongoose';
import {
  LeadTracking, RedditLead, HackerNewsLead, XLead, SCRAPED, scrapedFilter, LEAD_STATUSES, PLATFORMS, Platform, SocialLeadStatus,
} from '../models/SocialLead.model';

export interface SocialLeadFilters {
  platform?: Platform;
  status?: SocialLeadStatus;
  search?: string;
  from?: Date;   // posted at or after
  to?: Date;     // posted before
  page: number;
  limit: number;
}

export interface SocialLeadChanges {
  status?: SocialLeadStatus;
  notes?: string;
  nextFollowUpAt?: Date | null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** `created` is ISO for Reddit / Hacker News but "Mon Dec 07 14:10:13 +0000 2026" for X */
const postedAt = {
  $ifNull: [
    { $convert: { input: '$created', to: 'date', onError: null, onNull: null } },
    {
      $convert: {
        input: {
          $concat: [
            { $substrCP: ['$created', 26, 4] }, '-',
            { $switch: {
              branches: MONTHS.map((m, i) => ({
                case: { $eq: [{ $substrCP: ['$created', 4, 3] }, m] },
                then: String(i + 1).padStart(2, '0'),
              })),
              default: '00',
            } }, '-',
            { $substrCP: ['$created', 8, 2] }, 'T',
            { $substrCP: ['$created', 11, 8] }, 'Z',
          ],
        },
        to: 'date', onError: null, onNull: null,
      },
    },
  ],
};

/** One scraper collection joined with its tracking rows. */
function scrapedLeads(platform: Platform): Exclude<PipelineStage, PipelineStage.Merge | PipelineStage.Out>[] {
  const tracked = {
    status:          { $ifNull: ['$t.status', 'active'] },
    notes:           '$t.notes',
    nextFollowUpAt:  '$t.nextFollowUpAt',
    lastContactedAt: '$t.lastContactedAt',
    repliedAt:       '$t.repliedAt',
  };
  return [
    { $addFields: { externalId: { $ifNull: ['$id', { $toString: '$_id' }] } } },
    // The scraper can store a post more than once; show each post a single time
    { $sort: { _id: 1 } },
    { $group: { _id: '$externalId', doc: { $first: '$$ROOT' } } },
    { $replaceRoot: { newRoot: '$doc' } },
    {
      $lookup: {
        from: LeadTracking.collection.name,
        let: { eid: '$externalId' },
        pipeline: [{ $match: { platform, $expr: { $eq: ['$externalId', '$$eid'] } } }],
        as: 't',
      },
    },
    { $addFields: { t: { $first: '$t' } } },
    { $match: { 't.deletedAt': null } },
    {
      $project: {
        _id: 0, externalId: 1, platform: { $literal: platform },
        title: 1, text: 1, author: 1, url: 1, community: '$subreddit', flair: '$link_flair_text',
        postedAt: postedAt,
        ...tracked,
      },
    },
  ];
}

/** Every scraper collection, plus hand-added leads. */
function combinedLeads(): PipelineStage[] {
  return [
    ...scrapedLeads('reddit'),
    { $unionWith: { coll: HackerNewsLead.collection.name, pipeline: scrapedLeads('hackernews') as never } },
    { $unionWith: { coll: XLead.collection.name, pipeline: scrapedLeads('x') as never } },
    {
      $unionWith: {
        coll: LeadTracking.collection.name,
        pipeline: [
          { $match: { manual: true, deletedAt: null } },
          {
            $project: {
              _id: 0, externalId: 1, platform: 1, title: 1, text: 1, author: 1, url: 1,
              postedAt: '$createdAt', status: 1, notes: 1, nextFollowUpAt: 1,
              lastContactedAt: 1, repliedAt: 1,
            },
          },
        ],
      },
    },
  ];
}

export async function listSocialLeads({ platform, status, search, from, to, page, limit }: SocialLeadFilters) {
  const base: Record<string, unknown> = {};
  if (platform) base.platform = platform;
  if (search) {
    const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    base.$or = [{ title: rx }, { text: rx }, { author: rx }, { community: rx }];
  }
  if (from || to) base.postedAt = { ...(from && { $gte: from }), ...(to && { $lt: to }) };
  const byStatus = status ? [{ $match: { status } }] : [];

  const [result] = await RedditLead.aggregate([
    ...combinedLeads(),
    {
      $facet: {
        data: [
          { $match: base }, ...byStatus,
          { $sort: { postedAt: -1, externalId: 1 } },
          { $skip: (page - 1) * limit }, { $limit: limit },
        ],
        total: [{ $match: base }, ...byStatus, { $count: 'n' }],
        // Status counts ignore the status filter so every tab keeps its number
        followUps: [
          { $match: { ...base, nextFollowUpAt: { $ne: null }, status: { $nin: ['won', 'rejected', 'closed'] } } },
          { $sort: { nextFollowUpAt: 1 } }, { $limit: 8 },
        ],
        // Status counts ignore the status filter so every tab keeps its number
        statusCounts: [{ $match: base }, { $group: { _id: '$status', n: { $sum: 1 } } }],
      },
    },
  ]);

  const counts = Object.fromEntries(LEAD_STATUSES.map(s => [s, 0])) as Record<string, number>;
  for (const row of result.statusCounts) counts[row._id] = row.n;
  const total: number = result.total[0]?.n ?? 0;

  return { data: result.data, total, page, limit, pages: Math.ceil(total / limit), counts, followUps: result.followUps };
}

async function findOrStartTracking(platform: Platform, externalId: string) {
  let doc = await LeadTracking.findOne({ platform, externalId });
  if (!doc) {
    const source = SCRAPED[platform];
    const exists = source && await source.exists(scrapedFilter(externalId));
    if (!exists) throw Object.assign(new Error('Lead not found'), { statusCode: 404 });
    doc = new LeadTracking({ platform, externalId });
  }
  return doc;
}

export async function deleteSocialLead(platform: Platform, externalId: string) {
  const doc = await findOrStartTracking(platform, externalId);
  doc.deletedAt = new Date();
  await doc.save();
}

export async function updateSocialLead(
  platform: Platform, externalId: string, changes: SocialLeadChanges, userId?: Types.ObjectId,
) {
  const doc = await findOrStartTracking(platform, externalId);
  const now = new Date();
  if (changes.status && changes.status !== doc.status) {
    doc.status = changes.status;
    doc.history.push({ status: changes.status, changedAt: now, changedBy: userId });
    if (changes.status === 'contacted') doc.lastContactedAt = now;
    if (changes.status === 'replied') doc.repliedAt = now;
  }
  if (changes.notes !== undefined) doc.notes = changes.notes;
  if (changes.nextFollowUpAt !== undefined) doc.nextFollowUpAt = changes.nextFollowUpAt ?? undefined;

  await doc.save();
  return doc;
}

export async function createSocialLead(
  input: { platform: Platform; title: string; author?: string; url?: string; text?: string },
) {
  return LeadTracking.create({ ...input, externalId: `manual-${randomUUID()}`, manual: true });
}

export { PLATFORMS, LEAD_STATUSES };
