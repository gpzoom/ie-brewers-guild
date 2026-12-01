import type { CSSProperties } from "react";
import type { StopTapCard } from "@/lib/tap-card/trail.server";
import { ProfileHero } from "@/components/profile/ProfileHero";
import { StatusBlock } from "@/components/profile/StatusBlock";
import { AmenityLabels } from "@/components/profile/AmenityLabels";
import { ScheduleChips } from "@/components/profile/ScheduleChips";
import { EventsModule } from "@/components/profile/EventsModule";
import { FoodCalendarModule } from "@/components/profile/FoodCalendarModule";
import { showsFoodWeek } from "@/lib/events/food-week";
import { toSpecialHoursDay, toWeekdayHours } from "@/lib/hours/hours-rows";
import { DiscountBlock } from "@/components/profile/DiscountBlock";
import { CategoryChips } from "@/components/profile/CategoryChips";
import { LinkPills } from "@/components/profile/LinkPills";
import { ContactBlock } from "@/components/profile/ContactBlock";
import { MediaCarousel } from "@/components/profile/MediaCarousel";
import { CrossLinkCard } from "@/components/profile/CrossLinkCard";
import { HeaderNav } from "@/components/profile/HeaderNav";
import type { MemberProfileData, ProfileMediaMode } from "@/lib/members/profile-object";
import type { DirectorySearch } from "@/lib/directory/search-params";
import { getZonedNow } from "@/lib/hours/open-now";
import { isHttpUrl } from "@/lib/links/url-safety";


