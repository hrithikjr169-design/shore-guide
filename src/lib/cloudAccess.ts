import { createHmac, randomBytes, timingSafeEqual, scrypt } from "node:crypto";
import { promisify } from "node:util";
const derive = promisify(scrypt) as (password: string, salt: Buffer, keylen: number, options: {N:number;r:number;p:number;maxmem:number}) => Promise<Buffer>;

// Cloud is a research demo. Actual radio telemetry stays on the Raspberry Pi.
export const cloudDemo = process.env.VERCEL === "1";
export const SESSION_COOKIE = "__Host-shore_session";
export const SESSION_SECONDS = 60 * 60;
export function equal(a:string,b:string) {
  const x=Buffer.from(a),y=Buffer.from(b);
  return x.length===y.length && timingSafeEqual(x,y);
}
function account(){
  const username=process.env.SHORE_GUIDE_OPERATOR_USERNAME;
  const digest=process.env.SHORE_GUIDE_OPERATOR_HASH;
  const secret=process.env.SHORE_GUIDE_SESSION_SECRET;
  if(!username||!digest||!secret||!(/^[A-Za-z0-9_.-]{1,64}$/).test(username)||!(/^[a-f0-9]{48}:[a-f0-9]{64}$/).test(digest)||!(/^[a-f0-9]{64}$/).test(secret))return undefined;
  const [salt,hash]=digest.split(":");
  return {username,salt,hash,secret,digest};
}
export function loginConfigured(){return Boolean(account());}
export async function verifyCredentials(username:string,pass:string){
  const a=account();if(!a||Buffer.byteLength(pass)>512)return false;
  const candidate=await derive(pass,Buffer.from(a.salt,"hex"),32,{N:32768,r:8,p:1,maxmem:67108864});
  return equal(username,a.username)&&timingSafeEqual(candidate,Buffer.from(a.hash,"hex"));
}
function password(){
  const a=account();
  // Separate signing secret, bound to the configured credential so rotation invalidates sessions.
  return a?createHmac("sha256",Buffer.from(a.secret,"hex")).update("shore-guide/account/v2\0"+a.username+"\0"+a.digest).digest("hex"):undefined;
}
function signature(payload:string,key:string) {
  return createHmac("sha256",key).update("shore-guide/session/v1\0"+payload).digest("base64url");
}
export function createSession() {
  const key=password();if(!key)throw new Error("Operator login not configured");
  const payload=Math.floor(Date.now()/1000+SESSION_SECONDS)+"."+randomBytes(24).toString("base64url");
  return payload+"."+signature(payload,key);
}
export function verifySession(value?:string|null) {
  const key=password();if(!key||!value||value.length>160)return false;
  const parts=value.split(".");
  if(parts.length!==3||!/^\d{10}$/.test(parts[0])||!/^[-_A-Za-z0-9]{32}$/.test(parts[1]))return false;
  const now=Math.floor(Date.now()/1000),expires=Number(parts[0]);
  return expires>now&&expires<=now+SESSION_SECONDS&&equal(parts[2],signature(parts[0]+"."+parts[1],key));
}
export function sessionFromRequest(request:Request) {
  const value=request.headers.get("cookie")?.split(";").map(s=>s.trim()).find(s=>s.startsWith(SESSION_COOKIE+"="))?.slice(SESSION_COOKIE.length+1);
  return verifySession(value);
}
export function sameOrigin(request:Request) {
  try{
    const origin=new URL(request.headers.get("origin")??"");
    const host=request.headers.get("host")??new URL(request.url).host;
    return origin.protocol==="https:"&&origin.host===host;
  }catch{return false;}
}
export function requireCloudOperator(request:Request,bearerOnly=false):Response|null{
  if(!cloudDemo)return null;
  const token=process.env.SHORE_GUIDE_API_TOKEN;
  const auth=request.headers.get("authorization")??"";
  if(token&&equal(auth,"Bearer "+token))return null;
  if(!bearerOnly&&sessionFromRequest(request)){
    if(["GET","HEAD"].includes(request.method)||sameOrigin(request))return null;
    return Response.json({ok:false,error:"Cross-origin request rejected"},{status:403,headers:{"Cache-Control":"no-store"}});
  }
  // Deliberately no WWW-Authenticate header: the branded UI owns sign-in.
  return Response.json({ok:false,error:"Operator authentication required"},{status:401,headers:{"Cache-Control":"no-store"}});
}
