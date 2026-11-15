/* Geralds Restaurants – Offline-Web-App.
 * Die Lokale kommen aus data/restaurants.json (wöchentlich aus der Restaurantliste auf claude.ai erzeugt).
 * Eigene Angaben (Merken, Besuche, Bewertung, Notizen) bleiben nur auf diesem Gerät (localStorage).
 */
(() => {
"use strict";
const ORDER = ["Wien","Rund um Wien","Burgenland","Steiermark","Salzburg","Ausland"];
const KUE = ["Österreichisch","Italienisch","Französisch","Asiatisch","Latino & Tex-Mex","Orientalisch","Mediterran","Steak & Grill","Burger & Amerikanisch","Britisch","Skandinavisch","International","Süßes"];
const TYP = ["Restaurant","Heuriger","Hütte","Streetfood","Café","Süßes & Café","Bar","Pub","Hotel"];
const REGS = [["Wien","Wien"],["Rund um Wien","Rund um Wien"],["AT","Restl. Österreich"],["Ausland","Ausland"]];
const PRICE = [[1,"€"],[2,"€€"],[3,"€€€"],[4,"€€€€"]];
const MINE = ["Gemerkt","Besucht","Noch nicht besucht","Meine ★ 4+","Mit Notiz"];
const PAGE = 60;
const LS = {data:"rl.data", meta:"rl.meta", user:"rl.user", seen:"rl.seen", ui:"rl.ui"};

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
function toast(msg){ const t=document.createElement("div"); t.className="toast"; t.textContent=msg; document.body.appendChild(t); setTimeout(()=>t.remove(),2600); }
const regOf = o => ["Burgenland","Steiermark","Salzburg"].includes(o.reg) ? "AT" : o.reg;
const fmtR = r => r.toFixed(1).replace(".",",");
const fmtD = d => { const p=String(d).split("-"); return p.length===3 ? `${+p[2]}.${+p[1]}.${p[0]}` : d; };
const todayISO = () => { const d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };

const ui = lsGet(LS.ui, {});
const S = {
  all: [], meta: null, user: lsGet(LS.user, {}), newIds: new Set(), q: "", reg: null, city: "",
  sort: ui.sort || "reg", view: ui.view === "map" ? "map" : "list", hideClosed: true, fit: false, ig: false,
  sel: {k:new Set(), typ:new Set(), t:new Set(), mine:new Set()}, shown: PAGE, openId: null, pos: null
};
const U = id => S.user[id] || {};
function setUser(id, patch){
  const cur = {...U(id), ...patch, updatedAt: new Date().toISOString()};
  for (const k of Object.keys(cur)) if (cur[k] === undefined || cur[k] === null || cur[k] === "" || (Array.isArray(cur[k]) && !cur[k].length) || cur[k] === false || cur[k] === 0) if (k !== "updatedAt") delete cur[k];
  if (Object.keys(cur).length <= 1) delete S.user[id]; else S.user[id] = cur;
  if (!lsSet(LS.user, S.user)) toast("Speichern fehlgeschlagen – Speicher voll?");
}

/* ---------- Daten laden & abgleichen ---------- */
function applyData(list, meta){
  const seen = lsGet(LS.seen, null);
  if (Array.isArray(seen)) {
    const old = new Set(seen);
    S.newIds = new Set(list.filter(o => !old.has(o.id)).map(o => o.id));
  }
  // „Neu“ bleibt markiert, bis der nächste geänderte Stand kommt
  lsSet("rl.new", [...S.newIds]);
  lsSet(LS.seen, list.map(o => o.id));
  S.all = list; S.meta = meta;
}
async function load(){
  const cached = lsGet(LS.data, null), cmeta = lsGet(LS.meta, null);
  if (Array.isArray(cached) && cached.length) { S.all = cached; S.meta = cmeta; S.newIds = new Set(lsGet("rl.new", [])); }
  try {
    const mres = await fetch("data/meta.json", {cache:"no-store"});
    const meta = mres.ok ? await mres.json() : null;
    if (!S.all.length || !cmeta || !meta || meta.hash !== cmeta.hash) {
      const res = await fetch("data/restaurants.json", {cache:"no-store"});
      if (!res.ok) throw new Error("HTTP " + res.status);
      const list = await res.json();
      if (!Array.isArray(list) || !list.length) throw new Error("leer");
      const first = !S.all.length;
      applyData(list, meta);
      lsSet(LS.data, list); lsSet(LS.meta, meta);
      if (!first && S.newIds.size) toast(`${S.newIds.size} neue${S.newIds.size===1?"s Lokal":" Lokale"} aus der Restaurantliste`);
    }
  } catch (e) {
    if (!S.all.length) { $("#list").innerHTML = `<div class="empty">Die Lokale konnten nicht geladen werden. Prüfe die Internetverbindung und lade die Seite neu.</div>`; return false; }
  }
  return true;
}

/* ---------- Filter ---------- */
function mineHit(o, m){
  const u = U(o.id);
  return m==="Gemerkt" ? !!u.fav : m==="Besucht" ? !!(u.visits||[]).length : m==="Noch nicht besucht" ? !(u.visits||[]).length : m==="Meine ★ 4+" ? (u.rating||0) >= 4 : m==="Mit Notiz" ? !!u.notes : true;
}
function matches(o, skip){
  if (skip!=="reg" && S.reg && regOf(o) !== S.reg) return false;
  if (S.city && o.city !== S.city) return false;
  if (skip!=="k" && S.sel.k.size && !S.sel.k.has(o.k)) return false;
  if (skip!=="typ" && S.sel.typ.size && !S.sel.typ.has(o.typ)) return false;
  if (skip!=="t" && S.sel.t.size && !S.sel.t.has(o.t)) return false;
  if (skip!=="mine") for (const m of S.sel.mine) if (!mineHit(o, m)) return false;
  if (skip!=="fit" && S.fit && !o.fit) return false;
  if (skip!=="ig" && S.ig && !o.src.includes("ig")) return false;
  if (skip!=="closed" && S.hideClosed && o.closed) return false;
  if (S.q) {
    const hay = [o.n,o.a,o.city,o.bez,o.c,o.k,o.cat,o.typ,U(o.id).notes].join(" ").toLowerCase();
    if (!S.q.split(/\s+/).filter(Boolean).every(w => hay.includes(w))) return false;
  }
  return true;
}
function filterCount(){ return S.sel.k.size + S.sel.typ.size + S.sel.t.size + S.sel.mine.size; }
function renderStats(){
  $("#stats").innerHTML = REGS.map(([k,l]) => `<button type="button" class="stat" data-r="${k}" aria-pressed="${S.reg===k}"><b>${S.all.filter(o=>regOf(o)===k && (!S.hideClosed||!o.closed)).length}</b><span>${l}</span></button>`).join("");
  const cities = [...new Set(S.all.filter(o=>o.reg==="Ausland").map(o=>o.city))].sort((a,b)=>S.all.filter(o=>o.city===b).length - S.all.filter(o=>o.city===a).length || a.localeCompare(b,"de"));
  const c = $("#city");
  c.hidden = S.reg !== "Ausland";
  c.innerHTML = `<option value="">Alle Städte</option>` + cities.map(x => `<option ${x===S.city?"selected":""}>${esc(x)}</option>`).join("");
}
function renderQuick(){
  const n = (skip, fn) => S.all.filter(o => matches(o, skip) && fn(o)).length;
  const favN = S.all.filter(o => matches(o,"mine") && U(o.id).fav).length;
  $("#quick").innerHTML = [
    `<button type="button" class="chip fit" data-q="fit" aria-pressed="${S.fit}">Passt zu mir<span class="n">${n("fit",o=>o.fit)}</span></button>`,
    `<button type="button" class="chip" data-q="fav" aria-pressed="${S.sel.mine.has("Gemerkt")}">★ Gemerkt<span class="n">${favN}</span></button>`,
    `<button type="button" class="chip" data-q="ig" aria-pressed="${S.ig}">Aus Instagram<span class="n">${n("ig",o=>o.src.includes("ig"))}</span></button>`,
    S.newIds.size ? `<button type="button" class="chip" data-q="new" aria-pressed="${S.sort==="new"}">Neu<span class="n">${S.newIds.size}</span></button>` : "",
    `<button type="button" class="chip" data-q="closed" aria-pressed="${S.hideClosed}">Geschlossene ausblenden</button>`
  ].join("");
}
function renderFilters(){
  const grp = (key, label, items, val=x=>x, lab=x=>x) => {
    const chips = items.map(it => {
      const v = val(it), cnt = S.all.filter(o => matches(o, key) && (key==="mine" ? mineHit(o, v) : o[key] === v)).length;
      if (!cnt && !S.sel[key].has(v) && key !== "mine") return "";
      return `<button type="button" class="chip" data-g="${key}" data-v="${esc(v)}" aria-pressed="${S.sel[key].has(v)}">${esc(lab(it))}<span class="n">${cnt}</span></button>`;
    }).join("");
    return `<div class="frow"><div class="flabel">${label}</div><div class="chips">${chips}</div></div>`;
  };
  $("#filters").innerHTML = grp("k","Küche",KUE) + grp("typ","Art",TYP) + grp("t","Preis",PRICE,x=>x[0],x=>x[1]) + grp("mine","Meine",MINE);
  const fc = filterCount();
  $("#filterCount").textContent = fc ? `(${fc})` : "";
}

/* ---------- Liste ---------- */
function dist(o){
  if (!S.pos || o.lat == null) return null;
  const R=6371, r=Math.PI/180, dLat=(o.lat-S.pos.lat)*r, dLng=(o.lng-S.pos.lng)*r;
  const a=Math.sin(dLat/2)**2+Math.cos(S.pos.lat*r)*Math.cos(o.lat*r)*Math.sin(dLng/2)**2;
  return 2*R*Math.asin(Math.sqrt(a));
}
const fmtKm = km => km < 1 ? Math.round(km*1000/10)*10 + " m" : km < 10 ? fmtR(km) + " km" : Math.round(km).toLocaleString("de-AT") + " km";
function tierHtml(t){ return t ? "€".repeat(t) + "<i>" + "€".repeat(4-t) + "</i>" : ""; }
function card(o){
  const u = U(o.id), place = o.reg==="Wien" ? o.bez : o.city, d = dist(o);
  const b = [];
  if (S.newIds.has(o.id)) b.push(`<span class="b new">Neu</span>`);
  if (o.fit) b.push(`<span class="b fit">Passt zu mir</span>`);
  if ((u.visits||[]).length) b.push(`<span class="b done">Besucht ${u.visits.length>1?u.visits.length+"×":fmtD(u.visits[0])}</span>`);
  if (u.rating) b.push(`<span class="b done">Meine ${"★".repeat(u.rating)}</span>`);
  if (o.closed) b.push(`<span class="b warn">Vorübergehend geschlossen</span>`);
  if (o.fish) b.push(`<span class="b plain">Fisch-Schwerpunkt</span>`);
  if (o.src.includes("ig")) b.push(`<span class="b ig">Instagram</span>`);
  return `<button type="button" class="card${o.closed?" closed":""}" data-id="${esc(o.id)}">
    <div class="ctop"><span class="name">${esc(o.n)}</span>${u.fav?`<span class="mystar" aria-label="Gemerkt">★</span>`:""}${d!=null?`<span class="dist">${fmtKm(d)}</span>`:""}</div>
    <div class="meta">${esc(o.k)} · ${esc(o.cat||o.typ)}${place?" · "+esc(place):""}</div>
    <div class="addr">${esc(o.a)}</div>
    ${(o.r||o.t)?`<div class="nums">${o.r?`<span class="rate"><b>★ ${fmtR(o.r)}</b> (${(o.rv||0).toLocaleString("de-AT")})</span>`:""}${o.t?`<span class="tier">${tierHtml(o.t)}</span>${o.p?`<span class="meta">${esc(o.p)}</span>`:""}`:""}</div>`:""}
    ${b.length?`<div class="badges">${b.join("")}</div>`:""}
  </button>`;
}
function sorted(L){
  const cities = [...new Set(S.all.filter(o=>o.reg==="Ausland").map(o=>o.city))].sort((a,b)=>S.all.filter(o=>o.city===b).length - S.all.filter(o=>o.city===a).length);
  const byName = (a,b) => a.n.localeCompare(b.n,"de");
  if (S.sort==="name") return L.sort(byName);
  if (S.sort==="rate") return L.sort((a,b)=>(b.r??0)-(a.r??0)||(b.rv??0)-(a.rv??0));
  if (S.sort==="near" && S.pos) return L.sort((a,b)=>(dist(a)??1e9)-(dist(b)??1e9));
  if (S.sort==="new") return L.sort((a,b)=>(S.newIds.has(b.id)-S.newIds.has(a.id))||byName(a,b));
  return L.sort((a,b)=>ORDER.indexOf(a.reg)-ORDER.indexOf(b.reg)||(a.reg==="Ausland"?cities.indexOf(a.city)-cities.indexOf(b.city):0)||(a.reg==="Wien"?parseInt(a.bez)-parseInt(b.bez):(a.city||"").localeCompare(b.city||"","de"))||byName(a,b));
}
function renderList(L){
  if (!L.length) { $("#list").innerHTML = `<div class="empty">Keine Lokale für diese Auswahl. Nimm einen Filter heraus oder ändere die Suche.</div>`; return; }
  const part = L.slice(0, S.shown);
  let html;
  if (S.sort === "reg") {
    const groups = new Map(), gk = o => o.reg==="Ausland" ? `${o.city}, ${o.c}` : o.reg;
    const total = new Map(); L.forEach(o => total.set(gk(o), (total.get(gk(o))||0)+1));
    part.forEach(o => { const k=gk(o); if(!groups.has(k)) groups.set(k,[]); groups.get(k).push(o); });
    html = [...groups].map(([k,v]) => `<h2 class="grp">${esc(k)} <small>${total.get(k)}</small></h2><div class="grid">${v.map(card).join("")}</div>`).join("");
  } else html = `<div class="grid" style="margin-top:10px">${part.map(card).join("")}</div>`;
  if (L.length > S.shown) html += `<div class="more"><button class="btn" type="button" data-act="more">Weitere ${Math.min(PAGE, L.length-S.shown)} anzeigen</button></div>`;
  $("#list").innerHTML = html;
}

/* ---------- Karte ---------- */
let map = null, markers = null;
function renderMap(L){
  if (!window.L) { $("#map").innerHTML = `<div class="empty">Die Karte braucht eine Internetverbindung.</div>`; return; }
  if (!map) {
    map = window.L.map("map", {zoomControl:true, attributionControl:true});
    window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {maxZoom:19, attribution:"© OpenStreetMap-Mitwirkende"}).addTo(map);
    markers = window.L.layerGroup().addTo(map);
    map.setView([48.2, 16.37], 10);
  }
  markers.clearLayers();
  const pts = [];
  L.filter(o => o.lat != null && o.lng != null).forEach(o => {
    const u = U(o.id), cls = "pin" + (u.fav ? " fav" : o.fit ? " fit" : "") + ((u.visits||[]).length ? " done" : "");
    const m = window.L.marker([o.lat, o.lng], {icon: window.L.divIcon({className:"", html:`<div class="${cls}"></div>`, iconSize:[16,16], iconAnchor:[8,8]}), title:o.n});
    m.bindPopup(`<b>${esc(o.n)}</b>${esc(o.k)} · ${esc(o.reg==="Wien"?o.bez:o.city)}${o.r?` · ★ ${fmtR(o.r)}`:""}<br><button type="button" data-open="${esc(o.id)}">Details</button>`);
    markers.addLayer(m); pts.push([o.lat, o.lng]);
  });
  setTimeout(() => { map.invalidateSize(); if (pts.length && !S.mapFitted) { fitTo(pts); S.mapFitted = true; } }, 30);
  S.mapPts = pts;
}
function fitTo(pts){
  if (!pts.length) return;
  // Bei weltweiter Streuung lieber auf Wien & Umgebung starten, sonst alle zeigen
  const near = pts.filter(p => p[0] > 47.6 && p[0] < 48.5 && p[1] > 15.8 && p[1] < 17.2);
  const use = S.reg && S.reg !== "Wien" && S.reg !== "Rund um Wien" ? pts : (near.length >= 5 && near.length < pts.length ? near : pts);
  map.fitBounds(use, {padding:[30,30], maxZoom:15});
}
$("#map").addEventListener("click", e => { const b = e.target.closest("[data-open]"); if (b) openDetail(b.dataset.open); });

/* ---------- Gesamt-Render ---------- */
function render(){
  renderStats(); renderQuick(); renderFilters();
  document.querySelectorAll(".seg button").forEach(b => b.setAttribute("aria-selected", (b.id==="vMap") === (S.view==="map")));
  const L = sorted(S.all.filter(o => matches(o)));
  const any = filterCount() || S.q || S.reg || S.fit || S.ig || !S.hideClosed;
  $("#reset").hidden = !any;
  const noCoord = S.view==="map" ? L.filter(o=>o.lat==null).length : 0;
  $("#count").textContent = `${L.length} von ${S.all.length} Lokalen` + (noCoord ? ` · ${noCoord} ohne Kartenpunkt` : "");
  $("#list").hidden = S.view === "map"; $("#map").hidden = S.view !== "map";
  if (S.view === "map") renderMap(L); else renderList(L);
}
function resetFilters(){ Object.values(S.sel).forEach(s=>s.clear()); S.q=""; $("#q").value=""; S.reg=null; S.city=""; S.fit=false; S.ig=false; S.hideClosed=true; S.shown=PAGE; S.mapFitted=false; render(); }
function saveUi(){ lsSet(LS.ui, {sort:S.sort, view:S.view}); }

$("#stats").addEventListener("click", e => { const b=e.target.closest(".stat"); if(!b) return; S.reg = S.reg===b.dataset.r ? null : b.dataset.r; S.city=""; S.shown=PAGE; S.mapFitted=false; render(); });
$("#city").addEventListener("change", e => { S.city=e.target.value; S.shown=PAGE; S.mapFitted=false; render(); if(S.view==="map" && S.mapPts?.length){ fitTo(S.mapPts); S.mapFitted=true; } });
$("#quick").addEventListener("click", e => {
  const b=e.target.closest("[data-q]"); if(!b) return; const q=b.dataset.q;
  if (q==="fit") S.fit=!S.fit; else if (q==="ig") S.ig=!S.ig; else if (q==="closed") S.hideClosed=!S.hideClosed;
  else if (q==="fav") { S.sel.mine.has("Gemerkt") ? S.sel.mine.delete("Gemerkt") : S.sel.mine.add("Gemerkt"); }
  else if (q==="new") { S.sort = S.sort==="new" ? "reg" : "new"; $("#sort").value=S.sort; saveUi(); }
  S.shown=PAGE; render();
});
$("#filters").addEventListener("click", e => {
  const c=e.target.closest(".chip"); if(!c) return; const g=c.dataset.g, v = g==="t" ? +c.dataset.v : c.dataset.v;
  S.sel[g].has(v) ? S.sel[g].delete(v) : S.sel[g].add(v); S.shown=PAGE; render();
});
$("#filterToggle").addEventListener("click", () => { const f=$("#filters"); f.hidden=!f.hidden; $("#filterToggle").setAttribute("aria-expanded", !f.hidden); });
let qT; $("#q").addEventListener("input", e => { clearTimeout(qT); qT=setTimeout(()=>{ S.q=e.target.value.trim().toLowerCase(); S.shown=PAGE; render(); }, 120); });
$("#sort").addEventListener("change", e => {
  S.sort=e.target.value; saveUi();
  if (S.sort==="near" && !S.pos) locate(); else render();
});
$("#reset").addEventListener("click", resetFilters);
$("#vList").addEventListener("click", () => { S.view="list"; saveUi(); render(); });
$("#vMap").addEventListener("click", () => { S.view="map"; saveUi(); render(); });
$("#list").addEventListener("click", e => {
  const c=e.target.closest(".card"); if(c){ openDetail(c.dataset.id); return; }
  if (e.target.closest("[data-act=more]")) { S.shown += PAGE; render(); }
});
function locate(){
  if (!navigator.geolocation) { toast("Standort ist auf diesem Gerät nicht verfügbar"); S.sort="reg"; $("#sort").value="reg"; render(); return; }
  $("#count").textContent = "Suche deinen Standort …";
  navigator.geolocation.getCurrentPosition(p => { S.pos={lat:p.coords.latitude, lng:p.coords.longitude}; render(); },
    () => { toast("Standort nicht freigegeben – sortiere nach Region"); S.sort="reg"; $("#sort").value="reg"; saveUi(); render(); },
    {enableHighAccuracy:false, timeout:12000, maximumAge:300000});
}

/* ---------- Sheets ---------- */
function openSheet(html){
  $("#layer").innerHTML = `<div class="scrim" id="scrim"><div class="sheet" role="dialog" aria-modal="true">${html}</div></div>`;
  document.body.style.overflow = "hidden";
  $("#scrim").addEventListener("click", e => { if (e.target.id === "scrim") closeSheet(); });
}
function closeSheet(){ $("#layer").innerHTML=""; document.body.style.overflow=""; if (S.openId) { S.openId=null; render(); } }
document.addEventListener("keydown", e => { if (e.key === "Escape" && $("#layer").innerHTML) closeSheet(); });

function mapsLinks(o){
  const q = encodeURIComponent(`${o.n} ${o.a}`);
  const dest = o.lat != null ? `${o.lat},${o.lng}` : q;
  return { open: o.url || `https://www.google.com/maps/search/?api=1&query=${q}`, route: `https://www.google.com/maps/dir/?api=1&destination=${dest}` };
}
function openDetail(id){ S.openId = id; renderDetail(); }
function renderDetail(){
  const o = S.all.find(x => x.id === S.openId); if (!o) return;
  const u = U(o.id), l = mapsLinks(o), d = dist(o), scroll = $("#scrim")?.scrollTop || 0;
  const place = [o.reg==="Wien" ? o.bez : "", o.city, o.c !== "Österreich" ? o.c : ""].filter(Boolean).join(", ");
  const b = [];
  if (S.newIds.has(o.id)) b.push(`<span class="b new">Neu in der Liste</span>`);
  if (o.fit) b.push(`<span class="b fit">Passt zu mir</span>`);
  if (o.closed) b.push(`<span class="b warn">Vorübergehend geschlossen</span>`);
  if (o.fish) b.push(`<span class="b plain">Fisch-Schwerpunkt</span>`);
  if (o.guide) b.push(`<span class="b plain">${esc(o.guide)}</span>`);
  o.src.forEach(s => b.push(`<span class="b plain">${s==="gm"?"Google-Maps-Liste":"Instagram-Sammlung"}</span>`));
  const visits = (u.visits||[]).slice().sort().reverse();
  openSheet(`
    <div class="sheethead"><button class="btn${u.fav?" primary":""}" type="button" id="dFav" aria-pressed="${!!u.fav}">${u.fav?"★ Gemerkt":"☆ Merken"}</button><button class="x" type="button" aria-label="Schließen" id="dClose">×</button></div>
    <div class="dpad">
      <div style="display:grid;gap:6px">
        <h2 class="dtitle">${esc(o.n)}</h2>
        <div class="meta">${esc(o.k)} · ${esc(o.cat||o.typ)}${o.cat&&o.cat!==o.typ?" · "+esc(o.typ):""}</div>
        <div class="addr">${esc(o.a)}${place?" · "+esc(place):""}</div>
        <div class="badges" style="margin-top:4px">${b.join("")}</div>
      </div>
      <div class="facts" style="grid-template-columns:repeat(${d!=null?3:2},minmax(0,1fr))">
        <div class="fact"><div class="l">Google</div><div class="v">${o.r?`★ ${fmtR(o.r)}`:"–"} <small>${o.rv?"("+o.rv.toLocaleString("de-AT")+")":""}</small></div></div>
        <div class="fact"><div class="l">Preis p. P.</div><div class="v">${o.t?`<span class="tier">${tierHtml(o.t)}</span>`:"–"} <small>${esc(o.p||"")}</small></div></div>
        ${d!=null?`<div class="fact"><div class="l">Entfernung</div><div class="v">${fmtKm(d)}</div></div>`:""}
      </div>
      <div class="actions">
        <a class="btn primary" href="${esc(l.open)}" target="_blank" rel="noopener">In Google Maps</a>
        <a class="btn" href="${esc(l.route)}" target="_blank" rel="noopener">Route</a>
        ${o.ig.map((c,i)=>`<a class="btn" href="https://www.instagram.com/p/${encodeURIComponent(c)}/" target="_blank" rel="noopener">Instagram${o.ig.length>1?" "+(i+1):""}</a>`).join("")}
        ${navigator.share?`<button class="btn" type="button" id="dShare">Teilen</button>`:""}
      </div>
      <section class="mine">
        <div>
          <h3>Meine Besuche</h3>
          <div class="visits">${visits.length ? visits.map(v=>`<span class="visit">${fmtD(v)}<button type="button" data-rmv="${esc(v)}" aria-label="Besuch vom ${fmtD(v)} entfernen">×</button></span>`).join("") : `<span class="hint">Noch nicht besucht.</span>`}</div>
          <div class="vadd" style="margin-top:8px"><input type="date" id="vDate" value="${todayISO()}" max="${todayISO()}" aria-label="Besuchsdatum"><button class="btn" type="button" id="vAdd">Besuch eintragen</button></div>
        </div>
        <div class="row"><span style="font-weight:600">Meine Bewertung</span><span class="myrate" id="myrate">${[1,2,3,4,5].map(i=>`<button type="button" data-r="${i}" class="${(u.rating||0)>=i?"on":""}" aria-label="${i} Sterne">★</button>`).join("")}</span></div>
        <label style="display:grid;gap:6px"><span style="font-weight:600">Notizen</span><textarea class="notes" id="dNotes" placeholder="z. B. Schnitzel top, vorher reservieren, Gastgarten …">${esc(u.notes||"")}</textarea></label>
      </section>
    </div>`);
  $("#scrim").scrollTop = scroll;
  $("#dClose").onclick = closeSheet;
  $("#dFav").onclick = () => { setUser(o.id, {fav: !U(o.id).fav}); renderDetail(); };
  $("#vAdd").onclick = () => { const v=$("#vDate").value||todayISO(); const cur=new Set(U(o.id).visits||[]); cur.add(v); setUser(o.id,{visits:[...cur].sort()}); toast("Besuch eingetragen"); renderDetail(); };
  document.querySelectorAll("[data-rmv]").forEach(x => x.onclick = () => { setUser(o.id,{visits:(U(o.id).visits||[]).filter(v=>v!==x.dataset.rmv)}); renderDetail(); });
  $("#myrate").onclick = e => { const x=e.target.closest("[data-r]"); if(!x) return; const v=+x.dataset.r; setUser(o.id,{rating: U(o.id).rating===v?0:v}); renderDetail(); };
  $("#dNotes").onchange = e => { setUser(o.id,{notes:e.target.value.trim()}); toast("Notiz gespeichert"); };
  const sh = $("#dShare"); if (sh) sh.onclick = () => navigator.share({title:o.n, text:`${o.n} – ${o.a}`, url:l.open}).catch(()=>{});
}

/* ---------- Einstellungen & Sicherung ---------- */
function openSettings(){
  const m = S.meta, n = Object.keys(S.user).length;
  const stand = m?.generatedAt ? new Date(m.generatedAt).toLocaleString("de-AT",{dateStyle:"long",timeStyle:"short"}) : "unbekannt";
  openSheet(`
    <div class="sheethead"><h2>Einstellungen</h2><button class="x" type="button" aria-label="Schließen" id="sClose">×</button></div>
    <div class="spad">
      <div class="sbox"><h3>Daten</h3><p>${S.all.length} Lokale · Stand ${esc(stand)}</p>
        <p class="hint">Die Lokale kommen aus „Geralds Restaurantliste“ auf claude.ai (Google-Maps-Liste und Instagram-Sammlung „Restaurants“) und werden jeden Donnerstagabend übernommen. Die App holt den neuen Stand beim nächsten Öffnen.</p>
        <div class="row"><button class="btn" type="button" id="sSync">Jetzt nach Update suchen</button></div></div>
      <div class="sbox"><h3>Meine Angaben</h3><p>${n} Lokal${n===1?"":"e"} mit eigenen Angaben (Gemerkt, Besuche, Bewertung, Notizen).</p>
        <p class="hint">Diese Angaben bleiben nur auf diesem Gerät. Für ein anderes Gerät: Sicherung herunterladen und dort einspielen.</p>
        <div class="row"><button class="btn" type="button" id="sExp">Sicherung herunterladen</button><label class="btn" style="cursor:pointer">Sicherung einspielen<input type="file" id="sImp" accept="application/json,.json" hidden></label></div></div>
      <div class="sbox"><h3>Darstellung</h3>
        <div class="row"><select class="sel" id="sTheme" aria-label="Farbschema"><option value="">Automatisch</option><option value="light">Hell</option><option value="dark">Dunkel</option></select></div></div>
    </div>`);
  $("#sClose").onclick = closeSheet;
  $("#sTheme").value = lsGet("rl.theme","") || "";
  $("#sTheme").onchange = e => { const v=e.target.value; lsSet("rl.theme", v); applyTheme(v); };
  $("#sSync").onclick = async () => { lsSet(LS.meta, null); await load(); render(); toast(S.newIds.size?`${S.newIds.size} neue Lokale`:`Aktuell (${S.all.length} Lokale)`); openSettings(); };
  $("#sExp").onclick = () => {
    const blob = new Blob([JSON.stringify({app:"restaurants", version:1, exportedAt:new Date().toISOString(), user:S.user}, null, 1)], {type:"application/json"});
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `restaurants-sicherung-${todayISO()}.json`; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  $("#sImp").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (j?.app !== "restaurants" || typeof j.user !== "object") throw new Error("Keine Sicherung dieser App");
      let k = 0;
      for (const [id, v] of Object.entries(j.user)) {
        if (!v || typeof v !== "object") continue;
        const cur = S.user[id];
        if (!cur || (v.updatedAt||"") > (cur.updatedAt||"")) { S.user[id] = v; k++; }
      }
      lsSet(LS.user, S.user); toast(`${k} Einträge übernommen`); render(); openSettings();
    } catch (err) { toast("Einspielen fehlgeschlagen: " + err.message); }
  };
}
function applyTheme(v){ if (v) document.documentElement.setAttribute("data-theme", v); else document.documentElement.removeAttribute("data-theme"); }
applyTheme(lsGet("rl.theme",""));
$("#settingsBtn").addEventListener("click", openSettings);

/* ---------- Start ---------- */
(async () => {
  $("#sort").value = S.sort;
  const ok = await load();
  if (!ok && !S.all.length) return;
  const gm = S.all.filter(o => o.src.includes("gm")).length;
  const stand = S.meta?.generatedAt ? " · Stand " + new Date(S.meta.generatedAt).toLocaleDateString("de-AT") : "";
  $("#sub").textContent = `${S.all.length} Lokale · ${gm} aus Google Maps, ${S.all.length - gm} aus Instagram${stand}`;
  $("#note").textContent = "Bewertung und Preisspanne pro Person stammen von Google Maps; € bis €€€€ ist in Euro umgerechnet. „Passt zu mir“ = Lieblingsküche, Bewertung ab 4,4, nicht teurer als €€€, kein Fisch-Schwerpunkt. Küche und Art sind zugeordnet und können abweichen. Karte © OpenStreetMap-Mitwirkende.";
  if (S.sort === "near") locate(); else render();
})();
if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(()=>{});
})();
