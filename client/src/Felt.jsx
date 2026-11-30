import React, { useEffect, useRef, useState } from "react";
import { supabase } from "./account/supabase.js";

// ============================================================================
// Tappeto del tavolo: scelta PERSONALE (ognuno vede il suo).
//  - 4 tappeti di serie (non si possono rimuovere);
//  - foto dalla galleria: ridotte nel telefono (max 1280 px, JPEG ~150 KB) e salvate
//      · con l'account → su Supabase (tabella user_felts), ritrovate su ogni dispositivo
//      · da ospite     → su questo dispositivo (e passano all'account al primo accesso)
//  - si possono rimuovere solo le foto aggiunte dall'utente.
// ============================================================================
export const FELTS = [
  { k: "green", name: "Verde" },
  { k: "juve", name: "Juventus", img: "/felts/juventus.webp", shade: 0.42, fit: "contain",
    bg: "radial-gradient(90% 80% at 50% 45%, #5c5c5c 0%, #2a2a2a 55%, #0d0d0d 100%)" },
  { k: "genoa", name: "Genoa", img: "/felts/genoa.webp", shade: 0.28, fit: "contain",
    bg: "linear-gradient(135deg, #b3171e 0%, #8e1218 48%, #0f2d36 52%, #0a1f26 100%)" },
  { k: "samp", name: "Sampdoria", img: "/felts/sampdoria.webp", shade: 0.28, fit: "contain",
    bg: "radial-gradient(90% 80% at 50% 45%, #2161c0 0%, #133f86 60%, #0a2150 100%)" },
];
const MAX_CUSTOM = 12;
// INTERRUTTORE delle foto personali come tappeto. Ora SPENTO: si vedono solo i 4 tappeti di
// serie e non si possono aggiungere foto. Niente è stato cancellato (codice, foto già salvate
// e database restano): per riattivare tutto basta mettere true.
export const CUSTOM_FELTS_ENABLED = false;
const SEL_KEY = "ck_felt";
const LOCAL_KEY = "ck_felts_custom";
const PREFS_KEY = "ck_felt_prefs";   // regolazioni: { [tappeto]: { zoom, x, y, shade } }

/* ---------------- archivio condiviso (tavolo, menu, sala d'attesa) ---------------- */
const store = { customs: [], userId: null, error: "", prefs: {} };
const readPrefs = () => { try { return JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") || {}; } catch { return {}; } };
const writePrefs = (o) => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(o)); } catch { /* ignora */ } };
// regolazioni di un tappeto (con i valori di partenza se non è mai stato regolato)
export function prefsFor(f) {
  const p = (f && store.prefs[f.k]) || {};
  const num = (v, d, lo, hi) => (typeof v === "number" && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  return { zoom: num(p.zoom, 1, 0.4, 3), x: num(p.x, 50, 0, 100), y: num(p.y, 50, 0, 100), shade: num(p.shade, f?.shade ?? 0.3, 0, 0.8) };
}
export async function savePrefs(f, p) {
  const next = { ...store.prefs };
  if (p) next[f.k] = { zoom: +p.zoom.toFixed(2), x: Math.round(p.x), y: Math.round(p.y), shade: +p.shade.toFixed(2) };
  else delete next[f.k];                                    // ripristina
  store.prefs = next; writePrefs(next); emit();
  if (store.userId) {
    const { error } = await supabase.from("profiles").update({ felt_prefs: next }).eq("id", store.userId);
    if (error) throw new Error("Regolazioni salvate solo su questo dispositivo: aggiornamento del database mancante.");
  }
}
const emit = () => window.dispatchEvent(new Event("ck:felt"));
const readLocal = () => { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || "[]"); } catch { return []; } };
const writeLocal = (list) => { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(list)); return true; } catch { return false; } };
const getSel = () => { try { return localStorage.getItem(SEL_KEY) || "green"; } catch { return "green"; } };
const putSel = (k) => { try { localStorage.setItem(SEL_KEY, k); } catch { /* ignora */ } };
const custom = (row) => ({ k: `custom:${row.id}`, id: row.id, name: "La tua foto", img: row.image, shade: 0.3, fit: "cover", custom: true, bg: "#0a3d26" });

