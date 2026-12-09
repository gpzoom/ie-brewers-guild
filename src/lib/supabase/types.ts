/**
 * Hand-written row types matching
 * docs/superpowers/plans/2026-09-21-member-profiles-schema-rls-storage.md
 * column-for-column, limited to the columns the public profile actually
 * reads. Not a generated Supabase client type -- there is no `supabase gen
 * types` step in this project yet. If one is added later, this file
 * should be regenerated from it rather than hand-maintained twice.
 *
 * Verified against the live migrations under supabase/migrations/,
 * including the final-review-fixes migration
 * (20260922153458_final_review_fixes.sql) applied on top of the original
 * 12-migration plan. See task-8-report.md for the one discrepancy found
 * between the original plan doc and the live schema (events.title /
 * events.description, added by the fix-wave migration).
 *
 * Extended by docs/superpowers/plans/2026-09-21-member-admin.md's Task 1
 * with the additional admin-only row types and columns the admin panel
 * (/admin, /signin, /send/[token]) needs beyond the public profile's
 * scoped-down subset -- see the block below CategoryRow. Same
 * column-for-column-against-the-live-migrations approach; see
 * task-1-report.md for the discrepancies found between that plan's brief
 * and the live schema (events.title/.description would have been dropped
 * by a literal reading of the brief's EventRow replacement, and
 * upload_tokens.created_by_user_id is nullable at the DB level though the
 * brief typed it non-null).
 */

export type MemberType = "producer" | "mobile" | "allied";
export type MemberStatus = "applied" | "declined" | "draft" | "published" | "suspended";
export type ThemeName = "amber" | "rust" | "garnet" | "plum" | "indigo" | "teal" | "forest" | "olive";

export type CropRect = { x: number; y: number; w: number; h: number };

export type MemberRow = {
  id: string;
  slug: string;
  member_type: MemberType;
  business_name: string;
  business_id: string | null;
  tagline: string | null;
  city: string;
  state: string;
  street_address: string | null;
  postal_code: string | null;
  latitude: number | null;
  longitude: number | null;
  service_area: string | null;
  lead_time: string | null;
  phone: string | null;
  contact_email: string | null;
  timezone: string;
  theme: ThemeName;
  logo_asset_id: string | null;
  // Tile behind the logo on the public profile
  // (20260925190000_members_logo_background.sql); see src/lib/members/logo-background.ts.
  logo_background: "light" | "dark" | "theme";
  /** "We have our own kitchen" (producers): the food week says "Kitchen open" on empty open days. */
  has_kitchen?: boolean;
  /** Confirmed brewery amenities (20261202100000_member_amenities.sql; src/lib/members/amenities.ts). */
  amenities?: string[];
  cover_asset_id: string | null;
  cover_crop: CropRect | null;
  og_image_asset_id: string | null;
  member_since_year: number | null;
  discount_percent: number | null;
  discount_no_fixed_percent: boolean;
  discount_redeem_text: string | null;
  status: MemberStatus;
  hours_confirmed_at: string | null;
  // Added by the Member Admin plan's Task 28 migration
  // (20260923044945_members_hours_stale_notice.sql), now live on the
  // linked project. Still typed optional rather than required, and should
  // stay that way: src/lib/members/member-profile.server.ts's explicit
  // anon-safe column list deliberately does NOT select this column (it's
  // cron/service-role-only, never member- or public-facing), so the
  // `member as MemberRow` cast there would break if this were required.
  hours_stale_notice_sent_at?: string | null;
  published_at: string | null;
  // Added by the Guild Admin plan's Task 17 (roster approve/decline/
  // suspend/member_type-correction/trail_eligible/dues actions) -- these
  // four columns are the write-limited ones the schema's own trigger
  // (members_enforce_owner_write_limits, supabase/migrations/
  // 20260922034558_members_table.sql) reserves to a Guild admin, and
  // Task 17's roster actions both read and write them, so they can no
  // longer stay excluded per the "Deliberately excludes columns no admin
  // task reads or writes" note below (now stale for these four; updated
  // alongside this addition). trail_eligible is required -- it's already
  // in member-profile.server.ts's anon-safe explicit column list. The
  // other three are typed optional rather than required, same reasoning
  // as hours_stale_notice_sent_at just above: member-profile.server.ts's
  // explicit column list deliberately does NOT select
  // dues_received_at/approved_at/approved_by_user_id (its own comment:
  // "revoked from anon at the column level and must not be requested"),
  // so the `member as MemberRow` cast there would break if these were
  // required.
  dues_received_at?: string | null;
  approved_at?: string | null;
  approved_by_user_id?: string | null;
  trail_eligible: boolean;
  // Setup-wizard state (20260925200100_members_setup_columns.sql). Optional
  // for the same reason as the three columns above: never granted to anon,
  // so member-profile.server.ts's anon-safe column list doesn't select them.
  // Written only by confirm_member_type() / complete_member_setup() (or a
  // Guild admin) -- the write-limits trigger rejects direct member writes.
  type_confirmed_at?: string | null;
  type_confirmed_by_user_id?: string | null;
  setup_completed_at?: string | null;
  // Join the Guild + Fill from Google (20261119100000_join_applications.sql).
  // Optional like the columns above: not in the anon-safe column list.
  google_place_id?: string | null;
  applied_via_join_at?: string | null;
  join_welcomed_at?: string | null;
  join_details_notified_at?: string | null;
};

