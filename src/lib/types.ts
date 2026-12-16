export interface Geo {
  ip: string;
  country?: string;
  country_code?: string;
  region?: string;
  city?: string;
  isp?: string;
  asn?: number | string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
  source?: string;
}
export interface Risk {
  available: boolean;
  source?: string;
  reason?: string;
  /** IPBot identity risk, 0–100. Higher values indicate more risk. */
  score?: number;
  fraud_score?: number;
  vpn?: boolean;
  proxy?: boolean;
  residential_proxy?: boolean;
  relay?: boolean;
  tor?: boolean;
  bot_status?: boolean;
  recent_abuse?: boolean;
  connection_type?: string;
}
export interface Lookup {
  geo: Geo;
  sources: Geo[];
  risk: Risk;
  rdap?: Record<string, unknown>;
}
export type RtcCandidateKind = "host" | "srflx" | "prflx" | "relay";
export type RtcStatus = "match" | "leak" | "local" | "unverified";
export interface RtcResult {
  ip: string;
  type: string;
  public: boolean;
  geo?: Geo;
  kind?: RtcCandidateKind;
  family?: 4 | 6;
  protocols?: string[];
  status?: RtcStatus;
}
