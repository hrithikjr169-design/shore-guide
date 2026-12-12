"use client";

import { useEffect, useRef } from "react";

const vertex = `attribute vec2 point; void main(){gl_Position=vec4(point,0.,1.);}`;
const fragment = `precision highp float;
uniform vec2 size,mouse;
uniform float clock,cell,light;
uniform sampler2D atlas,gradient,ramp;
uniform vec3 bursts[4];
float noise(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
 vec2 grid=floor(gl_FragCoord.xy/cell), local=fract(gl_FragCoord.xy/cell);
 vec2 uv=(grid+.5)*cell/size;
 float frame=floor(min(clock/4.,.9999)*100.);
 vec2 sampleUV=vec2((mod(frame,10.)+uv.x)/10.,1.-(floor(frame/10.)+1.-uv.y)/10.);
 vec3 pixel=texture2D(atlas,sampleUV).rgb;
 float raw=clamp(dot(pixel,vec3(.299,.587,.114)),0.,1.);
 float density=raw*(1.+.06*sin(clock*.9+grid.y*.08))*(1.+.14*(noise(grid+floor(clock*2.4))-.5));
 float aspect=size.x/size.y;
 float distance=length((uv-mouse)*vec2(aspect,1.));
 density=clamp(density*(1.+exp(-distance*3.2)*light),0.,1.);
 float fire=0.;
 for(int i=0;i<4;i++){
  float age=clock-bursts[i].z;
  if(bursts[i].z>=0. && age>=0. && age<1.6){
   float envelope=(1.-smoothstep(0.,1.6,age))*smoothstep(0.,.06,age);
   fire+=exp(-length((uv-bursts[i].xy)*vec2(aspect,1.))*55.)*exp(-age*20.);
   for(int p=0;p<14;p++){
    float part=float(p), start=bursts[i].z;
    float angle=part*6.2831853/14.+(noise(vec2(part,start*11.))-.5)*.35;
    float speed=.14+.08*noise(vec2(part+1.3,start*7.));
    vec2 spark=bursts[i].xy+vec2(cos(angle)/aspect,sin(angle))*speed*age-vec2(0.,.14*age*age);
    fire+=exp(-length((uv-spark)*vec2(aspect,1.))*180.)*envelope;
   }
  }
 }
 fire=clamp(fire,0.,1.); density=clamp(density+fire,0.,1.);
 float character=floor(density*16.0001);
 float ink=texture2D(ramp,vec2((character+local.x)/17.,1.-local.y)).r;
 vec3 base=texture2D(gradient,vec2(.5,uv.y*.5)).rgb;
 float reveal=1.-pow(1.-min(clock/4.,1.),5.);
 base=mix(vec3(.976,.969,.961),base,smoothstep(.45,.95,1.-uv.y+raw*.2)*reveal);
 vec3 tint=mix(base,vec3(1.,.953,.804),density);
 tint=mix(tint,vec3(1.,.792,.11),fire);
 gl_FragColor=vec4(mix(base,tint,ink),1.);
}`;

