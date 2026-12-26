// Conferma prima di uscire dall'app.
//  - Tasto/gesto Indietro (Android, browser): sopra la pagina c'è un passo di cronologia
//    "di guardia"; quando viene tolto si chiede conferma e, se si resta, lo si rimette.
//  - Chiusura della scheda o ricarica nel browser: avviso del browser (beforeunload).
//    Il testo di quell'avviso lo decide il browser, non si può cambiare.
// Le ricariche volute dall'app (aggiornamento, «Riprova») passano da reloadApp() e non chiedono nulla.
const MSG = "Sei sicuro di voler uscire dall’app?";
let bypass = false;
let armed = false;
let here = location.href;              // indirizzo attuale dell'app (cambia con replaceState)

export function reloadApp() {
  bypass = true;
  location.reload();
}

function arm() {
  if (armed || bypass) return;
  history.pushState({ ckGuard: true }, "", here);
  armed = true;
}

export function installExitGuard() {
  // l'app cambia indirizzo solo con replaceState: lo si segue per rimettere la guardia al posto giusto
  const replace = history.replaceState.bind(history);
  history.replaceState = (state, title, url) => {
    replace(state ?? (armed ? { ckGuard: true } : null), title, url);
    here = location.href;
  };

  // Chrome ignora col tasto Indietro i passi aggiunti senza un gesto dell'utente:
  // la guardia si mette al primo tocco (e di nuovo dopo ogni «Annulla»)
  const onGesture = () => arm();
  window.addEventListener("pointerdown", onGesture, true);
  window.addEventListener("keydown", onGesture, true);

  window.addEventListener("popstate", () => {
    if (bypass || !armed) return;
    armed = false;
    if (confirm(MSG)) {
      bypass = true;
      history.back();                  // esce davvero (nell'app installata: un altro Indietro la chiude)
    } else {
      arm();
    }
  });

  window.addEventListener("beforeunload", (e) => {
    if (bypass) return;
    e.preventDefault();
    e.returnValue = MSG;
    return MSG;
  });
}
