import { CATEGORIES, type CategorySlug } from '@/constants/categories';
import { CITIES } from '@/constants/cities';
import { toSkillLevel, type SkillLevel } from '@/constants/skill-levels';
import { CostType, type FeedItem } from '@/lib/feed';
import { supabase } from '@/lib/supabase';

/**
 * The meetups screen's two tabs: the meetups the person created and their requests to join
 * others'. The values name them in the locale files (`meetups.<tab>`) and in the screen's `tab`
 * route parameter, which notifications use to open «My requests».
 */
export const MeetupsTab = {
  Mine: 'mine',
  Requests: 'requests',
} as const;
export type MeetupsTab = (typeof MeetupsTab)[keyof typeof MeetupsTab];

/** A meetup's own status (`listings.status`). */
export const ListingStatus = {
  Open: 'open',
  Cancelled: 'cancelled',
} as const;
export type ListingStatus = (typeof ListingStatus)[keyof typeof ListingStatus];

/** Where moderation stands with a meetup (`listings.moderation_status`). */
export const ModerationStatus = {
  Pending: 'pending',
  Approved: 'approved',
  Rejected: 'rejected',
} as const;
export type ModerationStatus = (typeof ModerationStatus)[keyof typeof ModerationStatus];

/** Where a request to join stands (`applications.status`). */
export const ApplicationStatus = {
  Pending: 'pending',
  Accepted: 'accepted',
  Declined: 'declined',
  Withdrawn: 'withdrawn',
} as const;
export type ApplicationStatus = (typeof ApplicationStatus)[keyof typeof ApplicationStatus];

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

/**
 * Where a meetup the person created stands, shown as its status. The values name the statuses in
 * the locale files (`meetups.status.<state>`).
 */
export const MeetupState = {
  Review: 'review',
  Rejected: 'rejected',
  Live: 'live',
  Requests: 'requests',
  Full: 'full',
  Cancelled: 'cancelled',
  /** The meetup's day is over. */
  Past: 'past',
} as const;
export type MeetupState = (typeof MeetupState)[keyof typeof MeetupState];

/** A meetup the person created. */
export type MyMeetup = MeetupBasics & {
  state: MeetupState;
  /** Everyone going so far: the author, the friends they bring and the people they invited. */
  going: number;
  /** The largest group, counting the author. */
  groupMax: number;
  /** Requests to join that the author has not answered yet. */
  newRequests: number;
  /** People the author invited from the requests. */
  invited: number;
  /** Why moderation turned the meetup down, when it gave a reason. */
  rejectionReason: string | null;
};

/**
 * Where the person's request to join someone else's meetup stands, shown as its status. The
 * values name the statuses in the locale files (`meetups.status.<state>`).
 */
export const RequestState = {
  Waiting: 'waiting',
  Invited: 'invited',
  Declined: 'declined',
  NoSpots: 'noSpots',
  Cancelled: 'cancelled',
  /** The meetup's day is over. */
  Past: 'past',
} as const;
export type RequestState = (typeof RequestState)[keyof typeof RequestState];

/** The person's request to join someone else's meetup. */
export type MyRequest = {
  /** The request's own id, which withdrawing it needs. */
  id: string;
  state: RequestState;
  /** The organizer invited the person, whatever became of the meetup since. */
  invited: boolean;
  /** What the person wrote when asking to join; may be empty. */
  note: string;
  meetup: MeetupBasics & {
    /** The organizer's name, or null when their profile cannot be seen. */
    organizer: string | null;
  };
};

/** Something that went wrong while talking to the database. */
export type MeetupsError = { message: string; code?: string };

/** The person's meetups or requests: the ones still ahead, soonest first, and the ones whose day is over, latest first. */
export type ByTime<T> = { upcoming: T[]; past: T[] };

function categorySlug(value: string): CategorySlug | null {
  return CATEGORIES.find((item) => item.slug === value)?.slug ?? null;
}

