/* どの計算でも使う、乱れ（ノイズ）と色の式。
   乱れは紙の上の場所だけから決まるので、倍率やタイルを変えても同じ模様になる */
export const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec2 uv;
`;
export const NOISE = `
#define tx(t,q) textureLod(t,q,0.)
float sq(float x){ return x*x; }
uint pcg(uint v){ uint s = v*747796405u+2891336453u; uint w = ((s>>((s>>28u)+4u))^s)*277803737u; return (w>>22u)^w; }
uvec2 pcg2(uvec2 v){ v = v*1664525u+1013904223u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v>>16u; v.x += v.y*1664525u; v.y += v.x*1664525u; v ^= v>>16u; return v; }
vec2 h2(vec2 p){ uvec2 q = pcg2(uvec2(ivec2(floor(p))+ivec2(32768))); return vec2(q>>8u)/16777215.; }
float h1(vec2 p){ return h2(p).x; }
float vn(vec2 x){ vec2 i = floor(x), f = x-i; f = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
#define G2(o) dot(h2(i+o)*2.-1., f-o)
float gn(vec2 x){ vec2 i = floor(x), f = x-i; vec2 u = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(G2(vec2(0,0)),G2(vec2(1,0)),u.x),mix(G2(vec2(0,1)),G2(vec2(1,1)),u.x),u.y); }
const mat2 RM = mat2(.8,.6,-.6,.8);
float fbm(vec2 x,int o){ float s=0.,a=.5; for(int i=0;i<o;i++){ s+=a*gn(x); x=RM*x*2.03+17.3; a*=.5; } return s; }
vec3 wor(vec2 x){ vec2 i=floor(x),f=x-i; float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int k=-1;k<=1;k++){ vec2 o=vec2(k,y); vec2 r=h2(i+o); vec2 d=o+r-f; float q=dot(d,d); if(q<a){ b=a; a=q; id=h1(i+o+71.);} else if(q<b) b=q; } return vec3(sqrt(a),sqrt(b),id); }
vec3 lin(vec3 c){ return mix(c/12.92, pow((max(c,0.)+.055)/1.055, vec3(2.4)), step(.04045,c)); }
vec3 srgb(vec3 c){ c=max(c,0.); return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-.055, step(.0031308,c)); }
float lumi(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
mat2 rot2(float a){ float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
`;
/* 部屋の映り込み：左上に大きな窓、右に細い灯り、下は暗い机 */
export const ENV = `
vec3 env(vec3 r){
  float a=acos(clamp(dot(r,LK),-1.,1.)); float key=exp(-sq(a/.42))*1.75 + exp(-sq(a/.95))*.42;
  float b=acos(clamp(dot(r,normalize(vec3(.72,-.10,.60))),-1.,1.)); float rim=exp(-sq(b/.20))*.55;
  float sky=.50-.42*r.y-.20*r.x; float floorD=smoothstep(.10,.80,r.y)*.38;
  return vec3(1.,.965,.90)*key + vec3(.86,.93,1.)*rim + max(vec3(sky)-floorD,.035)*vec3(.62,.58,.54);
}
`;
