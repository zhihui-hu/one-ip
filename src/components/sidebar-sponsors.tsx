import { useState } from "react";
import { Link } from "react-router-dom";
import { useActiveSponsors } from "@/hooks/use-active-sponsors";
import { locale, t } from "@/i18n";
import { adCreativeStandards } from "@/lib/ad-slots";
import type { SponsorPlacement } from "@/lib/sponsors";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";

/** 1000px main column + two 140px rails + 20px gaps and outer margins. */
const sideSlots = [
  { id: "home-left", position: "left-[calc(50%-660px)]" },
  { id: "home-right", position: "right-[calc(50%-660px)]" },
] as const;
const showVacantSlots = false;

export function SidebarSponsors() {
  const [closed, setClosed] = useState<readonly SponsorPlacement[]>([]);
  const sponsors = useActiveSponsors();
  const { width, height, ratio } = adCreativeStandards.sidebar;

  return sideSlots.map((slot) => {
    if (closed.includes(slot.id)) return null;
    const sponsor = sponsors.find((item) => item.placement === slot.id);
    if (!sponsor && !showVacantSlots) return null;
    const image = (locale === "en" && sponsor?.imageEn) || sponsor?.image;
    const linkClass = cn(
      "block h-full w-full overflow-hidden rounded-xl no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
      !image &&
        "border border-dashed border-primary/25 bg-primary/5 hover:bg-primary/10",
    );
    const content = image ? (
      <img
        src={image}
        alt={sponsor?.name}
        width={width}
        height={height}
        className="block size-full object-contain"
      />
    ) : (
      <span className="flex size-full flex-col items-center justify-center gap-2 px-3 text-center">
        <span className="text-[13px] font-medium text-foreground">
          {sponsor?.name ?? t("common.advertiseHere")}
        </span>
        <span className="text-[11px] text-muted-foreground">
          {t(`advertise.slots.${slot.id}.name`)}
        </span>
        <span className="font-mono text-[10px] text-muted-foreground">
          {width}×{height} · {ratio}
        </span>
        {!sponsor && (
          <span className="mt-1 text-[11px] text-primary/80">
            {t("advertise.viewData")}
          </span>
        )}
      </span>
    );

    return (
      <aside
        key={slot.id}
        data-plain-links
        aria-label={t(`advertise.slots.${slot.id}.name`)}
        className={cn(
          "fixed top-24 z-20 hidden w-[140px] rounded-xl bg-foreground/[0.025] min-[1360px]:block",
          slot.position,
          !sponsor &&
            "opacity-60 transition-opacity duration-200 hover:opacity-90 focus-within:opacity-100",
        )}
        style={{ aspectRatio: `${width} / ${height}` }}
      >
        {sponsor ? (
          <a
            href={sponsor.href}
            target="_blank"
            rel="sponsored noopener noreferrer"
            className={linkClass}
          >
            {content}
          </a>
        ) : (
          <Link to="/advertise" className={linkClass}>
            {content}
          </Link>
        )}
        <button
          type="button"
          data-slot="button"
          onClick={() => setClosed((current) => [...current, slot.id])}
          aria-label={t("common.closeAdvertisement")}
          title={t("common.closeAdvertisement")}
          className="absolute -top-2.5 right-1 inline-flex h-5 cursor-pointer items-center gap-1 rounded-md border border-border/70 bg-background/95 px-1.5 text-[10px] text-muted-foreground/70 transition-colors hover:bg-background hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <span>{t("common.advertisement")}</span>
          <X className="size-2.5" strokeWidth={2} aria-hidden="true" />
        </button>
      </aside>
    );
  });
}
