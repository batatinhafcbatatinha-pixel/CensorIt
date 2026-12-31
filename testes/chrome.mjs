// Teste de ponta a ponta no Chrome instalado, com um perfil descartável.
// uso: node testes/chrome.mjs <pasta com ia*.jpg e real*.jpg> [pasta para as capturas]
import { createServer } from "node:http";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { abrirChrome } from "./navegador.mjs";

const [pasta, saida] = process.argv.slice(2);
const fotos = readdirSync(pasta), IA = fotos.filter((f) => f.startsWith("ia")), REAL = fotos.filter((f) => f.startsWith("real"));
const img = (f, x = "") => `<img src="/i/${f}" alt="${f}" width="300" ${x}>`;
const pagina = `<!doctype html><title>t</title><style nonce="a">body{margin:0;display:flex;flex-wrap:wrap;gap:6px}#bg{width:300px;height:300px;background-size:cover}</style>
${[...IA.slice(0, 3), ...REAL.slice(0, 3)].map((f) => img(f)).join("")}
<div id="bg" style="background-image:url('/i/${IA[3]}')"></div><div id="moldura" style="padding:20px"><a><img alt="m" src="/i/${IA[6]}" width="200"></a></div><x-aberto></x-aberto><x-fechado></x-fechado><img id="troca" src="/i/${REAL[3]}" width="300"><img id="quebrada" src="/i/nao.jpg" width="200" height="200">
<div style="height:4000px;width:100%"></div><img id="longe" src="/i/${IA[2]}?longe" width="300">
<script nonce="a">for(const[n,m,f]of[["x-aberto","open","${IA[4]}"],["x-fechado","closed","${IA[5]}"]])customElements.define(n,class extends HTMLElement{constructor(){super();const r=this.attachShadow({mode:m});const i=new Image(300);i.src='/i/'+f;r.append(i);this.img=i}})</script>`;
const srv = createServer((q, r) => {
  if (q.url.startsWith("/i/")) {
    try { const b = readFileSync(join(pasta, q.url.slice(3).split("?")[0])); r.setHeader("content-type", "image/jpeg"); return r.end(b); } catch { r.statusCode = 404; return r.end(); }
  }
  r.setHeader("content-type", "text/html; charset=utf-8");
  r.setHeader("content-security-policy", "default-src 'none'; img-src 'self'; script-src 'nonce-a'; style-src-elem 'nonce-a'; style-src-attr 'unsafe-inline'; require-trusted-types-for 'script'");
  r.end(pagina);
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const URLP = `http://127.0.0.1:${srv.address().port}/`;

const { cdp, abrirAba, js, dormir, eventos, fechar } = await abrirChrome();
const ate = async (s, e, ms, nome) => { const t = Date.now(); for (;;) { if (await js(s, e)) return Date.now() - t; if (Date.now() - t > ms) throw new Error("tempo esgotado: " + nome); await dormir(300); } };
const foto = async (s, nome) => { if (saida) writeFileSync(join(saida, nome), Buffer.from((await cdp("Page.captureScreenshot", { format: "png" }, s)).data, "base64")); };
let ruins = 0;
const confere = (ok, nome) => { console.log(ok ? "ok   " : "FALHA", nome); if (!ok) ruins++; };

try {
  const { ext } = globalThis.peneira;
  const painel = await abrirAba(`chrome-extension://${ext}/painel.html`);
  const ajustar = (o) => js(painel, `chrome.storage.local.get("ajustes").then(g=>chrome.storage.local.set({ajustes:{...g.ajustes,...${JSON.stringify(o)}}}))`);
  await ate(painel, `!!document.querySelector("input[name=modo]:checked")`, 20000, "abrir o painel");
  confere(await js(painel, `document.querySelector("input[name=modo]:checked").value`) === "sumir", "padrão de fábrica: tirar da página");
  await ajustar({ modo: "cobrir" });
  const t0 = Date.now();
  const p = await abrirAba(URLP);
  await cdp("Target.activateTarget", { targetId: (await cdp("Target.getTargetInfo", {}, p)).targetInfo.targetId });
  const guardados = () => js(painel, `chrome.storage.local.get("memoria").then(g=>(g.memoria||[]).map(x=>x[1]))`);
  let g, antes = 0; while ((g = await guardados()).length < 11) {
    if (process.env.TEMPOS && g.length !== antes) { antes = g.length; console.log(`     ${antes} gravadas aos ${((Date.now() - t0) / 1000).toFixed(0)} s`); }
    if (Date.now() - t0 > (+process.env.LIMITE || 100000)) {
      await foto(p, "travou.png");
      throw new Error(`só analisou ${g.length}: ${JSON.stringify(g)} ` + await js(p, `JSON.stringify([...document.images].map(i=>[i.alt||i.id,i.complete,i.naturalWidth,i.getBoundingClientRect().top|0,i.dataset.peneira]))+document.hidden`)
        + await js(painel, `chrome.tabs.query({}).then(a=>Promise.all(a.map(t=>chrome.tabs.sendMessage(t.id,{t:"estado"}).catch(e=>String(e))))).then(JSON.stringify)`) + eventos.filter((e) => e.method === "Runtime.exceptionThrown").map((e) => e.params.exceptionDetails.exception?.description));
    }
    await dormir(500);
  }
  console.log(`11 imagens em ${((Date.now() - t0) / 1000).toFixed(1)} s, contando abrir o modelo`);
  await dormir(500);
  const est = (sel) => js(p, `document.querySelector(${JSON.stringify(sel)}).getAttribute("data-peneira")`);
  for (const f of IA.slice(0, 3)) confere(await est(`img[alt="${f}"]`) === "cobrir", "IA coberta: " + f);
  for (const f of REAL.slice(0, 3)) confere(await est(`img[alt="${f}"]`) === null, "real à mostra: " + f);
  confere(await est("#bg") === "cobrir", "imagem de fundo CSS");
  confere(await js(p, `getComputedStyle(document.querySelector("#bg")).backgroundImage.startsWith("linear")`), "estilo aplicado com CSP rígida");
  confere(await js(p, `document.querySelector("x-aberto").img.dataset.peneira==="cobrir"`), "shadow DOM aberto");
  confere(await js(p, `document.querySelector("x-fechado").img.dataset.peneira==="cobrir"&&getComputedStyle(document.querySelector("x-fechado").img).backgroundImage.startsWith("linear")`), "shadow DOM fechado");
  confere(await est("#longe") === null, "não gasta tempo com imagem longe da tela");
  await foto(p, "pagina.png");
  const total = () => js(painel, `chrome.runtime.sendMessage({t:"total"})`);
  confere(await total() === 7, "total desde a instalação: 7 (deu " + await total() + ")");

  await js(p, `document.querySelector("#troca").src="/i/${IA[3]}";1`); await dormir(1200);
  confere(await est("#troca") === "cobrir", "imagem trocada na página é reavaliada");
  await js(p, `document.querySelector("#troca").src="/i/${REAL[3]}";1`); await dormir(1200);
  confere(await est("#troca") === null, "voltou para a real: descobre");
  console.log("     rolagem:", await js(p, `document.querySelector("#longe").scrollIntoView();1`) && await ate(p, `document.querySelector("#longe").dataset.peneira==="cobrir"`, 30000, "longe"), "ms");
  confere(true, "imagem longe é analisada ao rolar");
  await js(p, `scrollTo(0,0);1`); await dormir(500);

  const q = await js(p, `(()=>{const r=document.querySelector('img[alt="${IA[0]}"]').getBoundingClientRect();return[r.x,r.y]})()`);
  await cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: q[0] + 90, y: q[1] + 90 }, p); await dormir(300);
  await foto(p, "mostrar.png");
  await cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: q[0] + 30, y: q[1] + 24 }, p);
  for (const type of ["mousePressed", "mouseReleased"]) await cdp("Input.dispatchMouseEvent", { type, x: q[0] + 30, y: q[1] + 24, button: "left", clickCount: 1 }, p);
  await dormir(500);
  confere(await est(`img[alt="${IA[0]}"]`) === null, "botão Mostrar revela");
  confere(await total() === 7, "engano desfeito sai do total (deu " + await total() + ")");
  await cdp("Page.reload", {}, p); const tc = Date.now();
  await ate(p, `document.querySelector('img[alt="${IA[1]}"]')?.dataset.peneira==="cobrir"`, 15000, "recarregar");
  console.log("     segunda visita:", Date.now() - tc, "ms"); await dormir(800);
  confere(await est(`img[alt="${IA[0]}"]`) === null, "a escolha continua depois de recarregar");
  await ajustar({ modo: "sumir" }); await dormir(400);
  confere(await js(p, `getComputedStyle(document.querySelector('img[alt="${IA[1]}"]')).display==="none"`), "modo tirar da página");
  confere(await js(p, `getComputedStyle(document.querySelector("#moldura")).display==="none"&&getComputedStyle(document.body).display!=="none"`), "a moldura vazia some junto");
  await foto(p, "sumir.png");
  confere(await total() === 7, "recarregar não conta de novo (deu " + await total() + ")");
  await ajustar({ modo: "cobrir", ligado: false }); await dormir(400);
  confere(await js(p, `!document.querySelector("[data-peneira]")`), "desligar mostra tudo");
  await ajustar({ ligado: true }); await dormir(400);
  confere(await js(p, `getComputedStyle(document.querySelector("#moldura")).display!=="none"`) && await est(`img[alt="${IA[1]}"]`) === "cobrir", "religar esconde de novo");
  await ajustar({ sitesFora: ["127.0.0.1"] }); await dormir(400);
  confere(await js(p, `!document.querySelector("[data-peneira]")`), "desligar só neste site");
  await ajustar({ sitesFora: [], borrar: true }); await js(p, `const n=new Image(300);n.id="nova";n.src="/i/${REAL[4]}?n";document.body.prepend(n);1`);
  await ate(p, `document.querySelector("#nova").dataset.peneira==="espera"`, 4000, "borrar");
  await ate(p, `!document.querySelector("#nova").dataset.peneira`, 30000, "tirar o borrão");
  confere(true, "borrar até analisar, e tirar o borrão da real"); await ajustar({ borrar: false });
  await cdp("Emulation.setDeviceMetricsOverride", { width: 320, height: 600, deviceScaleFactor: 2, mobile: false }, painel);
  await ajustar({ sitesFora: [] }); await foto(painel, "painel.png");
  const erros = eventos.filter((e) => e.method === "Runtime.exceptionThrown").map((e) => e.params.exceptionDetails.exception?.description);
  confere(!erros.length, "sem erros de JavaScript " + erros.join("\n"));
} catch (e) { ruins++; console.log("FALHA", e.message); } finally {
  await fechar(); srv.close();
  console.log(ruins ? `${ruins} falha(s)` : "tudo certo"); process.exit(ruins ? 1 : 0);
}
