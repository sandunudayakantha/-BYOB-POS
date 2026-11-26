import { useQuery } from "@tanstack/react-query";
import { ownerDashboardStatsQuery } from "@/app/data/http/restaurants/owner-dashboard-stats.query";

export function useOwnerDashboardStats(branchId: string | number | null) {
  return useQuery({
    queryKey: ["owner-dashboard-stats", branchId],
    queryFn: () => ownerDashboardStatsQuery(branchId),
  });
}
