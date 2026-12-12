import { supabase } from '@/lib/supabase';

/**
 * Why someone reports something (`reports.reason`), in the order the report dialog lists them.
 * The values name the reasons in the locale files (`report.reasons.<reason>`).
 */
export const ReportReason = {
  Spam: 'spam',
  Harassment: 'harassment',
  Inappropriate: 'inappropriate',
  Scam: 'scam',
  Safety: 'safety',
  Other: 'other',
} as const;
export type ReportReason = (typeof ReportReason)[keyof typeof ReportReason];

/** The most characters a report's details take (`reports.details`). */
export const REPORT_DETAILS_MAX = 1000;

/** What a report is about. */
export type ReportTarget =
  | { kind: 'meetup'; listingId: string }
  | { kind: 'message'; messageId: string }
  | { kind: 'person'; userId: string };

/** Something that went wrong while sending a report. */
export type ReportError = { message: string; code?: string };

/**
 * Sends a report. The database keeps a copy of what was reported and who it is about, and
 * nobody but moderators learns who sent it. Returns what went wrong, or null when it worked.
 */
export async function sendReport(target: ReportTarget, reason: ReportReason, details: string): Promise<ReportError | null> {
  try {
    const { error } = await supabase.from('reports').insert({
      target_listing_id: target.kind === 'meetup' ? target.listingId : null,
      target_message_id: target.kind === 'message' ? target.messageId : null,
      target_user_id: target.kind === 'person' ? target.userId : null,
      reason,
      details: details.trim(),
    });
    return error;
  } catch (error) {
    return { message: error instanceof Error ? error.message : String(error) };
  }
}
