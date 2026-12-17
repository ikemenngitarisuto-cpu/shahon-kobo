const {open,sleep}=require('/home/claude/test/h.js');
(async()=>{
  const {br,p,errs}=await open();
  console.log(await p.evaluate(()=>[navigator.userAgent.match(/Chrome\/[\d.]+/)[0], CSS.supports('column-wrap','wrap'), Grimoire._.THEMES.length, Grimoire._.Book.n, document.title]));
  await p.evaluate(()=>{ const {Book,Edit,IO}=Grimoire._; IO.newDoc(); Book.flow.innerHTML=SEED_TEXT.repeat(4); Edit.normalizeFlow(); Book.layoutNow(); });
  await sleep(800);
  console.log('pages', await p.evaluate(()=>Grimoire._.Book.n));
  const d=await p.evaluate(async()=>{ const c=await Grimoire._.Export.renderPage(0,{scale:.5}); return c.width+'x'+c.height; });
  console.log('export', d);
  console.log(errs.join('\n')||'no errors');
  await br.close();
})();
