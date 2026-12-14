import { timingSafeEqual } from "node:crypto";

// A Vercel deployment is a demonstration, never a live rescue station.
export const cloudDemo = process.env.VERCEL === "1";
function equal(a: string,b: string) {
  const x=Buffer.from(a), y=Buffer.from(b);
  return x.length===y.length && timingSafeEqual(x,y);
}
export function requireCloudOperator(request: Request, bearerOnly=false): Response | null {
  if (!cloudDemo) return null;
  const token=process.env.SHORE_GUIDE_API_TOKEN;
  const auth=request.headers.get("authorization") ?? "";
  if (token && (equal(auth,"Bearer "+token) || (!bearerOnly && equal(auth,"Basic "+Buffer.from("operator:"+token).toString("base64"))))) return null;
  return new Response(JSON.stringify({ok:false,error:"Operator authentication required"}),{status:401,headers:{"Content-Type":"application/json","Cache-Control":"no-store","WWW-Authenticate":'Basic realm="Shore Guide"'}});
}
