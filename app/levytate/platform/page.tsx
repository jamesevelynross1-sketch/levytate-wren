import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { levytateBetaSessionCookie } from "@/lib/levytate/config/beta-access";
import { readAuthorisedLevyTateBetaSession } from "@/lib/server/levytate-authorised-session";

export const dynamic = "force-dynamic";

export default async function PlatformAdministration() {
  const token = (await cookies()).get(levytateBetaSessionCookie)?.value;
  const current = await readAuthorisedLevyTateBetaSession(token);
  if (!current) redirect("/login");
  if (current.accessLevel !== "beta_admin") notFound();
  redirect("/app?module=Home");
}
