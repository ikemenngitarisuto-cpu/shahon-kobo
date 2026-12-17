// 説明書の画面写真：リボン 5 枚と見本棚
const {open,sleep}=require('/home/claude/test/h.js');
(async()=>{
  const which=process.argv[2]||'ribbon';
  const {br,p,errs}=which==='ribbon' ? await open({w:1422,h:900,dpr:1.125}) : await open({w:1600,h:1060,dpr:1600/1222});
  await p.evaluate(()=>{ const {Book,Edit,IO}=Grimoire._; IO.newDoc(); Book.flow.innerHTML=SEED_TEXT; Edit.normalizeFlow(); Book.layoutNow(); Grimoire.setDocName('灰の書'); Grimoire.markSaved(); });
  await sleep(800);
  await p.evaluate(()=>{ const {Book}=Grimoire._; const ps=Book.flow.querySelectorAll('p'); const t=ps[1].firstChild; Book.flow.focus(); const r=document.createRange(); r.setStart(t,3); r.collapse(true); const s=getSelection(); s.removeAllRanges(); s.addRange(r); document.dispatchEvent(new Event('selectionchange')); });
  await sleep(500);
  const tabs=['ホーム','挿入','装丁','書き出し','表示'];
  for(let i=0;i<tabs.length && which==='ribbon';i++){
    await p.evaluate(t=>{ const b=[...document.querySelectorAll('button, [role=tab], .tab')].find(e=>e.textContent.trim()===t && e.closest('header, .tabs, #tabs, .rtabs, nav, .top')); if(b) b.click(); else { const c=[...document.querySelectorAll('*')].find(e=>e.children.length===0 && e.textContent.trim()===t); c && c.click(); } }, tabs[i]);
    await sleep(500);
    await p.mouse.move(1400,880);
    await p.evaluate(()=>Grimoire.markSaved());
    await sleep(300);
    await p.screenshot({path:`shots/ribbon_${i}.png`, clip:{x:0,y:0,width:1422,height:142/1.125}});
  }
  if(which==='ribbon'){ console.log(errs.join('\n')||'no errors'); await br.close(); return; }
  // 見本棚
  await p.evaluate(()=>{ const b=[...document.querySelectorAll('button, .tab, [role=tab]')].find(e=>e.textContent.trim()==='ホーム'); b&&b.click(); });
  await p.evaluate(()=>Grimoire._.Gallery.open());
  await sleep(1500);
  await p.evaluate(()=>{ const b=[...document.querySelectorAll('.gl-tabs button')].find(b=>b.textContent.trim()==='王国の布告'); b&&b.click(); });
  await sleep(2500);
  const ok=await p.evaluate(()=>{ const c=[...document.querySelectorAll('.gl-cards > *, .gl-card, .gl-cards .card')].find(e=>/王の布告/.test(e.textContent)); if(c){ c.click(); return c.className; } return null; });
  console.log('card', ok);
  await sleep(2500);
  await p.evaluate(()=>{ const s=document.querySelector('.gl-search'); s && s.blur(); });
  await p.mouse.move(1590,1050);
  await sleep(300);
  const m=await p.$('#modal'); const bb=await m.boundingBox(); console.log('modal', bb);
  await m.screenshot({path:'shots/gallery.png'});
  console.log(errs.join('\n')||'no errors'); await br.close();
})();
