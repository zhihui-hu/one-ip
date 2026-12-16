import { t } from "@/i18n";
import { sameIp } from "@/lib/ip-address";
import { endpoint, HttpRequestError } from "@/lib/network";
import type { Geo, Lookup } from "@/lib/types";
import { adaptIpbot, ipbotProfileSchema, type IpbotLookup } from "./ipbot.ts";
import type { IpNetwork } from "./route-graph/types.ts";

async function readProfile(
  kind: "base" | "profile",
  ip: string,
  signal?: AbortSignal,
) {
  const data = await endpoint<unknown>(
    `/ip/${kind}/${encodeURIComponent(ip)}`,
    { signal },
  );
  const result = ipbotProfileSchema.safeParse(data);
  if (!result.success)
    throw new Error(t("api.theIpLocationSourceReturnedNoValidResult"));
  if (!sameIp(result.data.ip, ip))
    throw new Error(t("ip.ipReturnedSourceDoesMatchRequestedAddress"));
  return adaptIpbot(result.data);
}

/** Never let a partial home card satisfy a full detail query. */
export const ipBaseQuery = (ip?: string) => ({
  queryKey: ["lookup-ip-base", ip],
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    readProfile("base", ip!, signal),
  enabled: Boolean(ip),
  staleTime: 300_000,
  retry: false,
});

export const lookupIp = (ip: string, signal?: AbortSignal) =>
  readProfile("profile", ip, signal);

/** Location-only ipbot lookup, used when the full profile is busy or failed. */
export async function lookupIpLocation(
  ip: string,
  signal?: AbortSignal,
): Promise<IpbotLookup> {
  const data = await endpoint<Partial<Lookup>>(
    `/ip/lookup/${encodeURIComponent(ip)}`,
    { signal },
  );
  if (!sameIp(data.geo?.ip, ip))
    throw new Error(t("ip.ipReturnedSourceDoesMatchRequestedAddress"));
  const geo: Geo = { ...data.geo, ip };
  const sources = (data.sources ?? []).filter((source) =>
    sameIp(source.ip, ip),
  );
  if (!sources.length && !geo.country && !geo.country_code && !geo.isp)
    throw new Error(t("api.theIpLocationSourceReturnedNoValidResult"));
  const profile = ipbotProfileSchema.parse({
    ip,
    country: geo.country,
    countryCode: geo.country_code,
    region: geo.region,
    city: geo.city,
    isp: geo.isp,
    asn: typeof geo.asn === "number" ? geo.asn : undefined,
  });
  return {
    profile,
    geo,
    sources,
    rdap: data.rdap,
    risk: { available: false, reason: t("ip.primarySourceUnavailable") },
    fallback: true,
  };
}

/** Prefer the full profile; degrade to the location lookup when it fails. */
export async function lookupIpWithFallback(ip: string, signal?: AbortSignal) {
  try {
    return await lookupIp(ip, signal);
  } catch (error) {
    signal?.throwIfAborted();
    // A busy report can fall back to location. An explicit quota cooldown
    // applies to both routes, so don't spend another request on it.
    if (error instanceof HttpRequestError && error.retryAfter) throw error;
    try {
      return await lookupIpLocation(ip, signal);
    } catch {
      signal?.throwIfAborted();
      throw error;
    }
  }
}

export const currentIp = (signal?: AbortSignal) =>
  endpoint<Geo>("/me", { signal });

export const ipNetwork = (ip: string, signal?: AbortSignal) =>
  endpoint<IpNetwork>(`/ip/network/${encodeURIComponent(ip)}`, { signal });
