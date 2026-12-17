// 説明書 19 章の部品の画像：公文書の添え物・押された判・枠
const {launch,sleep}=require('/home/claude/test/h.js'); const fs=require('fs');
const OUT='/home/claude/man/m32/parts/';
fs.mkdirSync(OUT,{recursive:true});
const BASE={base:"#efe7d2",tint:"#d2c4a0",mottle:.22,grain:.22,fibers:.08,burn:.12,burnC:"#9a8058",edge:"clean"};
// [ファイル名, 見出し, 紙の追加, 切り抜き [x,y,w,h], 紙の大きさ]
const ADDONS=[
  ['a_guilloche','地紋',{guilloche:1,guiC:"#3e6a4a"},[200,318,220,160]],
  ['a_trifold','三つ折りの跡',{trifold:1},[60,222,220,160]],
  ['a_emboss','浮き出し印',{emboss:1},[430,710,190,160]],
  ['a_wax','封蝋とリボン',{waxseal:"red",ribbon:"#2a4a8a"},[200,717,220,160]],
  ['a_revenue','収入印紙と消印',{revenue:"tr"},[420,0,200,146]],
  ['a_clip','ゼムクリップ',{clip:"tl"},[0,0,200,146]],
  ['a_staple','ホチキス',{staple:"corner"},[0,0,104,76]],
  ['a_binder','綴じ穴と綴じ紐',{binder:"holes",binderCord:"#7a5a3a"},[0,118,200,146],[620,420]],
];
const STAMPS=[
  ['decree','王令・公布',[380,692,196,146]],['royal','国王之璽',[456,713,120,120]],['minister','宰相之印',[464,721,112,112]],
  ['taxpaid','納付済',[462,711,124,124]],['urgent','至急',[436,24,148,76]],['copy','証明',[476,729,106,106]],
  ['court','召喚',[466,719,110,110]],['land','登記',[468,723,108,108]],['censor','検閲済',[410,716,172,118]],
  ['internal','部外秘',[256,20,134,66]],['archive','永年保存',[38,20,166,90]],['audit','監査済',[470,723,108,108]],
  ['lab','魔導院の受理',[468,723,108,108]],['inspected','査察済',[464,719,120,120]],['draft','草案・取扱注意',[190,32,270,70]],
  ['received2','受信の日付印',[418,742,164,80]],['royalpass','参内許可',[472,709,114,130]],['lords','議事記録',[458,34,132,58]],
  ['confirmed','確定',[418,732,160,76]],['circulate','回覧の升目',[350,774,240,76]],
];
const FRAMES=[['decree','布告'],['charter','勅許状'],['certificate','証書'],['bond','証券'],['notice','告示'],['court','法廷'],['heraldic','紋章色の縁'],
  ['medal','勲章'],['treaty','条約'],['ringi','稟議書'],['binder','綴り'],['telegram','魔導電信'],['memo','用箋：宰相府'],['minutes','用箋：枢密院'],
  ['lords','用箋：貴族院'],['intel','用箋：諜報部'],['mage','用箋：魔導院'],['military','用箋：騎士団'],['treasury','用箋：財務府']];
(async()=>{
  const br=await launch(); const p=await br.newPage(); await p.setViewport({width:1200,height:900});
  p.on('pageerror',e=>console.log('[pageerror]',e.message));
  await p.goto('file:///home/claude/work/grimoire_writer.html',{waitUntil:'load'}); await sleep(900);
  const res=await p.evaluate(async(BASE,ADDONS,STAMPS,FRAMES)=>{
    const K=2, geo={mt:64,mb:72,mx:64,lineH:34,fs:17,cols:1,colgap:1.8};
    const crop=(c,[x,y,w,h])=>{ const d=document.createElement('canvas'); d.width=w*K; d.height=h*K; d.getContext('2d').drawImage(c,x*K,y*K,w*K,h*K,0,0,w*K,h*K); return d.toDataURL('image/png'); };
    const out={};
    for(const [fn,label,add,box,size] of ADDONS){
      const [W,H]=size||[620,877];
      const c=Paper.render(Object.assign({},BASE,add),W,H,K,24680,0,geo);
      out[fn]=crop(c,box);
    }
    for(const [kind,label,box] of STAMPS){
      const c=Paper.render(Object.assign({},BASE,{stamps:kind}),620,877,K,13579,0,geo);
      out['s_'+kind]=crop(c,box);
    }
    const paper='#efe4c8';
    for(const [kind,label] of FRAMES){
      const svg=Orn.frame(kind,620,877,kind==='telegram'?'#2a3a5a':'#5a3a1a',{mx:66,mt:130,mb:90},{paper,accent:'#b08a35',rubric:'#9c2b1f',seed:31337});
      const img=new Image(); img.src=svgURL(svg); await img.decode();
      const c=document.createElement('canvas'); c.width=310; c.height=438; const g=c.getContext('2d');
      g.fillStyle=paper; g.fillRect(0,0,310,438); g.drawImage(img,0,0,310,438);
      out['f_'+kind]=c.toDataURL('image/png');
    }
    return out;
  },BASE,ADDONS,STAMPS,FRAMES);
  for(const [k,u] of Object.entries(res)) fs.writeFileSync(OUT+k+'.png',Buffer.from(u.split(',')[1],'base64'));
  fs.writeFileSync(OUT+'labels.json',JSON.stringify({addons:ADDONS.map(a=>[a[0],a[1]]),stamps:STAMPS.map(s=>['s_'+s[0],s[1]]),frames:FRAMES.map(f=>['f_'+f[0],f[1]])}));
  // 確かめ用の一覧
  const html='<body style="background:#444;margin:0;padding:6px;font:12px sans-serif;color:#eee">'+Object.keys(res).map(k=>`<div style="display:inline-block;margin:4px;vertical-align:top;text-align:center"><img src="file://${OUT+k}.png" style="max-width:220px;max-height:180px;display:block;background:#fff">${k}</div>`).join('')+'</body>';
  fs.writeFileSync(OUT+'_index.html',html);
  const q=await br.newPage(); await q.setViewport({width:1500,height:900}); await q.goto('file://'+OUT+'_index.html'); await sleep(600);
  await q.screenshot({path:'/home/claude/man/parts_check.png',fullPage:true});
  await br.close(); console.log(Object.keys(res).length,'images');
})();
