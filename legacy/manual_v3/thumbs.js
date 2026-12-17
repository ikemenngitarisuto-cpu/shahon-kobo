// 説明書の見本：新しい 36 種を SEED_TEXT の 1 丁目で書き出す（360 px 幅）
const {open,sleep,fs}=require('/home/claude/test/h.js');
(async()=>{
  const {br,p,errs}=await open({w:1500,h:950});
  await p.evaluate(()=>{ const {Book,Edit,IO}=Grimoire._; IO.newDoc(); Book.flow.innerHTML=SEED_TEXT; Edit.normalizeFlow(); Book.layoutNow(); });
  const list=await p.evaluate(()=>Grimoire._.THEMES.filter(t=>['edict','nobles','bureau'].includes(t.group)).map(t=>({id:t.id,group:t.group,name:t.name,note:t.note,ways:(t.ways||[]).map(w=>w.name)})));
  for(const t of list){
    const u=await p.evaluate(async(id)=>{
      const {Gallery,Book,S}=Grimoire._;
      Gallery.apply(id,true,'',1); await new Promise(r=>setTimeout(r,250)); Book.layoutNow(); await new Promise(r=>setTimeout(r,250));
      const c=await Grimoire._.Export.renderPage(0,{scale:360/S.w});
      return c.toDataURL('image/jpeg',.9);
    }, t.id);
    fs.writeFileSync('m32/thumbs/'+t.id+'.jpg', Buffer.from(u.split(',')[1],'base64'));
    process.stdout.write(t.id+' ');
  }
  fs.writeFileSync('m32/themes.json', JSON.stringify(list,null,1));
  const groups=await p.evaluate(()=>GROUPS.filter(g=>['edict','nobles','bureau'].includes(g[0])));
  fs.writeFileSync('m32/groups.json', JSON.stringify(groups));
  console.log('\n'+(errs.join('\n')||'no errors')); await br.close();
})();
