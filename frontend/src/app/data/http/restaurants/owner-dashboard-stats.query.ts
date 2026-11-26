import { apiClient } from "@/app/core/http/api-client";

export async function ownerDashboardStatsQuery(branchId: string | number | null): Promise<any> {
  const res = await apiClient.get("/owner/dashboard-stats", {
    params: branchId ? { branchId } : {},
  });
  return (res as any)?.data ?? {};
}
