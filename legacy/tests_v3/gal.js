const {open,sleep}=require('/home/claude/test/h.js');
(async()=>{
  const {br,p,errs}=await open({w:1500,h:950});
  await p.evaluate(()=>Grimoire._.Gallery.open());
  await sleep(1500);
  await p.screenshot({path:'gal1.png'});
  // 新しい棚のタブを押す
  const tabs=await p.evaluate(()=>[...document.querySelectorAll('.gl-tabs button, .gl-tab, [data-group]')].map(b=>(b.dataset.group||'')+':'+b.textContent.trim()).slice(0,20));
  console.log(tabs.join(' / '));
  for(const g of ['王国の布告','宮廷と貴族','官庁の内部文書']){
    const ok=await p.evaluate(g=>{ const b=[...document.querySelectorAll('.gl-tabs button, .gl-tab')].find(b=>b.textContent.trim()===g); if(b){ b.click(); return true; } return false; }, g);
    await sleep(2500);
    await p.screenshot({path:'gal_'+['王国の布告','宮廷と貴族','官庁の内部文書'].indexOf(g)+'.png'});
    console.log(g, ok);
  }
  console.log(errs.join('\n')||'no errors'); await br.close();
})();
