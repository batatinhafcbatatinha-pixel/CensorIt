// Abre o Chrome instalado com um perfil descartável e a extensão carregada, sem dependências.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const EXT = resolve(import.meta.dirname, "../ext");
const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";

export async function abrirChrome() {
  const perfil = mkdtempSync(join(tmpdir(), "peneira-"));
  const cr = spawn(CHROME, ["--remote-debugging-pipe", "--enable-unsafe-extension-debugging", `--user-data-dir=${perfil}`, "--no-first-run",
    "--no-default-browser-check", "--disable-sync", "--window-size=1300,1000", ...(process.env.JANELA ? ["--window-position=-3000,0"] : ["--headless=new"]), ...(process.env.OPCOES || "").split(" ").filter(Boolean), "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  let id = 0, resto = ""; const espera = new Map(), eventos = [];
  cr.stdio[4].on("data", (d) => {
    resto += d; let i;
    while ((i = resto.indexOf("\0")) >= 0) {
      const m = JSON.parse(resto.slice(0, i)); resto = resto.slice(i + 1);
      if (m.id) { const p = espera.get(m.id); espera.delete(m.id); m.error ? p[1](new Error(JSON.stringify(m.error))) : p[0](m.result); } else eventos.push(m);
    }
  });
  const cdp = (method, params = {}, sessionId) => new Promise((ok, ruim) => { espera.set(++id, [ok, ruim]); cr.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0"); });
  const dormir = (t) => new Promise((ok) => setTimeout(ok, t));
  const abrirAba = async (url) => {
    const { targetId } = await cdp("Target.createTarget", { url });
    const { sessionId } = await cdp("Target.attachToTarget", { targetId, flatten: true });
    await cdp("Runtime.enable", {}, sessionId);
    return sessionId;
  };
  const js = async (s, expression) => {
    const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, s);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const { id: ext } = await cdp("Extensions.loadUnpacked", { path: EXT });
  globalThis.peneira = { ext };
  await dormir(1500);
  const fechar = async () => {
    cdp("Browser.close").catch(() => {});
    await Promise.race([new Promise((ok) => cr.on("exit", ok)), dormir(6000)]); cr.kill();
    try { rmSync(perfil, { recursive: true, force: true, maxRetries: 8, retryDelay: 400 }); } catch {}
  };
  return { cdp, abrirAba, js, dormir, eventos, fechar };
}
