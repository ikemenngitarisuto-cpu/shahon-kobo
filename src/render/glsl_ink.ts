/* 墨・朱・金・判・置きものを、紙の上に描く計算 */
import { ENV, HEAD, NOISE } from "./glsl_base.js";

/* 写した字を、墨と金に分ける。
   写すときの約束：金は #00ff00、ほかは本当の色。紙と同じ色で抜いた所は、墨が無いものとして扱う */
export const FS_SEP = HEAD + `out vec4 o; uniform sampler2D TX; uniform vec3 paperC;
void main(){ vec4 t=textureLod(TX,uv,0.); vec3 c=t.a>.002?t.rgb/t.a:vec3(0.); float e=c.g-max(c.r,c.b), g=smoothstep(.15,.28,e)*clamp((e+.12)/1.10,0.,1.); vec3 d=c-paperC; float k=smoothstep(.0,.16,length(d)); o=vec4(t.a*(1.-g)*k, t.a*g, 0., 1.); }`;

export const FS_BLUR = HEAD + `out vec4 o; uniform sampler2D T; uniform vec2 dir; uniform float sig;
void main(){ vec4 a=vec4(0.); float w=0.; int n=int(ceil(sig*2.6)); for(int i=-n;i<=n;i++){ float g=exp(-.5*float(i*i)/(sig*sig)); a+=textureLod(T,uv+dir*float(i),0.)*g; w+=g; } o=a/w; }`;

/* 高さから、傾きと影を出す */
export const FS_GEO = HEAD + `out vec4 o; uniform sampler2D P0,SP1,SP2,PT,EM; uniform vec2 PS, px; uniform vec3 L; uniform float ts, K, engr, tool, press, emb;
${NOISE}
float Hof(vec2 q){
  float p=tx(P0,q).r; vec4 a1=tx(SP1,q), a2=tx(SP2,q);
  float g=clamp(a1.g,0.,1.), G=clamp(a2.g,0.,1.), rel=1.-step(.01,tool);
  float h=p*mix(1.,mix(.30,.55,rel),smoothstep(mix(.04,.3,rel),mix(.45,.8,rel),mix(G,g,rel))) + (1.45*smoothstep(.04,.96,g)+1.15*smoothstep(.1,1.,G))*rel;
  h+=tx(PT,q).a*.12;
  if(emb>0.) h+=emb*tx(EM,q).r*3.4;
  float k1=clamp(a1.r+a1.g,0.,1.), k2=clamp(a2.r+a2.g,0.,1.);
  if(engr>0.) h-=engr*(3.4*smoothstep(.15,.85,k1)+1.6*smoothstep(.10,.8,k2));
  if(tool>0.) h-=tool*(.9*smoothstep(.1,.9,k1)+.8*smoothstep(.1,.9,g));
  if(press>0.) h-=press*(.55*smoothstep(.1,.9,k1)+.35*smoothstep(.08,.8,k2));
  return h; }
void main(){ vec2 q=uv, e=px;
  vec2 dh=vec2(Hof(q+vec2(e.x,0.))-Hof(q-vec2(e.x,0.)), Hof(q+vec2(0.,e.y))-Hof(q-vec2(0.,e.y)))*K*.5;
  float shd=0.; { float h0=Hof(q); vec2 st=L.xy/L.z/PS; for(int i=1;i<=6;i++){ float d=float(i)*float(i)*.16, hi=Hof(q+st*d); shd=max(shd,(hi-h0-d*1.02)/(.35+d*.35)); } shd=clamp(shd,0.,1.)*min(ts,1.); }
  o=vec4(dh,shd,1.); }`;

