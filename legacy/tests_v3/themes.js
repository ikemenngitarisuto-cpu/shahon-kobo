// 装丁の見本を並べた一枚：node themes.js out.png id1,id2,... [scale=.55] [cols=4] [page=0] [doc=report|seed]
const {open,sleep,fs}=require('/home/claude/test/h.js');
const ids=(process.argv[3]||'').split(',').filter(Boolean);
const scale=+(process.argv[4]||.55), cols=+(process.argv[5]||4), pg=+(process.argv[6]||0), docKind=process.argv[7]||'report';
const REPORT=`<h1>灰の霧に関する報告</h1>
<p class="noindent"><span class="dropcap">A</span>第七の月、塩の港に霧が降りた。港の者はそれを息と呼び、内陸から来た者はそれを<span class="bouten">前触れ</span>と呼んだ。どちらも正しかったのだと、後になって私は知ることになる。</p>
<h2>霧の始まり</h2>
<p>灯台守の娘が最初に気づいた。海鳥が一羽も鳴かない朝だった。彼女は父の記録簿の余白に、震える字で<span class="redact">水平線が手前にある</span>と書き残している。</p>
<ul><li>港への立ち入りを当分のあいだ禁ずる</li><li>井戸の水は必ず煮立ててから飲むこと</li></ul>
<h2>港の封鎖</h2>
<p>私が船を降りたのはその三日後で、桟橋にはもう誰もいなかった。石畳には白い粉が薄く積もり、踏むたびに乾いた音を立てた。塩ではなかった。舐めると、遠い火の味がした。</p>
<hr>
<p>この書は、そこから先に見たものの記録である。信じる必要はない。ただ、もし貴方の街に霧が降り、鳥が鳴かなくなったなら——この頁を、もう一度開いてほしい。</p>
<h2>王都への報告</h2>
<p>以上を宰相府に報告し、諸卿の判断を仰ぐ。霧の正体が知れるまで、港の封鎖を解かぬよう願い上げる。</p>
<h2>付記</h2>
<p>灯台守の記録簿は、写しを取ったうえで公文書館に納めた。原本は娘に返した。</p>`;
(async()=>{
  const {br,p,errs}=await open();
  await p.evaluate((DOC,kind)=>{ const {Book,Edit,IO}=Grimoire._; IO.newDoc(); Book.flow.innerHTML= kind==='seed' ? SEED_TEXT : DOC; Edit.normalizeFlow(); Book.layoutNow(); }, REPORT, docKind);
  const shots=[];
  for(const id of ids){
    const r = await p.evaluate(async(idw,scale,pg)=>{
      const {Gallery,Book,THEMES}=Grimoire._;
      const [id,way]=idw.split(':');
      Gallery.apply(id,true,way||'',1);
      await new Promise(r=>setTimeout(r,250));
      Book.layoutNow();
      await new Promise(r=>setTimeout(r,250));
      const c=await Grimoire._.Export.renderPage(Math.min(pg,Book.n-1),{scale});
      const t=THEMES.find(t=>t.id===id);
      return {u:c.toDataURL('image/jpeg',.9), name:(t?t.name:id)+(way?' / '+way:''), n:Book.n, w:c.width, h:c.height};
    }, id, scale, pg);
    shots.push(r);
    process.stdout.write(id+'('+r.n+') ');
  }
  console.log('');
  const cw=Math.max(...shots.map(s=>s.w));
  const html='<body style="background:#2b2b2b;margin:0;padding:8px;font:13px sans-serif;color:#eee">'
    +`<div style="display:grid;grid-template-columns:repeat(${cols},${cw}px);gap:10px">`
    +shots.map(s=>`<div><img src="${s.u}" style="display:block;width:${s.w}px;height:${s.h}px"><div style="padding:3px 2px">${s.name}　<span style="color:#999">${s.n}丁</span></div></div>`).join('')
    +'</div></body>';
  await p.setContent(html); await sleep(500);
  await p.screenshot({path:process.argv[2],fullPage:true});
  console.log(errs.join('\n')||'no errors');
  await br.close();
})();
