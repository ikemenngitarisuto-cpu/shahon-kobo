// 節題の番号：丁をまたいで続くか、章で振り直すか
const {open,sleep}=require('/home/claude/test/h.js');
const ids=(process.argv[3]||'privy,summons,lawcode').split(',');
const P='<p>私が船を降りたのはその三日後で、桟橋にはもう誰もいなかった。石畳には白い粉が薄く積もり、踏むたびに乾いた音を立てた。塩ではなかった。舐めると、遠い火の味がした。</p>';
const CH=(n)=>`<h1>第${n}章</h1>`+['港','灯台','井戸'].map(s=>`<h2>${s}の記録</h2>`+P+P).join('');
const DOC=CH('一')+CH('二');
(async()=>{
  const {br,p,errs}=await open();
  await p.evaluate((DOC)=>{ const {Book,Edit,IO}=Grimoire._; IO.newDoc(); Book.flow.innerHTML=DOC; Edit.normalizeFlow(); Book.layoutNow(); }, DOC);
  const rows=[];
  for(const id of ids){
    const r=await p.evaluate(async(id)=>{
      const {Gallery,Book}=Grimoire._;
      Gallery.apply(id,true,'',1); await new Promise(r=>setTimeout(r,250)); Book.layoutNow(); await new Promise(r=>setTimeout(r,250));
      const out=[];
      for(let i=0;i<Math.min(Book.n,4);i++){ const c=await Grimoire._.Export.renderPage(i,{scale:.42}); out.push(c.toDataURL('image/jpeg',.85)); }
      return out;
    }, id);
    rows.push(r);
  }
  await p.setContent('<body style="background:#333;margin:0;padding:6px">'+rows.map(r=>'<div style="display:flex;gap:6px;margin-bottom:6px">'+r.map(u=>`<img src="${u}">`).join('')+'</div>').join('')+'</body>');
  await sleep(400); await p.screenshot({path:process.argv[2],fullPage:true});
  console.log(errs.join('\n')||'no errors'); await br.close();
})();
