import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { cloudDemo, loginConfigured, SESSION_COOKIE, verifySession } from "@/lib/cloudAccess";
import { VisionLogin } from "@/components/VisionLogin";
export const dynamic="force-dynamic";
export default async function LoginPage(){
  if(!cloudDemo)redirect("/dashboard");
  const jar=await cookies();
  if(verifySession(jar.get(SESSION_COOKIE)?.value))redirect("/dashboard");
  return <VisionLogin configured={loginConfigured()}/>;
}
