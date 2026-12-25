export type SponsorPlacement = "home-top" | "home-left" | "home-right";

export interface Sponsor {
  name: string;
  href: string;
  /** Optional landing page for the English homepage banner. */
  hrefEn?: string;
  /** Omitted placements use the existing home page top row. */
  placement?: SponsorPlacement;
  /** Fixed position in the three-slot top row. */
  slot?: 1 | 2 | 3;
  image?: string;
  /** Artwork for the English interface; `image` serves every other locale. */
  imageEn?: string;
  /** Artwork width and height in px when it is not the standard 1400×200. */
  imageSize?: readonly [number, number];
  /**
   * When the placement goes up: "YYYY-MM-DD HH:mm:ss" in UTC+8. A bare date
   * means 00:00:00; omitted starts at once.
   */
  startsAt?: string;
  /**
   * The last second the placement shows: "YYYY-MM-DD HH:mm:ss" in UTC+8. A
   * bare date means 23:59:59. Its date is shown on /advertise.
   */
  endsAt?: string;
}

// Confirmed placements replace the three "Advertise here" slots in order.
// A placement shows only between its dates, so an expired entry takes itself
// down; delete it here afterwards.
export const sponsors: readonly Sponsor[] = [
  {
    name: "PROXYS.IO",
    href: "https://proxys.io/zh?utm_source=partners&utm_medium=banner&utm_campaign=OneIP_ul_zh",
    hrefEn:
      "https://proxys.io/en?utm_source=partners&utm_medium=banner&utm_campaign=OneIP_ul_en",
    placement: "home-top",
    slot: 1,
    image: "/sponsors/proxys-io-zh.webp",
    imageEn: "/sponsors/proxys-io-en.webp",
    imageSize: [2800, 400],
    startsAt: "2027-01-01 00:00:00",
    endsAt: "2027-01-30 23:59:59",
  },
  {
    name: "ProxyLane",
    href: "https://proxylane.dev/go/oneip",
    placement: "home-top",
    slot: 2,
    image: "/sponsors/proxylane-zh.png",
    imageEn: "/sponsors/proxylane-en.png",
    startsAt: "2027-01-01 00:00:00",
    endsAt: "2027-01-31 23:59:59",
  },
  {
    name: "X-SPARK",
    href: "https://www.xspark.cn?source=oneip",
    placement: "home-top",
    slot: 3,
    image: "/sponsors/x-spark.png",
    imageSize: [652, 88],
    startsAt: "2026-12-02 00:00:00",
    endsAt: "2027-01-01 23:59:59",
  },
];

/** Epoch ms of a UTC+8 "YYYY-MM-DD[ HH:mm:ss]"; `fallback` fills a bare date. */
function instant(value: string, fallback: string): number {
  const [date, time = fallback] = value.trim().split(/[ T]/);
  return Date.parse(`${date}T${time}+08:00`);
}

export function isSponsorActive(sponsor: Sponsor, now = Date.now()): boolean {
  if (sponsor.startsAt && now < instant(sponsor.startsAt, "00:00:00"))
    return false;
  if (sponsor.endsAt && now >= instant(sponsor.endsAt, "23:59:59") + 1000)
    return false;
  return true;
}

/** Placements running at `now`, in list order. */
export function activeSponsors(
  now = Date.now(),
  items: readonly Sponsor[] = sponsors,
): readonly Sponsor[] {
  return items.filter((sponsor) => isSponsorActive(sponsor, now));
}

/** Next activation or expiry boundary, including the end date's last second. */
export function nextSponsorChange(
  now = Date.now(),
  items: readonly Sponsor[] = sponsors,
): number | undefined {
  return items
    .flatMap((sponsor) => [
      ...(sponsor.startsAt ? [instant(sponsor.startsAt, "00:00:00")] : []),
      ...(sponsor.endsAt ? [instant(sponsor.endsAt, "23:59:59") + 1000] : []),
    ])
    .filter((time) => time > now)
    .sort((a, b) => a - b)[0];
}
