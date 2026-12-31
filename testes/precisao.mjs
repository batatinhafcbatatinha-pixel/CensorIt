// Mede acerto e velocidade no Chrome, com o motor da própria extensão.
// uso: node testes/precisao.mjs <pasta com meta.json {arquivo: {ai, set}} e as imagens> <saida.json> [máximo]
// Continua de onde parou se a saída já existir.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { abrirChrome } from "./navegador.mjs";
import "../ext/regras.js";
const { nota, NIVEIS } = globalThis.PeneiraRegras;
const [pasta, saida, max = 1e9] = process.argv.slice(2);
const meta = JSON.parse(readFileSync(join(pasta, "meta.json"))), r = existsSync(saida) ? JSON.parse(readFileSync(saida)) : {};
const srv = createServer((q, s) => { s.setHeader("content-type", "image/jpeg"); s.end(readFileSync(join(pasta, q.url.slice(1)))); });
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const { abrirAba, js, dormir, fechar } = await abrirChrome();
try {
  const p = await abrirAba(`chrome-extension://${globalThis.peneira.ext}/painel.html`); await dormir(800);
  for (const f of Object.keys(meta).sort().filter((f) => !r[f]).slice(0, +max)) {
    r[f] = JSON.parse(await js(p, `import(chrome.runtime.getURL("motor.js")).then(async m=>{const t=performance.now();const r=await m.analisar({url:"http://127.0.0.1:${srv.address().port}/${f}",quer:["ia"]});return JSON.stringify({...r,ms:Math.round(performance.now()-t)})})`));
    writeFileSync(saida, JSON.stringify(r));
  }
} catch (e) { console.log("ERRO", e.message); } finally { await fechar(); srv.close(); }
const L = Object.entries(r).filter(([, v]) => "a" in v || v.meta).map(([f, v]) => ({ ia: meta[f].ai, n: v.meta ? 1 : nota(v.a, v.b), ms: v.ms, b: v.b, f }));
const I = L.filter((x) => x.ia), R = L.filter((x) => !x.ia), med = (a) => a.map((x) => x.ms).sort((x, y) => x - y)[a.length >> 1];
console.log(`${L.length} de ${Object.keys(meta).length} imagens. Tempo mediano: real ${med(R)} ms, IA ${med(I)} ms. Segunda rede usada em ${L.filter((x) => x.b !== undefined).length}`);
for (const n in NIVEIS) { const e = R.filter((x) => x.n >= NIVEIS[n]); console.log(n.padEnd(12), `pega ${I.filter((x) => x.n >= NIVEIS[n]).length}/${I.length} de IA, esconde por engano ${e.length}/${R.length}`, e.map((x) => x.f).join(" ")); }
process.exit(0);
