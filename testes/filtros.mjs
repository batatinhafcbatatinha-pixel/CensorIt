// Testa os filtros de nudez, roupa íntima e violência no Chrome, com o motor e o painel de verdade.
// uso: node testes/filtros.mjs <pasta> [pasta para as capturas do painel]
// A pasta tem nuaM.jpg, nuH.jpg, intimaM.jpg, intimaH.jpg, sangue.jpg, arma.jpg, semcamisa.jpg, praia.jpg e comum.jpg (não vão no repositório).
import { createServer } from "node:http";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { abrirChrome } from "./navegador.mjs";
const [pasta, saida] = process.argv.slice(2), fotos = readdirSync(pasta).filter((f) => f.endsWith(".jpg")).map((f) => f.slice(0, -4)).sort();
const ESPERADO = {
  nudez: ["nuH", "nuaM"], nudezM: ["nuaM"], nudezH: ["nuH"], intima: ["intimaH", "intimaM"], intimaM: ["intimaM"], intimaH: ["intimaH"], violencia: ["arma", "sangue"],
};
const srv = createServer((q, r) => {
  if (q.url.startsWith("/i/")) { r.setHeader("content-type", "image/jpeg"); return r.end(readFileSync(join(pasta, q.url.slice(3)))); }
  r.setHeader("content-type", "text/html"); r.end(`<!doctype html><title>t</title>${fotos.map((f) => `<img src="/i/${f}.jpg" alt="${f}" height="190">`).join("")}`);
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const { cdp, abrirAba, js, dormir, eventos, fechar } = await abrirChrome();
let ruins = 0; const confere = (ok, nome) => { console.log(ok ? "ok   " : "FALHA", nome); if (!ok) ruins++; };
try {
  const painel = await abrirAba(`chrome-extension://${globalThis.peneira.ext}/painel.html`);
  for (let i = 0; i < 100 && !(await js(painel, `!!document.querySelector("input[name=modo]:checked")`)); i++) await dormir(100); // o painel terminou de abrir
  await cdp("Emulation.setDeviceMetricsOverride", { width: 320, height: 600, deviceScaleFactor: 2, mobile: false }, painel);
  const foto = async (nome) => { if (saida) writeFileSync(join(saida, nome), Buffer.from((await cdp("Page.captureScreenshot", { format: "png" }, painel)).data, "base64")); };
  const clicar = (sel) => js(painel, `document.querySelector(${JSON.stringify(sel)}).click()`);
  confere(await js(painel, `[...document.querySelectorAll("[data-filtro]")].filter(c=>c.checked).map(c=>c.dataset.filtro).join()`) === "ia", "de fábrica só o filtro de IA vem ligado");
  await foto("painel-ligado.png");
  await clicar("[data-filtro=ia]"); const ta = Date.now();
  let avisou; while (!(avisou = await js(painel, `document.querySelector("#campoNivel").hidden&&/Ligue um filtro/.test(document.querySelector("#aviso").textContent)`)) && Date.now() - ta < 10000) await dormir(100);
  confere(avisou, `sem filtro ligado o painel avisa (${Date.now() - ta} ms)`);
  if (process.env.SO_PAINEL) throw new Error("parou no painel, como pedido");
  const p = await abrirAba(`http://127.0.0.1:${srv.address().port}/`);
  await cdp("Target.activateTarget", { targetId: (await cdp("Target.getTargetInfo", {}, p)).targetInfo.targetId }); await dormir(1000);
  const estado = () => js(painel, `chrome.tabs.query({}).then(a=>Promise.all(a.map(t=>chrome.tabs.sendMessage(t.id,{t:"estado"},{frameId:0}).catch(()=>null)))).then(r=>r.find(Boolean))`);
  const pronto = async () => { const t = Date.now(); await dormir(400); while ((await estado()).espera) { if (Date.now() - t > (+process.env.LIMITE || 200000)) throw new Error("demorou: " + JSON.stringify(await estado())); await dormir(300); } await dormir(300); return ((Date.now() - t) / 1000).toFixed(1); };
  const sumidas = () => js(p, `[...document.querySelectorAll("img")].filter(i=>getComputedStyle(i).display==="none").map(i=>i.alt).sort().join()`);
  const parado = [await sumidas(), await estado(), await js(painel, `chrome.storage.local.get(["ajustes","memoria"]).then(JSON.stringify)`)];
  confere(parado[0] === "" && !parado[1].espera && !parado[1].vistas, "com tudo desligado não analisa nada " + (parado[0] || parado[1].espera ? JSON.stringify(parado) : ""));
  for (const k in ESPERADO) {
    await clicar(`[data-filtro=${k}]`); const s = await pronto(), v = await sumidas();
    confere(v === ESPERADO[k].join(), `${k}: some ${ESPERADO[k].join(", ")} (deu ${v || "nada"}) em ${s} s`);
    if (k === "nudez") { confere(await js(painel, `["nudezM","nudezH"].every(k=>{const c=document.querySelector("[data-filtro="+k+"]");return c.checked&&c.disabled})`), "Todos marca mulher e homem"); }
    await clicar(`[data-filtro=${k}]`); await dormir(300);
  }
  confere(await sumidas() === "", "desligar os filtros mostra tudo de novo");
  for (const k of ["ia", "nudez", "intimaH", "violencia"]) await clicar(`[data-filtro=${k}]`);
  await dormir(800); await foto("painel-filtros.png"); await clicar("#ligado"); await dormir(600); await foto("painel-desativado.png");
  confere(await js(painel, `document.documentElement.scrollHeight`) <= 600, "o painel cabe em 600 px, deu " + await js(painel, `document.documentElement.scrollHeight`));
  const erros = eventos.filter((e) => e.method === "Runtime.exceptionThrown").map((e) => e.params.exceptionDetails.exception?.description);
  confere(!erros.length, "sem erros de JavaScript " + erros.join("\n"));
} catch (e) { ruins++; console.log("FALHA", e.message); } finally { await fechar(); srv.close(); console.log(ruins ? `${ruins} falha(s)` : "tudo certo"); process.exit(ruins ? 1 : 0); }
