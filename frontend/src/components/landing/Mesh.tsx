"use client";

import { useEffect, useRef } from "react";

export function Mesh() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current!;
    const gl = element.getContext("webgl2", { antialias: false });
    if (!gl) return;
    const program = gl.createProgram()!;
    function attach(type: number, source: string) {
      const shader = gl!.createShader(type)!;
      gl!.shaderSource(shader, source);
      gl!.compileShader(shader);
      gl!.attachShader(program, shader);
      gl!.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER, `#version 300 es
      out vec2 uv;
      void main() {
        uv = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
        gl_Position = vec4(uv * 2.0 - 1.0, 0., 1.);
      }`);
    attach(gl.FRAGMENT_SHADER, `#version 300 es
      precision highp float;
      in vec2 uv;
      uniform float time;
      out vec4 color;
      void main() {
        vec2 p = uv + 0.14 * sin(uv.yx * vec2(5., 7.) + time);
        float wave = smoothstep(0., 1., p.y + 0.23 * cos(p.x * 9. - time));
        vec3 base = mix(vec3(.55,.88,.92), vec3(.88,.82,1.), wave);
        float peach = smoothstep(.23,.85,p.x) * (1. - smoothstep(.15,.8,p.y));
        base = mix(base, vec3(1.,.79,.65), peach);
        float haze = 1. - smoothstep(.05,.65,length(uv - .5));
        color = vec4(mix(base,vec3(.98,.99,1.),haze*.85),1.);
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return;
    }
    gl.useProgram(program);
    const time = gl.getUniformLocation(program, "time");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let visible = false;
    function render(now: number) {
      gl!.uniform1f(time, reduced.matches ? 0 : now / 4500);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
      if (visible && !reduced.matches) frame = requestAnimationFrame(render);
    }
    function refresh() {
      cancelAnimationFrame(frame);
      if (visible) render(performance.now());
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    });
    observer.observe(element);
    reduced.addEventListener("change", refresh);
    return () => {
      observer.disconnect();
      reduced.removeEventListener("change", refresh);
      cancelAnimationFrame(frame);
      gl.deleteProgram(program);
    };
  }, []);

  return <canvas ref={canvas} width={768} height={320} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 size-full" />;
}
