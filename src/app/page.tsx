"use client";
import { useState } from "react";
import { ArrowUpRight, Compass, Radio, Satellite, ShieldCheck } from "lucide-react";
import { ShoreGuideApp } from "@/components/ShoreGuideApp";
export default function Home() {
 const [dashboard,setDashboard]=useState(false);
 if(dashboard) return <ShoreGuideApp/>;
 return <div className="apple-landing">
 <nav className="landing-nav"><strong>Shore Guide</strong><a href="#technology">Technology</a><button onClick={()=>setDashboard(true)}>Open dashboard <ArrowUpRight size={16}/></button></nav>
 <section className="landing-hero"><div className="ocean-lines" aria-hidden="true"/><div className="landing-copy"><p className="landing-kicker">COASTAL SAFETY · RESEARCH PROTOTYPE</p><h1>Beyond the shore.<br/>Never alone.</h1><p>Connected technology for safer journeys at sea.</p><button onClick={()=>setDashboard(true)}>Explore live dashboard <ArrowUpRight size={19}/></button><a href="#technology">Discover the technology ↓</a></div><div className="landing-coordinates">KERALA · INDIA<br/>MARITIME SAFETY RESEARCH</div></section>
 <section id="technology" className="landing-tech"><p className="landing-kicker">DESIGNED FOR THE SEA</p><h2>Boat-mounted technology.<br/>A meaningful connection.</h2><p>A fixed device installed on the fishing boat connects GPS tracking, distress signals and shore-side monitoring.</p><div className="landing-grid">{[{Icon:Satellite,title:"GPS positioning",desc:"Location and direction-to-shore guidance."},{Icon:Radio,title:"LoRa connectivity",desc:"Long-range radio communication to the shore receiver."},{Icon:Compass,title:"Boat-mounted ESP32",desc:"Fixed onboard unit for navigation and boat motion sensing."},{Icon:ShieldCheck,title:"Shore monitoring",desc:"Raspberry Pi telemetry and emergency alert dashboard."}].map(({Icon,title,desc})=><article key={title}><Icon size={32}/><h3>{title}</h3><p>{desc}</p></article>)}</div></section>
 <section className="landing-cta"><h2>Stay connected.</h2><p>Explore the monitoring prototype.</p><button onClick={()=>setDashboard(true)}>Open dashboard <ArrowUpRight size={18}/></button></section><footer className="landing-footer">Shore Guide · Engineering research prototype · Not a certified rescue service</footer></div>;
}
