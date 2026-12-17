// manual.html → PDF（A4・余白なし）
const {launch,sleep}=require('/home/claude/test/h.js');
(async()=>{
  const out=process.argv[2]||'/home/claude/man/m32/new.pdf';
  const br=await launch(); const p=await br.newPage(); await p.setViewport({width:794,height:1123});
  p.on('pageerror',e=>console.log('[pageerror]',e.message)); p.on('requestfailed',r=>console.log('[failed]',r.url()));
  await p.goto('file:///home/claude/man/m32/manual.html',{waitUntil:'networkidle0'});
  await p.evaluate(async()=>{ await document.fonts.ready; await Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))); });
  await sleep(300);
  // はみ出し検査：各頁の中身がフォリオより下へ出ていないか
  const over=await p.evaluate(()=>[...document.querySelectorAll('.page')].map(pg=>{ const r=pg.getBoundingClientRect(); let mx=0; pg.querySelectorAll('*:not(.folio)').forEach(e=>{ const b=e.getBoundingClientRect(); if(b.height>0) mx=Math.max(mx,b.bottom-r.top); }); return pg.dataset.n+':'+Math.round(mx); }));
  console.log('bottoms', over.join(' '));
  await p.pdf({path:out,width:'794px',height:'1123px',printBackground:true,preferCSSPageSize:true,margin:{top:0,right:0,bottom:0,left:0}});
  await br.close(); console.log('pdf', out);
})();