// funzione spenta: sul dispositivo non restano foto personali né una foto scelta come tappeto
function purgeLocalPhotos() {
  writeLocal([]);
  if (getSel().startsWith("custom:")) putSel("green");
  const p = readPrefs();
  const keep = Object.fromEntries(Object.entries(p).filter(([k]) => !k.startsWith("custom:")));
  if (Object.keys(keep).length !== Object.keys(p).length) writePrefs(keep);
}

async function sync() {
  if (!CUSTOM_FELTS_ENABLED) purgeLocalPhotos();
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user || null;
  store.userId = user?.id || null;
  if (!user) { store.customs = readLocal().map(custom); store.prefs = readPrefs(); emit(); return; }
  // foto aggiunte da ospite su questo dispositivo: passano all'account
  const local = readLocal();
  for (const r of local) {
    const { data: up, error } = await supabase.from("user_felts").insert({ image: r.image }).select("id").single();
    if (error) break;
    if (getSel() === `custom:${r.id}`) putSel(`custom:${up.id}`);   // resta scelta la stessa foto
    writeLocal(readLocal().filter((x) => x.id !== r.id));
  }
  const { data: rows, error } = await supabase.from("user_felts").select("id,image").order("created_at");
  if (error) { store.customs = readLocal().map(custom); store.error = "Sfondi personali non disponibili sull'account."; emit(); return; }
  store.customs = rows.map(custom);
  // tappeto scelto: si ritrova anche sugli altri dispositivi
  let { data: prof, error: pe } = await supabase.from("profiles").select("felt,felt_prefs").eq("id", user.id).maybeSingle();
  if (pe) ({ data: prof } = await supabase.from("profiles").select("felt").eq("id", user.id).maybeSingle());
  // regolazioni: SOLO quelle di questo account (mai quelle rimaste da un altro account sul dispositivo)
  store.prefs = prof?.felt_prefs && typeof prof.felt_prefs === "object" ? prof.felt_prefs : {};
  writePrefs(store.prefs);
  const valid = (k) => (k.startsWith("custom:") ? store.customs.some((c) => c.k === k) : FELTS.some((f) => f.k === k));
  if (prof?.felt && valid(prof.felt)) putSel(prof.felt);
  else {
    // account senza tappeto salvato: tiene quello scelto ora solo se è suo (o di serie), e lo salva
    if (!valid(getSel())) putSel("green");
    await supabase.from("profiles").update({ felt: getSel() }).eq("id", user.id);
  }
  emit();
}
let started = false;
function start() {
  if (started) return;
  started = true;
  // stili dei tappeti caricati una volta per tutta l'app (tavolo compreso)
  const st = document.createElement("style"); st.textContent = FELT_CSS; document.head.appendChild(st);
  store.customs = readLocal().map(custom);
  store.prefs = readPrefs();
  sync();
  supabase.auth.onAuthStateChange((ev) => {
    // uscita dall'account: sul dispositivo non restano tappeto né regolazioni dell'account
    if (ev === "SIGNED_OUT") { store.prefs = {}; writePrefs({}); putSel("green"); store.customs = []; emit(); }
    if (ev === "SIGNED_IN" || ev === "SIGNED_OUT") setTimeout(sync, 0);
  });
}

async function selectFelt(k) {
  putSel(k); emit();
  if (store.userId) await supabase.from("profiles").update({ felt: k }).eq("id", store.userId);
}

async function addPhoto(file) {
  if (store.customs.length >= MAX_CUSTOM) throw new Error(`Puoi salvare al massimo ${MAX_CUSTOM} foto: rimuovine una.`);
  const image = await shrink(file);
  if (store.userId) {
    const { data, error } = await supabase.from("user_felts").insert({ image }).select("id,image").single();
    if (error) throw new Error("Salvataggio non riuscito. Riprova.");
    store.customs = [...store.customs, custom(data)];
    await selectFelt(`custom:${data.id}`);
  } else {
    const row = { id: Date.now().toString(36), image };
    if (!writeLocal([...readLocal(), row])) throw new Error("Memoria del browser piena: rimuovi una foto.");
    store.customs = [...store.customs, custom(row)];
    await selectFelt(`custom:${row.id}`);
  }
  emit();
}

