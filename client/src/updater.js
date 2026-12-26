import { useEffect, useState } from "react";
import { reloadApp } from "./exitGuard.js";

// Aggiornamento automatico dell'app installata (iPhone/Android): l'app sulla Home resta
// spesso aperta in memoria e non si ricarica mai da sola. Qui si controlla, all'apertura e
// ogni volta che torna in primo piano, se sul server c'è una versione nuova (il file JS ha
// un nome diverso a ogni build). Se c'è: fuori dalla partita si ricarica subito; durante
// una partita compare un avviso «Aggiorna» (la partita si riprende da sola dopo il ricarico).
const current = () => {
  const s = document.querySelector('script[type="module"][src*="/assets/index-"]');
  return s ? new URL(s.src, location.href).pathname : null;
};

export function useUpdate() {
  const [available, setAvailable] = useState(null);   // nome del nuovo file, se c'è
  useEffect(() => {
    const mine = current();
    if (!mine) return;                                  // in sviluppo (vite dev) non serve
    let last = 0, alive = true;
    const check = async () => {
      if (Date.now() - last < 8000) return;
      last = Date.now();
      try {
        const res = await fetch(`/?_v=${Date.now()}`, { cache: "no-store" });
        const html = await res.text();
        if (!html.includes('name="ck-app"')) return;     // pagina d'attesa di Render: si riprova dopo
        const m = html.match(/\/assets\/index-[A-Za-z0-9_-]+\.js/);
        if (alive && m && m[0] !== mine) setAvailable(m[0]);
      } catch { /* offline: si riprova dopo */ }
    };
    const t = setTimeout(check, 4000);
    const iv = setInterval(check, 10 * 60 * 1000);
    const onVis = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onVis);
    return () => { alive = false; clearTimeout(t); clearInterval(iv); document.removeEventListener("visibilitychange", onVis); window.removeEventListener("focus", onVis); };
  }, []);
  return available;
}

// ricarica una sola volta per ogni versione nuova (niente cicli se la cache è lenta ad aggiornarsi)
export function reloadFor(version) {
  try {
    if (sessionStorage.getItem("ck_reloaded_for") === version) return false;
    sessionStorage.setItem("ck_reloaded_for", version);
  } catch { /* ignora */ }
  // il service worker deve prendere la pagina nuova: si chiede anche a lui di aggiornarsi
  navigator.serviceWorker?.getRegistration?.().then((r) => r?.update()).catch(() => {});
  setTimeout(reloadApp, 300);
  return true;
}
