// Teste no Firefox, com um perfil descartável. Rode ferramentas/empacotar.mjs antes.
// uso: FIREFOX=caminho/firefox.exe node testes/firefox.mjs <pasta com ia*.jpg e real*.jpg> [pasta para a captura]
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { connect } from "node:net";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const [pasta, saida] = process.argv.slice(2);
const ADDON = process.env.PACOTE || resolve(import.meta.dirname, "../dist", readdirSync(resolve(import.meta.dirname, "../dist")).find((f) => /^censored-firefox.*zip$/.test(f)));
const fotos = readdirSync(pasta), IA = fotos.filter((f) => f.startsWith("ia")).slice(0, 3), REAL = fotos.filter((f) => f.startsWith("real")).slice(0, 3);
const srv = createServer((q, r) => {
  if (q.url.startsWith("/i/")) { r.setHeader("content-type", "image/jpeg"); return r.end(readFileSync(join(pasta, q.url.slice(3)))); }
  r.setHeader("content-type", "text/html"); r.setHeader("content-security-policy", "default-src 'none'; img-src 'self'");
  r.end("<!doctype html><title>t</title>" + [...IA, ...REAL].map((f) => `<img src="/i/${f}" alt="${f}" width="300">`).join(" "));
});
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const perfil = mkdtempSync(join(tmpdir(), "peneira-ff-"));
writeFileSync(join(perfil, "user.js"), `user_pref("marionette.port", 28281);user_pref("browser.shell.checkDefaultBrowser", false);user_pref("datareporting.policy.dataSubmissionEnabled", false);user_pref("app.update.enabled", false);`);
const ff = spawn(process.env.FIREFOX, ["-headless", "-marionette", "-no-remote", "-profile", perfil], { stdio: "ignore" });
const dormir = (t) => new Promise((ok) => setTimeout(ok, t));
let s, ruins = 0, n = 0, buf = Buffer.alloc(0); const espera = new Map();
const cmd = (nome, p = {}) => new Promise((ok, ruim) => { const id = ++n; espera.set(id, [ok, ruim]); const t = Buffer.from(JSON.stringify([0, id, nome, p])); s.write(t.length + ":"); s.write(t); });
const js = async (script) => (await cmd("WebDriver:ExecuteScript", { script, args: [] })).value;
try {
  for (let i = 0; ; i++) {
    try { s = await new Promise((ok, ruim) => { const c = connect(28281, "127.0.0.1", () => ok(c)); c.on("error", ruim); }); break; } catch (e) { if (i > 200) throw e; await dormir(500); }
  }
  s.on("error", () => {});
  s.on("data", (d) => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      const i = buf.indexOf(58); if (i < 0) return;
      const t = +buf.subarray(0, i); if (buf.length < i + 1 + t) return;
      const m = JSON.parse(buf.subarray(i + 1, i + 1 + t)); buf = buf.subarray(i + 1 + t);
      if (Array.isArray(m)) { const p = espera.get(m[1]); m[2] ? p[1](new Error(m[2].message)) : p[0](m[3]); }
    }
  });
  const sessao = await cmd("WebDriver:NewSession", {});
  console.log("Firefox", sessao.capabilities.browserVersion);
  await cmd("Addon:Install", { path: ADDON, temporary: true }); await dormir(1500);
  const t0 = Date.now();
  await cmd("WebDriver:Navigate", { url: `http://127.0.0.1:${srv.address().port}/` });
  while (await js(`return document.querySelectorAll('[data-peneira=sumir]').length`) < 3 && Date.now() - t0 < (+process.env.LIMITE || 240000)) await dormir(500);
  console.log(`3 escondidas em ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await dormir(+process.env.SOBRA || 40000); // dá tempo de analisar também as reais
  const marcadas = await js(`return [...document.querySelectorAll('[data-peneira]')].map(e=>e.alt).sort()`);
  const certo = JSON.stringify(marcadas) === JSON.stringify([...IA].sort());
  console.log(certo ? "ok    só as de IA sumiram" : "FALHA escondidas: " + marcadas); if (!certo) ruins++;
  const fundo = await js(`return getComputedStyle(document.querySelector('img')).display`);
  console.log((fundo === "none") ? "ok    estilo aplicado com CSP rígida" : "FALHA estilo " + fundo); if (fundo !== "none") ruins++;
  if (saida) writeFileSync(join(saida, "firefox.png"), Buffer.from((await cmd("WebDriver:TakeScreenshot", { full: false })).value, "base64"));
} catch (e) { ruins++; console.log("FALHA", e.message); } finally {
  await Promise.race([s && cmd("Marionette:Quit", { flags: ["eForceQuit"] }).catch(() => {}), dormir(4000)]); ff.kill(); srv.close(); await dormir(1500);
  try { rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch {}
  process.exit(ruins ? 1 : 0);
}