/* 紙・墨・朱・金・判（絵 13 枚）。明るさに比例する値のまま、次へ渡す */
export const FS_COMP = HEAD + `out vec4 o;
uniform sampler2D GEO,P0,P1,TX,SP,SP1,SP2,PT,FM,ST,STB,PRG,AUX;
uniform vec2 PG, PS, TO, px, cell, org; uniform vec3 LK, L, goldF, glowC, haloC, carbC, paperC; uniform vec4 hole[8];
uniform float seed, ts, K, gutL, gutR, amb, stOn, auxOn, ptOn, fmOn, prOn, prMode, metal, glossK, wearK;
uniform float wob, gain, fat, vary, pool, dryK, halo, typed, engr, glow, carb, runK, dots, grainK, rub;
${NOISE}${ENV}
float inkAt(vec2 q){ return tx(SP,q).r; }
void main(){
  vec2 q=uv, u=q*PS+TO, s=u+seed*vec2(13.7,7.9);
  vec4 p0=tx(P0,q), p1=tx(P1,q), ge=tx(GEO,q); vec3 alb=p1.rgb*p1.rgb; float al=p0.a, sheen=p1.a*2., shd=ge.z; vec3 N=normalize(vec3(-ge.xy*.62*ts,1.));
  // ---- 挿絵（紙に刷ったもの・貼ったもの） ----
  if(fmOn>.5){ vec4 f=tx(FM,q); if(f.a>.002){ vec3 fc=lin(f.rgb/f.a); fc=mix(fc,vec3(1.),.05*smoothstep(.55,.95,p0.g+.3*gn(s*.9))); alb*=mix(vec3(1.),fc,f.a); } }
  vec3 col=alb;
  if(ptOn>.5){ vec4 f=tx(PT,q); if(f.a>.002){ vec3 fc=lin(f.rgb/f.a); fc*=1.+.05*fbm(s/9.,3); col=mix(col,fc,f.a); } }
  // ---- 墨 ----
  vec2 wr=(vec2(gn(s*1.15),gn(s*1.15+40.))*.55+vec2(gn(s*2.9),gn(s*2.9+40.))*.22)*min(ts,1.)*wob/PS;
  vec4 sp=tx(SP,q+wr), s1=tx(SP1,q+wr), s2=tx(SP2,q), t=tx(TX,q+wr);
  float ink=sp.r; if(fat>0.) ink=max(ink, clamp(s1.r*(1.+fat*2.7)+gn(s*1.3)*.10*wob*step(.12,s1.r)-.05,0.,1.));
  vec3 tc=t.a>.004?t.rgb/t.a:vec3(0.);
  { float e=tc.g-max(tc.r,tc.b), w=smoothstep(.15,.28,e)*clamp((e+.12)/1.10,0.,.985); tc=clamp((tc-w*vec3(0.,1.,0.))/(1.-w),0.,1.); }
  if(t.a<.35&&s1.r>.02){ vec4 t2=tx(TX,q); if(t2.a>t.a) tc=t2.rgb/t2.a; }
  vec3 ic=lin(tc); float Lc=lumi(ic), Lp=max(lumi(alb),.002), mx=max(tc.r,max(tc.g,tc.b)), mn=min(tc.r,min(tc.g,tc.b)), sat=(mx-mn)/max(mx,.001);
  float opq=max(smoothstep(.95,1.5,Lc/Lp), smoothstep(.45,.75,sat)*smoothstep(.010,.05,Lc))*smoothstep(.03,.14,length(tc-paperC));
  float load=1.+vary*(-.07+.34*fbm(s/46.,3)+.16*gn(s/9.));
  if(typed>0.){ vec2 ce=floor((u-org)/cell); float hc=h1(ce+5.); vec2 d3=3.2/PS; float sol=max(s2.r,max(max(tx(SP2,q+vec2(d3.x,0.)).r,tx(SP2,q-vec2(d3.x,0.)).r),max(tx(SP2,q+vec2(0.,d3.y)).r,tx(SP2,q-vec2(0.,d3.y)).r))); load=mix(load,.66+.52*hc+.30*gn(s/3.),typed*(1.-smoothstep(.78,.96,sol))); }   // ベタ（帯や枠）には、1 字ごとの濃さを付けない
  float poolA=clamp((ink-s1.r)*2.2,0.,1.)*pool;
  float dry=smoothstep(.62,.95,p0.g+.25*gn(s*.8))*.30*dryK; if(wearK>0.) dry=max(dry, smoothstep(.10,.42,fbm(s/6.,4)+.6*fbm(s/58.,3)+wearK*.35-.18)*wearK*1.5);
  if(grainK>0.){ float wg=.5+gn(vec2(s.x/26.+fbm(s/40.,2)*1.5,s.y/1.15))*.9+gn(s*1.4)*.25; dry=max(dry,smoothstep(.60,.95,wg)*grainK); }
  if(dots>0.){ float dn=gn(s*2.1)*.9+gn(s*3.7)*.6*smoothstep(1.,3.,K); dry=max(dry,smoothstep(.16,.52,dn)*dots); }
  float D=(ink*(load*(1.-dry)+.34*poolA+.16) + halo*s2.r*(1.-ink))*gain; if(engr>0.) D=mix(D,(max(s1.r,ink*.92)*.80+.16*s2.r)*gain,engr);
  vec3 kI=-log(clamp(ic/max(lin(paperC),.02),.004,1.)); if(ink<.02) kI=-log(max(haloC,.004));
  if(carb>0.){ float cb=tx(SP1,q-vec2(.8,.6)/PS).r; col*=exp(log(max(carbC,.004))*cb*(1.-ink)*.95*carb); }
  if(runK>0.){ float rn=0.; for(int i=1;i<=7;i++){ float d=float(i); rn+=tx(SP1,q-vec2(gn(s*.4+d)*.7,d*(1.1+.8*vn(s/9.)))/PS).r*exp(-d*.42); } col*=exp(-kI*rn*.21*runK); }
  float opc=clamp(ink*load*(1.-dry*.8)*1.02*mix(gain,1.,step(.5,engr)),0.,1.); opc=mix(1.-pow(1.-opc,1.9),opc,smoothstep(.7,1.4,Lc/Lp));
  col=mix(col*exp(-kI*D*vec3(.92,1.,1.06)*(1.-opq)), ic*(.98+.26*fbm(s/11.,3)*vary+.0)*(1.-.18*clamp((ink-s1.r)*2.,0.,1.)*pool), opc*opq);
  if(rub>0.) col=mix(col, alb*(.55+.5*fbm(s/5.,4)), ink*rub*smoothstep(.15,.5,fbm(s/7.,4)+.15));
  // ---- 光 ----
  float nl=max(dot(N,L),0.)/L.z; float sh=amb+(1.-amb)*nl*(1.-.85*shd); sh*=1.-.12*shd;
  float g1=clamp(s1.g,0.,1.), Gw=clamp(s2.g,0.,1.), thin=1.-smoothstep(.35,.95,Gw), lite=smoothstep(.12,.45,Lp), G=clamp(sp.g,0.,1.); G=mix(G,1.-pow(1.-G,1.7),thin*lite);
  vec2 so=-L.xy/L.z*1.25/PS; float cs=clamp(tx(SP1,q-so).g,0.,1.); col*=1.-.34*smoothstep(.12,.9,cs)*(1.-G);
  col*=mix(vec3(1.),vec3(.36,.27,.20),smoothstep(mix(.10,.05,thin),mix(.42,.34,thin),g1)*(1.-G)*(.62+.30*thin*lite));
  col*=sh;
  // ---- 地の照り（革・石・鉄・絹・蝋） ----
  if(sheen>.004||glossK>0.){ float g=sheen*(1.-.6*ink)+glossK*(1.-.8*ink); vec3 Rg=reflect(vec3(0.,0.,-1.),N); vec3 Eg=env(Rg); float hl=pow(max(dot(Rg,LK),0.),22.); if(metal>.5) col=mix(col, alb*(Eg*1.9+.10)+col*.25, .80*min(sheen,1.)*(1.-ink)*(1.-.6*s1.r)); else col+=g*(Eg*.035+vec3(1.,.95,.88)*hl*.16)*(1.-.7*shd); }
  // ---- 光る字 ----
  if(glow>0.){ float gl=.62*s1.r+.9*s2.r; vec3 gc=glowC; col+=gc*glow*(.10*s1.r+.34*s2.r*(1.-ink*.6)); col=mix(col, ic*1.05+gc*.30, ink*glow*.85); col+=gc*gl*glow*.05; }
  // ---- 金 ----
  if(G>.002){
    vec3 n2=N; n2.xy+=vec2(fbm(s/17.,3),fbm(s/17.+50.,3))*.34+vec2(fbm(s/4.2,2),fbm(s/4.2+50.,2))*.17+vec2(gn(s*1.9),gn(s*1.9+9.))*.045; n2=normalize(n2);
    vec3 R=reflect(vec3(0.,0.,-1.),n2); vec3 E=env(R)+env(normalize(R+vec3(.10,.06,0.)))*.35; vec3 gd=lin(goldF)*(E*1.02+.30*smoothstep(.80,1.,Gw));
    float fold=smoothstep(.985,1.,1.-abs(gn(s/9.+fbm(s/22.,2)*2.)))*.5; gd*=1.-.28*fold;
    float wn=fbm(s/5.5,4)+.35*fbm(s/40.,2); gd=mix(gd, lin(goldF)*mix(.92,.40,lite), .62*thin); float ws=(1.-.6*thin)*smoothstep(.27,.40,wn+.10*(1.-smoothstep(.55,1.,s1.g))*(1.-thin)-.10*thin); gd=mix(gd, lin(vec3(.50,.22,.13))*sh, ws*.80);
    col=mix(col,gd,G); }
  // ---- 判 ----
  if(stOn>.5){ vec4 st=tx(ST,q+wr*.6/max(wob,.2)), sb=tx(STB,q); if(st.a>.004){ vec3 c=lin(st.rgb/st.a); float m=st.a, mb=sb.a;
      float ks=auxOn>.5?tx(AUX,q).g*2.:1.; float pr=.66+1.75*fbm(s/58.+9.,2); float gr=p0.g*.75+.55*(.5+gn(s*1.35)*.9)+.30*fbm(s/3.4,2); float hit=smoothstep(.30,.62,gr*.62+pr*.52+(1.-ks)*.30);
      float rim=clamp((m-mb)*1.9,0.,1.); float dn=m*(hit*(.60+.42*pr)+.42*rim*hit); float od=smoothstep(.9,1.6,lumi(c)/Lp); vec3 a=col*exp(log(max(c,.004))*clamp(dn,0.,1.25)); col=mix(a, mix(col,c*sh,clamp(dn,0.,1.)), od); } }
  // ---- 丁ごとに進む演出 ----
  if(prOn>.002){ vec4 pg=tx(PRG,q); if(pg.a>.002){ vec3 pc=lin(pg.rgb/pg.a); col=prMode<.5?col*mix(vec3(1.),pc,pg.a*prOn):mix(col,pc*sh,pg.a*prOn); } }
  float ld=dot(u/PG-.5,normalize(vec2(-.5,-.62))); col*=1.+.10*ld;
  col*=1.-gutL*(.55*exp(-u.x/26.)+.22*exp(-u.x/90.)); float ur=PG.x-u.x; col*=1.-gutR*(.55*exp(-ur/26.)+.22*exp(-ur/90.));
  for(int i=0;i<8;i++){ vec4 h=hole[i]; if(h.z<=0.) continue; vec2 d=u-h.xy; float r=length(d)+gn(s*.9)*.35, in1=clamp((h.z-r)*K+.5,0.,1.); col*=1.-.45*smoothstep(2.6,.0,r-h.z)*smoothstep(-.4,1.,dot(normalize(d+1e-4),normalize(L.xy))*.5+.5); al*=1.-in1; }
  o=vec4(col,al);
}`;

