import { Suspense } from "react";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { cloudDemo, loginConfigured, SESSION_COOKIE, verifySession } from "@/lib/cloudAccess";
import { VisionLogin } from "@/components/VisionLogin";
export default function LoginPage(){return <Suspense fallback={<main style={{minHeight:'100vh',background:'#081a2d',color:'#d8edff',padding:32}}>Opening Shore Guide…</main>}><LoginContent/></Suspense>;}
async function LoginContent(){
  if(!cloudDemo)redirect("/dashboard");
  const jar=await cookies();
  if(verifySession(jar.get(SESSION_COOKIE)?.value))redirect("/dashboard");
  return <VisionLogin configured={loginConfigured()}/>;
}
