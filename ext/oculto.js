import { analisar, quandoOcioso } from "./motor.js";
quandoOcioso(() => window.close()); // devolve a memória do modelo
chrome.runtime.onMessage.addListener((m, _de, responder) => {
  if (m?.para !== "motor") return;
  analisar(m).then(responder, (e) => responder({ erro: String(e?.message || e) }));
  return true;
});
