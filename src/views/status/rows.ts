import { t } from "@/i18n";
import { localizeApiMessage } from "@/i18n/api-message";
import { localizeCatalogItem } from "@/lib/localize-catalog";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import {
  getStatusOverview,
  type ServiceStatus,
  type ServiceSummary,
} from "./api";
import rawservices from "./services.json";

export const services = rawservices.map(localizeCatalogItem);

type Service = (typeof services)[number];

export const componentLabels: Record<string, string> = {
  operational: t("common.operational"),
  degraded_performance: t("status.degradedPerformance"),
  partial_outage: t("status.partialOutage"),
  major_outage: t("common.majorOutage"),
  under_maintenance: t("common.underMaintenance"),
};
export const indicatorLabels: Record<string, string> = {
  none: t("common.operational"),
  minor: t("common.minorOutage"),
  major: t("common.majorOutage"),
  critical: t("common.criticalOutage"),
  maintenance: t("common.underMaintenance"),
};

export function toTableRow<T>(
  service: Service,
  query: Pick<UseQueryResult, "isPending" | "isFetching" | "error">,
  data: T,
  error = query.error?.message,
) {
  return {
    ...service,
    data,
    loading: Boolean(service.url) && query.isPending,
    integrated: Boolean(service.url),
    officialStatus: service.officialStatus !== false,
    fetching: Boolean(service.url) && query.isFetching,
    failed: Boolean(service.url && error),
    error: service.url ? error : undefined,
  };
}

/** Home and the status page share one snapshot. Only the status page polls. */
export function useStatusOverview({ enabled = true, poll = false } = {}) {
  const query = useQuery({
    queryKey: ["service-status", "overview"],
    queryFn: async ({ signal, client, queryKey }) => {
      const snapshot = await getStatusOverview(signal);
      const previous =
        client.getQueryData<Record<string, ServiceSummary>>(queryKey);
      const byId: Record<string, ServiceSummary> = {};
      // Preserve the last known status when only one source fails.
      for (const row of snapshot.services) {
        const last = previous?.[row.id];
        byId[row.id] =
          row.error && last?.indicator ? { ...last, error: row.error } : row;
      }
      return byId;
    },
    enabled,
    retry: false,
    staleTime: poll ? 60_000 : 120_000,
    refetchInterval: poll ? 120_000 : false,
  });
  const rows = services.map((service) => {
    const row = query.data?.[service.id];
    return toTableRow(
      service,
      query,
      row?.indicator ? row : undefined,
      row?.error ? localizeApiMessage(row.error) : query.error?.message,
    );
  });
  return { rows, refetch: query.refetch, fetching: query.isFetching };
}
export type StatusRow = ReturnType<typeof useStatusOverview>["rows"][number];
export type StatusDetail = ReturnType<
  typeof toTableRow<ServiceStatus | undefined>
>;
