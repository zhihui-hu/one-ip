import { HttpError, publicIp, upstream, upstreamRateLimit } from "./http.js";

/**
 * ipbot (https://ipbot.net) is the only data source: IP data, Global Ping (ipbot runs
 * the Globalping measurements) and service status.
 */
export const IPBOT_API_URL = "https://api.ipbot.net";

function sameIp(value, ip) {
  try {
    return publicIp(value) === ip;
  } catch {
    return false;
  }
}

function base(env) {
  return (env?.IPBOT_API_URL?.trim() || IPBOT_API_URL).replace(/\/+$/, "");
}

/** This site's origin as ipbot sees it; huzhihui.com is on ipbot's partner whitelist. */
export const IPBOT_ORIGIN = "https://ip.huzhihui.com";

/**
 * Active partner origins can use session-protected routes. All requests are
 * rate limited, including those from a registered partner.
 */
function headers(env, extra = {}) {
  return {
    Accept: "application/json",
    Origin: env?.IPBOT_ORIGIN?.trim() || IPBOT_ORIGIN,
    ...extra,
  };
}

/**
 * GET JSON from an IP data route, keeping upstream errors out of the response.
 * `IPBOT_API_URL` points at a self-hosted ipbot; it defaults to the public instance.
 */
export async function ipbot(env, path, maxBytes) {
  return upstream(
    `${base(env)}/api${path}`,
    { headers: headers(env), redirect: "manual" },
    maxBytes,
  );
}

/**
 * Calls a whitelist-only route (ping, status, WHOIS, network). ipbot's own 4xx messages
 * (invalid target, unknown service) reach the visitor; anything else is a 502.
 */
async function partner(env, path, init = {}, maxBytes = 2_000_000) {
  let response;
  try {
    response = await fetch(`${base(env)}/api${path}`, {
      ...init,
      headers: headers(env, init.headers),
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new HttpError(502, "外部数据源连接失败或超时");
  }
  if (!response.ok) {
    const error = await response.json().catch(() => undefined);
    const status = response.status;
    if (status === 429) throw upstreamRateLimit(response);
    // A partner registration or gateway failure must not prompt visitors for credentials.
    if (
      status >= 400 &&
      status < 500 &&
      status !== 401 &&
      status !== 403 &&
      error?.code !== "ohttp_required" &&
      error?.error
    )
      throw new HttpError(status, String(error.error).slice(0, 200));
    throw new HttpError(502, `外部数据源暂不可用 (${status})`);
  }
  const length = Number(response.headers.get("Content-Length"));
  if (length > maxBytes) {
    await response.body?.cancel();
    throw new HttpError(502, "外部数据源响应过大");
  }
  const text = await response.text();
  if (text.length > maxBytes) throw new HttpError(502, "外部数据源响应过大");
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(502, "外部数据源返回了无效数据");
  }
}

/** Global Ping probe locations (ipbot keeps Globalping's catalog). */
export const pingNodes = (env) => partner(env, "/ping/nodes", {}, 8_000_000);

/** Starts a measurement; `input` is checked again by ipbot. */
export const startPing = (input, env) =>
  partner(env, "/ping/start", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      host: input.host,
      protocol: input.protocol,
      preferred: input.preferred,
      nodes: input.nodes,
      regions: input.regions,
      perRegion: input.perRegion,
    }),
  });

export function pingResult(id, env) {
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(id))
    throw new HttpError(400, "无效的测量 ID");
  return partner(env, `/ping/result/${id}`);
}

/** ipbot labels third-party monitors by provider; the site only names ipbot. */
const monitorLabel = /\s*\(UptimeRobot\)\s*$/i;

/** One request for the catalog. The overview only includes the latest incident. */
export async function statusOverview(catalog, env) {
  const data = await partner(env, "/status");
  if (!Array.isArray(data?.services))
    throw new HttpError(502, "官方状态数据暂不可用");
  const byId = new Map(data.services.map((row) => [row.id, row]));
  const services = catalog
    .filter((service) => service.url)
    .map(({ id }) => {
      const row = byId.get(id);
      if (!row?.indicator)
        return {
          id,
          indicator: null,
          error: row?.error || "官方状态数据暂不可用",
        };
      return {
        id,
        indicator: row.indicator,
        fetchedAt: row.fetchedAt,
        checkedAt: row.checkedAt,
        incident:
          typeof row.incident?.name === "string"
            ? { name: row.incident.name.replace(monitorLabel, "") }
            : null,
      };
    });
  return { services, fetchedAt: data.fetchedAt };
}

/** Current state, components and incidents of one catalog service. */
export async function serviceStatus(id, env) {
  const data = await partner(env, `/status/${encodeURIComponent(id)}`);
  if (!data?.status?.status?.indicator)
    throw new HttpError(502, data?.error || "官方状态数据暂不可用");
  const status = { ...data.status };
  if (/uptimerobot\.com/i.test(String(status.source ?? "")))
    delete status.source;
  if (Array.isArray(status.components))
    status.components = status.components.map((component) =>
      typeof component?.name === "string"
        ? { ...component, name: component.name.replace(monitorLabel, "") }
        : component,
    );
  return status;
}

