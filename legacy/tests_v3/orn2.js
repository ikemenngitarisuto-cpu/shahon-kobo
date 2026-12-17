const {launch,sleep}=require('/home/claude/test/h.js');
// node orn2.js out.png kind:x:y:w:h,...   (枠を 2 倍で描いて一部を切り出す)
const items=(process.argv[3]||'').split(',').filter(Boolean).map(s=>{const [k,x,y,w,h]=s.split(':'); return {k,x:+x,y:+y,w:+w,h:+h};});
(async()=>{
  const br=await launch(); const p=await br.newPage(); await p.setViewport({width:1600,height:1000});
  p.on('pageerror', e => console.log('[pageerror]', e.message));
  await p.goto('file:///home/claude/work/grimoire_writer.html',{waitUntil:'load'}); await sleep(800);
  const html = await p.evaluate((items)=>{
    let s='';
    for(const it of items){
      const svg = Orn.frame(it.k, 620, 877, '#5a3a1a', {mx:66, mt:130, mb:90}, {paper:'#efe4c8', accent:'#b08a35', rubric:'#9c2b1f', seed: 31337});
      s += `<div style="display:inline-block;margin:5px;font:12px sans-serif;color:#ddd;vertical-align:top"><div style="width:${it.w*2}px;height:${it.h*2}px;overflow:hidden;position:relative;background:#efe4c8"><img src="${svgURL(svg)}" style="position:absolute;width:1240px;left:${-it.x*2}px;top:${-it.y*2}px"></div>${it.k}</div>`;
    }
    return s;
  }, items);
  await p.setContent('<body style="background:#333;margin:0">'+html+'</body>'); await sleep(600);
  await p.screenshot({path: process.argv[2], fullPage:true}); await br.close();
})();