/* 置きもの（封蝋・帯・針金・鋲・紐・テープ）をのせ、画面の色に直す（絵 5 枚） */
export const FS_TOP = HEAD + `out vec4 o; uniform sampler2D COL,OH,OC,OHB; uniform vec2 PS, TO, px; uniform vec3 LK, L; uniform float K, obOn, flip, bare;
${NOISE}${ENV}
void main(){
  vec2 q=vec2(uv.x, flip>.5?1.-uv.y:uv.y), u=q*PS+TO; vec4 c0=tx(COL,q); vec3 col=c0.rgb; float al=c0.a;
  // bare：紙を敷かずに、物と影だけを透ける 1 枚にする（層ごとの書き出し）
  if(bare>.5){ col=lin(vec3(.93,.90,.82)); al=0.; } vec4 only=vec4(0.);
  if(obOn>.5){
    vec4 w=tx(OH,q), b=tx(OHB,q); vec2 dir=-L.xy/L.z/PS;
    // 影：近くの物の浮き具合だけ、光の反対側へずらす
    vec4 far=tx(OHB,q-dir*3.); float hb=far.a>.01?far.r/far.a:(b.a>.01?b.r/b.a:0.), lift=1.1*pow(max(hb,0.),.6); float sA=tx(OHB,q-dir*lift).a, sB=tx(OHB,q-dir*lift*.33).a;
    float dark=clamp(.50*sA+.34*sB,0.,.86)*smoothstep(.0,.9,lift); col*=1.-(1.-w.a)*dark*vec3(.92,1.,1.04); only.a=1.-pow(max(1.-(1.-w.a)*dark,.0001),1./2.2);
    if(w.a>.003){ float mat=w.g/w.a, aux=w.b/w.a; vec4 oc=tx(OC,q); vec3 bc=lin(oc.rgb/max(oc.a,.003));
      vec2 g=vec2(tx(OH,q+vec2(px.x,0.)).r-tx(OH,q-vec2(px.x,0.)).r, tx(OH,q+vec2(0.,px.y)).r-tx(OH,q-vec2(0.,px.y)).r)*K*.5;
      vec3 c;
      if(mat<1.5){ float waxG=max(mat-1.,0.)/.4*1.5; vec3 n=normalize(vec3(-g*.95,1.)); float cav=clamp((b.r/max(b.a,.05)-w.r)*.24,0.,.75);
        float dif=max(dot(n,L),0.), wrap=max((dot(n,L)+.45)/1.45,0.); c=bc*(.30+.95*dif)+bc*bc*vec3(1.1,.9,.9)*wrap*.9+bc*wrap*.10; c*=1.-.62*cav; c*=1.+.16*fbm(u/9.,3);
        vec3 R=reflect(vec3(0.,0.,-1.),n); float fr=.045+.42*pow(1.-max(n.z,0.),5.); c+=env(R)*fr*.95*waxG; c+=vec3(1.,.93,.88)*pow(max(dot(R,LK),0.),70.)*.62*waxG; c+=mix(vec3(1.),bc*2.2,.6)*pow(max(dot(R,LK),0.),14.)*.10*waxG; }
      else if(mat<2.5){ vec3 n=normalize(vec3(-g*2.2,1.)); vec3 R=reflect(vec3(0.,0.,-1.),n); c=bc*(env(R)*1.05+.03); c*=1.+.06*gn(u*vec2(.5,3.)); }
      else if(mat<3.5){ vec3 n=normalize(vec3(-clamp(g,-.9,.9)*1.5,1.)); float d=max(dot(n,L),0.)/L.z; float edge=smoothstep(.80,.86,abs(aux))*(1.-smoothstep(.86,.92,abs(aux))); vec3 bb=bc*(1.+.10*sin(aux*46.)); bb*=1.-.35*edge; vec3 R=reflect(vec3(0.,0.,-1.),n); c=bb*(.34+.80*d)+(bc*.5+vec3(.10,.11,.13))*pow(max(dot(R,LK),0.),9.)*.55; }
      else if(mat<4.5){ vec3 n=normalize(vec3(-g*1.2,1.)); float d=max(dot(n,L),0.)/L.z; float tw=.72+.45*sin(aux*3.1); c=bc*(.32+.78*d)*tw; }
      else if(mat<5.5){ vec3 n=normalize(vec3(-g*1.1,1.)); vec3 R=reflect(vec3(0.,0.,-1.),n); c=mix(col*mix(vec3(1.),bc,.62), bc*.92, .30)+vec3(1.)*pow(max(dot(R,LK),0.),18.)*.10+(gn(u*vec2(2.2,.12))*.5+.2)*.012; }
      else { vec3 n=normalize(vec3(-g*.9,1.)); c=bc*(.42+.62*max(dot(n,L),0.)/L.z); }
      float wa=clamp(w.a,0.,1.); col=mix(col,c,wa); al=max(al,w.a); float sa=wa*(mat>4.5&&mat<5.5?.72:1.); only=vec4(clamp(srgb(c),0.,1.)*sa, sa+(1.-sa)*only.a); } }
  if(bare>.5){ o=only; return; }
  vec3 oc=srgb(col); oc+=(h1(gl_FragCoord.xy)-.5)/255.; o=vec4(clamp(oc,0.,1.)*al,al);
}`;

