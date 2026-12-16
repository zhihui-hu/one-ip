import { isIP } from "node:net";
import { domainToASCII } from "node:url";

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function upstreamRateLimit(response) {
  const error = new HttpError(429, "外部数据源限流，请稍后重试");
  const seconds = response.headers.get("Retry-After");
  if (seconds && /^\d{1,9}$/.test(seconds)) error.retryAfter = seconds;
  return error;
}
export function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
export function clientIp(request) {
  return request.clientIp ?? request.headers.get("CF-Connecting-IP");
}
export function publicIp(value) {
  if (!isIP(value) || value.includes("%"))
    throw new HttpError(400, "请输入有效的公网 IPv4 或 IPv6 地址");
  const ip =
    isIP(value) === 6
      ? new URL(`https://[${value}]/`).hostname.slice(1, -1)
      : value;
  if (isIP(ip) === 6) {
    if (ip.startsWith("::ffff:")) {
      const [high, low] = ip
        .slice(7)
        .split(":")
        .map((v) => parseInt(v, 16));
      return publicIp(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`);
    }
    // Accept global unicast only; reject local, documentation and benchmark ranges.
    if (
      !/^[23]/.test(ip) ||
      ip.startsWith("2002:") ||
      /^2001:(db8|2|10|20):/.test(ip) ||
      /^2001::/.test(ip)
    )
      throw new HttpError(400, "不支持私有、回环或保留地址");
  } else {
    const [a, b, c] = ip.split(".").map(Number);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 &&
        (b === 168 ||
          (b === 0 && (c === 0 || c === 2)) ||
          (b === 88 && c === 99))) ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
      (a === 203 && b === 0 && c === 113)
    )
      throw new HttpError(400, "不支持私有、回环或保留地址");
  }
  return ip;
}
export function target(value) {
  if (typeof value !== "string" || !value || value.length > 253)
    throw new HttpError(400, "请输入有效的域名或 IP");
  const hostname = value.trim().replace(/\.$/, "").toLowerCase();
  if (isIP(hostname)) return publicIp(hostname);
  if (/[\s/:@%*?#\\]/.test(hostname))
    throw new HttpError(400, "请输入公网域名，不包含协议、路径或端口");
  const normalized = domainToASCII(hostname);
  if (
    normalized.length > 253 ||
    !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9](?:[a-z0-9-]{0,57}[a-z0-9])?)$/.test(
      normalized,
    ) ||
    /\.(localhost|local|internal|test|invalid|example)$/.test(normalized)
  )
    throw new HttpError(400, "请输入公网域名，不包含协议、路径或端口");
  return normalized;
}
async function boundedText(response, maxBytes = 2_000_000, errorStatus = 502) {
  const reader = response.body?.getReader();
  if (!reader) throw new HttpError(errorStatus, "JSON 内容为空");
  let size = 0;
  const chunks = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes)
        throw new HttpError(
          errorStatus === 400 ? 413 : errorStatus,
          "JSON 内容过大",
        );
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(bytes);
}
export async function boundedJson(
  response,
  maxBytes = 2_000_000,
  errorStatus = 502,
) {
  const text = await boundedText(response, maxBytes, errorStatus);
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(errorStatus, "内容不是有效 JSON");
  }
}
export async function upstream(
  url,
  init = {},
  maxBytes = 2_000_000,
  mode = "json",
) {
  let response;
  try {
    response = await fetch(url, {
      ...init,
      signal: init.signal
        ? AbortSignal.any([init.signal, AbortSignal.timeout(10_000)])
        : AbortSignal.timeout(10_000),
    });
  } catch {
    throw new HttpError(502, "外部数据源连接失败或超时");
  }
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 429) throw upstreamRateLimit(response);
    const error = new HttpError(502, `外部数据源暂不可用 (${response.status})`);
    error.upstreamStatus = response.status;
    throw error;
  }
  return mode === "text"
    ? boundedText(response, maxBytes)
    : boundedJson(response, maxBytes);
}
export async function inputJson(request) {
  if (!request.headers.get("Content-Type")?.includes("application/json"))
    throw new HttpError(415, "需要 application/json");
  const value = await boundedJson(request, 4096, 400);
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new HttpError(400, "需要 JSON 对象");
  return value;
}
