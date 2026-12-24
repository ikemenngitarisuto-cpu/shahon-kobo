/* 紙を作る計算。素材ごとに、高さ・色・ふちの形・照りの元を出す。
   出す面 0：高さ、墨の吸いやすさ、くぼみ、紙の形（覆い）
   出す面 1：地の色（明るさに比例する値の平方根）、照り */
import { HEAD, NOISE } from "./glsl_base.js";

export const KIND = { parch: 0, wove: 1, leather: 2, clay: 3, stone: 4, washi: 5, papyrus: 6, silk: 7, bark: 8, palm: 9, scales: 10, metal: 11, wax: 12 } as const;
export type KindName = keyof typeof KIND;

/* 素材ごとの式。使える名前：s（乱れの場所）u（紙の上の場所）c（色）T（まだらの色）hgt cav pit spec */
const BODY: Record<KindName, string> = {
  /* 羊皮紙：ゆるい起伏、毛穴、皮の筋 */
  parch: `
  float macro = fbm(s/210.,3)*9.5 + fbm(s/74.,3)*2.4;
  float gr = (gn(s*.62)*.20 + gn(s*1.5)*.17*lod(.5) + gn(s*3.3)*.12*lod(1.05))*grain;
  vec3 w = wor(s/5.4 + vec2(fbm(s/17.,2),fbm(s/17.+8.,2))*2.4);
  float pm = smoothstep(-.02,.20,fbm(s/92.+4.,3));
  pit = smoothstep(.20+.16*w.z,.03,w.x)*pm*(.25+.75*w.z)*.62;
  float fib = fibers(s, .35);
  hgt = macro + gr*.85 - pit*.42 + fib*.08;
  float t = .5+fbm(s/130.,5)*1.25; c = mix(c,T,clamp(mottle*(t*1.55-.42),0.,1.)*.62);
  c *= 1.+.13*fbm(s/36.,4); c *= 1.+.05*gn(s*.9);
  c *= 1.-.30*pit*vec3(.75,1.,1.25);
  c = mix(c, c*vec3(1.03,.97,.86), smoothstep(.05,.3,fbm(s/64.+31.,3))*.55);
  c *= 1.-fib*vec3(.05,.07,.10);
  float vv = 1.-abs(gn(vec2(s.x/88.+fbm(s/50.,3)*1.3, s.y/120.+fbm(s/60.+5.,3)*1.3))*2.); c *= 1.-(.03+.09*vein)*pow(clamp(vv,0.,1.),14.);
  absb = .5+gr*1.4+fbm(s/7.,2)*.7-pit*.3;`,
  /* 洋紙・簀の目・手漉き・染め紙：繊維の量と簀の目で描き分ける */
  wove: `
  float macro = fbm(s/260.,2)*3.*(1.+rough*1.6) + rough*(fbm(s/60.,3)*3.4 + fbm(s/13.,3)*1.5);
  float gr = (gn(s*.62)*.20 + gn(s*1.5)*.17*lod(.5) + gn(s*3.3)*.12*lod(1.05))*grain;
  float fib = fibers(s, .35-.25*rough-.2*fiber);
  float dark = 1.-smoothstep(.02,.12,lumi(c));
  hgt = macro + gr*(.55+.5*rough) + fib*(.055+.09*rough);
  if(laid>0.){ float ln = s.y+fbm(s/90.,2)*1.6; hgt += laid*(.13*sin(ln*1.95)*lod(.32) + .24*exp(-sq(mod(s.x+fbm(s/70.+3.,2)*2.,58.)-29.)*1.3)); c *= 1.-laid*(.035*sin(ln*1.95)*lod(.32) + .10*exp(-sq(mod(s.x+fbm(s/70.+3.,2)*2.,58.)-29.)*.9)); }
  float t = .5+fbm(s/130.,5)*1.25; c = mix(c,T,clamp(mottle*(t*1.55-.42),0.,1.)*.62);
  c *= 1.+.13*fbm(s/36.,4)*(.45+.5*rough); c *= 1.+.05*gn(s*.9);
  c *= 1.-fib*vec3(.05,.07,.10)*(.55+.9*rough)*(1.-dark);
  c += fib*dark*vec3(.020,.022,.026)*(.10+fiber*.7);
  absb = .5+gr*1.4+fbm(s/7.,2)*.7;`,
  leather: `
  vec2 a = s+vec2(fbm(s/14.,2),fbm(s/14.+5.,2))*5.; vec3 l1=wor(a/6.4), l2=wor(a/2.9+9.); float cell=smoothstep(.0,.36,l1.y-l1.x), c2=smoothstep(0.,.42,l2.y-l2.x)*lod(.3); float g3=.5+.9*fbm(s/120.,3);
  hgt = fbm(s/160.,3)*6. + 1.05*cell*(.6+.5*g3) + .42*c2 + fbm(s/2.2,2)*.25*lod(.4); cav=(1.-cell)*.75+(1.-c2)*.25;
  float t=.5+fbm(s/90.,5)*1.3; c=mix(c,T,clamp(mottle*(t*1.4-.3),0.,1.)); c*=1.+.20*fbm(s/12.,4); c*=1.-.55*cav;
  float rub = smoothstep(.12,.42,fbm(s/70.+11.,4))*.55; c = mix(c, c*vec3(1.9,1.7,1.5)+.004, rub*cell);
  spec = .75*(.55+.45*cell); absb=.5+fbm(s/7.,2)*.7;`,
  clay: `
  float rg=1.-abs(gn(s/52.+fbm(s/26.,3)*1.8))*2.; float crk=smoothstep(.955,.998,rg)*smoothstep(.02,.2,fbm(s/150.+3.,2)); vec3 w3=wor(s/15.+fbm(s/9.,2)*.5); float hole=smoothstep(.05+.20*fract(w3.z*7.3),.02,w3.x)*step(.80,w3.z);
  hgt = fbm(s/120.,4)*12. + fbm(s/20.,4)*4.4 + fbm(s/4.2,3)*1.3 - crk*2.6 - hole*1.8; cav=clamp(crk*.9+hole*.7,0.,1.);
  float t=.5+fbm(s/90.,5)*1.3; c=mix(c,T,clamp(mottle*(t*1.4-.3),0.,1.)); c*=1.+.20*fbm(s/12.,4); c*=1.-.55*cav; c*=1.+.10*gn(s*1.7)*lod(.5);
  absb=.5+fbm(s/7.,2)*.7;`,
  /* 石：polish が大きいほど、磨いた黒曜石に近づく */
  stone: `
  vec3 g1=wor(s/3.1), g2=wor(s/1.35+31.); float ro=1.-polish;
  hgt = fbm(s/150.,4)*mix(13.,3.2,polish) + ro*(fbm(s/26.,4)*4.2 + fbm(s/5.2,4)*1.25 + fbm(s/1.7,2)*.25*lod(.5)) + polish*(1.-abs(gn(s/118.+fbm(s/160.,2)*1.6)))*2.4;
  vec3 pv=wor(s/9.+fbm(s/14.,2)*.7); float hole=ro*smoothstep(.08+.20*fract(pv.z*7.3),.03,pv.x)*step(.84,pv.z); hgt -= hole*1.5; cav=hole*.7+ro*clamp(-fbm(s/5.2,4)*2.2,0.,.5);
  c += polish*step(.965,g2.z)*smoothstep(.35,.1,g2.x)*vec3(.10,.095,.09); c *= 1.+ro*(.30*(g1.z-.5)+.20*(g2.z-.5)*lod(.4)); c = mix(c, vec3(.62,.60,.55), ro*step(.93,g2.z)*.45); c*=1.-ro*step(g1.z,.05)*.35;
  float t=.5+fbm(s/110.,5)*1.3; c=mix(c,T,clamp(mottle*(t*1.4-.3),0.,1.)*.7); c*=1.+.24*fbm(s/40.,4); c*=1.-.5*cav; spec=polish*.42+.03; absb=.5+fbm(s/7.,2)*.7;`,
  /* 和紙：長い楮の繊維が絡む。漉きむらの雲が透ける */
  washi: `
  float fl=0., fd=0.; for(int k=0;k<4;k++){ float a=float(k)*.86+.35; vec2 q=rot2(a)*s; q+=vec2(fbm(q/64.+float(k)*9.,2),fbm(q/64.+40.+float(k)*9.,2))*22.; float r=1.-abs(gn(vec2(q.x/54.,q.y/2.5)+float(k)*37.))*2.; float on=smoothstep(.45,.75,vn(vec2(q.x/70.,q.y/5.)+float(k)*13.)); float m=smoothstep(.80,.985,r)*on; fl=max(fl,m); fd+=m*step(.86,h1(vec2(floor(q.y/2.5),float(k)))); }
  float sf=fibers(s,.12);
  hgt = fbm(s/190.,3)*5. + fbm(s/30.,3)*1.5 + fl*.42*(.4+.8*kozo)*(1.-.5*(1.-smoothstep(.02,.14,lumi(c)))) + sf*.13 + (gn(s*.8)*.24+gn(s*2.1)*.16*lod(.7))*grain;
  float t=.5+fbm(s/120.,5)*1.25; c=mix(c,T,clamp(mottle*(t*1.55-.42),0.,1.)*.6);
  float ku=fbm(s/24.,4); c*=1.+.16*ku*(.5+kozo*.6); float dk=1.-smoothstep(.02,.14,lumi(c)); c=mix(c, mix(c,vec3(1.),.24*(1.-dk*.80)), fl*.55*(.4+kozo*.7)); c*=1.-fd*vec3(.12,.16,.24)*(1.-dk); c*=1.-sf*.05;
  absb=.42+ku*.5-fl*.35+gn(s*1.1)*.3;`,
  /* パピルス：横の帯を縦の帯に重ねて打った目 */
  papyrus: `
  float yb=s.y/21.+fbm(vec2(s.x/230.,s.y/60.),2)*.55, yi=floor(yb), yf=yb-yi; float xb=s.x/25.+fbm(vec2(s.x/60.,s.y/260.),2)*.6, xi=floor(xb), xf=xb-xi; float rh=h1(vec2(yi,3.)), rv=h1(vec2(xi,7.));
  float st=gn(vec2(s.x/74.,s.y/1.25)+rh*40.)*.9+gn(vec2(s.x/30.,s.y/.62)+rh*90.)*.55*lod(.45); float sv=gn(vec2(s.x/1.5,s.y/80.)+rv*40.);
  float lap=exp(-yf*7.)-.55*exp(-(1.-yf)*9.);
  hgt = fbm(s/170.,3)*6. + lap*.75 + st*.60*amt + sv*.07 + (exp(-xf*8.)-.6*exp(-(1.-xf)*10.))*.28;
  c*=1.+amt*(.16*(rh-.5)+.11*(rv-.5)); c*=1.+.20*st*amt+.025*sv; c*=1.-.16*amt*exp(-sq((yf-.985)/.045)); c=mix(c,T,clamp(mottle*(.5+fbm(s/110.,4)*1.3)*1.2-.3,0.,1.)*.5);
  float nd=smoothstep(.80,.95,gn(vec2(s.x/9.,s.y/3.)+61.)*1.9); c*=1.-nd*.22; absb=.5+st*.6;`,
  /* 絹：平織りの目と、節のある糸 */
  silk: `
  vec2 p=s/1.72; vec2 i=floor(p), f=fract(p)-.5; float ov=mod(i.x+i.y,2.); float ly=lod(.36);
  float wx=.8+.5*vn(vec2(s.x/26.,i.y*3.7)), wy=.8+.5*vn(vec2(i.x*3.7,s.y/26.));
  float hx=cos(f.y*3.1416)*wx*(.55+.45*cos(f.x*3.1416)), hy=cos(f.x*3.1416)*wy*(.55+.45*cos(f.y*3.1416)); float wv=mix(hx,hy,ov);
  hgt = fbm(s/220.,3)*5. + wv*.52*ly*amt;
  c*=1.+(.16*(wv-.5)*ly+.10*(vn(vec2(s.x/34.,floor(s.y/1.72)*1.9))-.5)+.05*(vn(vec2(floor(s.x/1.72)*1.9,s.y/34.))-.5))*amt;
  c=mix(c,T,clamp(mottle*(.5+fbm(s/140.,4)*1.3)*1.3-.35,0.,1.)*.5);
  spec=.30*amt*(.7+.6*fbm(vec2(s.x/60.,s.y/140.),2)); absb=.52+(wv-.5)*.5*ly;`,
  /* 白樺の皮：横に走る皮目と、薄くはがれた層 */
  bark: `
  float ly=fbm(vec2(s.x/190.,s.y/30.),4)*4.6; float lf=fract(ly), li=floor(ly); float ed=smoothstep(.075,.0,lf)+smoothstep(.93,1.,lf)*.4; float ln=gn(vec2(s.x/90.,s.y/1.1))*.8+gn(vec2(s.x/38.,s.y/.55))*.4*lod(.5);
  float m=0.; for(int k=0;k<2;k++){ vec2 cs=k==0?vec2(44.,9.5):vec2(19.,5.); vec2 g=s/cs+float(k)*17.; vec2 i=floor(g); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 q=i+vec2(x,y), r=h2(q), r2=h2(q+53.); if(r2.x>(k==0?.10:.045)+(k==0?.26:.14)*smoothstep(.62,.98,abs(u.x/PG.x-.5)*2.)) continue; vec2 d=(g-(q+r))*cs; float L=(k==0?6.:2.)+(k==0?24.:7.)*r2.y*r2.y, W=.55+1.5*r.y; d.y+=sq(d.x/L)*.8; m=max(m,smoothstep(1.,.72,length(d/vec2(L,W)))); } }
  hgt = fbm(s/200.,3)*8. + li*.55*(1.-ed) + ln*.34 - m*.85 + ed*.35; cav=m*.35;
  c*=1.+.10*ln+.09*(h1(vec2(li,5.))-.5); c=mix(c,T,clamp(.25+fbm(s/90.,3)*1.2,0.,1.)*.45*mottle+ed*.30); c=mix(c, lin(markC), m*.86*amt); absb=.5+ln*.4;`,
  /* 椰子の葉：横にまっすぐ走る葉脈 */
  palm: `
  float ln=gn(vec2(s.x/210.+fbm(s/90.,2),s.y/2.1))*.55+gn(vec2(s.x/120.,s.y/.9))*.35*lod(.4)+gn(vec2(s.x/300.,s.y/9.))*.7; float vb=abs(fract(s.y/11.+fbm(vec2(s.x/240.,s.y/50.),2)*.35)-.5);
  hgt = fbm(vec2(s.x/300.,s.y/120.),3)*7. + ln*.55 + smoothstep(.10,.0,vb)*.5; c*=1.+.17*ln-.10*smoothstep(.08,.0,vb); float e2=exp(-min(u.y,PG.y-u.y)/24.); c*=1.-.30*e2; c=mix(c,T,clamp(mottle*(.5+fbm(s/90.,4)*1.3)*1.3-.3,0.,1.)*.5);
  float fl=smoothstep(.10,.34,fbm(s/26.+9.,4)); c*=1.-fl*.10; spec=.12; absb=.5+ln*.5;`,
  /* 竜の鱗：上の段が下の段にかぶさる */
  scales: `
  float sz=size, R=sz*.56, rh=sz*.5; float row0=floor((u.y+R*.25)/rh)+1.; float hh=0., id=0., rim=0., hit=0.; vec2 dl=vec2(0.);
  for(int j=4;j>=0;j--){ float r=row0-float(j); float y=r*rh-sz*.5; float ox=mod(r,2.)<.5?0.:sz*.5; float xi=floor((u.x-ox)/sz+.5); float x=xi*sz+ox; vec2 d=(u-vec2(x,y))/R; float bot=.86*sqrt(max(1.-d.x*d.x*.985,0.))-.02; if(abs(d.x)<1.&&d.y>-.35&&d.y<bot){ hit=1.; id=h1(vec2(xi,r)+3.); dl=d; float dome=1.-d.x*d.x; hh=dome*2.4+(d.y+.35)*1.9-smoothstep(bot-.20,bot,d.y)*1.5+.35*exp(-sq(d.x/.10))*(1.-d.y); rim=smoothstep(bot-.16,bot,d.y)+smoothstep(.80,1.,abs(d.x))*.6; break; } }
  float mid=mix(inner,1.,smoothstep(.10,.92,length((u-PG*.5)/PG)*1.35)); hh*=mid;
  hgt = fbm(s/140.,3)*5. + hh + fbm(s/4.,3)*.45; c=mix(c,T,.10+id*.45); c*=1.+.22*(id-.5); c*=1.-.62*rim*mid; c*=1.+.16*fbm(s/9.,3); cav=rim*.4*mid; spec=.62*(.35+.65*mid)*(1.-rim*.6); absb=.5+fbm(s/7.,2)*.7;`,
  /* 鉄板：刷毛目、へこみ、鋲、錆 */
  metal: `
  float br=gn(vec2(s.x/150.,s.y*1.35))*.7*lod(.35)+gn(vec2(s.x/70.,s.y*.55))*.6; vec3 dn=wor(s/70.); float dent=smoothstep(.40,.0,dn.x)*step(.55,dn.z);
  vec2 q1=rot2(1.1)*s; float sc=smoothstep(.985,1.,1.-abs(gn(vec2(q1.x/60.,q1.y/2.2)))*1.6)*.7; vec2 q2=rot2(-.6)*s; sc+=smoothstep(.988,1.,1.-abs(gn(vec2(q2.x/40.,q2.y/2.6)+9.))*1.6)*.5;
  hgt = fbm(s/180.,3)*8. - dent*2.2 + br*.16 - sc*.18; float ed=exp(-max(raw,0.)/70.); float rust=smoothstep(.16,.46,fbm(s/58.+4.,5)+.16*ed)*(.22+.45*mottle)*(.35+.9*ed);
  c*=1.+.10*br+.10*fbm(s/30.,4); float rv=0.;
  if(rivet>.5){ vec2 n=max(vec2(2.),floor(PG/120.+.5)), st=(PG-48.)/n; vec2 p=(u-24.)/st; vec2 i=clamp(floor(p+.5),vec2(0.),n); bool on=i.x<.5||i.x>n.x-.5||i.y<.5||i.y>n.y-.5; if(on){ vec2 d=u-(24.+i*st); float r=length(d)/6.2; rv=smoothstep(1.,.93,r); hgt+=3.0*sqrt(max(1.-r*r,0.)); c*=1.-.55*smoothstep(1.55,1.,r)*(1.-rv); rust=max(rust,.85*exp(-sq(d.x/11.))*exp(-max(d.y,0.)/30.)*step(-9.,d.y)*(1.-rv)*(.5+.8*vn(s/5.))); } }
  c=mix(c, lin(vec3(.44,.29,.17))*(1.+.7*fbm(s/5.,3)), clamp(rust,0.,1.)*.72); hgt+=rust*fbm(s/2.6,3)*1.1; spec=1.35*(1.-.85*clamp(rust,0.,1.)); absb=.5+fbm(s/7.,2)*.7;`,
  /* 蝋板：へらでならした跡 */
  wax: `
  float a1=0.; for(int k=0;k<3;k++){ vec2 q=rot2(float(k)*1.3+.4)*s; q.y+=sq(q.x/150.)*18.*sin(float(k)*2.+q.x/170.); a1+=gn(vec2(q.x/88.,q.y/3.4)+float(k)*21.)*(.55-.12*float(k)); }
  hgt = fbm(s/170.,3)*7. + a1*.85 + fbm(s/9.,3)*.7; c=mix(c,T,clamp(mottle*(.5+fbm(s/100.,4)*1.3)*1.3-.3,0.,1.)*.6); c*=1.+.16*a1+.12*fbm(s/30.,4); spec=.62*(.7+.5*fbm(s/40.,3)); absb=.5;`
};

