import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ProviderCollaborationWorkspace } from "@/components/levytate-provider/ProviderCollaborationWorkspace";
import { levytateProviderSessionCookie, readAuthorisedLevyTateProviderSession } from "@/lib/server/levytate-provider-auth";
import { providerCollaborationEnabled, getProviderShowcaseWorkspace, getProviderHandoffWorkspace } from "@/lib/server/levytate-provider-collaboration";

export const metadata:Metadata={
 title:"Programmes & referrals | LevyTate Provider",
 description:"Manage provider-supplied programme information and employer onboarding handoffs.",
 robots:{index:false,follow:false},
};
export const dynamic="force-dynamic";
export const revalidate=0;
export default async function ProviderCollaborationPage({searchParams}:{searchParams:Promise<{tab?:string}>}){
 if(!providerCollaborationEnabled())notFound();
 const store=await cookies();
 const session=await readAuthorisedLevyTateProviderSession(store.get(levytateProviderSessionCookie)?.value);
 if(!session)redirect("/levytate/provider/login");
 const [showcase,handoffs]=await Promise.all([
  getProviderShowcaseWorkspace(session),getProviderHandoffWorkspace(session),
 ]);
 const {tab}=await searchParams;
 const view=tab==="handoffs"?"handoffs":tab==="resources"?"resources":"showcase";
 return <ProviderCollaborationWorkspace key={view} initialShowcase={showcase} initialHandoffs={handoffs} initialSection={view}/>;
}
