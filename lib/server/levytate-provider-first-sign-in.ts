import "server-only";
import { serviceKeyHeaders } from "@/lib/server/levytate-service-key-headers";
import { getLevyTateSupabaseConfig } from "@/lib/server/levytate-supabase";

type AdminUser = { id: string; email?: string };

function unavailable(): Error {
  return new Error("Provider authentication provisioning is temporarily unavailable.");
}

/**
 * Create the GoTrue identity for an existing, active, pending provider account
 * without reopening public signups. Only call this after verifying the
 * provider's canonical membership and current employer delivery grant.
 *
 * Auth identity creation does not grant any employer or provider permissions.
 * Access still requires verified magic-link callback and scoped membership.
 */
export async function ensurePendingProviderAuthIdentity(email: string): Promise<void> {
  const config = getLevyTateSupabaseConfig();
  if (!config) throw unavailable();

  const request = async (path: string, init: RequestInit = {}) => {
    try {
      return await fetch(`${config.url}/auth/v1/${path}`, {
        ...init,
        headers: {
          ...serviceKeyHeaders(config.serviceRoleKey),
          "Content-Type": "application/json",
          ...(init.headers ?? {}),
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw unavailable();
    }
  };

  async function userExists(): Promise<boolean> {
    const size = 1000;
    for (let page = 1; page <= 100; page += 1) {
      const response = await request(`admin/users?page=${page}&per_page=${size}`);
      if (!response.ok) throw unavailable();
      const value = await response.json().catch(() => null) as { users?: AdminUser[] } | null;
      if (!value || !Array.isArray(value.users)) throw unavailable();
      if (value.users.some((user) => user.email?.trim().toLowerCase() === email)) return true;
      if (value.users.length < size) return false;
    }
    throw unavailable();
  }

  if (await userExists()) return;

  const response = await request("admin/users", {
    method: "POST",
    body: JSON.stringify({
      email,
      email_confirm: true,
      user_metadata: { levytate_provider_access: true },
    }),
  });
  if (response.ok) {
    const value = await response.json().catch(() => null) as AdminUser | null;
    if (value?.id && value.email?.trim().toLowerCase() === email) return;
    // Some GoTrue versions wrap the user in a data object.
    if (await userExists()) return;
    throw unavailable();
  }

  // A second request, or an administrator, may have created the identity
  // after our read. Accept that race only if the exact identity now exists.
  if (response.status === 422 && await userExists()) return;
  throw unavailable();
}
