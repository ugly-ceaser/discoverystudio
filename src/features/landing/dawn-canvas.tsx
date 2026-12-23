"use client";

import { useEffect, useRef } from "react";

const vertexSource = `
attribute vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }`;

// Mist lit by a sunrise, mixed from the three brand colors only.
// "clear" is the height above which the sky stays solid green, so the white headline is always readable.
const fragmentSource = `
precision highp float;
uniform vec2 size;
uniform float time;
uniform float horizon;
uniform float clear;

const vec3 PINE = vec3(0.059, 0.239, 0.243);
const vec3 SUN = vec3(1.0, 0.824, 0.247);

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float mist(vec2 p) {
  float total = 0.0;
  float weight = 0.5;
  for (int i = 0; i < 5; i++) {
    total += weight * noise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    weight *= 0.5;
  }
  return total;
}
void main() {
  vec2 uv = gl_FragCoord.xy / size;
  float aspect = size.x / size.y;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y);

  // One steady breeze to the right, about 11px a second on a laptop: felt more than seen.
  // The shapes also change, far more slowly, so the sky never looks like a sliding picture.
  vec2 breeze = vec2(time * 0.013, 0.0);
  float change = time * 0.006;
  vec2 q = p - breeze;

  vec2 drift = vec2(mist(q * 1.6 + vec2(0.0, change)), mist(q * 1.6 + vec2(5.2, -change)));
  float cloud = mist(q * vec2(1.5, 3.4) + drift * 1.5);

  vec2 sun = vec2(0.0, horizon);
  float d = length((p - sun) * vec2(0.6, 1.15));
  float dome = exp(-d * d * 7.0);

  // How much night is left: broken up by mist, burned away around the sun.
  float night = smoothstep(horizon * 0.2, clear, uv.y + (cloud - 0.42) * 0.5);
  night *= 1.0 - 0.9 * dome;
  // Whatever the mist does, it is fully night again by the time the text starts.
  float ceiling = smoothstep(mix(horizon, clear, 0.35), clear, uv.y);
  night = 1.0 - (1.0 - night) * (1.0 - ceiling);

  // Gold appears only where the mist is already bright. Mixed straight into green it turns to mud.
  float gold = exp(-d * d * 11.0) * (0.75 + cloud * 0.6) * (1.0 - smoothstep(0.05, 0.6, night));
  vec3 light = mix(vec3(1.0), SUN, clamp(gold, 0.0, 1.0));
  vec3 color = mix(light, PINE, night);

  float wisp = smoothstep(0.5, 0.8, mist((q - breeze * 0.4) * vec2(1.2, 5.0) - drift));
  color = mix(color, vec3(1.0), wisp * 0.4 * (1.0 - ceiling));

  // Dissolve into the white page.
  color = mix(vec3(1.0), color, smoothstep(0.0, 0.16, uv.y));
  color += (hash(gl_FragCoord.xy) - 0.5) / 160.0;
  gl_FragColor = vec4(color, 1.0);
}`;

function createProgram(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertexSource],
    [gl.FRAGMENT_SHADER, fragmentSource],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/**
 * Draws behind its positioned parent. The parent marks where the sun sits with
 * [data-sun] and the last text that needs a dark sky with [data-sky].
 * Without WebGL, the parent's CSS gradient stays visible.
 */
export function DawnCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const scene = canvas?.parentElement;
    const gl = canvas?.getContext("webgl", { antialias: false, powerPreference: "low-power" });
    if (!canvas || !scene || !gl) return;
    const program = createProgram(gl);
    if (!program) return;

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const uniform = (name: string) => gl.getUniformLocation(program, name);
    const uniforms = {
      size: uniform("size"),
      time: uniform("time"),
      horizon: uniform("horizon"),
      clear: uniform("clear"),
    };

    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let visible = true;
    let last = 0;

    const draw = (now: number) => {
      gl.uniform1f(uniforms.time, 40 + now / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      // Slow mist does not need more than 30 frames a second.
      if (now - last < 32) return;
      last = now;
      draw(now);
    };
    const update = () => {
      cancelAnimationFrame(frame);
      if (reduced.matches) draw(0);
      else if (visible) frame = requestAnimationFrame(loop);
    };
    const resize = () => {
      const box = scene.getBoundingClientRect();
      // Mist is soft, so half resolution looks the same and costs a quarter.
      canvas.width = Math.max(1, Math.round(box.width / 2));
      canvas.height = Math.max(1, Math.round(box.height / 2));
      gl.viewport(0, 0, canvas.width, canvas.height);
      const sun = scene.querySelector("[data-sun]")?.getBoundingClientRect();
      const sky = scene.querySelector("[data-sky]")?.getBoundingClientRect();
      const horizon = sun ? (box.bottom - (sun.top + sun.height * 0.4)) / box.height : 0.3;
      const clear = sky ? (box.bottom - sky.bottom - 4) / box.height : 0.55;
      gl.uniform2f(uniforms.size, canvas.width, canvas.height);
      gl.uniform1f(uniforms.horizon, horizon);
      gl.uniform1f(uniforms.clear, Math.max(clear, horizon + 0.05));
      update();
    };

    const sizes = new ResizeObserver(resize);
    sizes.observe(scene);
    const views = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      update();
    });
    views.observe(scene);
    reduced.addEventListener("change", update);

    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      views.disconnect();
      reduced.removeEventListener("change", update);
      gl.deleteProgram(program);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="absolute inset-0 -z-10 size-full" />;
}