/** Location for one public IP. */
export async function geoIp(value, env) {
  const ip = publicIp(value);
  const data = await ipbot(env, `/geoip/${encodeURIComponent(ip)}`, 64_000);
  if (
    !sameIp(data?.ip, ip) ||
    (!data.country && !data.country_code && !data.isp)
  )
    throw new Error("IP 归属地数据源未返回有效结果");
  return {
    ip,
    country: data.country ?? undefined,
    country_code: data.country_code ?? undefined,
    region: data.region ?? undefined,
    city: data.city ?? undefined,
    isp: data.isp ?? undefined,
    asn: data.asn ?? undefined,
    latitude: data.latitude ?? undefined,
    longitude: data.longitude ?? undefined,
    timezone: data.timezone ?? undefined,
    source: "ipbot",
  };
}

const coordinate = (value, limit) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  Math.abs(value) <= limit
    ? value
    : undefined;

/** Location, per-dataset sources and RDAP for one public IP. */
export async function lookupIp(value, env) {
  const ip = publicIp(value);
  const data = await ipbot(env, `/ip/lookup/${encodeURIComponent(ip)}`);
  const geo = data?.geo;
  if (!sameIp(geo?.ip, ip)) throw new Error("IP 数据源返回的地址不匹配");
  return {
    geo: { ...geo, ip, source: "ipbot" },
    sources: (Array.isArray(data.sources) ? data.sources : []).map(
      (source) => ({
        ip,
        source: `ipbot / ${source?.src ?? "—"}`,
        country: source?.country ?? undefined,
        country_code: source?.country_code ?? undefined,
        region: source?.region ?? undefined,
        city: source?.city ?? undefined,
        latitude: coordinate(source?.lat, 90),
        longitude: coordinate(source?.lon, 180),
      }),
    ),
    rdap: data.rdap ?? undefined,
  };
}

/** The home cards need only local evidence. Neither endpoint records a full lookup. */
export async function ipBase(value, env) {
  const ip = publicIp(value);
  const address = encodeURIComponent(ip);
  let data;
  try {
    data = await ipbot(env, `/ip/base/${address}`);
  } catch (error) {
    // Unregistered origins may get 400 (ohttp_required) before the session
    // guard. This address is already validated. Never retry a rate limit.
    if (![400, 401, 404].includes(error.upstreamStatus)) throw error;
    const origin = base(env);
    const path = origin === IPBOT_API_URL ? "/ip/health" : "/api/ip/health";
    const health = await upstream(`${origin}${path}?ip=${address}`, {
      headers: headers(env),
      redirect: "manual",
    });
    if (!sameIp(health?.ip, ip) || !health.flags)
      throw new HttpError(502, "IP 归属地数据源未返回有效结果");
    const { flags } = health;
    return {
      ip,
      country: health.country,
      region: health.region,
      city: health.city,
      isp: health.isp,
      asn: health.asn,
      isResidential: flags.residential,
      is_datacenter: flags.datacenter,
      is_mobile: flags.mobile,
      is_vpn: flags.vpn,
      is_proxy: flags.proxy,
      is_tor: flags.tor,
      is_crawler: flags.crawler,
      is_abuser: flags.abuser,
      trust_score: health.score,
      trust_score_confidence: health.score_confidence,
      purity: health.purity,
      risk: health.risk,
    };
  }
  if (!sameIp(data?.ip, ip) || !data.location || !data.network || !data.risks)
    throw new HttpError(502, "IP 归属地数据源未返回有效结果");
  const { location, network, risks } = data;
  return {
    ip,
    country: location.country,
    countryCode: location.country_code,
    region: location.region,
    city: location.city,
    latitude: location.latitude,
    longitude: location.longitude,
    registered_country_code: location.registered_country_code,
    isp: network.isp,
    asn: network.asn,
    asOrganization: network.organization,
    company_type: network.kind,
    is_public_service: network.type === "public" ? true : undefined,
    isResidential: network.type === "residential" ? true : undefined,
    is_datacenter: network.type === "datacenter" ? true : undefined,
    is_mobile: network.kind === "mobile" ? true : undefined,
    is_vpn: risks.vpn,
    is_proxy: risks.proxy,
    is_tor: risks.tor,
    is_crawler: risks.crawler,
    is_abuser: risks.abuse,
    trust_score: data.score,
    trust_score_confidence: data.score_confidence,
    purity: data.purity,
    risk: data.risk,
    intelligence: { threats: data.threats },
  };
}

/** Full flat profile: location, network, intel flags, scores, history, rDNS and routing. */
export async function ipProfile(value, env) {
  const ip = publicIp(value);
  const data = await ipbot(env, `/ip/profile/${encodeURIComponent(ip)}`);
  if (!sameIp(data?.ip, ip)) throw new Error("IP 数据源返回的地址不匹配");
  return data;
}

/** Prefix, origin ASNs, RPKI, rDNS and upstream topology of one public IP. */
export const ipNetwork = (ip, env) =>
  partner(env, `/ip/network/${encodeURIComponent(ip)}`);

/** RDAP registration for a domain, IP or AS number already checked by `registrationTarget`. */
export const lookupRegistration = (query, env) =>
  partner(env, `/whois/lookup/${encodeURIComponent(query)}`);
