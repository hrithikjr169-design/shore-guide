"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Compass, Eye, EyeOff, LockKeyhole, ShieldCheck, UserRound, Radio } from "lucide-react";
import styles from "./VisionLogin.module.css";
export function VisionLogin({configured}:{configured:boolean}){
 const [username,setUsername]=useState("");
 const [password,setPassword]=useState("");
 const [visible,setVisible]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 async function submit(event:FormEvent<HTMLFormElement>){
   event.preventDefault();if(busy||!configured)return;
   setBusy(true);setError("");
   try{
     const response=await fetch("/api/auth/session",{method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify({username,password}),cache:"no-store"});
     const data=await response.json();
     if(!response.ok){setError(data.error||"Unable to sign in.");return;}
     setPassword("");window.location.assign("/dashboard");
   }catch{setError("Connection unavailable. Please try again.");}
   finally{setBusy(false);}
 }
 return <main className={styles.scene}>
  <div className={styles.atmosphere} aria-hidden="true"><div className={styles.orbitOne}/><div className={styles.orbitTwo}/><div className={styles.orbitThree}/><div className={styles.halo}/><div className={styles.horizon}/></div>
  <header className={styles.top}><Link href="/" className={styles.brand}><span className={styles.mark}><Compass size={22}/></span><span>Shore Guide</span></Link><span className={styles.topLabel}><LockKeyhole size={13}/> Operator access</span></header>
  <section className={styles.content}>
   <div className={styles.intro}><span className={styles.eyebrow}><span className={styles.dot}/> MARITIME INTELLIGENCE</span><h1>Beyond<br/><span>boundaries.</span></h1><p>A smarter connection between land and sea. Your workspace for coastal safety research.</p><div className={styles.mini}><Radio size={17}/><span>GPS · LoRa · Shore intelligence</span></div></div>
   <div className={styles.glass}>
    <div className={styles.emblem}><ShieldCheck size={26}/></div><div className={styles.kicker}>SECURE WORKSPACE</div><h2>Welcome aboard.</h2><p className={styles.description}>Sign in with your project operator credentials.</p>
    <form onSubmit={submit}>
     <label htmlFor="operator-user">Username</label><div className={styles.field}><UserRound size={17}/><input id="operator-user" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={64} placeholder="Operator username" value={username} onChange={e=>setUsername(e.target.value)}/></div>
     <label htmlFor="operator-password">Password</label><div className={styles.field}><LockKeyhole size={17}/><input id="operator-password" name="password" autoComplete="current-password" required maxLength={512} type={visible?"text":"password"} placeholder="Enter your password" value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" className={styles.eye} aria-label={visible?"Hide password":"Show password"} aria-pressed={visible} onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>
     {(!configured||error)&&<p className={styles.error} role="alert">{error||"Operator credentials have not been configured. You can still explore the public demo."}</p>}
     <button className={styles.primary} disabled={busy||!configured} type="submit">{busy?"Signing in…":"Sign in securely"}<ArrowRight size={18}/></button>
    </form>
    <div className={styles.divider}><span/>OR<span/></div>
    <Link className={styles.guest} href="/dashboard?mode=guest">Explore public demo <ArrowUpRight size={16}/></Link><p className={styles.note}>No account needed · Simulated vessels only</p>
   </div>
  </section>
  <footer className={styles.footer}><span>SHORE GUIDE · RESEARCH PROTOTYPE</span><span>KERALA, INDIA</span><Link href="/">Back to overview</Link></footer>
 </main>;
}
