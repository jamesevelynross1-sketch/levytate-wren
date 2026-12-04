import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { levytateBetaSessionCookie } from "@/lib/levytate/config/beta-access";
import { readAuthorisedLevyTateBetaSession } from "@/lib/server/levytate-authorised-session";
import { getEmployerProviderCollaboration, ProviderCollaborationError } from "@/lib/server/levytate-provider-collaboration";
import { assertExpectedWorkspace, ClientRequestError } from "@/lib/server/levytate-request-boundary";
const response=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store, max-age=0","X-Robots-Tag":"noindex, nofollow"}});
export async function GET(request:Request){
 try{
  const store=await cookies();
  const session=await readAuthorisedLevyTateBetaSession(store.get(levytateBetaSessionCookie)?.value);
  if(!session)return response({message:"Unauthorised."},401);
  await assertExpectedWorkspace(request,session.email);
  return response({ok:true,workspace:await getEmployerProviderCollaboration(session)});
 }catch(error){
  if(error instanceof ProviderCollaborationError||error instanceof ClientRequestError)return response({message:error.message},error.status);
  return response({message:"Provider collaboration is temporarily unavailable."},503);
 }
}
