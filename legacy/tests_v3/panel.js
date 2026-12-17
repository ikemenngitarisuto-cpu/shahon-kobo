// 右の設定欄：公文書の添え物・判・見出しの番号、と黒塗りのボタン
const {open,sleep}=require('/home/claude/test/h.js');
(async()=>{
  const {br,p,errs}=await open({w:1500,h:950});
  const out=await p.evaluate(async()=>{
    const {Book,Edit,IO,S}=Grimoire._;
    const R={};
    IO.newDoc(); Book.flow.innerHTML='<h1>報告</h1><h2>甲</h2><p>港への立ち入りを禁ずる。</p>'; Edit.normalizeFlow(); Book.layoutNow();
    // 黒塗り：「立ち入り」を選んでボタン
    const p=Book.flow.querySelector('p'), t=p.firstChild, i=t.data.indexOf('立ち入り');
    const sel=getSelection(), rg=document.createRange(); rg.setStart(t,i); rg.setEnd(t,i+4); sel.removeAllRanges(); sel.addRange(rg);
    const btn=document.querySelector('[data-cmd="span"][data-v="redact"]'); R.btn=!!btn;
    btn.dispatchEvent(new MouseEvent('mousedown',{bubbles:true})); btn.click();
    await new Promise(r=>setTimeout(r,100));
    R.redact1=Book.flow.querySelectorAll('.redact').length+':'+(Book.flow.querySelector('.redact')||{}).textContent;
    R.btnOn=btn.classList.contains('on')||btn.getAttribute('aria-pressed');
    // もう一度で外れる
    const r2=document.createRange(); const sp=Book.flow.querySelector('.redact'); r2.selectNodeContents(sp); sel.removeAllRanges(); sel.addRange(r2);
    btn.click(); await new Promise(r=>setTimeout(r,100));
    R.redact2=Book.flow.querySelectorAll('.redact').length;
    // 設定欄の select を探して変える
    const rows=[...document.querySelectorAll('.prow')];
    const findSel=lab=>{ const r=rows.find(r=>(r.querySelector('label')||{}).textContent===lab); return r&&r.querySelector('select'); };
    const pick=(lab,v)=>{ const s=findSel(lab); if(!s) return 'NOSEL:'+lab; if(![...s.options].some(o=>o.value===v)) return 'NOOPT:'+lab+'='+v; s.value=v; s.dispatchEvent(new Event('change')); return 'ok'; };
    R.stamps=pick('押された判','confirmed'); R.stampsS=S.paper.stamps;
    R.clip=pick('ゼムクリップ','tc'); R.clipS=S.paper.clip;
    R.wax=pick('封蝋','purple'); R.waxS=S.paper.waxseal;
    R.h2=[...(document.querySelectorAll('.segs, select'))].length;
    await new Promise(r=>setTimeout(r,600));
    return R;
  });
  console.log(JSON.stringify(out));
  await p.screenshot({path:'panel.png'});
  console.log(errs.join('\n')||'no errors'); await br.close();
})();
