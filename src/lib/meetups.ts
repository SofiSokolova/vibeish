import { CATEGORIES, type CategorySlug } from '@/constants/categories';
import { supabase } from '@/lib/supabase';

/** What a card on the meetups screen shows about any meetup. */
type MeetupBasics = {
  id: string;
  /** Null for a hobby this version of the app does not know yet; the card then shows an icon. */
  category: CategorySlug | null;
  title: string;
  startsAt: Date;
  /** The day is set and the time is agreed in the chat. */
  timeTbd: boolean;
  placeName: string;
};

/** Where a meetup the person created stands, shown as its status. */
export type MeetupState = 'review' | 'rejected' | 'live' | 'requests' | 'full' | 'cancelled';

/** A meetup the person created. */
export type MyMeetup = MeetupBasics & {
  state: MeetupState;
  /** Everyone going so far: the author, the friends they bring and the people they invited. */
  going: number;
  /** The largest group, counting the author. */
  groupMax: number;
  /** Requests to join that the author has not answered yet. */
  newRequests: number;
  /** Why moderation turned the meetup down, when it gave a reason. */
  rejectionReason: string | null;
};

/** Where the person's request to join someone else's meetup stands, shown as its status. */
export type RequestState = 'waiting' | 'invited' | 'declined' | 'noSpots' | 'cancelled';

/** The person's request to join someone else's meetup. */
export type MyRequest = {
  /** The request's own id, which withdrawing it needs. */
  id: string;
  state: RequestState;
  /** What the person wrote when asking to join; may be empty. */
  note: string;
  meetup: MeetupBasics & {
    /** The organizer's name, or null when their profile cannot be seen. */
    organizer: string | null;
  };
};

/** Something that went wrong while talking to the database. */
export type MeetupsError = { message: string; code?: string };

function categorySlug(value: string): CategorySlug | null {
  return CATEGORIES.find((item) => item.slug === value)?.slug ?? null;
}

/**
 * The meetups the person created that start on the given day or later, soonest first, each
 * with how many requests wait for an answer. Null when they could not be loaded.
 */
export async function loadMyMeetups(userId: string, since: Date): Promise<MyMeetup[] | null> {
  try {
    const { data, error } = await supabase
      .from('listings')
      .select(
        'id, category, title, starts_at, time_tbd, place_name, group_max, already_going, accepted_count, status, moderation_status, moderation_reason, applications(id)',
      )
      .eq('author_id', userId)
      // Only the requests still waiting for an answer come along.
      .eq('applications.status', 'pending')
      .gte('starts_at', since.toISOString())
      .order('starts_at');
    if (error) return null;
    return data.map((row) => {
      const going = row.already_going + row.accepted_count;
      const newRequests = row.applications.length;
      return {
        id: row.id,
        category: categorySlug(row.category),
        title: row.title,
        startsAt: new Date(row.starts_at),
        timeTbd: row.time_tbd,
        placeName: row.place_name,
        state: meetupState(row.status, row.moderation_status, going >= row.group_max, newRequests),
        going,
        groupMax: row.group_max,
        newRequests,
        rejectionReason: row.moderation_reason,
      };
    });
  } catch {
    return null;
  }
}

function meetupState(status: string, moderation: string, full: boolean, newRequests: number): MeetupState {
  if (status === 'cancelled') return 'cancelled';
  if (moderation === 'pending') return 'review';
  if (moderation === 'rejected') return 'rejected';
  // A full group takes nobody else, so requests left over cannot be answered.
  if (full) return 'full';
  return newRequests > 0 ? 'requests' : 'live';
}

/**
 * The person's requests to join others' meetups that start on the given day or later, soonest
 * first. A withdrawn request was their own choice and is left out. Null when they could not be
 * loaded.
 */
export async function loadMyRequests(userId: string, since: Date): Promise<MyRequest[] | null> {
  try {
    const { data, error } = await supabase
      .from('applications')
      .select(
        'id, status, note, listings!inner(id, category, title, starts_at, time_tbd, place_name, status, group_max, already_going, accepted_count, author:profiles!listings_author_id_fkey(display_name))',
      )
      .eq('applicant_id', userId)
      .neq('status', 'withdrawn')
      .gte('listings.starts_at', since.toISOString());
    if (error) return null;
    return data
      .map((row) => {
        const listing = row.listings;
        const full = listing.already_going + listing.accepted_count >= listing.group_max;
        return {
          id: row.id,
          state: requestState(row.status, listing.status, full),
          note: row.note,
          meetup: {
            id: listing.id,
            category: categorySlug(listing.category),
            title: listing.title,
            startsAt: new Date(listing.starts_at),
            timeTbd: listing.time_tbd,
            placeName: listing.place_name,
            organizer: listing.author?.display_name ?? null,
          },
        };
      })
      .sort((a, b) => a.meetup.startsAt.getTime() - b.meetup.startsAt.getTime());
  } catch {
    return null;
  }
}

function requestState(status: string, listingStatus: string, full: boolean): RequestState {
  if (listingStatus === 'cancelled') return 'cancelled';
  if (status === 'accepted') return 'invited';
  if (status === 'declined') return 'declined';
  // The group filled up before the author answered.
  return full ? 'noSpots' : 'waiting';
}

/** Withdraws a request to join. Returns what went wrong, or null when it worked. */
export async function withdrawRequest(id: string): Promise<MeetupsError | null> {
  try {
    const { error } = await supabase.rpc('withdraw_application', { p_application_id: id });
    return error;
  } catch (error) {
    return { message: error instanceof Error ? error.message : String(error) };
  }
}
