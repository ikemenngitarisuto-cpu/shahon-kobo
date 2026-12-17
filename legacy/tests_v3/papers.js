// 紙の部品を並べて見る：node papers.js recipes.js out.png [scale]
const {launch,sleep}=require('/home/claude/test/h.js'); const fs=require('fs');
const recipes = eval(fs.readFileSync(process.argv[2],'utf8'));
const out = process.argv[3] || '/home/claude/t2/papers.png';
const disp = +(process.argv[4] || .4);
(async()=>{
  const br=await launch();
  const p=await br.newPage(); await p.setViewport({width:1600,height:1000,deviceScaleFactor:1});
  p.on('console', m => { if(m.type()==='error'||m.type()==='warn') console.log('[console]', m.text()); });
  p.on('pageerror', e => console.log('[pageerror]', e.message));
  await p.goto('file:///home/claude/work/grimoire_writer.html',{waitUntil:'load'}); await sleep(900);
  const html = await p.evaluate(async(recipes, disp)=>{
    const geo = { mt: 64, mb: 72, mx: 64, lineH: 34, fs: 17, cols: 1, colgap: 1.8 };
    let s = '';
    for(const [name, R, W, H, crop] of recipes){
      const t0 = performance.now();
      const k = crop ? 1.3 : .7;
      const c = Paper.render(R, W||620, H||877, k, 12345, 0, geo);
      const ms = Math.round(performance.now()-t0);
      let src;
      if(crop){ const [x,y,w,h]=crop; const d=document.createElement('canvas'); d.width=w; d.height=h; d.getContext('2d').drawImage(c, x*k, y*k, w*k, h*k, 0, 0, w, h); src=d.toDataURL(); }
      else src = c.toDataURL('image/jpeg',.88);
      s += `<div style="display:inline-block;margin:6px;vertical-align:top;font:12px sans-serif;color:#ddd"><img src="${src}" style="${crop?'':'width:'+Math.round((W||620)*disp)+'px;'}display:block"><div>${name} ${ms}ms</div></div>`;
    }
    return s;
  }, recipes, disp);
  await p.setContent('<body style="background:#333;margin:0">'+html+'</body>');
  await sleep(500);
  await p.screenshot({path: out, fullPage: true});
  await br.close();
})();
