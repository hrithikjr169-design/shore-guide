import { NextResponse } from "next/server";
import { cloudDemo, createSession, loginConfigured, sameOrigin, SESSION_COOKIE, SESSION_SECONDS, sessionFromRequest, verifyCredentials } from "@/lib/cloudAccess";

export const runtime="nodejs";
export const dynamic="force-dynamic";
// Best-effort per-instance throttling; a distributed limiter or managed identity
// service is required before exposing accounts with ordinary human passwords.
const attempts=new Map<string,{count:number,until:number}>();
const headers={"Cache-Control":"no-store"};
const result=(data:object,status=200)=>NextResponse.json(data,{status,headers});
export async function GET(request:Request){
  return result({authenticated:cloudDemo&&sessionFromRequest(request),configured:cloudDemo&&loginConfigured()});
}
export async function POST(request:Request){
  if(!cloudDemo||!sameOrigin(request))return result({ok:false,error:"Sign-in unavailable from this origin."},403);
  if(!loginConfigured())return result({ok:false,error:"Operator access is not configured. Ask your project administrator."},503);
  if(!(request.headers.get("content-type")??"").startsWith("application/json"))return result({ok:false,error:"Invalid request."},415);
  const now=Date.now();
  const ip=(request.headers.get("x-vercel-forwarded-for")??request.headers.get("x-forwarded-for")??"unknown").split(",")[0].trim().slice(0,96);
  for(const [key,v] of attempts)if(v.until<=now)attempts.delete(key);
  if(attempts.size>=4096&&!attempts.has(ip))return result({ok:false,error:"Too many attempts. Try again later."},429);
  const attempt=attempts.get(ip)??{count:0,until:now+15*60*1000};
  if(attempt.count>=8)return result({ok:false,error:"Too many attempts. Try again later."},429);
  attempts.set(ip,{...attempt,count:attempt.count+1});
  try{
    if(Number(request.headers.get("content-length")??0)>2048)return result({ok:false,error:"Invalid request."},400);
    const raw=await request.text();if(raw.length>2048)return result({ok:false,error:"Invalid request."},400);
    const body=JSON.parse(raw);
    if(typeof body.username!=="string"||typeof body.password!=="string"||body.username.length>64||body.password.length>512||!verifyCredentials(body.username,body.password))return result({ok:false,error:"Incorrect username or password."},401);
    attempts.delete(ip);
    const response=result({ok:true});
    response.cookies.set(SESSION_COOKIE,createSession(),{httpOnly:true,secure:true,sameSite:"strict",path:"/",maxAge:SESSION_SECONDS});
    return response;
  }catch{return result({ok:false,error:"Invalid sign-in request."},400);}
}
export async function DELETE(request:Request){
  if(!cloudDemo||!sameOrigin(request))return result({ok:false,error:"Invalid request origin."},403);
  const response=result({ok:true});
  response.cookies.set(SESSION_COOKIE,"",{httpOnly:true,secure:true,sameSite:"strict",path:"/",maxAge:0});
  return response;
}
