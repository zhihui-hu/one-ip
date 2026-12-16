import { endpoint } from "@/lib/network";

export interface ServiceSummary {
  id: string;
  indicator: string | null;
  fetchedAt?: string;
  checkedAt?: string | null;
  incident?: { name: string } | null;
  error?: string;
}

export const getStatusOverview = (signal: AbortSignal) =>
  endpoint<{ services: ServiceSummary[]; fetchedAt: string }>("/status", {
    signal,
  });

export interface ServiceStatus {
  status: { indicator: string; description: string };
  incidents?: {
    id: string;
    name: string;
    status: string;
    updated_at?: string;
    shortlink?: string;
  }[];
  components?: { id: string; name: string; status: string }[];
  fetchedAt: string;
  checkedAt?: string;
  source?: string;
}
export const getStatus = (id: string, signal?: AbortSignal) =>
  endpoint<ServiceStatus>(`/status/${id}`, { signal });
