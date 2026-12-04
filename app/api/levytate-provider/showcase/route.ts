import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { levytateProviderSessionCookie, readAuthorisedLevyTateProviderSession } from "@/lib/server/levytate-provider-auth";
import { getProviderShowcaseWorkspace, saveProviderShowcase, ProviderCollaborationError } from "@/lib/server/levytate-provider-collaboration";
import { ClientRequestError, readAuthenticatedJson } from "@/lib/server/levytate-request-boundary";

const response=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store, max-age=0","X-Robots-Tag":"noindex, nofollow"}});
async function currentSession(){const store=await cookies();return readAuthorisedLevyTateProviderSession(store.get(levytateProviderSessionCookie)?.value);}
function failure(error:unknown){if(error instanceof ProviderCollaborationError||error instanceof ClientRequestError)return response({message:error.message},error.status);return response({message:"Provider programme updates are temporarily unavailable."},503);}
export async function GET(){
 try{const session=await currentSession();if(!session)return response({message:"Unauthorised."},401);return response({ok:true,workspace:await getProviderShowcaseWorkspace(session)});}
 catch(error){return failure(error);}
}
export async function POST(request:Request){
 try{const session=await currentSession();if(!session)return response({message:"Unauthorised."},401);
 const body=await readAuthenticatedJson(request,session.email,24*1024);
 return response({ok:true,entry:await saveProviderShowcase(session,body)});}
 catch(error){return failure(error);}
}