export type MediaAssetRow = {
  id: string;
  member_id: string;
  storage_path: string;
  kind: "image" | "video";
  mime_type: string;
  byte_size: number;
  width: number | null;
  height: number | null;
  original_filename: string | null;
  source: "member_upload" | "creator_upload";
  uploaded_by_user_id: string | null;
  upload_token_id: string | null;
  creator_name: string | null;
  creator_credit: boolean;
  permission_accepted_at: string | null;
  review_status: "pending" | "approved" | "rejected";
  created_at: string;
};

export type CarouselSlideRow = {
  id: string;
  member_id: string;
  asset_id: string;
  crop: CropRect;
  outbound_url: string | null;
  sort_order: number;
};

export type MemberLinkKind =
  | "website"
  | "instagram"
  | "facebook"
  | "tiktok"
  | "taplist"
  | "menu"
  | "press_kit"
  | "catalog"
  | "instagram_dm"
  | "whatsapp"
  | "other";

export type MemberLinkRow = {
  id: string;
  member_id: string;
  kind: MemberLinkKind;
  label: string | null;
  url: string;
  sort_order: number;
};

export type HoursRow = {
  id: string;
  member_id: string;
  weekday: number;
  opens_at: string | null;
  closes_at: string | null;
  closes_next_day: boolean;
  is_closed: boolean;
};

export type SpecialHoursRow = {
  id: string;
  member_id: string;
  date: string;
  is_closed: boolean;
  opens_at: string | null;
  closes_at: string | null;
  closes_next_day: boolean;
  note: string | null;
};

export type EventOverlayStatus = "postponed" | "rescheduled" | "canceled";

/** Jobs board (20261114100000_job_postings.sql). */
export type EmploymentType = "full_time" | "part_time" | "seasonal" | "internship" | "contract";

export type JobPostingRow = {
  id: string;
  created_at: string;
  member_id: string;
  title: string;
  employment_type: EmploymentType;
  location_text: string | null;
  description: string;
  /** An email address or a URL; the client picks the button label from it. */
  how_to_apply: string;
  status: "open" | "filled";
  posted_at: string;
  expires_at: string;
};

export type EventRow = {
  id: string;
  member_id: string;
  calendar_connection_id: string | null;
  source: "google" | "ics" | "manual";
  /** An event, or a food vendor's day from the food calendar (20260927190000_food_calendar.sql). */
  kind: "event" | "food";
  external_event_id: string | null;
  // Added by the final-review-fixes migration
  // (20260922153458_final_review_fixes.sql, finding #1) -- not present in
  // the original schema plan's events table, but required for display:
  // the spec's tag-based sync matches "title or category," and the
  // downstream Member Admin plan parses a title from ICS feeds with
  // nowhere else to store it.
  title: string | null;
  description: string | null;
  starts_at: string;
  ends_at: string | null;
  /** An all-day calendar entry: shown as "All day" (20260927200000_event_all_day_and_images.sql). */
  all_day: boolean;
  venue_name: string | null;
  city: string | null;
  address: string | null;
  overlay_status: EventOverlayStatus | null;
  overlay_starts_at: string | null;
  overlay_note: string | null;
  overlay_set_at: string | null;
  is_hidden: boolean;
  /** Members page v2 (20261005100000_event_coordinates.sql): the stop's map position, looked up by the cron. */
  latitude?: number | string | null;
  longitude?: number | string | null;
  /** The address latitude/longitude belong to; coordinates count only while it equals `address`. */
  geocoded_address?: string | null;
};

/** Guild Mobile members at taprooms (Part 1 20261007100000_event_hosts.sql; Part 2 20261008100000_guest_stops_part2.sql). */
export type EventHostStatus = "shown" | "hidden" | "pending" | "declined";