async function removePhoto(f) {
  if (store.userId) {
    const { error } = await supabase.from("user_felts").delete().eq("id", f.id);
    if (error) throw new Error("Rimozione non riuscita. Riprova.");
  } else writeLocal(readLocal().filter((x) => x.id !== f.id));
  store.customs = store.customs.filter((c) => c.k !== f.k);
  if (getSel() === f.k) await selectFelt("green");
  emit();
}

// riduce la foto nel telefono: lato lungo max 1280 px, JPEG di qualità buona
function shrink(file) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type || "image/")) return reject(new Error("Scegli un'immagine."));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const max = 1280, r = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * r); c.height = Math.round(img.naturalHeight * r);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      let q = 0.82, out = c.toDataURL("image/jpeg", q);
      while (out.length > 480000 && q > 0.45) { q -= 0.1; out = c.toDataURL("image/jpeg", q); }
      resolve(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Formato non supportato: scegli una foto JPG o PNG.")); };
    img.src = url;
  });
}

/* ---------------- hook e componenti ---------------- */
export function useFelt() {
  const [, force] = useState(0);
  useEffect(() => {
    start();
    const on = () => force((x) => x + 1);
    window.addEventListener("ck:felt", on);
    return () => window.removeEventListener("ck:felt", on);
  }, []);
  // con l'interruttore spento le foto personali non compaiono (e una foto scelta prima vale come «Verde»)
  const all = CUSTOM_FELTS_ENABLED ? [...FELTS, ...store.customs] : FELTS;
  const sel = all.find((f) => f.k === getSel()) || FELTS[0];
  return [sel, selectFelt, all];
}

// stile del tavolo: verde = quello originale del CSS; altrimenti velo + immagine + fondo
// stemmi: velo + stemma + fondo nel background; foto dell'utente: solo il fondo (l'immagine
// regolabile la disegna <FeltLayer/>, che sta sotto a tutto il resto del tavolo)
export function feltStyle(f, p = prefsFor(f)) {
  if (!f || !f.img) return undefined;
  if (f.custom) return { background: f.bg };
  const veil = `linear-gradient(rgba(0,0,0,${p.shade}), rgba(0,0,0,${p.shade}))`;
  return { background: `${veil}, url("${f.img}") center / ${f.fit || "cover"} no-repeat, ${f.bg}` };
}
export function FeltLayer({ felt, prefs }) {
  if (!felt || !felt.custom) return null;
  const p = prefs || prefsFor(felt);
  return (
    <span className="felt-layer" aria-hidden>
      <img src={felt.img} alt="" draggable={false}
        style={{ objectPosition: `${p.x}% ${p.y}%`, transform: `scale(${p.zoom})`, transformOrigin: `${p.x}% ${p.y}%` }} />
      <i style={{ background: `rgba(0,0,0,${p.shade})` }} />
    </span>
  );
}

export function FeltPicker({ compact }) {
  const [felt, setFelt, all] = useFelt();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const fileRef = useRef(null);
  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true); setErr("");
    try { await addPhoto(file); } catch (x) { setErr(x.message); }
    setBusy(false);
  };
  const onRemove = async (f) => {
    if (!confirm("Rimuovere questa foto dai tuoi sfondi?")) return;
    setErr("");
    try { await removePhoto(f); } catch (x) { setErr(x.message); }
  };
  return (
    <div>
      <div className={`felt-picker ${compact ? "compact" : ""}`} role="radiogroup" aria-label="Tappeto del tavolo">
        {all.map((f) => (
          <div className="felt-cell" key={f.k}>
            <button role="radio" aria-checked={felt.k === f.k} className={`felt-opt ${felt.k === f.k ? "on" : ""}`}
              onClick={() => setFelt(f.k)} title={f.name}>
              <span className="felt-thumb" style={f.img ? feltStyle(f) : undefined}><FeltLayer felt={f} /></span>
              <span className="felt-name">{f.name}</span>
            </button>
            {f.custom && <button className="felt-del" onClick={() => onRemove(f)} aria-label="Rimuovi questa foto">✕</button>}
          </div>
        ))}
        {CUSTOM_FELTS_ENABLED && (
          <div className="felt-cell">
            <button className="felt-opt add" onClick={() => fileRef.current?.click()} disabled={busy}>
              <span className="felt-thumb add">{busy ? "…" : "+"}</span>
              <span className="felt-name">{busy ? "Carico…" : "Tua foto"}</span>
            </button>
            <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} onChange={onFile} />
          </div>
        )}
      </div>
      {err && <p className="felt-err">{err}</p>}
      {CUSTOM_FELTS_ENABLED && !store.userId && !compact && store.customs.length > 0 && (
        <p className="felt-hint">Le tue foto sono salvate su questo dispositivo. Accedi con un account per ritrovarle ovunque.</p>
      )}
    </div>
  );
}