/**
 * The meetups the person created, split at the given moment, each with how many requests wait
 * for an answer. Past meetups stay until the database deletes them, a month after their chat
 * closes. Null when they could not be loaded.
 */
export async function loadMyMeetups(userId: string, since: Date): Promise<ByTime<MyMeetup> | null> {
  try {
    const { data, error } = await supabase
      .from('listings')
      .select(
        'id, category, title, starts_at, time_tbd, place_name, group_max, already_going, accepted_count, status, moderation_status, moderation_reason, applications(id)',
      )
      .eq('author_id', userId)
      // Only the requests still waiting for an answer come along.
      .eq('applications.status', ApplicationStatus.Pending)
      .order('starts_at');
    if (error) return null;
    const meetups = data.map((row) => {
      const startsAt = new Date(row.starts_at);
      const going = row.already_going + row.accepted_count;
      const newRequests = row.applications.length;
      return {
        id: row.id,
        category: categorySlug(row.category),
        title: row.title,
        startsAt,
        timeTbd: row.time_tbd,
        placeName: row.place_name,
        state: meetupState(row.status, row.moderation_status, {
          past: startsAt < since,
          full: going >= row.group_max,
          newRequests,
        }),
        going,
        groupMax: row.group_max,
        newRequests,
        invited: row.accepted_count,
        rejectionReason: row.moderation_reason,
      };
    });
    return {
      upcoming: meetups.filter((meetup) => meetup.startsAt >= since),
      past: meetups.filter((meetup) => meetup.startsAt < since).reverse(),
    };
  } catch {
    return null;
  }
}

function meetupState(
  status: string,
  moderation: string,
  { past, full, newRequests }: { past: boolean; full: boolean; newRequests: number },
): MeetupState {
  if (status === ListingStatus.Cancelled) return MeetupState.Cancelled;
  if (past) return MeetupState.Past;
  if (moderation === ModerationStatus.Pending) return MeetupState.Review;
  if (moderation === ModerationStatus.Rejected) return MeetupState.Rejected;
  // A full group takes nobody else, so requests left over cannot be answered.
  if (full) return MeetupState.Full;
  return newRequests > 0 ? MeetupState.Requests : MeetupState.Live;
}

/**
 * The person's requests to join others' meetups, split at the given moment. A withdrawn request
 * was their own choice and is left out, and of past meetups only those they were invited to
 * stay, for their chat. Null when they could not be loaded.
 */
export async function loadMyRequests(userId: string, since: Date): Promise<ByTime<MyRequest> | null> {
  try {
    const { data, error } = await supabase
      .from('applications')
      .select(
        'id, status, note, listings!inner(id, category, title, starts_at, time_tbd, place_name, status, group_max, already_going, accepted_count, author:profiles!listings_author_id_fkey(display_name))',
      )
      .eq('applicant_id', userId)
      .neq('status', ApplicationStatus.Withdrawn);
    if (error) return null;
    const requests = data
      .map((row) => {
        const listing = row.listings;
        const startsAt = new Date(listing.starts_at);
        const full = listing.already_going + listing.accepted_count >= listing.group_max;
        return {
          id: row.id,
          state: requestState(row.status, listing.status, { past: startsAt < since, full }),
          invited: row.status === ApplicationStatus.Accepted,
          note: row.note,
          meetup: {
            id: listing.id,
            category: categorySlug(listing.category),
            title: listing.title,
            startsAt,
            timeTbd: listing.time_tbd,
            placeName: listing.place_name,
            organizer: listing.author?.display_name ?? null,
          },
        };
      })
      .sort((a, b) => a.meetup.startsAt.getTime() - b.meetup.startsAt.getTime());
    return {
      upcoming: requests.filter((request) => request.meetup.startsAt >= since),
      past: requests.filter((request) => request.meetup.startsAt < since && request.invited).reverse(),
    };
  } catch {
    return null;
  }
}

