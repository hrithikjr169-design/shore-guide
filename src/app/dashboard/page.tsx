import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cloudDemo, SESSION_COOKIE, verifySession } from "@/lib/cloudAccess";
import { ShoreGuideApp } from "@/components/ShoreGuideApp";
export const dynamic="force-dynamic";
export default async function Dashboard({searchParams}:{searchParams:Promise<{mode?:string}>}){
  const params=await searchParams;
  if(params.mode==="guest")return <ShoreGuideApp key="guest" access="guest"/>;
  if(!cloudDemo)return <ShoreGuideApp key="station" access="station"/>;
  const jar=await cookies();
  if(!verifySession(jar.get(SESSION_COOKIE)?.value))redirect("/login");
  return <ShoreGuideApp key="operator" access="operator"/>;
}
