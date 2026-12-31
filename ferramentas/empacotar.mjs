// Gera dist/chrome e dist/firefox, mais os .zip. uso: node ferramentas/empacotar.mjs
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
const raiz = resolve(import.meta.dirname, ".."), dist = join(raiz, "dist");
rmSync(dist, { recursive: true, force: true }); mkdirSync(dist);
const base = JSON.parse(readFileSync(join(raiz, "ext/manifest.json"), "utf8"));

function firefox(m) {
  const { minimum_chrome_version, cross_origin_embedder_policy, cross_origin_opener_policy, ...r } = m;
  return { ...r,
    permissions: m.permissions.filter((p) => p !== "offscreen"), // só existe no Chrome
    background: { scripts: ["fundo.js"], type: "module" },
    browser_specific_settings: { gecko: { id: "peneira@batatinhafcbatatinha-pixel.github.io", strict_min_version: "128.0", data_collection_permissions: { required: ["none"] } } } };
}
for (const [nome, manifesto] of [["chrome", base], ["firefox", firefox(base)]]) {
  const p = join(dist, nome), zip = join(dist, `censored-${nome}-${base.version}.zip`);
  cpSync(join(raiz, "ext"), p, { recursive: true });
  writeFileSync(join(p, "manifest.json"), JSON.stringify(manifesto, null, 2));
  // Os nomes um a um: com "." viram "./manifest.json", e o Firefox recusa o pacote.
  if (process.platform === "win32") execFileSync(join(process.env.SystemRoot, "System32/tar.exe"), ["-a", "-c", "-f", zip, "-C", p, ...readdirSync(p)]);
  else execFileSync("zip", ["-qr", zip, "."], { cwd: p });
  console.log(zip);
}