function requestState(
  status: string,
  listingStatus: string,
  { past, full }: { past: boolean; full: boolean },
): RequestState {
  if (listingStatus === ListingStatus.Cancelled) return RequestState.Cancelled;
  if (past) return RequestState.Past;
  if (status === ApplicationStatus.Accepted) return RequestState.Invited;
  if (status === ApplicationStatus.Declined) return RequestState.Declined;
  // The group filled up before the author answered.
  return full ? RequestState.NoSpots : RequestState.Waiting;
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

/**
 * Cancels one of the person's meetups before it starts; one that nobody is waiting on or coming
 * to is deleted instead. Returns what went wrong, or null when it worked.
 */
export async function cancelMeetup(id: string): Promise<MeetupsError | null> {
  try {
    const { error } = await supabase.rpc('cancel_listing', { p_listing_id: id });
    return error;
  } catch (error) {
    return { message: error instanceof Error ? error.message : String(error) };
  }
}

/** Someone in the group or asking to join it, as the requests screen shows them. */
export type Person = {
  userId: string;
  name: string;
  avatarPath: string | null;
};

/** A request to join one of the person's meetups that still waits for an answer. */
export type Applicant = Person & {
  /** The request's own id, which inviting or declining needs. */
  requestId: string;
  /** Their level in the meetup's hobby, or null when they give none. */
  level: SkillLevel | null;
  /** The languages they speak, as codes. */
  languages: string[];
  /** What they wrote when asking to join; may be empty. */
  note: string;
};

/** One of the person's own meetups with its group and the requests to join it. */
export type MeetupRequests = {
  id: string;
  title: string;
  category: CategorySlug | null;
  groupMax: number;
  /** The author and the friends they bring. */
  alreadyGoing: number;
  /** Everyone going so far: the people already going and those invited. */
  going: number;
  /** The people the author invited from the requests, whose profiles can be seen. */
  invited: Person[];
  /** Requests that wait for an answer, oldest first. */
  waiting: Applicant[];
};

/** What loadMeetupRequests() gives when the person has no such meetup. */
export const MISSING_MEETUP = 'missing';

/**
 * One of the person's meetups with the people invited and the requests that wait for an
 * answer, each with the person's level in the meetup's hobby. MISSING_MEETUP when there is no
 * such meetup of theirs, null when it could not be loaded.
 */
export async function loadMeetupRequests(
  userId: string,
  listingId: string,
): Promise<MeetupRequests | typeof MISSING_MEETUP | null> {
  try {
    const { data, error } = await supabase
      .from('listings')
      .select(
        'id, author_id, title, category, group_max, already_going, accepted_count, applications(id, status, note, created_at, applicant:profiles!applications_applicant_id_fkey(id, display_name, avatar_path, languages))',
      )
      .eq('id', listingId)
      .in('applications.status', [ApplicationStatus.Pending, ApplicationStatus.Accepted])
      .maybeSingle();
    if (error) return null;
    if (!data || data.author_id !== userId) return MISSING_MEETUP;

    const requests = data.applications
      .filter((request) => request.applicant)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
    const pending = requests.filter((request) => request.status === ApplicationStatus.Pending);

    // Levels in the meetup's hobby, for the people still waiting for an answer.
    const levels = new Map<string, SkillLevel | null>();
    if (pending.length > 0) {
      const interests = await supabase
        .from('user_interests')
        .select('user_id, skill_level')
        .eq('category', data.category)
        .in(
          'user_id',
          pending.map((request) => request.applicant.id),
        );
      if (interests.error) return null;
      for (const row of interests.data) levels.set(row.user_id, toSkillLevel(row.skill_level));
    }

    return {
      id: data.id,
      title: data.title,
      category: categorySlug(data.category),
      groupMax: data.group_max,
      alreadyGoing: data.already_going,
      going: data.already_going + data.accepted_count,
      invited: requests
        .filter((request) => request.status === ApplicationStatus.Accepted)
        .map(({ applicant }) => ({
          userId: applicant.id,
          name: applicant.display_name,
          avatarPath: applicant.avatar_path,
        })),
      waiting: pending.map(({ id, note, applicant }) => ({
        requestId: id,
        userId: applicant.id,
        name: applicant.display_name,
        avatarPath: applicant.avatar_path,
        level: levels.get(applicant.id) ?? null,
        languages: applicant.languages,
        note,
      })),
    };
  } catch {
    return null;
  }
}

/** Invites someone who asked to join, or declines them. Returns what went wrong, or null when it worked. */
export async function answerRequest(requestId: string, invite: boolean): Promise<MeetupsError | null> {
  try {
    const { error } = invite
      ? await supabase.rpc('accept_application', { p_application_id: requestId })
      : await supabase.rpc('decline_application', { p_application_id: requestId });
    return error;
  } catch (error) {
    return { message: error instanceof Error ? error.message : String(error) };
  }
}

/** A meetup as its own screen shows it. */
export type MeetupDetails = Omit<FeedItem, 'author'> & {
  /**
   * Null once the organizer deleted the account: the meetup stays for the people in it. The id
   * opens the organizer's profile, and `blocked` says the person blocked the organizer.
   */
  author: (FeedItem['author'] & { blocked: boolean }) | null;
  /** The languages spoken at the meetup, as codes. */
  languages: string[];
  /** The person's own meetup, which they cannot ask to join. */
  own: boolean;
  cancelled: boolean;
  /** Where the person's request to join stands, or null before they ask. */
  request: ApplicationStatus | null;
};

/**
 * One meetup with its author and the person's request to join it, for the meetup's own
 * screen. MISSING_MEETUP when the person cannot see it, null when it could not be loaded.
 */
export async function loadMeetup(userId: string, id: string): Promise<MeetupDetails | typeof MISSING_MEETUP | null> {
  try {
    const { data, error } = await supabase
      .from('listings')
      .select(
        'id, author_id, category, skill_level, title, description, starts_at, time_tbd, city, place_name, group_max, already_going, accepted_count, cost_type, cost_eur, languages, status, author:profiles!listings_author_id_fkey(display_name, avatar_path)',
      )
      .eq('id', id)
      .maybeSingle();
    if (error) return null;
    // An organizer whose profile does not load hides the meetup too, unless the organizer
    // deleted the account.
    if (!data || (data.author_id !== null && !data.author)) return MISSING_MEETUP;
    const category = categorySlug(data.category);
    const city = CITIES.find((item) => item.slug === data.city)?.slug;
    const costType = Object.values(CostType).find((type) => type === data.cost_type);
    if (!category || !city || !costType) return MISSING_MEETUP;

    const authorId = data.author_id;
    const [interest, request, block] = await Promise.all([
      authorId
        ? supabase
            .from('user_interests')
            .select('skill_level')
            .eq('user_id', authorId)
            .eq('category', data.category)
            .maybeSingle()
        : { data: null, error: null },
      supabase.from('applications').select('status').eq('listing_id', id).eq('applicant_id', userId).maybeSingle(),
      authorId
        ? supabase.from('blocks').select('blocked_id').eq('blocker_id', userId).eq('blocked_id', authorId).maybeSingle()
        : { data: null, error: null },
    ]);
    if (interest.error || request.error || block.error) return null;

    return {
      id: data.id,
      category,
      forLevel: toSkillLevel(data.skill_level),
      title: data.title,
      description: data.description,
      startsAt: new Date(data.starts_at),
      timeTbd: data.time_tbd,
      city,
      placeName: data.place_name,
      groupMax: data.group_max,
      spotsLeft: Math.max(0, data.group_max - data.already_going - data.accepted_count),
      costType,
      costEur: data.cost_eur,
      author:
        data.author && authorId
          ? {
              id: authorId,
              name: data.author.display_name,
              avatarPath: data.author.avatar_path,
              level: toSkillLevel(interest.data?.skill_level),
              blocked: block.data !== null,
            }
          : null,
      languages: data.languages,
      own: data.author_id === userId,
      cancelled: data.status === ListingStatus.Cancelled,
      request: Object.values(ApplicationStatus).find((status) => status === request.data?.status) ?? null,
    };
  } catch {
    return null;
  }
}