/* ---------------- REGOLAZIONE (profilo) ---------------- */
export function FeltEditor({ felt, onClose }) {
  const [p, setP] = useState(() => prefsFor(felt));
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const drag = useRef(null);
  const box = useRef(null);
  const set = (k) => (e) => setP((x) => ({ ...x, [k]: Number(e.target.value) }));
  const onDown = (e) => {
    if (!felt.custom) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { sx: e.clientX, sy: e.clientY, x: p.x, y: p.y };
  };
  const onMove = (e) => {
    const d = drag.current; if (!d) return;
    const r = box.current.getBoundingClientRect();
    const k = 140 / p.zoom;                                   // più è ingrandita, più fine è lo spostamento
    setP((x) => ({ ...x, x: Math.min(100, Math.max(0, d.x - ((e.clientX - d.sx) / r.width) * k)),
      y: Math.min(100, Math.max(0, d.y - ((e.clientY - d.sy) / r.height) * k)) }));
  };
  const onUp = () => { drag.current = null; };
  async function save(reset) {
    setBusy(true); setErr("");
    try { await savePrefs(felt, reset ? null : p); onClose(); } catch (x) { setErr(x.message); }
    setBusy(false);
  }
  return (
    <div className="fe-overlay" onClick={onClose}>
      <div className="fe-box" onClick={(e) => e.stopPropagation()}>
        <div className="fe-head"><b>Regola: {felt.name}</b><button onClick={onClose} aria-label="Chiudi">✕</button></div>
        <div ref={box} className={`fe-preview ${felt.custom ? "draggable" : ""}`} style={feltStyle(felt, p)}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <FeltLayer felt={felt} prefs={p} />
          <img className="fe-card" src="/cards/Khearts.jpg" alt="" draggable={false} />
          {felt.custom && <span className="fe-hint">Trascina per spostare</span>}
        </div>
        {felt.custom && (
          <label className="fe-row">Ingrandimento <span>{Math.round(p.zoom * 100)}%</span>
            <input type="range" min="0.4" max="3" step="0.05" value={p.zoom} onChange={set("zoom")} />
          </label>
        )}
        <label className="fe-row">Scurezza <span>{Math.round(p.shade * 100)}%</span>
          <input type="range" min="0" max="0.8" step="0.02" value={p.shade} onChange={set("shade")} />
        </label>
        {err && <p className="felt-err">{err}</p>}
        <div className="fe-actions">
          <button className="btn ghost" disabled={busy} onClick={() => save(true)}>Ripristina</button>
          <button className="btn primary" disabled={busy} onClick={() => save(false)}>SALVA</button>
        </div>
      </div>
    </div>
  );
}

