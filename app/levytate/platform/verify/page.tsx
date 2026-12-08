import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { platformChallengeCookie } from "@/lib/server/levytate-platform-auth";
import { PlatformVerification } from "./verification";

export const dynamic = "force-dynamic";
export const metadata = {title:"Verify administrator access | LevyTate",robots:{index:false,follow:false},referrer:"no-referrer" as const};
export default async function VerifyAdministrator() {
  if (!(await cookies()).has(platformChallengeCookie)) redirect("/login");
  return <PlatformVerification />;
}
