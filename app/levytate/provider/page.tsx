import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ProviderHomeDashboard } from "@/components/levytate-provider/ProviderHomeDashboard";
import { ProviderWorkspace } from "@/components/levytate-provider/ProviderWorkspace";
import { getProviderDeliveryWorkspace, isProviderDeliveryEnvironmentEnabled } from "@/lib/server/levytate-provider-delivery";
import { providerCollaborationEnabled, getProviderShowcaseWorkspace, getProviderHandoffWorkspace } from "@/lib/server/levytate-provider-collaboration";
import { isRequestsEnvironmentEnabled } from "@/lib/server/levytate-request-capability";
import {
  levytateProviderSessionCookie,
  readAuthorisedLevyTateProviderSession,
} from "@/lib/server/levytate-provider-auth";
import { getProviderWorkspaceBootstrapForSession } from "@/lib/server/levytate-service-requests";

export const metadata: Metadata = {
  title: "Overview | LevyTate Provider",
  description: "Manage your authorised apprenticeship programmes, onboarding and learner delivery.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function LevyTateProviderPage() {
  const cookieStore = await cookies();
  const session = await readAuthorisedLevyTateProviderSession(
    cookieStore.get(levytateProviderSessionCookie)?.value,
  );
  if (!session) redirect("/levytate/provider/login");

  const [requests, delivery] = await Promise.all([
    isRequestsEnvironmentEnabled() ? getProviderWorkspaceBootstrapForSession(session) : Promise.resolve(null),
    isProviderDeliveryEnvironmentEnabled() ? getProviderDeliveryWorkspace(session) : Promise.resolve(null),
  ]);

  // Preserve the existing, separately authorised Requests experience when it is enabled.
  // The provider Core overview is a staging-only entry to already-authorised delivery data.
  if (requests?.requestsEnabled) {
    return <ProviderWorkspace initialWorkspace={requests} deliveryAvailable={Boolean(delivery)} />;
  }
  if (!delivery) notFound();

  const collaborationAvailable = providerCollaborationEnabled() && delivery.employers.length > 0;
  const [showcase, handoffs] = collaborationAvailable
    ? await Promise.all([getProviderShowcaseWorkspace(session), getProviderHandoffWorkspace(session)])
    : [null, null];

  return (
    <ProviderHomeDashboard
      delivery={delivery}
      showcases={showcase?.entries ?? []}
      handoffs={handoffs?.handoffs ?? []}
      collaborationAvailable={Boolean(collaborationAvailable)}
    />
  );
}
