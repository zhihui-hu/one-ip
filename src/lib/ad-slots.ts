import {
  activeSponsors,
  type Sponsor,
  type SponsorPlacement,
} from "@/lib/sponsors";

/** Delivery sizes; larger creatives must preserve the same aspect ratio. */
export const adCreativeStandards = {
  top: { width: 1400, height: 200, ratio: "7:1" },
  sidebar: { width: 300, height: 600, ratio: "1:2" },
  readme: { width: 900, height: 300, ratio: "3:1" },
} as const;

/** Ad placements that exist on One IP. Fill in `price` to publish it. */
export interface AdSlot {
  id: SponsorPlacement | "readme";
  creative: { width: number; height: number; ratio: string };
  /** Number of placements; omitted when the slot has no fixed count. */
  total?: number;
  /** Booked placements, derived from the live sponsor list. */
  booked?: number;
  /** Earliest end date (YYYY-MM-DD) among booked placements. */
  nextFree?: string;
  /** Shown as written, e.g. "¥1000 / 月"; omitted shows "price on request". */
  price?: string;
  /** Screenshot of the placement on a phone (in public/advertise/). */
  preview?: { src: string; width: number; height: number };
}

export function getAdSlots(
  sponsors: readonly Sponsor[] = activeSponsors(),
): readonly AdSlot[] {
  const topSponsors = sponsors.filter(
    (sponsor) => (sponsor.placement ?? "home-top") === "home-top",
  );
  const homeEnds = topSponsors
    .map((sponsor) => sponsor.endsAt)
    .filter((date): date is string => Boolean(date))
    .map((date) => date.slice(0, 10))
    .sort();

  return [
    {
      id: "home-top",
      creative: adCreativeStandards.top,
      total: 3,
      booked: Math.min(3, topSponsors.length),
      nextFree: homeEnds[0],
      preview: { src: "/advertise/home-mobile.webp", width: 750, height: 270 },
    },
    ...(["home-left", "home-right"] as const).map((id) => {
      const sponsor = sponsors.find((item) => item.placement === id);
      return {
        id,
        creative: adCreativeStandards.sidebar,
        total: 1,
        booked: sponsor ? 1 : 0,
        nextFree: sponsor?.endsAt?.slice(0, 10),
      };
    }),
    {
      id: "readme",
      creative: adCreativeStandards.readme,
      preview: {
        src: "/advertise/readme-mobile.webp",
        width: 750,
        height: 790,
      },
    },
  ];
}
