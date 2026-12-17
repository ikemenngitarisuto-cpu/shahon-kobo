// 試験の共通部品（Chromium 148 を puppeteer-core で動かす）
const puppeteer=require('/home/claude/node_modules/puppeteer-core');
const fs=require('fs');
const EXE='/home/claude/chromium148';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function launch(){
  return puppeteer.launch({headless:'shell',executablePath:EXE,protocolTimeout:300000,
    args:['--no-sandbox','--disable-setuid-sandbox','--disable-dev-shm-usage','--allow-file-access-from-files','--no-zygote','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--font-render-hinting=none']});
}
async function open(opt={}){
  const br=await launch();
  const p=await br.newPage(); await p.setViewport({width:opt.w||1500,height:opt.h||950,deviceScaleFactor:opt.dpr||1});
  const errs=[]; p.on('pageerror',e=>errs.push('PAGEERR '+e.message+' @ '+(e.stack||'').split('\n').slice(1,3).join(' | ')));
  p.on('console',m=>{ if(m.type()==='error') errs.push('console.error: '+m.text()); if(m.type()==='warn' && /paper|装丁/.test(m.text())) errs.push('console.warn: '+m.text()); if(opt.log && m.type()==='log') console.log('  [page] '+m.text()); });
  await p.goto('file://'+(process.env.GW_HTML||'/home/claude/work/grimoire_writer.html')+(opt.q||''),{waitUntil:'load'});
  await sleep(opt.wait||900);
  await p.evaluate(()=>{ const b=document.getElementById('cfNo'); if(b) b.click(); });
  return {br,p,errs};
}
function dataURL(path){ const b=fs.readFileSync(path); const ext=path.endsWith('.png')?'png':'jpeg'; return 'data:image/'+ext+';base64,'+b.toString('base64'); }
module.exports={open,launch,sleep,dataURL,fs};
