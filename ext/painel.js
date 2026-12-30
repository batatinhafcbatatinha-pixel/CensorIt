const { PADRAO } = globalThis.PeneiraRegras;
const $ = (id) => document.getElementById(id);
const EXPLICA = {
  cauteloso: "Só esconde quando há muita certeza. Deixa passar mais.",
  equilibrado: "Pega a maioria e erra pouco com foto real.",
  maximo: "Pega o máximo. Esconde mais fotos reais."
};
let aj, aba, site = "";

async function iniciar() {
  aj = { ...PADRAO, ...(await chrome.storage.local.get("ajustes")).ajustes };
  [aba] = await chrome.tabs.query({ active: true, currentWindow: true });
  // O Firefox deixa a pessoa negar o acesso às páginas: sem ele nada funciona.
  const acesso = { origins: ["<all_urls>"] };
  $("permitir").hidden = await chrome.permissions.contains(acesso);
  $("permitir").onclick = async () => { $("permitir").hidden = await chrome.permissions.request(acesso); };
  $("ligado").onclick = () => salvar({ ligado: !aj.ligado });
  $("borrar").onchange = (e) => salvar({ borrar: e.target.checked });
  $("noSite").onchange = (e) => salvar({ sitesFora: e.target.checked ? aj.sitesFora.filter((s) => s !== site) : [...aj.sitesFora, site] });
  for (const n of ["nivel", "modo"]) $(n).onchange = (e) => salvar({ [n]: e.target.value });
  mostrar(); await atualizar(); setInterval(atualizar, 700);
}
async function salvar(m) { aj = { ...aj, ...m }; await chrome.storage.local.set({ ajustes: aj }); mostrar(); atualizar(); }
function mostrar() {
  $("ligado").textContent = aj.ligado ? "Desativar" : "Ativar"; $("ligado").ariaPressed = String(aj.ligado); $("borrar").checked = aj.borrar;
  for (const n of ["nivel", "modo"]) document.querySelector(`input[name=${n}][value=${aj[n]}]`).checked = true;
  $("explica").textContent = EXPLICA[aj.nivel];
  $("linhaSite").hidden = !site || !aj.ligado; $("site").textContent = site; $("noSite").checked = !aj.sitesFora.includes(site);
}
async function atualizar() {
  const e = await chrome.tabs.sendMessage(aba.id, { t: "estado" }, { frameId: 0 }).catch(() => null);
  if (e && e.site !== site) { site = e.site; mostrar(); }
  const n = e?.escondidas || 0;
  $("pagina").textContent = n.toLocaleString("pt-BR");
  $("total").textContent = ((await chrome.runtime.sendMessage({ t: "total" }).catch(() => 0)) || 0).toLocaleString("pt-BR");
  $("aviso").textContent = !aj.ligado ? "Desativada em todos os sites" : !e ? "Recarregue a página para começar" : aj.sitesFora.includes(site) ? "Desativada neste site"
    : e.espera ? `Analisando, faltam ${e.espera}` : `${e.vistas} ${e.vistas === 1 ? "imagem analisada" : "imagens analisadas"}` + (e.falhas ? `, ${e.falhas} sem acesso` : "");
  desenhar(n);
}
// A peneira: cada imagem escondida nesta página tapa um furo.
function desenhar(n) {
  const c = $("furos").getContext("2d"), P = 32; let i = 0;
  c.clearRect(0, 0, 640, 144); c.fillStyle = "#1d1d1b";
  for (let y = P / 2 - 4; y < 144; y += P) for (let x = P / 2; x < 640; x += P) {
    c.beginPath(); c.arc(x, y + 4, i++ < n ? 13 : 5, 0, 7); c.fill();
  }
}
iniciar();
