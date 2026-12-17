const {open,sleep,fs}=require('/home/claude/test/h.js');
const DOC=`<h1>灰の霧に関する報告</h1>
<p>第七の月、塩の港に霧が降りた。港の者はそれを息と呼び、内陸から来た者はそれを<span class="bouten">前触れ</span>と呼んだ。</p>
<h2>霧の始まり</h2>
<p>灯台守の娘が最初に気づいた。海鳥が一羽も鳴かない朝だった。彼女は父の記録簿の余白に、震える字で<span class="redact">水平線が手前にある</span>と書き残している。</p>
<ul><li>港への立ち入りを当分のあいだ禁ずる</li><li>井戸の水は必ず煮立ててから飲むこと</li></ul>
<h2>港の封鎖</h2>
<p>私が船を降りたのはその三日後で、桟橋にはもう誰もいなかった。石畳には白い粉が薄く積もり、踏むたびに乾いた音を立てた。<span class="redact">塩ではなかった</span>。舐めると、遠い火の味がした。</p>
<h2>王都への報告</h2>
<p>以上を宰相府に報告し、諸卿の判断を仰ぐ。霧の正体が知れるまで、港の封鎖を解かぬよう願い上げる。</p>`;
(async()=>{
  const {br,p,errs}=await open();
  const u=await p.evaluate(async(DOC)=>{
    const {Book,Edit,IO,Gallery}=Grimoire._;
    IO.newDoc(); Book.flow.innerHTML=DOC; Edit.normalizeFlow(); Book.layoutNow();
    Gallery.apply('intel',true,'',1); await new Promise(r=>setTimeout(r,300)); Book.layoutNow(); await new Promise(r=>setTimeout(r,300));
    const c=await Grimoire._.Export.renderPage(0,{scale:1});
    return c.toDataURL('image/jpeg',.9);
  },DOC);
  fs.writeFileSync('m32/ex_intel.jpg',Buffer.from(u.split(',')[1],'base64'));
  console.log(errs.join('\n')||'no errors'); await br.close();
})();