/** A taproom's choice: show Guild members' stops right away, or ask first. */
export type GuestStopsMode = "show" | "ask";

export type EventHostRow = {
  event_id: string;
  host_member_id: string;
  status: EventHostStatus;
  status_set_by_user_id: string | null;
  /** What the taproom was last told (Part 2): the linker compares these to spot a change. */
  guest_name: string | null;
  title: string | null;
  notified_starts_at: string | null;
  notified_ends_at: string | null;
  notified_all_day: boolean;
  cancel_notified: boolean;
  created_at: string;
  updated_at: string;
};

export type GuestStopNoticeKind = "new" | "request" | "changed" | "canceled";

export type GuestStopNoticeRow = {
  id: string;
  host_member_id: string;
  event_id: string | null;
  kind: GuestStopNoticeKind;
  guest_name: string;
  title: string | null;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  old_starts_at: string | null;
  old_ends_at: string | null;
  created_at: string;
  claimed_at: string | null;
  sent_at: string | null;
  attempts: number;
  last_error: string | null;
};

export type CategoryRow = {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
  /** Which member type picks it: Affiliate Members (what they supply) or Mobile members (what they offer). */
  member_type: CategoryMemberType;
};

export type CategoryMemberType = "allied" | "mobile";

// --- Added by the Member Admin plan's Task 1 (admin panel: /admin,
// /signin, /send/[token]) -- these types cover admin-only tables and
// admin-only columns the public profile page never reads. Same
// column-for-column-against-the-live-migrations approach as the rest of
// this file; verified against supabase/migrations/ as of the
// final-review-fixes migration (20260922153458_final_review_fixes.sql).
// Deliberately excludes columns no admin task reads or writes (e.g.
// members.application_note, media_assets.duration_ms,
// calendar_connections.google_refresh_token -- Google OAuth/Vault wiring
// is out of scope for this phase) -- same "columns actually used"
// philosophy as the rest of this file, not an oversight.
// members.dues_received_at/.approved_at/.approved_by_user_id/
// .trail_eligible were part of this original exclusion list too, but are
// now on MemberRow itself (added by the Guild Admin plan's Task 17, see
// that comment above) since that task's roster actions read and write
// them.

export type ProfileRow = {
  id: string;
  is_guild_admin: boolean;
};

// 'editor' is the full editor; 'media_events' is the Photos & events editor
// (20260925200200_member_users_roles.sql; spec, "People and permissions").
export type MemberRole = "owner" | "co_owner" | "editor" | "media_events";

export type MemberUserRow = {
  id: string;
  member_id: string;
  user_id: string;
  role: MemberRole;
  created_at: string;
};

export type CalendarPurpose = "events" | "food";

export type CalendarConnectionRow = {
  id: string;
  member_id: string;
  provider: "google" | "ics";
  /** Which calendar this is: the member's events, or their food vendors (producers only). */
  purpose: CalendarPurpose;
  google_calendar_id: string | null;
  ics_url: string | null;
  sync_tag: string | null;
  last_synced_at: string | null;
  last_sync_error: string | null;
  sync_status: "ok" | "failing" | "disconnected";
  /** The calendar's time zone from the last sync (member notifications, UTC check). */
  feed_time_zone: string | null;
  /** Whether the last sync saw any timed (not all-day) events. */
  feed_has_timed_events: boolean | null;
};

export type MemberNotificationKind = "problem" | "message";

export type MemberNotificationRow = {
  id: string;
  type: string;
  kind: MemberNotificationKind;
  member_id: string;
  dedupe_key: string | null;
  details: Record<string, unknown>;
  event_id: string | null;
  due_date: string | null;
  recipient_roles: MemberRole[];
  email_mode: "batched" | "none";
  reminder_days: number | null;
  status: "open" | "resolved" | "unread" | "read";
  quiet: boolean;
  created_at: string;
  resolved_at: string | null;
  read_at: string | null;
  notice_sent_at: string | null;
  reminder_sent_at: string | null;
  claimed_at: string | null;
  attempts: number;
  last_error: string | null;
};

export type MemberNotificationSettingsRow = {
  singleton: true;
  emails_enabled: boolean;
  paused: boolean;
  launch_summary_sent_at: string | null;
  updated_at: string;
};

/** public.push_subscriptions: one device that turned phone notifications on, per site. */
export type PushSubscriptionRow = {
  id: string;
  user_id: string;
  site: "live" | "staging";
  endpoint: string;
  p256dh: string;
  auth: string;
  device_label: string;
  created_at: string;
  last_used_at: string | null;
};

