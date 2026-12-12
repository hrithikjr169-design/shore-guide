"use client";

import React, { useEffect, useRef } from "react";

const vertex = `attribute vec2 point; varying vec2 uv; void main(){uv=point*.5+.5;gl_Position=vec4(point,0.,1.);}`;
const fragment = `precision highp float;
varying vec2 uv; uniform float time, hover, rotation;
vec3 hash(vec3 p){p=fract(p*vec3(.1031,.11369,.13787));p+=dot(p,p.yxz+19.19);return -1.+2.*fract(vec3(p.x+p.y,p.x+p.z,p.y+p.z)*p.zyx);}
float noise(vec3 p){
 vec3 cell=floor(p+(p.x+p.y+p.z)/3.);
 vec3 a=p-(cell-(cell.x+cell.y+cell.z)/6.);
 vec3 e=step(vec3(0.),a-a.yzx), b=e*(1.-e.zxy), c=1.-e.zxy*(1.-e);
 vec3 d=a-b+1./6., f=a-c+1./3., g=a-.5;
 vec4 h=max(.6-vec4(dot(a,a),dot(d,d),dot(f,f),dot(g,g)),0.);
 return dot(vec4(31.316),h*h*h*h*vec4(dot(a,hash(cell)),dot(d,hash(cell+b)),dot(f,hash(cell+c)),dot(g,hash(cell+1.))));
}
void main(){
 vec2 p=uv*2.-1.; float s=sin(rotation),c=cos(rotation);p=mat2(c,s,-s,c)*p;
 p.x+=hover*.02*sin(p.y*10.+time);p.y+=hover*.02*sin(p.x*10.+time);
 float len=length(p), n=noise(vec3(p*.65,time*.5))*.5+.5;
 float r=mix(.7,.8,n),dist=abs(len-r);
 float edge=1./(1.+10.*dist)*smoothstep(r*1.05,r,len);
 float lum=dot(vec3(5.,3.,3.)/255.,vec3(.299,.587,.114));
 edge*=mix(smoothstep(r*.8,r*.95,len),1.,lum*.7);
 vec2 light=vec2(cos(-time),sin(-time))*r;float d=distance(p,light);
 float hot=1.5/(.8+d*d*5.)/(1.+50.*dist);
 float outer=smoothstep(1.,mix(.5,1.,n*.5),len),inner=smoothstep(.5,.75,len);
 vec3 red=vec3(.9176,.1569,.2706);
 vec3 dark=clamp((red+hot)*outer*inner,0.,1.);
 vec3 bright=(red+hot)*mix(1.,outer*inner,mix(1.,.1,lum));
 bright=clamp(mix(vec3(5.,3.,3.)/255.,bright,edge),0.,1.);
 vec3 color=mix(dark,bright,lum);float alpha=max(color.r,max(color.g,color.b));
 gl_FragColor=vec4(color/(alpha+.00001)*alpha,alpha);
}`;

export function NestRingCanvas() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: false });
    if (!gl) return;

    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    };

    const vs = compile(gl.VERTEX_SHADER, vertex);
    const fs = compile(gl.FRAGMENT_SHADER, fragment);
    const program = gl.createProgram();
    if (!vs || !fs || !program) return;

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW
    );
    const attr = gl.getAttribLocation(program, "point");
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);

    const clock = gl.getUniformLocation(program, "time");
    const over = gl.getUniformLocation(program, "hover");
    const angle = gl.getUniformLocation(program, "rotation");

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = 800 * dpr;
      canvas.height = 800 * dpr;
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener("resize", resize);

    let target = 0;
    let value = 0;
    let turn = 0;
    let previous = 0;
    let frame = 0;

    const move = (e: MouseEvent) => {
      const r = canvas.getBoundingClientRect();
      const cx = r.width / 2;
      const cy = r.height / 2;
      target =
        Math.hypot((e.clientX - r.left - cx) / cx, (e.clientY - r.top - cy) / cy) <
        0.85
          ? 1
          : 0;
    };
    const leave = () => {
      target = 0;
    };
    canvas.addEventListener("mousemove", move);
    canvas.addEventListener("mouseleave", leave);

    const draw = (now: number) => {
      const dt = previous ? (now - previous) / 1000 : 0;
      previous = now;
      value += (target - value) * 0.1;
      if (target) turn += dt * 0.3;
      gl.uniform1f(clock, now / 1000);
      gl.uniform1f(over, value);
      gl.uniform1f(angle, turn);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("mousemove", move);
      canvas.removeEventListener("mouseleave", leave);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  return (
    <div className="pointer-events-none absolute -top-24 -right-24 w-[520px] h-[520px] sm:w-[740px] sm:h-[740px] opacity-90">
      <canvas ref={ref} className="block w-full h-full" aria-hidden="true" />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "linear-gradient(to top right, #050303 32%, transparent 60%, transparent)",
        }}
      />
    </div>
  );
}
