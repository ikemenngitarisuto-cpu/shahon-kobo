// 保存と読み込み・取り消し・取り合わせ（新しい装丁で）
const {open,sleep}=require('/home/claude/test/h.js');
(async()=>{
  const {br,p,errs}=await open();
  const r=await p.evaluate(async()=>{
    const {Book,Edit,IO,Gallery,Hist,S}=Grimoire._;
    const R={};
    IO.newDoc(); Book.flow.innerHTML='<h1>報告</h1><h2>甲</h2><p>港への<span class="redact">立ち入り</span>を禁ずる。</p>'; Edit.normalizeFlow(); Book.layoutNow();
    Gallery.apply('privy',true,'',1); await new Promise(r=>setTimeout(r,300));
    const d=IO.serialize(); R.ser=typeof d==='string'?'str':'obj';
    const json=typeof d==='string'?d:JSON.stringify(d);
    R.hasRedact=/redact/.test(json); R.hasStamps=/confirmed/.test(json);
    IO.newDoc(); await new Promise(r=>setTimeout(r,200));
    await IO.load(JSON.parse(json)); await new Promise(r=>setTimeout(r,500));
    R.afterLoad={theme:Grimoire._.S.theme, stamps:(Grimoire._.S.paper||{}).stamps, h2s:Grimoire._.S.h2s, redact:Book.flow.querySelectorAll('.redact').length, frame:Grimoire._.S.frame};
    // 取り消し
    const before=Grimoire._.S.theme;
    Gallery.apply('rbond',true,'blue',1); await new Promise(r=>setTimeout(r,200));
    R.applied=Grimoire._.S.theme+'/'+Grimoire._.S.way;
    Hist.undo ? Hist.undo() : document.execCommand('undo'); await new Promise(r=>setTimeout(r,300));
    R.undone=Grimoire._.S.theme+' (before '+before+')';
    // 取り合わせ
    const m=mixTheme(mixId('rbond','intel','privy'));
    R.mix = m ? m.name : 'no mixTheme';
    if(m){ themeIntoS(m,true); Book.applyStyle(); await new Promise(r=>setTimeout(r,300)); const c=await Grimoire._.Export.renderPage(0,{scale:.3}); R.mixExport=c.width+'x'+c.height; }
    return R;
  });
  console.log(JSON.stringify(r,null,1));
  console.log(errs.join('\n')||'no errors'); await br.close();
})();
