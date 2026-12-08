/** Supabase Auth, Storage and PostgREST accept secret keys in apikey.
 * Legacy service-role JWTs also authenticate the downstream request as a bearer.
 */
export function serviceKeyHeaders(key: string): Record<string, string> {
  if (key.startsWith("sb_secret_")) return { apikey: key };
  return { apikey: key, Authorization: `Bearer ${key}` };
}
