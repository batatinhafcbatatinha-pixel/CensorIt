const { PADRAO } = globalThis.PeneiraRegras;
// Português para navegador em pt-BR, inglês para todos os outros (ext/_locales).
const t = chrome.i18n.getMessage, idioma = t("idioma");
document.documentElement.lang = idioma;
for (const el of document.querySelectorAll("[data-t]")) el.textContent = t(el.dataset.t);
for (const el of document.querySelectorAll("[data-dica]")) el.title = t(el.dataset.dica);
for (const el of document.querySelectorAll("[data-rotulo]")) el.ariaLabel = t(el.dataset.rotulo);
const numero = (n) => (n || 0).toLocaleString(idioma);
const $ = (id) => document.getElementById(id);
const chaves = [...document.querySelectorAll("[data-filtro]")];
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
  for (const c of chaves) c.onchange = () => salvar({ [c.dataset.filtro]: c.checked });
  for (const n of ["nivel", "modo"]) $(n).onchange = (e) => salvar({ [n]: e.target.value });
  mostrar(); atualizar(); setInterval(atualizar, 700);
}
async function salvar(m) { aj = { ...aj, ...m }; mostrar(); await chrome.storage.local.set({ ajustes: aj }); atualizar(); }
function mostrar() {
  document.body.classList.toggle("desligado", !aj.ligado);
  $("ligado").textContent = t(aj.ligado ? "desativar" : "ativar"); $("ligado").ariaPressed = String(aj.ligado); $("borrar").checked = aj.borrar;
  for (const c of chaves) {
    const todos = /^(nudez|intima)[MH]$/.exec(c.dataset.filtro)?.[1]; // "Todos" já inclui mulher e homem
    c.disabled = !!todos && aj[todos]; c.checked = aj[c.dataset.filtro] || c.disabled;
  }
  for (const n of ["nivel", "modo"]) document.querySelector(`input[name=${n}][value=${aj[n]}]`).checked = true;
  $("campoNivel").hidden = !aj.ia;
  $("linhaSite").hidden = !site || !aj.ligado; $("site").textContent = site; $("noSite").checked = !aj.sitesFora.includes(site);
  avisar();
}
let estado; // o que a página contou por último
function avisar() {
  const e = estado;
  $("aviso").textContent = !aj.ligado ? t("avisoDesativado") : !chaves.some((c) => aj[c.dataset.filtro]) ? t("avisoSemFiltro")
    : e === undefined ? "" : !e ? t("avisoRecarregue") : aj.sitesFora.includes(site) ? t("avisoSiteFora")
    : e.espera ? t("avisoAnalisando", numero(e.espera)) : (e.vistas === 1 ? t("avisoUma") : t("avisoVarias", numero(e.vistas))) + (e.falhas ? t("avisoFalhas", numero(e.falhas)) : "");
}
// Página e segundo plano respondem cada um no seu tempo: um não espera o outro.
function atualizar() {
  chrome.runtime.sendMessage({ t: "total" }).then((n) => { $("total").textContent = numero(n); }, () => {});
  chrome.tabs.sendMessage(aba.id, { t: "estado" }, { frameId: 0 }).catch(() => null).then((e) => {
    estado = e || null;
    if (e && e.site !== site) { site = e.site; mostrar(); }
    $("pagina").textContent = numero(e?.escondidas);
    avisar();
  });
}
iniciar();
