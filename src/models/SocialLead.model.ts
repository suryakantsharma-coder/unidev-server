import { Schema, model, isValidObjectId } from 'mongoose';

export const PLATFORMS = ['reddit', 'x', 'linkedin', 'other', 'hackernews'] as const;
export const LEAD_STATUSES = ['active', 'contacted', 'replied', 'follow_up', 'won', 'rejected', 'closed'] as const;

export type Platform = (typeof PLATFORMS)[number];
export type SocialLeadStatus = (typeof LEAD_STATUSES)[number];

/** Raw scraper output. Written outside this app, so it is only ever read here. */
export const RedditLead = model(
  'RedditLead',
  new Schema({}, { strict: false, collection: 'reddit_leads', autoIndex: false, autoCreate: false }),
);

export const HackerNewsLead = model(
  'HackerNewsLead',
  new Schema({}, { strict: false, collection: 'hacker_news_leads', autoIndex: false, autoCreate: false }),
);

export const XLead = model(
  'XLead',
  new Schema({}, { strict: false, collection: 'x_leads', autoIndex: false, autoCreate: false }),
);

/** Platforms whose leads come from a scraper collection */
export const SCRAPED: Partial<Record<(typeof PLATFORMS)[number], typeof RedditLead>> = {
  reddit: RedditLead,
  hackernews: HackerNewsLead,
  x: XLead,
};

/** A scraped post by its own `id`, or by Mongo `_id` when it has none */
export function scrapedFilter(externalId: string) {
  return {
    $or: [
      { id: externalId },
      ...(isValidObjectId(externalId) ? [{ _id: externalId }] : []),
    ],
  };
}

/**
 * Pipeline status per lead, keyed by platform + externalId.
 * Leads added by hand (manual: true) also keep their details here.
 */
const leadTrackingSchema = new Schema(
  {
    platform:       { type: String, enum: PLATFORMS, required: true },
    externalId:     { type: String, required: true },
    manual:         { type: Boolean, default: false },
    // Deleted leads are hidden rather than removed, so a re-scrape cannot bring them back
    deletedAt:      { type: Date },
    title:          { type: String, trim: true },
    text:           { type: String },
    author:         { type: String, trim: true },
    url:            { type: String, trim: true },
    status:         { type: String, enum: LEAD_STATUSES, default: 'active' },
    notes:          { type: String },
    nextFollowUpAt: { type: Date },
    lastContactedAt:{ type: Date },
    repliedAt:      { type: Date },
    history: [{
      _id: false,
      status:    String,
      changedAt: Date,
      changedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    }],
  },
  { timestamps: true, collection: 'lead_tracking' },
);

leadTrackingSchema.index({ platform: 1, externalId: 1 }, { unique: true });

export const LeadTracking = model('LeadTracking', leadTrackingSchema);
