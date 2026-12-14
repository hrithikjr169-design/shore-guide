import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cloudDemo, SESSION_COOKIE, verifySession } from "@/lib/cloudAccess";
import { ShoreGuideApp } from "@/components/ShoreGuideApp";
export default function Dashboard(props:{searchParams:Promise<{mode?:string}>}){return <Suspense fallback={<main style={{minHeight:"100vh",background:"#081a2d",color:"#d8edff",padding:32}}>Opening workspace…</main>}><DashboardContent {...props}/></Suspense>;}
async function DashboardContent({searchParams}:{searchParams:Promise<{mode?:string}>}){
  const params=await searchParams;
  if(params.mode==="guest")return <ShoreGuideApp key="guest" access="guest"/>;
  if(!cloudDemo)return <ShoreGuideApp key="station" access="station"/>;
  const jar=await cookies();
  if(!verifySession(jar.get(SESSION_COOKIE)?.value))redirect("/login");
  return <ShoreGuideApp key="operator" access="operator"/>;
}