export function ThemeHorizon() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
    });
    if (!gl) return;

    const compile = (type: number, code: string) => {
      const shader = gl.createShader(type);
      if (!shader) throw new Error("Shader alloc failed");
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader) || "Shader compile error");
      }
      return shader;
    };

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const point = gl.getAttribLocation(program, "point");
    gl.enableVertexAttribArray(point);
    gl.vertexAttribPointer(point, 2, gl.FLOAT, false, 0, 0);

    const uniformNames = [
      "size",
      "mouse",
      "clock",
      "cell",
      "light",
      "atlas",
      "gradient",
      "ramp",
      "bursts[0]",
    ] as const;
    const uniforms = Object.fromEntries(
      uniformNames.map((n) => [n, gl.getUniformLocation(program, n)])
    );

    let disposed = false;
    let loaded = 0;
    const textures: WebGLTexture[] = [];

    function texture(unit: number, source: TexImageSource) {
      if (!gl) return;
      const t = gl.createTexture();
      if (!t) return;
      textures.push(t);
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }

    const glyphs = " .·,:;i!|=+*xo#%@";
    const sheet = document.createElement("canvas");
    sheet.width = glyphs.length * 32;
    sheet.height = 32;
    const ctx = sheet.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, sheet.width, 32);
      ctx.fillStyle = "#fff";
      ctx.font = "28px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      [...glyphs].forEach((c, i) => ctx.fillText(c, i * 32 + 16, 17));
      texture(2, sheet);
      gl.uniform1i(uniforms.ramp, 2);
    }

    function loadImage(url: string, unit: number, name: (typeof uniformNames)[number]) {
      const im = new Image();
      im.onload = () => {
        if (disposed || !gl) return;
        texture(unit, im);
        gl.uniform1i(uniforms[name], unit);
        loaded++;
      };
      im.src = url;
    }

    loadImage("/theme-assets/atlas.png", 0, "atlas");
    loadImage("/theme-assets/gradient.png", 1, "gradient");

    let elapsed = 0;
    let last = performance.now();
    let id = 0;
    let x = 0.5;
    let y = 0.3;
    let targetX = 0.5;
    let targetY = 0.3;
    let strength = 0;
    let targetStrength = 0;
    const bursts = new Float32Array([0, 0, -999, 0, 0, -999, 0, 0, -999, 0, 0, -999]);
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");

    const bounds = () => canvas.getBoundingClientRect();

    const move = (e: PointerEvent) => {
      const r = bounds();
      if (!r.width || !r.height) return;
      targetX = (e.clientX - r.left) / r.width;
      targetY = 1 - (e.clientY - r.top) / r.height;
      targetStrength = 1.8;
    };
    const leave = () => {
      targetStrength = 0;
    };
    const click = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        media.matches ||
        target?.closest("a,button,input,select,textarea,label,[role=button],[role=link]")
      ) {
        return;
      }
      const r = bounds();
      if (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      ) {
        return;
      }
      let slot = 0;
      for (let i = 1; i < 4; i++) {
        if (bursts[i * 3 + 2] < bursts[slot * 3 + 2]) slot = i;
      }
      bursts.set(
        [
          (e.clientX - r.left) / r.width,
          1 - (e.clientY - r.top) / r.height,
          elapsed,
        ],
        slot * 3
      );
    };

    function resize() {
      if (!canvas || !gl) return;
      const r = bounds();
      const d = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(r.width * d));
      canvas.height = Math.max(1, Math.round(r.height * d));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uniforms.size, canvas.width, canvas.height);
      gl.uniform1f(uniforms.cell, 10 * d);
      if (loaded < 2) gl.clear(gl.COLOR_BUFFER_BIT);
    }

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    gl.clearColor(0.976, 0.969, 0.961, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    function draw(now: number) {
      if (!gl) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!document.hidden) {
        elapsed += dt;
        if (media.matches) elapsed = 4;
        x += (targetX - x) * 0.12;
        y += (targetY - y) * 0.12;
        strength += (targetStrength - strength) * 0.06;
        gl.uniform1f(uniforms.clock, elapsed);
        gl.uniform2f(uniforms.mouse, x, y);
        gl.uniform1f(uniforms.light, media.matches ? 0 : strength);
        gl.uniform3fv(uniforms["bursts[0]"], bursts);
        if (loaded === 2) gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
      id = requestAnimationFrame(draw);
    }

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerout", leave);
    window.addEventListener("click", click);
    id = requestAnimationFrame(draw);

    return () => {
      disposed = true;
      cancelAnimationFrame(id);
      observer.disconnect();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerout", leave);
      window.removeEventListener("click", click);
      textures.forEach((t) => gl.deleteTexture(t));
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    />
  );
}
