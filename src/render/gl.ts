/* WebGL2 の小さな道具。
   約束する上限（1 つの計算で使う絵は 16 枚まで）を、組み立てた計算ごとに数える。
   手元の機械がもっと大きくても、超えたら止める（実際の PC とスマホは、ほとんどがこの数） */
export const LIMIT = 16;
export type Fmt = "rgba16f" | "rgba8" | "r8";
export interface Tex extends WebGLTexture { w: number; h: number; fmt: Fmt; }
export interface Target { fb: WebGLFramebuffer | null; w: number; h: number; }
export type UVal = number | Tex | ArrayLike<number>;
interface Slot { loc: WebGLUniformLocation; type: number; size: number; }
interface Prog { p: WebGLProgram; u: Record<string, Slot>; pics: number; }
interface Job { name: string; p: WebGLProgram; v: WebGLShader; f: WebGLShader; }

const VS = `#version 300 es
in vec2 a; out vec2 uv; uniform vec4 BX;
void main(){ uv = a*.5+.5; vec2 p = mix(BX.xy, BX.zw, uv); uv = p; gl_Position = vec4(p*2.-1., 0., 1.); }`;

const OLD = !("drawElementImage" in CanvasRenderingContext2D.prototype);
export class GX {
  readonly gl: WebGL2RenderingContext;
  readonly canvas: HTMLCanvasElement;
  readonly name: string;
  private progs = new Map<string, Prog>();
  private jobs = new Map<string, Job>();
  private quad: WebGLBuffer;
  private pool: Tex[] = [];
  /* 使っている GPU の記憶のおよその量（バイト） */
  bytes = 0;

  constructor(canvas: HTMLCanvasElement){
    const gl = canvas.getContext("webgl2", { antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: "high-performance", alpha: true, depth: false, stencil: false });
    if(!gl) throw new Error("WebGL2 が使えません");
    if(!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) throw new Error("GPU が細かい明るさの面に描けません");
    gl.getExtension("OES_texture_float_linear");
    this.gl = gl; this.canvas = canvas;
    const x = gl.getExtension("WEBGL_debug_renderer_info");
    this.name = x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : "";
    this.quad = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  }
  get lost(){ return this.gl.isContextLost(); }

  /* ---------- 計算（シェーダー） ---------- */
  /** 計算を頼む。できあがりを待たない */
  want(name: string, fs: () => string){
    if(this.progs.has(name) || this.jobs.has(name)) return;
    const gl = this.gl, mk = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const p = gl.createProgram()!, v = mk(gl.VERTEX_SHADER, VS), f = mk(gl.FRAGMENT_SHADER, fs());
    gl.attachShader(p, v); gl.attachShader(p, f); gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
    this.jobs.set(name, { name, p, v, f });
  }
  has(name: string){ return this.progs.has(name); }
  private finish(j: Job){
    const gl = this.gl, p = j.p;
    this.jobs.delete(j.name);
    if(!gl.getProgramParameter(p, gl.LINK_STATUS)){
      if(gl.isContextLost()) throw new Error("GPU の計算が途中で止まりました");
      throw new Error(j.name + ": " + [gl.getShaderInfoLog(j.f), gl.getShaderInfoLog(j.v), gl.getProgramInfoLog(p)].filter(Boolean).join(" ").slice(0, 600));
    }
    const u: Record<string, Slot> = {}; let pics = 0;
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
    for(let i = 0; i < n; i++){
      const a = gl.getActiveUniform(p, i)!;
      if(a.type === gl.SAMPLER_2D) pics += a.size;
      u[a.name.replace(/\[0\]$/, "")] = { loc: gl.getUniformLocation(p, a.name)!, type: a.type, size: a.size };
    }
    if(pics > LIMIT) throw new Error(j.name + ": 絵を" + pics + "枚使っています（上限" + LIMIT + "枚）");
    gl.deleteShader(j.v); gl.deleteShader(j.f);
    this.progs.set(j.name, { p, u, pics });
  }
  /** 頼んだ計算ができるまで待つ（画面は止めない） */
  async ready(names?: string[]){
    const x = this.gl.getExtension("KHR_parallel_shader_compile");
    for(const j of [...this.jobs.values()]){
      if(names && !names.includes(j.name)) continue;
      if(x) while(!this.gl.isContextLost() && !this.gl.getProgramParameter(j.p, x.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 12));
      if(this.jobs.has(j.name)) this.finish(j);
    }
  }
  /** いまできあがっているか。まだなら false（待たない） */
  settled(names: string[]){
    const x = this.gl.getExtension("KHR_parallel_shader_compile");
    for(const n of names){
      if(this.progs.has(n)) continue;
      const j = this.jobs.get(n); if(!j) return false;
      if(x && !this.gl.isContextLost() && !this.gl.getProgramParameter(j.p, x.COMPLETION_STATUS_KHR)) return false;
      this.finish(j);
    }
    return true;
  }
  /** 使った絵の数（試験で数える） */
  counts(){ return [...this.progs].map(([name, p]) => ({ name, pics: p.pics })); }