/* ---- 置きものの形。出す面 0：高さ・材の番号・補助（どれも覆いを掛けた値）・覆い ／ 出す面 1：色 ---- */
const OBJ = HEAD + `layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; uniform vec2 PS, TO, C; uniform float K, R, rot, seed, mat; uniform vec3 colr;
${NOISE}
void put(float h, float m, float aux){ o0=vec4(h*m, mat*m, aux*m, m); o1=vec4(colr*m,m); }
`;
/* 蝋：垂れた縁、押しくぼめた面、彫り */
export const FS_WAX = OBJ + `uniform sampler2D crest; uniform float thick, waxG;
void main(){ vec2 u=uv*PS+TO, p=u-C; vec2 q=rot2(-rot)*p; float r=length(p), a=atan(p.y,p.x); vec2 cd=vec2(cos(a),sin(a));
  float n=(vn(cd*1.5+seed+7.)-.5)*.26+(vn(cd*3.6+seed+3.)-.5)*.10+(vn(cd*9.+seed)-.5)*.025; float Ro=R*(1.02+n), d=Ro-r; float m=smoothstep(-.4,.4,d);
  float x=clamp(d/(R*.20),0.,1.), edge=sqrt(max(1.-(1.-x)*(1.-x),0.)); float ri=R*.735, pr=smoothstep(ri+R*.045,ri-R*.012,r+(vn(cd*2.+seed)-.5)*R*.03);
  float h=edge; h+=(fbm(p/R*2.2+seed,3)*.26)*(1.-pr)*edge; h+=.20*exp(-sq((r-(ri+R*.075))/(R*.062))); h-=pr*.40; h+=pr*.085*exp(-sq((r-ri*.93)/(R*.016)))+pr*.06*exp(-sq((r-ri*.66)/(R*.013)));
  vec2 cu=q/(ri*2.)+.5; float cr=tx(crest,cu).r*step(abs(cu.x-.5),.5)*step(abs(cu.y-.5),.5); h+=pr*.21*cr; h+=gn(u*1.1)*.012+fbm(u/6.,2)*.03;
  float hh=h*R*.30*thick; o0=vec4(hh*m, m*(1.+.4*clamp(waxG/1.5,0.,1.)), 0., m); o1=vec4(colr*m,m); }`;
