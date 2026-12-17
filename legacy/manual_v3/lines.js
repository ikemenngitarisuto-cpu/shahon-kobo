const {launch,sleep}=require('/home/claude/test/h.js');
(async()=>{
  const br=await launch(); const p=await br.newPage(); await p.setViewport({width:794,height:1123});
  await p.goto('file:///home/claude/man/m32/manual.html',{waitUntil:'networkidle0'}); await p.evaluate(()=>document.fonts.ready);
  const r=await p.evaluate(()=>[...document.querySelectorAll('.card')].map(c=>{ const nt=c.querySelector('.nt'); const lh=parseFloat(getComputedStyle(nt).lineHeight); return c.querySelector('.nm').textContent+':'+Math.round(nt.getBoundingClientRect().height/lh)+':'+Math.round(c.querySelector('.nm').getBoundingClientRect().height); }));
  console.log(r.join('  ')); await br.close();
})();