/** "On the Inland Scan Pass" -- a trail stop's offer, linking to the Trail page. */
function TapCardStopNote({ tapCard }: { tapCard: StopTapCard }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-canvas-border bg-white px-4 py-3">
      <a href="/trail" className="flex flex-col gap-0.5 no-underline hover:text-primary">
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">On the Inland Scan Pass</span>
        <span className="text-[15px] font-semibold text-ink">{tapCard.trailOffer}</span>
      </a>
      {tapCard.memberOffers.length > 0 && (
        <div className="mt-1 flex flex-col gap-0.5 border-t border-canvas-border pt-2">
          <span className="text-[13px] font-medium text-ink">Come back for more:</span>
          <ul className="flex flex-col gap-0.5 text-[13px] text-ink">
            {tapCard.memberOffers.map((o) => (
              <li key={o.label}>
                {o.label} — {o.reward}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

type MemberProfileTemplateProps = {
  data: MemberProfileData;
  search: DirectorySearch;
  mediaMode: ProfileMediaMode;
  /**
   * The /join preview only: hide "Back to members" (the header nav) and the
   * Share button -- the page isn't on the site yet. Not tied to
   * data.isPreview, so the portal/admin draft previews keep both.
   */
  hideVisitorControls?: boolean;
  /** Inland Scan Pass: this stop's Beer Trail offer and loyalty rewards (published trail stops only, from the public page's loader). */
  tapCard?: StopTapCard | null;
};

// The profile object (buildProfileObject) carries the raw snake_case DB rows;
// computeOpenNow/StatusBlock/ScheduleChips (Task 7/13/14) were built
// against the camelCase WeekdayHours/SpecialHoursDay shapes. The bridge
// (toWeekdayHours/toSpecialHoursDay) lives in src/lib/hours/hours-rows.ts,
// shared with the member's "Food for the next week" preview.
/**
 * ONE template, switched by member_type at the module level -- never
 * forked into three templates (spec, "Member types": "Build it that way
 * from the start -- forking the template per type is the failure mode").
 *
 * Visual reference: artboards D (producer), E (mobile) and V (Affiliate
 * Member) on the phone, L on desktop (docs/design/). The dark site ground
 * holds the edges -- the directory bar above, the cross-link card below --
 * and the light profile card owns the middle. The card carries
 * `theme-canvas` (src/styles.css) so its headings take the canvas's
 * sentence-case Bricolage treatment rather than the public site's
 * uppercase one.
 *
 * Mobile-first, genuinely (spec, "Layout and breakpoints"): below the
 * hero, a single column stacks in the phone order -- status block
 * (+ discount and categories for an Affiliate Member), media carousel,
 * schedule, events, link pills, contact -- simply by DOM order. From `lg`
 * (1024px) the carousel takes a fixed 420px left column and everything
 * else stacks beside it (artboard L). `lg`, not `md`: at 768px the 420px
 * column would leave the week chips narrower than on a 390px phone.
 */
export function MemberProfileTemplate({ data, search, mediaMode, hideVisitorControls = false, tapCard = null }: MemberProfileTemplateProps) {
  const { member, hours, specialHours, events, carouselSlides, links, categories, crossLink, headerPrev, headerNext, headerPosition, crossLinkLogoUrl, nextLocation, logoPublicUrl, coverAsset } = data;
  // Reconstructed from the server's one serialized instant (MemberProfileData.now),
  // never read fresh here -- see that field's own doc comment for why.
  const now = new Date(data.now);

  const weekdayHours = toWeekdayHours(hours);
  const specialHoursDays = toSpecialHoursDay(specialHours);
  const hasCarousel = carouselSlides.length > 0;

  // Mirrors each component's own null condition so no grid row is ever
  // rendered empty -- an empty grid item still occupies a row and gets
  // the row gap on both sides, which is real, visible dead space.
  const scheduleVisible = member.member_type !== "mobile" && weekdayHours.length > 0;
  const visibleEventsCount = events.filter((event) => !event.is_hidden).length;
  const eventsVisible = member.member_type === "mobile" || visibleEventsCount > 0;
  // "Food for the next week": a producer with a food calendar connected or
  // their own kitchen (docs/member-profiles.md, "Events" > "Food calendar") --
  // never a week of "Bring your own food" for a taproom with neither.
  const foodVisible = showsFoodWeek({
    memberType: member.member_type,
    hasFoodCalendar: data.hasFoodCalendar,
    hasKitchen: member.has_kitchen === true,
    hasGuestFood: data.hasGuestFood,
  });
  const linksVisible = links.some((link) => isHttpUrl(link.url));
  const contactLocationText = member.member_type === "mobile" ? member.service_area : member.street_address;
  const contactHasEmail = member.member_type === "allied" && Boolean(member.contact_email);
  const contactVisible = Boolean(contactLocationText) || Boolean(member.phone) || contactHasEmail;

  // Desktop two-column grid: the right column's items each take one
  // auto-sized row; the carousel spans ALL of them plus one trailing 1fr
  // row. A spanning item that crosses a flexible track leaves the auto
  // rows at their content height and pushes its extra height into that
  // fr row -- so a carousel taller than the right column never opens gaps
  // between the right column's own modules. Set as a CSS custom property
  // read by an `lg:`-scoped utility (the count is only known at render
  // time), so it's inert below lg, where the grid is one plain column.
  const contentRows =
    1 +
    Number(scheduleVisible) +
    // With a carousel, the food week sits under it in column 1 at lg.
    Number(foodVisible && !hasCarousel) +
    Number(eventsVisible) +
    Number(linksVisible) +
    Number(contactVisible);

  // Candidates for "next"/"tonight": excludes postponed and canceled (a
  // postponed event has no new date to show, and a canceled one is never
  // "next"), AND excludes is_hidden (a member-hidden event, matching
  // EventsModule's own filter). The public RLS policy on `events`
  // (migration 20260922153458_final_review_fixes.sql, section 2) already
  // adds `and not events.is_hidden`, so a hidden event never reaches this
  // component's data in the first place -- this filter is defense-in-depth
  // alongside that RLS predicate, not the only thing standing between a
  // hidden event and it rendering here. Sorted by the EFFECTIVE start
  // (overlay-aware), not the raw starts_at the query was ordered by
  // server-side -- a rescheduled event can sort out of starts_at order
  // (e.g. moved earlier than another event that was already ahead of it).
  //
  // No additional "hasn't started yet" check runs here on top of the
  // sort: `events` (from getMemberProfileData) is already filtered
  // server-side to events whose EFFECTIVE END hasn't passed (or that are
  // canceled). Every candidate remaining after excluding postponed/
  // canceled above is therefore guaranteed to still be current -- either
  // upcoming or actively in progress right now -- so the earliest one by
  // effective start IS "next"/"tonight", including a mobile member's only
  // event happening at this exact moment (started in the past, not yet
  // ended). Re-filtering by effective start here (as a previous version
  // of this code did) would incorrectly drop an in-progress event back
  // out, showing "No dates announced yet" while the member is literally
  // mid-event.
  const effectiveStart = (event: (typeof events)[number]) =>
    new Date(event.overlay_starts_at ?? event.starts_at).getTime();
  const nextEventCandidates = events
    .filter(
      (event) =>
        !event.is_hidden && event.overlay_status !== "postponed" && event.overlay_status !== "canceled",
    )
    .sort((a, b) => effectiveStart(a) - effectiveStart(b));
  const nextEvent = nextEventCandidates[0] ?? null;

  // StatusBlock's "Tonight —" line (producer) is only ever correct for an
  // event actually happening today, in the member's own local day
  // (member.timezone) -- not just "the next upcoming event, whenever that
  // is." Mobile's "Next appearance" is a separate, deliberately unbounded
  // concern (any future date is fine there), so it keeps using
  // `nextEvent` directly rather than this narrowed value.
  const todayLocalDate = getZonedNow(now, member.timezone).date;
  const nextEventLocalDate = nextEvent
    ? getZonedNow(new Date(nextEvent.overlay_starts_at ?? nextEvent.starts_at), member.timezone).date
    : null;
  const tonightEvent = member.member_type === "mobile" ? nextEvent : nextEventLocalDate === todayLocalDate ? nextEvent : null;

  const coverUrl = coverAsset
    ? `${mediaMode === "preview" ? "/api/admin-media" : "/api/member-media"}/${coverAsset.id}`
    : null;

  // With a carousel, every right-column item pins to column 2 at lg.
  const col2 = hasCarousel ? "lg:col-start-2" : undefined;

  const foodWeek = foodVisible ? (
    <FoodCalendarModule
      slots={data.foodSlots}
      guestSlots={data.guestFoodSlots}
      now={now}
      timezone={member.timezone}
      hours={weekdayHours}
      specialHours={specialHoursDays}
      hasKitchen={member.has_kitchen === true}
    />
  ) : null;

  return (
    // 10px of dark ground either side of the card on a phone (artboards
    // D/E/V); 24px on a tablet; at 1168px and up the card reaches its
    // 1120px cap (artboard L) and centers.
    <article className="mx-auto w-full max-w-[1168px] px-2.5 pb-10 md:px-6 md:pb-14">
      {hideVisitorControls ? (
        <div className="h-4 md:h-6" aria-hidden="true" />
      ) : (
        <HeaderNav prev={headerPrev} next={headerNext} position={headerPosition} search={search} />
      )}

      {/* The light profile card (spec, "Color tokens": "the site chrome
          is dark; the profile card is a light canvas, so a member's logo
          and photos sit on neutral ground instead of fighting the
          Guild's brown"). Every text-ink element inside depends on this
          ancestor establishing bg-canvas. */}
      <div className="theme-canvas overflow-hidden rounded-[22px] bg-canvas text-ink md:rounded-3xl">
        <ProfileHero
          member={member}
          coverUrl={coverUrl}
          logoUrl={logoPublicUrl}
          nextLocation={nextLocation}
          search={search}
          hideShare={hideVisitorControls}
        />

        <div
          className={
            hasCarousel
              ? "grid grid-cols-1 gap-[18px] px-4 pb-[22px] pt-[18px] md:px-10 md:pb-10 md:pt-7 lg:pb-4 lg:grid-cols-[420px_minmax(0,1fr)] lg:gap-x-10 lg:gap-y-6 lg:[grid-template-rows:var(--profile-rows)]"
              : "grid grid-cols-1 gap-[18px] px-4 pb-[22px] pt-[18px] md:px-10 md:pb-10 md:pt-7 lg:gap-y-6"
          }
          style={{ "--profile-rows": `repeat(${contentRows}, auto) 1fr` } as CSSProperties}
        >
          <div className={`flex flex-col gap-[18px] lg:gap-6 ${col2 ?? ""}`}>
            <StatusBlock
              member={member}
              hours={weekdayHours}
              specialHours={specialHoursDays}
              tonightEvent={tonightEvent}
              now={now}
            />
            {member.member_type === "producer" && (
              <AmenityLabels amenities={member.amenities} hasKitchen={member.has_kitchen === true} />
            )}
            <DiscountBlock member={member} />
            {tapCard && <TapCardStopNote tapCard={tapCard} />}
            <CategoryChips categories={categories} memberType={member.member_type} />
          </div>

          {hasCarousel && (
            // lg:order-first makes this the FIRST item the grid's
            // auto-placement places at lg (order-modified document order),
            // so it lands in column 1 from row 1 despite following the
            // status group in the DOM (required for the phone order).
            // `lg:[grid-row:1/-1]` spans every explicit row, including the
            // trailing 1fr one described above. Between md and lg (one
            // column, but tablet-wide) it keeps the desktop's 420px slot,
            // centered, rather than a 4:5 photo taller than the screen.
            // On desktop the food week sits under the photos (owner,
            // 2026-09-30), filling the space the carousel leaves below it;
            // below lg it keeps its place in the one column (the copy
            // further down).
            <div className="w-full md:mx-auto md:max-w-[420px] lg:order-first lg:col-start-1 lg:flex lg:flex-col lg:gap-6 lg:[grid-row:1/-1]">
              <MediaCarousel
                slides={carouselSlides}
                memberName={member.business_name}
                theme={member.theme}
                mediaMode={mediaMode}
              />
              {foodWeek && <div className="hidden lg:block">{foodWeek}</div>}
            </div>
          )}

          {scheduleVisible && (
            <div className={col2}>
              <ScheduleChips
                hours={weekdayHours}
                memberType={member.member_type}
                hoursConfirmedAt={member.hours_confirmed_at}
                timezone={member.timezone}
                now={now}
              />
            </div>
          )}

          {foodWeek && <div className={hasCarousel ? "lg:hidden" : undefined}>{foodWeek}</div>}

          {eventsVisible && (
            // id="events": the homepage carousel's cards link here.
            <div id="events" className={`${col2} scroll-mt-24`}>
              <EventsModule events={events} memberType={member.member_type} timezone={member.timezone} />
            </div>
          )}

          {linksVisible && (
            <div className={col2}>
              <LinkPills links={links} />
            </div>
          )}

          {contactVisible && (
            <div className={col2}>
              <ContactBlock member={member} />
            </div>
          )}
        </div>
      </div>

      {crossLink && (
        <div className="pt-5 md:pt-7">
          <CrossLinkCard
            entry={crossLink}
            memberType={member.member_type}
            logoUrl={crossLinkLogoUrl}
            logoBackground={data.crossLinkLogoBackground}
          />
        </div>
      )}
    </article>
  );
}
