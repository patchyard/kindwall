import { QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Account, MemberRole, Overview, ServerConfig, Space, Wall } from "@kindwall/shared";
import { ApiError, request } from "./api";

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Don't retry answers the server gave on purpose (not found, forbidden, invalid).
        retry: (failures, error) =>
          !(error instanceof ApiError && error.status >= 400 && error.status < 500) && failures < 2,
        // New testimonials arrive from other people at any time, so lists are refreshed when a
        // page opens and when you come back to the tab. Editors copy their data into local
        // form state once, so a refresh never overwrites unsaved changes.
        refetchOnWindowFocus: true,
        staleTime: 0,
      },
    },
  });
}

export const keys = {
  account: ["account"] as const,
  server: ["server"] as const,
  overview: ["overview"] as const,
  spaces: ["spaces"] as const,
  space: (id: string) => ["spaces", id] as const,
  walls: ["walls"] as const,
  wall: (id: string) => ["walls", id] as const,
  testimonials: ["testimonials"] as const,
  members: ["members"] as const,
  activity: ["activity"] as const,
};

/** Who is signed in, or null when nobody is. */
export function useAccount() {
  return useQuery({
    queryKey: keys.account,
    queryFn: async () => {
      try {
        return await request<Account>("/api/account");
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 60_000,
  });
}

/** The signed-in account. Only use inside pages behind <RequireAccount>. */
export function useSignedIn(): Account {
  const { data } = useAccount();
  if (!data) throw new Error("useSignedIn used outside a signed-in page");
  return data;
}

export function useServerConfig() {
  return useQuery({
    queryKey: keys.server,
    queryFn: () => request<ServerConfig>("/api/server"),
    staleTime: 5 * 60_000,
  });
}

export function useOverview() {
  return useQuery({
    queryKey: keys.overview,
    queryFn: () => request<Overview>("/api/workspace/overview"),
    // Keeps the pending count in the navigation current while the dashboard is open.
    refetchInterval: 60_000,
  });
}

export function useSpaces() {
  return useQuery({
    queryKey: keys.spaces,
    queryFn: () => request<{ items: Space[] }>("/api/spaces"),
    select: (data) => data.items,
  });
}

export function useWalls() {
  return useQuery({
    queryKey: keys.walls,
    queryFn: () => request<{ items: Wall[] }>("/api/walls"),
    select: (data) => data.items,
  });
}

/** Owners and admins manage spaces, members and data. */
export function canManage(role: MemberRole): boolean {
  return role === "owner" || role === "admin";
}

/** After a moderation change, everything that shows counts or lists is stale. */
export function useRefreshInbox() {
  const client = useQueryClient();
  return () => {
    void client.invalidateQueries({ queryKey: keys.testimonials });
    void client.invalidateQueries({ queryKey: keys.overview });
    void client.invalidateQueries({ queryKey: keys.spaces });
  };
}

/** Switching workspace (or signing out) makes every cached list belong to someone else. */
export function useReplaceAccount() {
  const client = useQueryClient();
  return (account: Account | null) => {
    client.removeQueries({
      predicate: (query) => query.queryKey[0] !== "account" && query.queryKey[0] !== "server",
    });
    client.setQueryData(keys.account, account);
  };
}
