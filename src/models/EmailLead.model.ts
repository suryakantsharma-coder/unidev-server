import { Schema, model } from 'mongoose';

export const EMAIL_LEAD_STATUSES = ['new', 'contacted', 'replied', 'follow_up', 'converted', 'rejected', 'closed'] as const;
export type EmailLeadStatus = (typeof EMAIL_LEAD_STATUSES)[number];

/** Replies picked up from Gmail by the ingestion job; this app tracks their status. */
const emailLeadSchema = new Schema(
  {
    gmailId:        String,
    fromEmail:      String,
    fromName:       String,
    subject:        String,
    body:           String,
    summary:        String,
    receivedAt:     Date,
    status:         { type: String, enum: EMAIL_LEAD_STATUSES, default: 'new' },
    notes:          String,
    nextFollowUpAt: Date,
    deletedAt:      Date,
  },
  { collection: 'email_leads', strict: false, autoIndex: false, autoCreate: false },
);

export const EmailLead = model('EmailLead', emailLeadSchema);
