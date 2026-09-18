import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { User } from "@shared/models/auth";
import { useCapabilities } from "./use-capabilities";

async function fetchUser(): Promise<User | null> {
  const response = await fetch("/api/auth/user", {
    credentials: "include",
  });

  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`${response.status}: ${response.statusText}`);
  }

  return response.json();
}

async function logout(): Promise<void> {
  window.location.href = "/api/logout";
}

export function useAuth() {
  const queryClient = useQueryClient();
  const capabilities = useCapabilities();
  const { data: user, isLoading } = useQuery<User | null>({
    queryKey: ["/api/auth/user"],
    queryFn: fetchUser,
    retry: false,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });

  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.setQueryData(["/api/auth/user"], null);
    },
  });

  return {
    user,
    isLoading: isLoading || capabilities.isLoading,
    isAuthenticated: capabilities.isAuthenticated,
    role: capabilities.role,
    canEdit: capabilities.canEdit,
    canAdmin: capabilities.canAdmin,
    canManagePlatform: capabilities.canManagePlatform,
    permissions: capabilities.permissions,
    login: () => { window.location.href = "/api/login"; },
    logout: logoutMutation.mutate,
    isLoggingOut: logoutMutation.isPending,
  };
}
