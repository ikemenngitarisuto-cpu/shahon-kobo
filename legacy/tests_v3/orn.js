const {launch,sleep}=require('/home/claude/test/h.js');
const kinds=(process.argv[3]||'').split(',').filter(Boolean);
(async()=>{
  const br=await launch(); const p=await br.newPage(); await p.setViewport({width:1600,height:1000});
  p.on('pageerror', e => console.log('[pageerror]', e.message));
  p.on('console', m => { if(m.type()==='error'||m.type()==='warn') console.log('[console]', m.text()); });
  await p.goto('file:///home/claude/work/grimoire_writer.html',{waitUntil:'load'}); await sleep(800);
  const html = await p.evaluate((kinds)=>{
    let s='';
    for(const k of kinds){
      const svg = Orn.frame(k, 620, 877, k==='telegram'?'#2a3a5a':'#5a3a1a', {mx:66, mt:130, mb:90}, {paper:'#efe4c8', accent:'#b08a35', rubric:'#9c2b1f', seed: 31337});
      if(!svg){ s+=`<div style="color:#f88">${k}: empty</div>`; continue; }
      s += `<div style="display:inline-block;margin:5px;font:12px sans-serif;color:#ddd;vertical-align:top"><div style="width:310px;height:438px;background:#efe4c8"><img src="${svgURL(svg)}" style="width:310px"></div>${k}</div>`;
    }
    s += '<div style="background:#efe4c8;padding:8px">';
    for(const k of ['crown','laurel','rule3','cut','scales']) s += `<div style="display:inline-block;margin:4px;font:12px sans-serif"><img src="${svgURL(Orn.divider(k,'#7a5a2a'))}" style="width:240px;height:24px;display:block">${k}</div>`;
    s += '</div>';
    return s;
  }, kinds);
  await p.setContent('<body style="background:#333;margin:0">'+html+'</body>'); await sleep(600);
  await p.screenshot({path: process.argv[2], fullPage:true}); await br.close();
})();
