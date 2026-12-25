import { getMyPlans, listPlans } from "@/lib/plans.functions";

/** Shared by the plan hooks and the launch prefetch. */
export const plansQuery = { queryKey: ["plans"] as const, queryFn: () => listPlans(), staleTime: 10 * 60_000 };
export const myPlansQuery = { queryKey: ["my-plans"] as const, queryFn: () => getMyPlans(), staleTime: 30_000 };