/* 絹の帯 2 本 */
export const FS_RIB = OBJ + `
vec4 tail(vec2 u, float ang, float L, float w, float ph){ vec2 d=vec2(sin(ang),cos(ang)), n=vec2(d.y,-d.x), q=rot2(-rot)*(u-C); float a=dot(q,d), bow=sin(a/L*3.0+ph)*1.6*R/46., c=dot(q,n)+bow, hw=w*.5; float m=smoothstep(-.35,.35,hw-abs(c))*smoothstep(-.35,.35,a)*smoothstep(-.35,.35,(L-(hw-abs(c))*.95)-a); float h=1.3+sin(a/L*7.5+ph*1.7+c*.10)*.95+sin(a/L*15.+ph+c*.22)*.28-.35*pow(abs(c)/hw,3.); return vec4(h,m,a,c/hw); }
void main(){ vec2 u=uv*PS+TO; float z=R/46.; vec4 A=tail(u,.20,79.*z,19.*z,.6), B=tail(u,-.24,84.*z,19.*z,2.1); float m=max(A.y,B.y), t=step(.5,A.y); float h=mix(B.x,A.x+1.3,t), aux=mix(B.w,A.w,t); o0=vec4(h*m,3.*m,aux*m,m); o1=vec4(colr*m,m); }`;
/* 針金・紐：折れ線の近さから、丸い断面を作る */
export const FS_WIRE = OBJ + `uniform vec2 P[40]; uniform float cnt, tw;
void main(){ vec2 u=uv*PS+TO; float best=1e9, len=0., at=0.; int n=int(cnt); for(int i=0;i<39;i++){ if(i+1>=n) break; vec2 a=P[i], b=P[i+1], d=b-a; float l=length(d), t=clamp(dot(u-a,d)/max(l*l,1e-5),0.,1.); float q=length(u-a-d*t); if(q<best){ best=q; at=len+t*l; } len+=l; } float m=clamp((R-best)*K+.5,0.,1.); float h=sqrt(max(R*R-best*best,0.)); if(tw>.5){ vec2 g=u; float side=best/R; h*=.86+.14*sin(at*1.7/R*1.6+side*2.2); put(h,m,at*1.05/R); } else put(h,m,0.); }`;
/* 鋲の頭 */
export const FS_KNOB = OBJ + `void main(){ vec2 u=uv*PS+TO; float r=length(u-C), m=clamp((R-r)*K+.5,0.,1.), x=r/R; float h=R*.62*sqrt(max(1.-x*x*.94,0.))+R*.10*exp(-sq((x-.80)/.07)); put(h,m,0.); }`;
/* テープ・紙片：平らな板。端は少しだけちぎれる */
export const FS_FLAT = OBJ + `uniform vec2 S; uniform float jag;
void main(){ vec2 u=uv*PS+TO, p=rot2(-rot)*(u-C); vec2 d=S*.5-abs(p); float z=fract(p.y/2.1+seed)*2.-1.; d.x-=jag*abs(z)*1.3+jag*(vn(vec2(p.y/3.,seed))-.5)*2.; float m=clamp(min(d.x,d.y)*K+.5,0.,1.); float h=.42+.10*gn(p*vec2(.12,.4)+seed)+.12*exp(-max(min(d.x,d.y),0.)*1.4); put(h,m,0.); }`;