  /* ---------- 絵の面 ---------- */
  private static BPP: Record<Fmt, number> = { rgba16f: 8, rgba8: 4, r8: 1 };
  tex(w: number, h: number, fmt: Fmt = "rgba16f"): Tex {
    const i = this.pool.findIndex(t => t.w === w && t.h === h && t.fmt === fmt);
    if(i >= 0) return this.pool.splice(i, 1)[0]!;
    const gl = this.gl, t = gl.createTexture() as Tex;
    t.w = w; t.h = h; t.fmt = fmt;
    gl.bindTexture(gl.TEXTURE_2D, t);
    const F = ({ rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], r8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE] } as const)[fmt];
    gl.texImage2D(gl.TEXTURE_2D, 0, F[0], w, h, 0, F[1], F[2], null);
    for(const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.bytes += w * h * GX.BPP[fmt];
    return t;
  }
  /** 使い終えた面を戻す（同じ大きさなら使い回す） */
  give(t: Tex | null | undefined){
    if(!t) return;
    this.pool.push(t);
    while(this.pool.length > 10) this.drop(this.pool.shift()!);
  }
  private drop(t: Tex){ this.gl.deleteTexture(t); this.bytes -= t.w * t.h * GX.BPP[t.fmt]; }
  trim(){ while(this.pool.length) this.drop(this.pool.pop()!); }
  /** 画布の中身を面へ送る（上が v=0） */
  send(t: Tex, src: TexImageSource, premul = true){
    const gl = this.gl;
    // 156 までのブラウザには、描いた直後の画布を送ると前の絵が届くものがある（148 で確かめた）。画素を 1 つ読んで、書き終わるのを待つ
    if(OLD && src instanceof HTMLCanvasElement) src.getContext("2d")?.getImageData(0, 0, 1, 1);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    return t;
  }
  target(ts: Tex[]): Target {
    const gl = this.gl, fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return { fb, w: ts[0]!.w, h: ts[0]!.h };
  }
  clear(ts: Tex[], v: [number, number, number, number] = [0, 0, 0, 0]){
    const gl = this.gl, t = this.target(ts);
    ts.forEach((_, i) => gl.clearBufferfv(gl.COLOR, i, v));
    gl.deleteFramebuffer(t.fb);
  }

  /** 計算を 1 回動かす。box は描く範囲（0〜1）、over は下の絵に重ねるとき */
  run(name: string, out: Tex[] | null, U: Record<string, UVal>, opt: { box?: [number, number, number, number]; over?: boolean } = {}){
    const P = this.progs.get(name); if(!P) throw new Error("計算がありません：" + name);
    const gl = this.gl; gl.useProgram(P.p);
    const t = out ? this.target(out) : null;
    if(!t){ gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); }
    else gl.viewport(0, 0, t.w, t.h);
    if(opt.over){ gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } else gl.disable(gl.BLEND);
    let unit = 0;
    const box = P.u["BX"]; if(box) gl.uniform4fv(box.loc, opt.box || [0, 0, 1, 1]);
    for(const k in U){
      const u = P.u[k]; if(!u) continue;
      const v = U[k]!;
      if(v instanceof WebGLTexture){ gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(u.loc, unit++); }
      else if(typeof v === "number"){ if(u.type === gl.INT || u.type === gl.BOOL) gl.uniform1i(u.loc, v); else gl.uniform1f(u.loc, v); }
      else {
        const a = v as Float32List;
        if(u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.loc, a); else if(u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.loc, a);
        else if(u.type === gl.FLOAT_VEC4) gl.uniform4fv(u.loc, a); else gl.uniform1fv(u.loc, a);
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if(t) gl.deleteFramebuffer(t.fb);
  }
  /** 計算が終わるまで待つ（速さを測るとき） */
  sync(){ const gl = this.gl, b = new Uint8Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; }
}
