"use client";

import { useEffect, useRef } from "react";

const vertex = `attribute vec2 position;void main(){gl_Position=vec4(position,0.,1.);}`;
const common = `precision highp float;uniform vec2 resolution;uniform float time;uniform vec2 mouse;
float hash(float n){return fract(sin(n*127.1)*43758.5453123);}
float noise(float n){float i=floor(n),f=fract(n);return mix(hash(i),hash(i+1.),f*f*(3.-2.*f));}
vec2 rot(vec2 p,float a){return mat2(cos(a),sin(a),-sin(a),cos(a))*p;}
`;
const waves =
  common +
  `
float warpA(float x,float t){return sin(x*2.123)*.2+sin(x*3.234+t*4.345)*.1+sin(x*.589+t*.934)*.5;}
float warpB(float x,float t){return sin(x*1.345)*.3+sin(x*2.734+t*3.345)*.2+sin(x*.189+t*.934)*.3;}
void main(){
 vec2 p=rot(gl_FragCoord.xy/resolution*2.-1.,radians(-50.));
 float t=time*.1;vec2 mp=rot(mouse*2.-1.,radians(-50.));
 float bend=2.*exp(-dot(p-mp,p-mp)*4.);
 vec2 a=p+vec2(warpA(p.y,t*.5)+bend,-warpA(p.x*cos(t)*1.235,t*.5));
 vec2 b=p+vec2(warpB(p.y,t*.5)+bend,-warpB(p.x*sin(t)*1.235,t*.5));
 vec2 q=mix(a,b,mix(a,b,.5));
 float mask=1.-smoothstep(0.,.4,abs(q.y));
 float y=q.y*mix(36.,32.,mask), n=noise(abs(y));
 float ridge=pow(step(abs(n-q.x)*2.,1.5707963)*cos(2.*(n-q.x)),5.);
 float f=max(fract(y),fract(-y));float lines=f*f+pow(f,4.);
 float pattern=mask*lines;
 float r=(pattern+lines*ridge)*(cos(q.y+t*.234)*.5+1.);
 float g=(pattern+mask*ridge)*(sin(q.x+t*1.745)*.5+1.);
 float bcol=(pattern+lines*ridge)*(cos(q.x+t*.534)*.5+1.);
 float c=(r+g+bcol)*.2;gl_FragColor=vec4(vec3(c),clamp(c*1.732,0.,1.));
}`;
const aurora =
  common +
  `
vec3 perm(vec3 v){return mod((34.*v+1.)*v,289.);}
float simplex(vec2 v){
 const vec4 C=vec4(.211324865405187,.366025403784439,-.577350269189626,.024390243902439);
 vec2 i=floor(v+dot(v,C.yy)),p=v-i+dot(i,C.xx);
 vec2 stepper=p.x>p.y?vec2(1.,0.):vec2(0.,1.);
 vec4 q=p.xyxy+C.xxzz;q.xy-=stepper;i=mod(i,289.);
 vec3 h=perm(perm(i.y+vec3(0.,stepper.y,1.))+i.x+vec3(0.,stepper.x,1.));
 vec3 m=max(.5-vec3(dot(p,p),dot(q.xy,q.xy),dot(q.zw,q.zw)),0.);m=m*m;m=m*m;
 vec3 x=2.*fract(h*C.www)-1.,y=abs(x)-.5,a=x-floor(x+.5);
 m*=1.79284291400159-.85373472095314*(a*a+y*y);
 return 130.*dot(m,vec3(a.x*p.x+y.x*p.y,a.y*q.x+y.y*q.y,a.z*q.z+y.z*q.w));
}
void main(){vec2 uv=gl_FragCoord.xy/resolution;
 float n=simplex(vec2(uv.x*2.+time*.1,time*.25));
 float intensity=clamp(.6*(uv.y*3.5-exp(n*.5)+.2),0.,1.2);
 float alpha=clamp(smoothstep(-.05,.45,intensity),0.,1.);
 vec3 left=vec3(.4706,.0588,.1255),mid=vec3(.0196,.0118,.0118),right=vec3(.353,.043,.094);
 if(resolution.x<1024.)mid=vec3(.31765,.02745,.07059);
 vec3 color=uv.x<.5?mix(left,mid,uv.x*2.):mix(mid,right,(uv.x-.5)*2.);
 float glow=smoothstep(.6,0.,distance(uv,mouse));
 gl_FragColor=vec4(clamp(mix(intensity*color,vec3(.878,.137,.306),glow*.3),0.,1.),clamp(max(alpha,glow*.5),0.,1.));
}`;

export function NestFieldCanvas({ kind = "waves" }: { kind?: "waves" | "aurora" }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const gl = c.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: false,
    });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };

    const vs = compile(gl.VERTEX_SHADER, vertex);
    const fs = compile(gl.FRAGMENT_SHADER, kind === "waves" ? waves : aurora);
    const p = gl.createProgram();
    if (!vs || !fs || !p) return;

    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    gl.useProgram(p);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW
    );
    const attr = gl.getAttribLocation(p, "position");
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);

    const u = {
      time: gl.getUniformLocation(p, "time"),
      resolution: gl.getUniformLocation(p, "resolution"),
      mouse: gl.getUniformLocation(p, "mouse"),
    };

    const pos = kind === "waves" ? [0.5, 0.5] : [0, 0];
    const target = [...pos];

    const move = (e: MouseEvent) => {
      const r = c.getBoundingClientRect();
      if (!r.width || !r.height) return;
      target[0] = (e.clientX - r.left) / r.width;
      target[1] = 1 - (e.clientY - r.top) / r.height;
    };
    const leave = () => {
      target[0] = 0.5;
      target[1] = 0.5;
    };

    if (kind === "waves") {
      c.addEventListener("mousemove", move);
      c.addEventListener("mouseleave", leave);
    } else {
      window.addEventListener("mousemove", move, { passive: true });
    }

    const resize = () => {
      const parent = c.parentElement;
      if (!parent) return;
      if (kind === "aurora") {
        c.style.width = `${Math.max(800, parent.clientWidth)}px`;
      }
      c.width = Math.max(1, c.clientWidth);
      c.height = Math.max(1, c.clientHeight);
      gl.viewport(0, 0, c.width, c.height);
    };

    const ro = c.parentElement ? new ResizeObserver(resize) : null;
    if (c.parentElement && ro) ro.observe(c.parentElement);
    resize();

    let id = 0;
    const draw = (t: number) => {
      pos[0] += (target[0] - pos[0]) * (kind === "waves" ? 0.05 : 1);
      pos[1] += (target[1] - pos[1]) * (kind === "waves" ? 0.05 : 1);
      gl.uniform1f(u.time, t / 1000);
      gl.uniform2f(u.resolution, c.width, c.height);
      gl.uniform2f(u.mouse, pos[0], pos[1]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      id = requestAnimationFrame(draw);
    };
    id = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(id);
      ro?.disconnect();
      c.removeEventListener("mousemove", move);
      c.removeEventListener("mouseleave", leave);
      window.removeEventListener("mousemove", move);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [kind]);

  return (
    <canvas
      ref={canvasRef}
      className="block w-full h-full pointer-events-none"
      aria-hidden="true"
    />
  );
}