/** public.broadcast_reads: a Guild announcement the person opened in the portal. */
export type BroadcastReadRow = {
  user_id: string;
  broadcast_id: string;
  read_at: string;
};

export type UploadTokenRow = {
  id: string;
  member_id: string;
  token_hash: string;
  // The brief typed this as non-nullable `string`, but the
  // final-review-fixes migration (finding #5) dropped its NOT NULL
  // constraint and switched its FK to `on delete set null`, so a token
  // whose creator's auth.users row is later deleted has this column go
  // null at runtime.
  created_by_user_id: string | null;
  expires_at: string;
  max_files: number;
  used_count: number;
  revoked_at: string | null;
  created_at: string;
};

export type MemberCategoryRow = {
  id: string;
  member_id: string;
  category_id: string;
};

export type InquiryRow = {
  id: string;
  created_at: string;
  name: string;
  email: string;
  phone: string | null;
  message: string | null;
  wants_membership_info: boolean;
  status: "open" | "handled";
  confirmation_sent_at: string | null;
  handled_by_user_id: string | null;
  handled_at: string | null;
  converted_member_id: string | null;
};

export type AuditLogRow = {
  id: string;
  created_at: string;
  actor_user_id: string;
  member_id: string | null;
  table_name: string;
  row_id: string | null;
  action: "insert" | "update" | "delete";
};

export type BrandSettingsRow = {
  id: string;
  created_at: string;
  updated_at: string;
  font_pairing: string;
  tokens: Record<string, string>;
  updated_by_user_id: string | null;
};

export type BusinessManagementMode = "separate" | "one_manager";

/** A multi-location business (spec 2026-10-15). Visitors can read only id and name. */
export type BusinessRow = {
  id: string;
  name: string;
  management_mode: BusinessManagementMode;
  manager_user_id: string | null;
  created_at: string;
  updated_at: string;
};

// Inland Scan Pass (spec 2026-11-17). Server-only tables: no client session
// can read them, so these types are used only with the service-role client.

export type TapCardBatchRow = {
  id: string;
  label: string;
  member_id: string | null;
  card_count: number;
  is_test: boolean;
  created_by: string | null;
  created_at: string;
};

export type TapCardRow = {
  id: string;
  code: string;
  batch_id: string;
  holder_id: string | null;
  activated_at: string | null;
  deactivated_at: string | null;
  created_at: string;
};

export type TapCardHolderRow = {
  id: string;
  name: string;
  email: string;
  email_lower: string;
  age_confirmed_via: "customer" | "staff";
  activated_by_member_id: string | null;
  created_at: string;
};

export type TapCardVisitRow = {
  id: string;
  holder_id: string;
  member_id: string;
  card_id: string | null;
  device_id: string | null;
  visited_at: string;
  visit_day: string;
  redeemed_year: number | null;
  created_at: string;
};

export type ScannerDeviceRow = {
  id: string;
  member_id: string;
  label: string;
  token_hash: string;
  created_by: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
};

export type TapCardOfferSlot = "step1" | "step2" | "step3" | "repeat";

export type TapCardMemberOfferRow = {
  id: string;
  member_id: string;
  slot: TapCardOfferSlot;
  live_visit_number: number | null;
  live_reward: string | null;
  live_terms: string | null;
  live_approved_at: string | null;
  live_approved_by: string | null;
  draft_visit_number: number | null;
  draft_reward: string | null;
  draft_terms: string | null;
  draft_status: "pending" | "declined" | null;
  draft_submitted_at: string | null;
  draft_submitted_by: string | null;
  decline_note: string | null;
  created_at: string;
};

export type TapCardOfferTemplateRow = {
  id: string;
  title: string;
  reward: string;
  terms: string;
  sort_order: number;
  hidden: boolean;
  created_at: string;
};

export type TapCardEarnedRewardRow = {
  id: string;
  holder_id: string;
  member_id: string;
  slot: TapCardOfferSlot;
  reward: string;
  terms: string;
  earned_visit_id: string;
  earned_at: string;
  expires_at: string;
  used_at: string | null;
  used_visit_id: string | null;
  used_device_id: string | null;
};

export type TapCardMilestoneRow = {
  id: string;
  stops_required: number;
  reward_text: string;
  active: boolean;
  created_at: string;
};

export type TapCardRewardRow = {
  id: string;
  holder_id: string;
  milestone_id: string;
  year: number;
  earned_at: string;
  handed_out_at: string | null;
  handed_out_by: string | null;
};