export const FELT_CSS = `
.felt-layer { position:absolute; inset:0; z-index:-1; overflow:hidden; border-radius:inherit; pointer-events:none; }
.felt-layer img { width:100%; height:100%; display:block; object-fit:cover; user-select:none; -webkit-user-drag:none; }
.felt-layer i { position:absolute; inset:0; }
.felt-thumb { position:relative; isolation:isolate; overflow:hidden; }
.fe-overlay { position:fixed; inset:0; z-index:400; background:rgba(0,0,0,.6); display:flex; align-items:center; justify-content:center;
  padding:calc(16px + env(safe-area-inset-top)) 16px calc(16px + env(safe-area-inset-bottom)); }
.fe-box { width:min(380px,100%); max-height:100%; overflow:auto; padding:14px; border-radius:16px; background:#0e2f20;
  border:1px solid rgba(217,178,95,.4); box-shadow:0 20px 50px rgba(0,0,0,.5); }
.fe-head { display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; color:var(--gold); }
.fe-head button { background:none; border:none; color:var(--paper); font-size:18px; -webkit-appearance:none; }
.fe-preview { position:relative; isolation:isolate; overflow:hidden; aspect-ratio:3/4; max-height:46vh; margin:0 auto 12px; border-radius:16px;
  background:radial-gradient(80% 80% at 50% 45%, #16794a 0%, #0e5a34 68%, #0a3d26 100%); box-shadow:inset 0 0 60px rgba(0,0,0,.34); touch-action:none; }
.fe-preview.draggable { cursor:grab; }
.fe-card { position:absolute; left:50%; top:50%; width:22%; transform:translate(-50%,-50%) rotate(-4deg); border-radius:6px; box-shadow:0 6px 14px rgba(0,0,0,.45); pointer-events:none; }
.fe-hint { position:absolute; left:50%; bottom:10px; transform:translateX(-50%); padding:4px 10px; border-radius:999px; font-size:11.5px;
  background:rgba(0,0,0,.55); color:#fff; pointer-events:none; white-space:nowrap; }
.fe-row { display:grid; grid-template-columns:1fr auto; gap:4px 8px; font-size:13px; margin-bottom:10px; text-transform:none; letter-spacing:0; color:var(--paper); }
.fe-row span { color:var(--gold); font-variant-numeric:tabular-nums; }
.fe-row input { grid-column:1 / -1; width:100%; accent-color:var(--gold); margin:0; }
.fe-actions { display:flex; gap:8px; }
.fe-actions .btn { flex:1; padding:12px; font-size:14px; }
.felt-picker { display:grid; grid-template-columns:repeat(4,1fr); gap:10px 8px; }
.felt-cell { position:relative; }
.felt-opt { width:100%; display:flex; flex-direction:column; align-items:center; gap:5px; padding:0; background:none; border:none;
  color:var(--paper); font-size:11.5px; -webkit-appearance:none; cursor:pointer; }
.felt-thumb { width:100%; aspect-ratio:3/4; border-radius:10px; box-shadow:0 0 0 1px rgba(255,255,255,.18), inset 0 0 18px rgba(0,0,0,.35);
  background:radial-gradient(80% 80% at 50% 45%, #16794a 0%, #0e5a34 68%, #0a3d26 100%); }
.felt-thumb.add { display:grid; place-items:center; background:rgba(255,255,255,.05); box-shadow:none; border:1.5px dashed rgba(217,178,95,.6);
  color:var(--gold); font-size:26px; font-weight:300; }
.felt-opt.on .felt-thumb { box-shadow:0 0 0 2px var(--gold), 0 0 14px rgba(217,178,95,.45); }
.felt-opt.on .felt-name { color:var(--gold); font-weight:700; }
.felt-name { max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.felt-del { position:absolute; top:-7px; right:-7px; width:24px; height:24px; border-radius:50%; border:none; padding:0;
  background:#c0392b; color:#fff; font-size:11px; font-weight:700; box-shadow:0 2px 6px rgba(0,0,0,.45); -webkit-appearance:none; cursor:pointer; }
.felt-picker.compact .felt-thumb { aspect-ratio:1; }
.felt-err, .felt-hint, .felt-name { text-transform:none; letter-spacing:0; }
.felt-err { margin:8px 0 0; font-size:12.5px; color:#ffb3a6; }
.felt-hint { margin:8px 0 0; font-size:12px; color:#cfe0d4; line-height:1.4; }
`;

// avvio subito, all'apertura dell'app: dopo l'accesso le foto da ospite passano all'account senza aspettare
if (typeof window !== "undefined") start();
