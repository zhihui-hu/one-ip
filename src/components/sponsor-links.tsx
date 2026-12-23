import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { useActiveSponsors } from "@/hooks/use-active-sponsors";
import { locale, t } from "@/i18n";
import { adCreativeStandards } from "@/lib/ad-slots";
import type { Sponsor } from "@/lib/sponsors";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";

/** Text sponsors and vacancies share whatever width the banners leave. */
const itemClass = "min-w-[100px] flex-1";
/**
 * Banners keep their artwork's ratio (1400×200 unless the sponsor says
 * otherwise). In narrow windows they share the row, each as wide as its ratio
 * so all come out the same height; from `lg` up each is capped at 44px high.
 */
const bannerItemClass =
  "min-w-0 flex-[var(--banner-ratio)_1_0%] self-center lg:max-w-[calc(var(--banner-ratio)*44px)]";
const bannerSize = [
  adCreativeStandards.top.width,
  adCreativeStandards.top.height,
] as const;
const bannerLinkClass =
  "block size-full cursor-pointer overflow-hidden rounded-[5px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const linkClass =
  "flex h-full min-h-11 w-full cursor-pointer items-center justify-center gap-[5px] overflow-hidden rounded-[5px] border border-border bg-card px-2 text-[11px] whitespace-nowrap text-muted-foreground no-underline hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&>span:first-of-type]:overflow-hidden [&>span:first-of-type]:text-ellipsis";
/** Vacancy tint by list position (1st, 2nd, 3rd of each three). */
const vacancyTones = [
  "border-[color-mix(in_srgb,#3b82f6_35%,var(--border))] bg-[color-mix(in_srgb,#3b82f6_10%,var(--card))] hover:bg-[color-mix(in_srgb,#3b82f6_10%,var(--card))]",
  "border-[color-mix(in_srgb,#10b981_35%,var(--border))] bg-[color-mix(in_srgb,#10b981_10%,var(--card))] hover:bg-[color-mix(in_srgb,#10b981_10%,var(--card))]",
  "border-[color-mix(in_srgb,#f59e0b_35%,var(--border))] bg-[color-mix(in_srgb,#f59e0b_10%,var(--card))] hover:bg-[color-mix(in_srgb,#f59e0b_10%,var(--card))]",
] as const;

/** The whole top ad bar stays closed for the browser session. */
const CLOSED_KEY = "one-ip:sponsors-top-closed";

function readClosed(): boolean {
  try {
    return sessionStorage.getItem(CLOSED_KEY) === "true";
  } catch {
    return false;
  }
}

export function SponsorLinks({
  items: listed,
}: {
  items?: readonly Sponsor[];
}) {
  const [closed, setClosed] = useState(readClosed);
  const liveSponsors = useActiveSponsors();
  if (closed) return null;

  const items = (listed ?? liveSponsors).filter(
    (sponsor) => (sponsor.placement ?? "home-top") === "home-top",
  );
  const slots = Array.from({ length: 3 }, (_, index) =>
    items.find((item, order) => (item.slot ?? order + 1) === index + 1),
  );
  // A narrow row has no room for banners and vacancies at a readable size.
  const hasBanner = slots.some((sponsor) => sponsor?.image);

  const close = () => {
    setClosed(true);
    try {
      sessionStorage.setItem(CLOSED_KEY, "true");
    } catch {
      // Storage is blocked: the bar still closes until the next page load.
    }
  };

  return (
    <aside
      className="relative flex max-w-full min-w-0 rounded-xl border border-border/50 bg-foreground/[0.025] p-1.5 lg:min-h-11"
      aria-label={t("common.sponsorAdvertisements")}
    >
      <ul className="m-0 flex min-w-0 flex-1 list-none gap-1.5 overflow-x-auto p-0 [scrollbar-width:none]">
        {slots.map((sponsor, index) => {
          if (!sponsor)
            return (
              <li
                key={`vacant-${index}`}
                className={cn(itemClass, hasBanner && "max-lg:hidden")}
              >
                <Link
                  to="/advertise"
                  className={cn(
                    linkClass,
                    "border-dashed text-[12px] font-[550] text-foreground",
                    vacancyTones[index],
                  )}
                >
                  <span>{t("common.advertiseHere")}</span>
                  <span aria-hidden="true">↗</span>
                </Link>
              </li>
            );
          const image = (locale === "en" && sponsor.imageEn) || sponsor.image;
          const href = (locale === "en" && sponsor.hrefEn) || sponsor.href;
          const [width, height] = sponsor.imageSize ?? bannerSize;
          return (
            <li
              key={sponsor.href}
              className={image ? bannerItemClass : itemClass}
              style={
                image
                  ? ({
                      aspectRatio: `${width} / ${height}`,
                      "--banner-ratio": width / height,
                    } as CSSProperties)
                  : undefined
              }
            >
              <a
                className={image ? bannerLinkClass : linkClass}
                href={href}
                target="_blank"
                rel="sponsored noopener noreferrer"
                title={sponsor.name}
              >
                {image ? (
                  <img
                    src={image}
                    alt={sponsor.name}
                    className="block size-full object-contain"
                    width={width}
                    height={height}
                  />
                ) : (
                  <>
                    <span>{sponsor.name}</span>
                    <span aria-hidden="true">↗</span>
                  </>
                )}
              </a>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        data-slot="button"
        onClick={close}
        className="absolute -top-2.5 right-2 z-10 inline-flex h-5 cursor-pointer items-center gap-1 rounded-md border border-border/70 bg-background/95 px-1.5 text-[10px] text-muted-foreground/70 transition-colors hover:bg-background hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        aria-label={t("common.closeTopAdvertisements")}
        title={t("common.closeTopAdvertisements")}
      >
        <span>{t("common.advertisement")}</span>
        <X className="size-2.5" strokeWidth={2} aria-hidden="true" />
      </button>
    </aside>
  );
}
