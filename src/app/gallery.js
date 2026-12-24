/* =========================================================
   見本棚（装丁を見比べて選ぶ）
========================================================= */
import { Mihon } from "./mihon.ts";
import { UI } from "./ui.ts";
import { Bus, Prefs, firstFont, fontAvail, h } from "../base/dom.js";
import { late } from "../base/late.js";
import { clamp, debounce, esc, isDark } from "../base/util.js";
import { Hist } from "../doc/history.js";
import { Figures } from "../edit/figures.js";
import { Objs } from "../edit/objects.js";
import { Book } from "../layout/book.js";
import { Heads } from "../parts/heads.js";
import { folioText } from "../parts/ornaments.js";
import { Paper } from "../parts/paper.js";
import { DEF, FONT_INFO, GROUPS, LOOK_KEYS, MY_THEMES, S, SAMPLE_HTML, THEMES, TYPE_KEYS, mixId, mixTheme, setMyThemes, themeById, themeIntoS, waysOf } from "../parts/themes.js";
import { Export } from "../render/export.js";

const Gallery = (() => {
  const Gy = {};
  let pick = null, groupSel = "all";

  /* 一丁ぶんの見本を、本物と同じ CSS で小さく組む（way：色違い、age：経年） */
  /* 見本の文章：いま開いている原稿の 1 丁目あたり（空の原稿のときだけ見本の文章） */
  function docSample(){
    const f = Book.flow;
    if(!f || f.textContent.replace(/\s+/g, "").length < 40) return SAMPLE_HTML;
    let html = "", chars = 0;
    for(const el of f.children){
      if(el.tagName === "HR" && el.classList.contains("brk")) break;
      const c = el.cloneNode(true);
      c.querySelectorAll("img").forEach(im => { if((im.getAttribute("src") || "").length > 300000) im.removeAttribute("src"); });
      html += c.outerHTML; chars += el.textContent.length;
      if(chars > 900 || html.length > 400000) break;
    }
    return html || SAMPLE_HTML;
  }
  Gy.docSample = docSample;
  function mini(theme, width, withType, way, age, sample){
    const X = JSON.parse(JSON.stringify(S));
    themeIntoS(theme, withType, X, way);
    if(age != null) X.age = age;
    X.cols = X.dir === "v" ? 1 : X.cols;
    const sc = width / X.w;
    const wrap = h("div", { class: "mini", style: { width: Math.round(X.w * sc) + "px", height: Math.round(X.h * sc) + "px" } });
    const book = h("div", { class: Book.classesFor(X, "printing") });
    Book.applyVars(book, X);
    const ov = Book.ornamentVars(X);
    for(const k in ov) book.style.setProperty(k, ov[k]);
    book.style.transform = "scale(" + sc + ")";
    book.style.height = X.h + "px";
    const sheet = h("div", { class: "sheet v0 side-r pg-first pg-last", style: { top: "0px" } },
      h("div", { class: "pg-paper" }), h("div", { class: "pg-frame" }), h("div", { class: "pg-head", text: X.runhead === "title" ? "灰の書" : X.runhead === "chapter" ? "灰の書" : "" }),
      h("div", { class: "pg-hd" }), h("div", { class: "pg-ft" }),
      h("div", { class: "pg-folio", text: (() => { const s0 = S.folio, d0 = S.folioDeco; S.folio = X.folio; S.folioDeco = X.folioDeco; const t = folioText(2); S.folio = s0; S.folioDeco = d0; return t; })() }));
    const flow = h("div", { class: "flow", html: sample || SAMPLE_HTML });
    const prog = X.prog && X.prog.kind;
    const ovEl = h("div", { class: "ov side-r pv0", style: { top: "0px" } }, h("div", { class: "gut" }), h("div", { class: "wear" }), h("div", { class: "prog" }));
    if(prog) ovEl.style.setProperty("--pgv", String(Math.min(.6, X.prog.max || .85)));
    const over = h("div", { class: "pg-over" }, ovEl);
    const k = clamp(width / X.w * 1.4, .25, 1);
    // 装丁が置く判・封蝋・添え物
    const ok2 = Math.max(.5, Math.min(2, k * 1.5));
    book.append(h("div", {}, sheet), Objs.miniLayer(X, true, ok2), h("div", { class: "pg-free" }), flow, h("div", { class: "pg-free" }), Objs.miniLayer(X, false, ok2), over);
    wrap.appendChild(book);
    // 紙は小さく漉いて貼る
    const R = Book.paperFor(X);
    const geo = Book.recipeNeedsGeo(R) ? Book.geoFor(X) : null;
    // 見本は急がない仕事として頼む（紙面や書き出しを待たせない）。見本棚を閉じたら描かない
    const t0 = Date.now(), alive = () => wrap.isConnected || Date.now() - t0 < 1500;
    Paper.url(R, X.w, X.h, k, X.seed, 0, geo, { low: true, alive }).then(u => book.style.setProperty("--paper-0", 'url("' + u + '")')).catch(() => {});
    Paper.wearURL(X.w, X.h, X.seed).then(u => book.style.setProperty("--wear-url", 'url("' + u + '")'));
    if(prog) Paper.progURL(X.prog.kind, X.w, X.h, X.seed, 0).then(u => book.style.setProperty("--prog-0", 'url("' + u + '")'));
    return wrap;
  }
  Gy.mini = mini;
  /* その装丁を当てた設定（見本を描くため。いまの原稿は変えない） */
  function dressed(t, withType, way, age){ const X = JSON.parse(JSON.stringify(S)); themeIntoS(t, withType, X, way || ""); X.age = age == null ? 1 : age; X.objs = []; X.k5 = true; return X; }
  /* 見本の絵。前もって描いてあればそれを、無ければ本物の描き方で、それも無理なら 4.2 の描き方で */
  Gy.picture = async (t, w, opt) => {
    opt = opt || {};
    if(!opt.live){ const im = Mihon.still(t.id, w); if(im){ const ok = await new Promise(r => { im.onload = () => r(true); im.onerror = () => r(false); im.loading = "eager"; }); if(ok) return im; } }
    if(Mihon.can) try{ return await Mihon.draw(dressed(t, opt.withType !== false, opt.way, opt.age), opt.sample || SAMPLE_HTML, w, opt.alive); }catch(e){ if(/やめた/.test(String(e))) throw e; }
    return mini(t, w, opt.withType !== false, opt.way, opt.age, opt.sample);
  };

  function fontsLine(t){
    const X = themeIntoS(t, true, JSON.parse(JSON.stringify(S)));
    const out = [];
    for(const [lab, stack] of [["和文", X.jp], ["欧文", X.lt], ["見出し", X.fh]]){
      if(!stack) continue;
      const want = stack.split(",")[0].replace(/"/g, "").trim();
      const info = FONT_INFO[want];
      const ok = fontAvail(want) || /Yu Mincho|Palatino/.test(want);
      const used = firstFont(stack);
      out.push("<div><b>" + lab + "</b>　" + esc(info ? info[0] : want) + (info ? '<span class="fontok">（' + esc(info[1]) + "）</span>" : "")
        + (ok ? ' <span class="fontok">✓ 入っています</span>' : ' <span class="fontno">未導入 → いまは「' + esc(used) + "」で表示</span>") + "</div>");
    }
    return out.join("");
  }
  function allThemes(){ return THEMES.concat(MY_THEMES); }
  const favs = () => Prefs.get("favThemes", []);
  function toggleFav(id){
    const f = favs(), i = f.indexOf(id);
    if(i >= 0) f.splice(i, 1); else f.push(id);
    Prefs.set("favThemes", f);
    return i < 0;
  }
  const pickRand = arr => arr[Math.floor(Math.random() * arr.length)];
  const AGE_LABEL = v => v < .25 ? "新品" : v < .75 ? "新しめ" : v < 1.25 ? "そのまま" : v < 1.75 ? "古びた" : "朽ちかけ";

  function open(){
    const cur = S.theme;
    pick = themeById(cur) || THEMES[0];
    let way = S.way || "", age = S.age == null ? 1 : S.age, query = "";
    const withType = h("input", { type: "checkbox", id: "glWithType" });
    withType.checked = Prefs.get("withType", false);
    const tabs = h("div", { class: "gl-tabs" });
    const scroll = h("div", { class: "gl-scroll" });
    const prev = h("div", { class: "gl-prev" });
    const info = h("div", { class: "gl-info" });
    const wayBox = h("div", { class: "gl-ways" });
    const ageIn = h("input", { type: "range", min: 0, max: 2, step: .05, value: age });
    const ageOut = h("span", { class: "pval", text: AGE_LABEL(age) });
    const applyBtn = h("button", { class: "mbtn primary", text: "この装丁にする" });
    const closeBtn = h("button", { class: "mbtn", text: "閉じる" });
    const search = h("input", { type: "search", class: "gl-search", placeholder: "名前やことばで探す（例：手紙、金、石）" });
    const luckyBtn = h("button", { class: "mbtn gl-lucky", text: "おまかせ", title: "装丁をひとつ選んで見せます" });
    const box = h("div", { class: "gallery" },
      h("div", { class: "gl-left" },
        h("div", { class: "gl-head" }, h("h4", { text: "見本棚　" + THEMES.length + " の装丁から選ぶ" }), search, luckyBtn),
        tabs, scroll),
      h("div", { class: "gl-right" }, prev, info,
        h("div", { class: "gl-opt" },
          h("div", { class: "gl-optlab", text: "色違い" }), wayBox,
          h("div", { class: "gl-optlab", text: "経年" }), h("div", { class: "gl-age" }, ageIn, ageOut),
          h("div", { class: "gl-optlab", text: "一部だけ借りる" }), h("div", { class: "gl-parts" }, ...[["紙だけ", "paper", "この装丁の紙と色だけを借りる"], ["枠だけ", "frame", "この装丁の枠・頭書き・脚だけを借りる"], ["字だけ", "type", "この装丁の字体と文字組みだけを借りる"]].map(([l, k, d]) => h("button", { class: "b", text: l, title: d, onclick: () => { UI.closeSheet(); borrow(pick, k, way); } })))),
        h("div", { class: "gl-actions" },
          h("label", { class: "rchk" }, withType, "文字組みも着せ替える（字体・大きさ・余白・段組）"),
          applyBtn, closeBtn)));
    const sample = docSample();
    // 絞り込みの札：明るい紙／暗い紙、1 段／2 段、頭書きあり、色違いあり
    const filt = new Set();
    const FILTERS = [["light", "明るい紙", t => !isDark(((t.look || {}).paper || {}).base || "#ddd")], ["dark", "暗い紙", t => isDark(((t.look || {}).paper || {}).base || "#ddd")],
      ["c1", "1 段", t => !t.type || (t.type.cols || 1) === 1], ["c2", "2 段", t => t.type && t.type.cols === 2],
      ["head", "頭書きあり", t => !!Heads.split((t.look || {}).frame).head], ["ways", "色違いあり", t => (t.ways || []).length > 0]];
    const chips = h("div", { class: "gl-filters" });
    FILTERS.forEach(([id, l]) => { const b = h("button", { class: "gl-chip", text: l }); b.onclick = () => { if(filt.has(id)) filt.delete(id); else filt.add(id); b.classList.toggle("on", filt.has(id)); fill(); }; chips.appendChild(b); });
    const passes = t => [...filt].every(id => { const f = FILTERS.find(x => x[0] === id); return !f || f[2](t); });
    // 並べて比べる：4 種までピン留め
    const pins = [];
    const cmpBtn = h("button", { class: "mbtn", text: "並べて比べる（0）", title: "見本の右上の 📌 で 4 種まで選んで、同じ原稿で横に並べます" });
    let comparing = false;
    const paintCmp = () => { cmpBtn.textContent = (comparing ? "並べるのをやめる" : "並べて比べる") + "（" + pins.length + "）"; };
    cmpBtn.onclick = () => { comparing = !comparing && pins.length > 0; paintCmp(); fill(); };
    box.querySelector(".gl-head").after(chips);
    chips.appendChild(cmpBtn);
    const groups = [["all", "すべて"], ["fav", "★ お気に入り"]].concat(GROUPS.map(g => [g[0], g[1]])).concat([["mix", "取り合わせ"]]);
    groups.forEach(([id, name]) => {
      const b = h("button", { text: name, class: id === groupSel ? "on" : "", "data-g": id });
      b.onclick = () => { groupSel = id; query = ""; search.value = ""; paintTabs(); fill(); };
      tabs.appendChild(b);
    });
    const paintTabs = () => tabs.querySelectorAll("button").forEach(x => x.classList.toggle("on", !query && x.dataset.g === groupSel));
    const cards = new Map();
    let prevT = 0, turn = 0;
    function showPreview(){
      clearTimeout(prevT);
      prevT = setTimeout(() => {
        const me = ++turn, wait = h("span", { class: "gl-wait", text: "描いています…" }), still = Mihon.still(pick.id, 250);
        // 本物が描けるまで、前もって描いた絵を見せておく（いまの原稿・色違い・経年は、描けてから出る）
        prev.replaceChildren(...[still, wait].filter(Boolean)); if(still) still.onerror = () => still.remove();
        Gy.picture(pick, 250, { live: true, withType: withType.checked, way, age, sample, alive: () => me === turn && box.isConnected }).then(n => { if(me === turn) prev.replaceChildren(n); }, () => { if(me === turn) wait.remove(); });
      }, 90);
      info.innerHTML = "<h6>" + esc(pick.name) + "</h6><p>" + esc(pick.note || "") + '</p><div class="gl-fonts">' + fontsLine(pick) + "</div>";
      if(info.querySelector(".fontno")) info.appendChild(h("button", { class: "mbtn gl-fontbtn", text: "足りない字体と入手先", onclick: () => late.Fonts.open() }));
      cards.forEach((c, id) => c.classList.toggle("sel", id === pick.id));
      // 色違いの札
      wayBox.innerHTML = "";
      const ws = waysOf(pick);
      if(!ws.some(w => w[0] === way)) way = "";
      for(const [id, name] of ws){
        const b = h("button", { class: "gl-chip" + (id === way ? " on" : ""), text: name });
        b.onclick = () => { way = id; showPreview(); };
        wayBox.appendChild(b);
      }
    }
    function card(t){
      const c = h("div", { class: "gcard" + (t.id === cur ? " cur" : ""), title: t.note || "" });
      c.appendChild(h("div", { class: "mslot", style: { minHeight: "188px" } }));
      c.appendChild(h("div", { class: "gname", text: t.name }));
      const on = favs().includes(t.id);
      const star = h("button", { class: "gfav" + (on ? " on" : ""), text: on ? "★" : "☆", title: on ? "お気に入りから外す" : "お気に入りに入れる" });
      star.onclick = e => {
        e.stopPropagation();
        const now = toggleFav(t.id);
        star.classList.toggle("on", now); star.textContent = now ? "★" : "☆"; star.title = now ? "お気に入りから外す" : "お気に入りに入れる";
        if(groupSel === "fav" && !query) fill();
      };
      c.appendChild(star);
      // 📌 並べて比べる
      const pin = h("button", { class: "gpin" + (pins.includes(t.id) ? " on" : ""), text: "📌", title: "並べて比べる（4 種まで）" });
      pin.onclick = e => {
        e.stopPropagation();
        const i = pins.indexOf(t.id);
        if(i >= 0) pins.splice(i, 1); else { if(pins.length >= 4){ UI.toast("並べて比べられるのは 4 種までです"); return; } pins.push(t.id); }
        pin.classList.toggle("on", pins.includes(t.id)); paintCmp();
        if(comparing) fill();
      };
      c.appendChild(pin);
      if(t.group === "mine"){
        const del = h("button", { class: "gdel", text: "×", title: "この装いを消す" });
        // 押し間違いで消えないよう、二度押しで消す
        del.onclick = e => {
          e.stopPropagation();
          if(!del.classList.contains("arm")){
            del.classList.add("arm"); del.textContent = "消す"; del.title = "もう一度押すと消します";
            setTimeout(() => { if(del.isConnected){ del.classList.remove("arm"); del.textContent = "×"; del.title = "この装いを消す"; } }, 2800);
            return;
          }
          removeMine(t.id); fill();
          UI.toast("「" + t.name + "」を見本棚から消しました" + (S.theme === t.id ? "（いまの原稿の装いはそのままです）" : ""));
        };
        c.appendChild(del);
      }
      c.onclick = () => { pick = t; way = ""; showPreview(); };
      c.ondblclick = () => { pick = t; applyPick(); };
      cards.set(t.id, c);
      return c;
    }
    // 見えた札から順に、見本の絵を入れる
    const io = new IntersectionObserver(l => { for(const e of l) if(e.isIntersecting){ io.unobserve(e.target); const slot = e.target; Gy.picture(slot._t, 132, { alive: () => slot.isConnected }).then(x => slot.replaceChildren(x), () => {}); } }, { root: scroll, rootMargin: "300px" });
    function stage(c, t){ const slot = c.firstChild; slot._t = t; io.observe(slot); }
    function section(title, note, list, empty){
      const grid = h("div", { class: "gl-cards" });
      for(const t of list){ const c = card(t); grid.appendChild(c); stage(c, t); }
      scroll.appendChild(h("div", { class: "gl-group" }, h("h5", { html: esc(title) + (note ? "<small>" + esc(note) + "</small>" : "") }),
        list.length ? grid : h("div", { class: "gl-empty", text: empty || "ありません。" })));
    }
    function fill(){
      scroll.innerHTML = ""; cards.clear();
      const q = query.trim();
      if(comparing){
        const row = h("div", { class: "gl-compare" });
        for(const id of pins){
          const t = themeById(id); if(!t) continue;
          const slot = h("div", { style: { width: "230px", minHeight: "325px" } }); Gy.picture(t, 230, { live: true, withType: withType.checked, age, sample, alive: () => slot.isConnected }).then(x => slot.replaceChildren(x), () => {});
          const col = h("div", { class: "gl-cmpcol" }, slot, h("div", { class: "gname", text: t.name }),
            h("div", { class: "pbtns" }, h("button", { class: "mbtn", text: "これにする", onclick: () => { pick = t; way = ""; applyPick(); } }),
              h("button", { class: "mbtn", text: "外す", onclick: () => { pins.splice(pins.indexOf(id), 1); paintCmp(); if(!pins.length){ comparing = false; paintCmp(); } fill(); } })));
          row.appendChild(col);
        }
        scroll.appendChild(h("div", { class: "gl-group" }, h("h5", { html: "並べて比べる<small>同じ原稿で、ピン留めした装丁を並べています</small>" }), row));
        showPreview();
        return;
      }
      if(q){
        const words = q.split(/\s+/);
        const gname = id => (GROUPS.find(g => g[0] === id) || [])[1] || "";
        const hit = allThemes().filter(passes).filter(t => words.every(w => (t.name + " " + (t.note || "") + " " + gname(t.group)).includes(w)));
        section("「" + q + "」で探した書物", hit.length + " 件", hit, "見つかりませんでした。ほかのことばで探してみてください。");
      } else if(groupSel === "fav"){
        const f = favs();
        section("お気に入り", "見本の左上の ☆ で入れたり外したりできます。", allThemes().filter(passes).filter(t => f.includes(t.id)), "まだありません。見本の左上の ☆ を押すと、ここに集まります。");
      } else if(groupSel === "mix"){
        mixPanel();
      } else {
        const list = groupSel === "all" ? GROUPS : GROUPS.filter(g => g[0] === groupSel);
        for(const [gid, gname, gnote] of list){
          const ts = allThemes().filter(t => t.group === gid).filter(passes);
          if(filt.size && !ts.length) continue;
          if(gid === "mine" && !ts.length){
            section(gname, gnote, [], "まだありません。メニューの「装丁…」→「いまの装いを見本棚に登録」で残せます。");
            continue;
          }
          section(gname, gnote, ts);
        }
      }
      showPreview();
    }
    /* 取り合わせ：紙・飾り・字を別々の装丁から */
    function mixPanel(){
      const base = pick && pick.parts ? pick.parts : [pick.id, pick.id, pick.id];
      const sels = ["紙と墨", "枠と飾り", "字体"].map((lab, i) => {
        const s = h("select", {});
        for(const [gid, gname] of GROUPS){
          const ts = allThemes().filter(t => t.group === gid).filter(passes);
          if(filt.size && !ts.length) continue;
          if(!ts.length) continue;
          const og = h("optgroup", { label: gname });
          ts.forEach(t => og.appendChild(h("option", { value: t.id, text: t.name })));
          s.appendChild(og);
        }
        s.value = themeById(base[i]) ? base[i] : THEMES[0].id;
        s.onchange = update;
        return [lab, s];
      });
      const srcRow = h("div", { class: "gl-cards gl-mixsrc" });
      function update(){
        const [a, b, c] = sels.map(x => x[1].value);
        pick = (a === b && b === c) ? themeById(a) : mixTheme(mixId(a, b, c));
        showPreview();
        // 借りてきた三つの装丁を並べて見せる
        srcRow.innerHTML = "";
        [a, b, c].forEach((id, i) => {
          const t = themeById(id); if(!t) return;
          const cd = h("div", { class: "gcard" }, h("div", { class: "mslot", style: { minHeight: "188px" } }), h("div", { class: "gname", text: ["紙と墨", "枠と飾り", "字体"][i] + "：" + t.name }));
          srcRow.appendChild(cd); stage(cd, t);
        });
      }
      const lucky = h("button", { class: "mbtn", text: "おまかせで組む" });
      lucky.onclick = () => {
        const pool = THEMES;
        sels.forEach(([, s]) => { s.value = pickRand(pool).id; });
        update();
      };
      scroll.appendChild(h("div", { class: "gl-group" },
        h("h5", { html: "取り合わせ<small>紙と墨、枠と飾り、字体を、それぞれ別の装丁から借りて組み合わせます。</small>" }),
        h("div", { class: "gl-mix" }, ...sels.map(([lab, s]) => h("label", {}, h("span", { text: lab }), s)), lucky),
        h("p", { class: "gl-empty", text: "飾りの色は、紙の明るさに合わせて見やすく直します。気に入った組み合わせは、当てたあと、メニューの「装丁…」→「いまの装いを見本棚に登録」で残せます。" }),
        srcRow));
      update();
    }
    function applyPick(){
      Prefs.set("withType", withType.checked);
      apply(pick.id, withType.checked, way, age);
      UI.closeSheet();
    }
    search.oninput = debounce(() => { query = search.value; paintTabs(); fill(); }, 200);
    luckyBtn.onclick = () => {
      const pool = THEMES.filter(t => t.id !== pick.id);
      pick = pickRand(pool); way = "";
      if(groupSel !== "all" && groupSel !== pick.group && !query){ groupSel = "all"; paintTabs(); fill(); }
      showPreview();
      const c = cards.get(pick.id); if(c) c.scrollIntoView({ block: "nearest", behavior: "smooth" });
    };
    const ageV = () => ageIn.style.setProperty("--v", (+ageIn.value / 2 * 100) + "%"); ageV();
    ageIn.oninput = () => { age = +ageIn.value; ageOut.textContent = AGE_LABEL(age); ageV(); showPreview(); };
    withType.onchange = () => { Prefs.set("withType", withType.checked); fill(); };
    applyBtn.onclick = applyPick;
    closeBtn.onclick = UI.closeSheet;
    UI.sheet(box, { width: "auto" });
    if(pick.group === "mix") groupSel = "mix";
    paintTabs();
    fill();
    const sel = cards.get(pick.id); if(sel) setTimeout(() => sel.scrollIntoView({ block: "nearest" }), 60);
  }
  Gy.open = open;

  /* 部分だけ借りる（取り合わせの画面を開かずに）：紙と色／枠・頭書き・脚／字体と文字組み */
  function borrow(t, what, way){
    const X = themeIntoS(t, true, JSON.parse(JSON.stringify(S)), way || "");
    Hist.commit();
    if(what === "paper"){
      S.paper = X.paper;
      for(const k of ["ink", "rubric", "accent", "frameC", "halo", "glow", "inkfx", "hdfx"]) if(X[k] !== undefined) S[k] = X[k];
    } else if(what === "frame"){
      Heads.choose(S, t.look.frame, false);
      S.frameC = X.frameC;
    } else {
      for(const k of TYPE_KEYS) if(X[k] !== undefined) S[k] = JSON.parse(JSON.stringify(X[k]));
    }
    Export.clearCache();
    Book.applyStyle(); Book.layoutNow(); Figures.relayoutFree(); Objs.sync();
    Hist.note(); Bus.emit("style"); Bus.emit("dirty");
    UI.toast("「" + t.name + "」の" + { paper: "紙と色", frame: "枠と頭書き", type: "字体と文字組み" }[what] + "だけを借りました　Ctrl+Z で戻せます");
  }
  Gy.borrow = borrow;
  function apply(id, withType, way, age){
    const t = themeById(id); if(!t) return;
    Hist.commit();
    const keep = Book.anchorScroll();
    themeIntoS(t, withType, undefined, way || "");
    S.age = age == null ? 1 : age;
    Export.clearCache();
    Book.applyStyle();
    Book.layoutNow();
    Objs.retheme();
    Figures.relayoutFree();
    keep();
    Hist.note();
    Bus.emit("style");
    const wn = way ? (waysOf(t).find(w => w[0] === way) || [])[1] : "";
    UI.toast("装丁を「" + t.name + "」" + (wn ? "（" + wn + "）" : "") + "にしました" + (withType ? "（文字組みも）" : "") + "　Ctrl+Z で戻せます");
  }
  Gy.apply = apply;
  /* おまかせ（リボンから）：見本棚を開かずに、ひとつ選んで当てる */
  Gy.lucky = () => {
    const pool = THEMES.filter(t => t.id !== S.theme);
    apply(pickRand(pool).id, Prefs.get("withType", false), "", S.age == null ? 1 : S.age);
  };

  /* ---- 登録した装い ---- */
  function saveMine(){
    const data = MY_THEMES.map(t => ({ id: t.id, name: t.name, note: t.note, look: t.look, type: t.type }));
    if(late.Grimoire.handlers.saveThemes) late.Grimoire.handlers.saveThemes(data);
    Prefs.set("myThemes", data);
  }
  function loadMine(list){
    setMyThemes((list || []).filter(t => t && t.id && t.look).map(t => Object.assign({ group: "mine" }, t)));
  }
  Gy.loadMine = loadMine;
  function removeMine(id){
    setMyThemes(MY_THEMES.filter(t => t.id !== id));
    saveMine();
  }
  async function register(){
    const base = themeById(S.theme);
    const v = await UI.prompt("この装いの名前", (base ? base.name + "（手直し）" : "わたしの装い"));
    if(!v) return;
    const look = {}, type = {};
    for(const k of LOOK_KEYS) look[k] = JSON.parse(JSON.stringify(S[k] == null ? DEF[k] : S[k]));
    for(const k of TYPE_KEYS) type[k] = S[k];
    const name = v.trim() || "わたしの装い";
    const note = !base ? "登録した装い" : base.group === "mine" ? (base.note || "登録した装い") : "登録した装い（もとは「" + base.name + "」）";
    // 同じ名前があれば、置き換えるかを尋ねる（同じ名前の見本が並ばないように）
    const same = MY_THEMES.find(x => x.name === name);
    if(same){
      UI.confirm("「" + name + "」はもう登録してあります。いまの装いで置き換えますか？", () => {
        same.look = look; same.type = type;
        S.theme = same.id;
        saveMine();
        Bus.emit("style");
        UI.toast("「" + name + "」を、いまの装いで置き換えました");
      }, "置き換える", "やめる");
      return;
    }
    const t = { id: "my-" + Date.now().toString(36), group: "mine", name, note, look, type };
    MY_THEMES.push(t);
    S.theme = t.id;
    saveMine();
    Bus.emit("style");
    UI.toast("見本棚の「登録した装い」に入れました");
  }
  Gy.register = register;
  return Gy;
})();

Object.assign(late, { Gallery });

export { Gallery };
