// X に載せる見本の一覧：棚ごとに 1 枚（2560×1920）。node xcat.js
const {open,sleep,fs}=require('/home/claude/test/h.js');
const OUT='/home/claude/man/x32/'; fs.mkdirSync(OUT,{recursive:true});
const SHELVES=['edict','nobles','bureau'];
(async()=>{
  const {br,p,errs}=await open({w:1500,h:950});
  await p.evaluate(()=>{ const {Book,Edit,IO}=Grimoire._; IO.newDoc(); Book.flow.innerHTML=SEED_TEXT; Edit.normalizeFlow(); Book.layoutNow(); });
  const data=await p.evaluate(async(SHELVES)=>{
    const {Gallery,Book,S,THEMES}=Grimoire._;
    const out={};
    for(const g of SHELVES){
      const grp=GROUPS.find(x=>x[0]===g);
      out[g]={name:grp[1],note:grp[2],cards:[]};
      for(const t of THEMES.filter(t=>t.group===g)){
        Gallery.apply(t.id,true,'',1); await new Promise(r=>setTimeout(r,250)); Book.layoutNow(); await new Promise(r=>setTimeout(r,250));
        const c=await Grimoire._.Export.renderPage(0,{scale:1.0});
        out[g].cards.push({id:t.id,name:t.name,w:c.width,h:c.height,u:c.toDataURL('image/jpeg',.92)});
      }
    }
    return out;
  },SHELVES);
  const font='"Noto Serif CJK JP",serif';
  let i=0;
  for(const g of SHELVES){
    i++;
    const d=data[g];
    const cards=d.cards.map(c=>`<div class="c"><div class="im"><img src="${c.u}" style="${c.h/c.w>1.5?'height:100%;width:auto':'width:100%'}"></div><div class="nm">${c.name}</div></div>`).join('');
    const html=`<!doctype html><html><head><meta charset="utf-8"><style>
      html,body{margin:0;width:2560px;height:1920px;overflow:hidden}
      body{font-family:${font};background:radial-gradient(ellipse at 50% 35%,#3a2c1e 0%,#1c1611 62%,#120e0a 100%);color:#efe3c4;position:relative}
      body::before{content:"";position:absolute;inset:26px;border:3px double rgba(202,162,74,.28)}
      body::after{content:"";position:absolute;inset:34px;border:1px solid rgba(202,162,74,.45)}
      .gw{position:absolute;left:96px;top:78px;font-size:26px;letter-spacing:.42em;color:#caa24a}
      .ttl{position:absolute;left:92px;top:118px;font-size:96px;letter-spacing:.16em;line-height:1.1;color:#efe3c4;white-space:nowrap}
      .ttl small{font-size:62px;color:#d8b766;letter-spacing:.12em;margin-left:.4em}
      .ttl em{font-style:normal;font-size:38px;color:#b8a27a;letter-spacing:.2em;margin-left:1.2em}
      .sub{position:absolute;left:98px;top:262px;font-size:30px;letter-spacing:.16em;color:#c9b58c}
      .rule{position:absolute;left:1520px;right:420px;top:188px;height:1px;background:linear-gradient(90deg,rgba(202,162,74,.0),rgba(202,162,74,.7))}
      .side{position:absolute;right:96px;top:84px;text-align:right;font-size:30px;line-height:1.75;letter-spacing:.12em;color:#d8c49a}
      .side b{font-weight:400;color:#caa24a}
      .side .on{color:#ffe9b8}
      .grid{position:absolute;left:80px;right:80px;top:362px;display:grid;grid-template-columns:repeat(6,1fr);column-gap:34px;row-gap:70px}
      .c .im{height:540px;display:flex;align-items:flex-start;justify-content:center}
      .c img{display:block;max-height:540px;box-shadow:0 14px 30px rgba(0,0,0,.6),0 0 0 1px rgba(0,0,0,.6)}
      .nm{text-align:center;font-size:34px;letter-spacing:.08em;margin-top:18px;color:#efe3c4;white-space:nowrap}
      .foot{position:absolute;left:0;right:0;bottom:62px;text-align:center;font-size:24px;letter-spacing:.3em;color:#8d7b5c}
    </style></head><body>
      <div class="gw">GRIMOIRE WRITER ・ 3.2</div>
      <div class="ttl">写本工房<small>${d.name}</small><em>${i} / 3</em></div>
      <div class="sub">${d.note}</div>
      <div class="side">3.2 で増えた <b>36</b> 種<br>${SHELVES.map(x=>`<span class="${x===g?'on':''}">${data[x].name}　${data[x].cards.length} 種</span>`).join('<br>')}</div>
      <div class="grid">${cards}</div>
      <div class="foot">文字組みも着せ替えた見本 ・ 一丁目を書き出したまま</div>
    </body></html>`;
    const q=await br.newPage(); await q.setViewport({width:2560,height:1920});
    await q.setContent(html,{waitUntil:'load'}); await q.evaluate(()=>document.fonts.ready); await sleep(400);
    await q.screenshot({path:OUT+`写本工房_装丁一覧_3.2_${i}.jpg`,type:'jpeg',quality:92});
    await q.close();
    console.log('saved', i, d.name, d.cards.length);
  }
  console.log(errs.join('\n')||'no errors'); await br.close();
})();