export const paperFS = (k: KindName): string => HEAD + `layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform vec2 PG, PT, TO; uniform float seed, K, edge, deckle, inset, mottle, burn, scorch, foxA, grain, fiber, laid, rough, vein, kozo, amt, polish, size, inner, rivet, crease, fold, wrk, patOn, sunf;
uniform vec3 base, tint, burnC, foxC, stainC, markC, tone; uniform vec4 ring1, ring2; uniform sampler2D PAT, HM;
${NOISE}
float lod(float f){ return smoothstep(f*.9,f*2.5,K); }
/* 短い繊維。th が小さいほど多い */
float fibers(vec2 s, float th){ float fib=0.; for(int k=0;k<2;k++){ float cs=17.+float(k)*7.; vec2 g=s/cs, i=floor(g); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 c=i+vec2(x,y), r=h2(c+float(k)*31.), r2=h2(c+97.+float(k)*13.); if(h1(c+7.)<th) continue; float an=r2.x*6.2831; vec2 dir=vec2(cos(an),sin(an)), q=(g-(c+r))*cs; float t=dot(q,dir), n=dot(q,vec2(-dir.y,dir.x))-(r2.y-.5)*.09*t*t, L=4.+9.*r2.y; fib=max(fib,smoothstep(.62,.1,abs(n))*smoothstep(L,L*.6,abs(t))); } } return fib; }
/* 飲みものの輪じみ */
float ringf(vec2 u, vec4 r, float sd){ if(r.z<=0.) return 0.; vec2 q=u-r.xy; float a=atan(q.y,q.x); vec2 cd=vec2(cos(a),sin(a)); float rr=length(q)-r.z-(vn(cd*2.+sd)-.5)*3.4-(vn(cd*7.+sd)-.5)*1.3-gn(u*.8)*.5; float ld=.25+.95*pow(vn(cd*1.3+sd+5.),1.6)+.25*vn(cd*5.+sd); float o=.95*exp(-sq((rr-1.6)/.62))+.34*smoothstep(-3.4,-1.,rr)*smoothstep(2.4,1.4,rr)+.50*exp(-sq((rr+3.4)/.7))*vn(cd*3.+sd+2.); o+=.05*smoothstep(1.,-6.,rr)*smoothstep(-26.,-4.,rr); return o*ld*r.w; }
void main(){
  vec2 u = uv*PT+TO, s = u + seed*vec2(13.7,7.9);
  // ---- 紙の形 ----
  float cr = edge>1.5&&edge<2.5 ? 12. : edge<.5 ? .6 : 3.;
  vec2 q0 = abs(u-PG*.5)-(PG*.5-cr); float raw = -(length(max(q0,0.))+min(max(q0.x,q0.y),0.)-cr), sd = raw;
  if(deckle>0.) sd += deckle*( fbm(s/46.,4)*8. + fbm(s/11.,3)*3.4 + fbm(s/2.7,2)*1.2 );
  if(edge>2.5){ float bt=edge>3.5?1.:0.; sd -= smoothstep(mix(.10,.02,bt),mix(.42,.30,bt),fbm(s/mix(40.,30.,bt)+23.,3)+.35*fbm(s/9.+5.,2))*mix(11.,24.,bt)*smoothstep(mix(34.,52.,bt),mix(20.,26.,bt),raw); }   // 破れ・焦げの大きなかけ
  sd -= inset; float alpha = clamp(sd*K+.5,0.,1.);
  // ---- 素材 ----
  float hgt=0., cav=0., pit=0., spec=0., absb=.5; vec3 c = lin(base), T = lin(tint);
  ${BODY[k]}
  // ---- 折り目・三つ折り・皺 ----
  float cl=0.;
  if(crease>0.){ float y1=PG.y*(.33+.05*h1(vec2(seed,1.)))+(u.x-PG.x*.5)*.012+fbm(u/60.,2)*2., y2=PG.y*(.66+.04*h1(vec2(seed,2.)))-(u.x-PG.x*.5)*.008+fbm(u/50.+9.,2)*2.; float a1=u.y-y1,a2=u.y-y2; hgt+=crease*(1.5*exp(-abs(a1)/2.2)-1.3*exp(-abs(a2)/2.4)+.8*exp(-abs(a1)/13.)-.7*exp(-abs(a2)/14.)); cl+=crease*(exp(-abs(a1)/1.1)+exp(-abs(a2)/1.1)); }
  if(fold>0.){ float a1=u.y-PG.y/3.-fbm(u/70.,2)*1.2, a2=u.y-PG.y*2./3.-fbm(u/70.+9.,2)*1.2; hgt+=fold*(2.6*exp(-abs(a1)/1.7)-2.4*exp(-abs(a2)/1.7)+2.2*exp(-abs(a1)/20.)-2.0*exp(-abs(a2)/20.)); cl+=fold*(1.3*exp(-abs(a1)/.9)*(.5+vn(s/6.))+1.3*exp(-abs(a2)/.9)*(.5+vn(s/6.+4.))); }
  if(wrk>0.){ float z=0., am=1., sc=96.; vec2 q=s+vec2(fbm(s/70.,2),fbm(s/70.+7.,2))*26.; for(int k=0;k<3;k++){ vec3 w=wor(q/sc+float(k)*13.); z+=am*(w.x*2.3+(h1(vec2(w.z*91.,float(k)))-.5)*1.1); cl+=wrk*.30*am*smoothstep(.055,.0,w.y-w.x); am*=.52; sc*=.47; } hgt+=wrk*z*3.4; }
  c *= 1.-min(cl,1.4)*vec3(.06,.07,.09);
  // ---- 手垢・焼け・日焼け ----
  float e = max(raw-inset*.5,0.), wob = .55+.9*vn(s/44.)+.35*fbm(s/12.,3);
  float g = burn*(.62*exp(-e/(19.*wob)) + .40*exp(-max(sd,0.)/3.2) + .25*exp(-e/62.));
  c = mix(c, c*lin(burnC)*1.7+.012*step(.06,lumi(c)), clamp(g,0.,.92));
  if(scorch>0.){ float q=max(sd,0.)/(1.+.9*vn(s/16.)+.5*fbm(s/5.,2)); float ch=scorch*(exp(-q/3.4)*1.05+exp(-q/11.)*.62+exp(-q/27.)*.30); c=mix(c,vec3(.012,.007,.004),clamp(ch,0.,.97)); hgt-=scorch*exp(-q/5.)*(1.2+fbm(s/2.4,3)*2.6); c+=scorch*vec3(.30,.10,.02)*exp(-sq((q-15.)/5.))*.10; }
  if(sunf>0.){ float d=dot(u/PG,normalize(vec2(.55,1.))); c=mix(c,mix(c,vec3(lumi(c)*1.18),.55)*vec3(1.10,1.06,.96)+.02,sunf*smoothstep(.85,.15,d+.18*fbm(s/90.,3))*.75); }
  if(edge>2.5&&edge<3.5){ float r2=smoothstep(4.6,.6,sd+gn(s*.5)*1.8); c=mix(c, min(c*1.5+.05,vec3(.86,.82,.74)), r2*.72); hgt-=r2*(.9+fbm(s/1.8,3)*1.6); }
  // ---- しみ・輪じみ ----
  if(foxA>0.){ vec3 fk=-log(clamp(lin(foxC)*2.2+.10,.02,.98)); fk*=.66/max(max(fk.r,fk.g),fk.b); for(int k=0;k<2;k++){ float sc=k==0?74.:23.; vec2 i=floor(s/sc); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 q=i+vec2(x,y), r=h2(q+float(k)*53.); if(h1(q+11.+float(k))<(k==0?.70:.80)) continue; vec2 dd=s-(q+.15+.7*r)*sc; float R=(k==0?2.2:1.0)+(k==0?5.2:1.7)*r.y*r.y; float rr=length(dd)/R + fbm(s/(R*.9)+q,3)*1.5; float m=smoothstep(1.15,.15,rr)*(.55+.45*r.x)+.35*smoothstep(1.25,.98,rr)*smoothstep(.7,.98,rr); c*=1.-foxA*m*fk; } } }
  { float rg=ringf(u,ring1,seed)+ringf(u,ring2,seed+9.); if(rg>0.){ vec3 sk=-log(clamp(lin(stainC)*1.5+.06,.02,.98)); sk*=1.15/max(max(sk.r,sk.g),sk.b); c*=exp(-rg*sk); } }
  // ---- 線で描く地模様（罫・星・葉の筋・ひび など）を、色と高さに ----
  if(patOn>.5){ vec4 pt=tx(PAT,uv), hm=tx(HM,uv); if(pt.a>.002) c=lin(mix(srgb(c), pt.rgb/pt.a, pt.a)); hgt+=(hm.r-.50196)*2.*7.; alpha*=1.-hm.g; c*=1.-.5*smoothstep(0.,.5,hm.g); spec*=1.-hm.b; }
  c*=tone;
  o0 = vec4(hgt, clamp(absb,0.,1.), clamp(pit+cav*.5,0.,1.), alpha); o1 = vec4(sqrt(clamp(c,0.,1.)), clamp(spec,0.,2.)*.5);
}`;
