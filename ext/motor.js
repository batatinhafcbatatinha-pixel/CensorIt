// Baixa a imagem, lê os metadados e passa pelo modelo. Roda no documento oculto (Chrome)
// ou na página de fundo (Firefox).
import * as ort from "./vendor/ort.wasm.min.mjs";
import "./regras.js";
import { abrir, preparar, prepararReforco, prepararCorpo, prepararRoupa, LADO, LADO_REFORCO, LADO_CORPO, LADO_ROUPA } from "./imagem.js";
import { lerMetadados } from "./metadados.js";

const MAX_BYTES = 25 * 1024 * 1024, MENOR = 100, OCIOSO = 3 * 60 * 1000;
const { precisaReforco, passaTriagem } = globalThis.PeneiraRegras;
const sessoes = {};
let fila = Promise.resolve(), relogio;
let aoDescansar = () => {};
export const quandoOcioso = (f) => { aoDescansar = f; };

function carregar(nome) {
  return sessoes[nome] ??= (async () => {
    ort.env.wasm.wasmPaths = new URL("./vendor/", import.meta.url).href;
    // Mais que 4 quase não ajuda. Sem isolamento (Firefox) só dá para usar um.
    ort.env.wasm.numThreads = globalThis.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
    const dados = await (await fetch(new URL(`./modelo/${nome}.onnx`, import.meta.url))).arrayBuffer();
    return ort.InferenceSession.create(new Uint8Array(dados), { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
  })().catch((e) => { delete sessoes[nome]; throw e; });
}

async function baixar(url) {
  const r = await fetch(url, { credentials: "include", cache: "force-cache", signal: AbortSignal.timeout(20000),
    headers: { accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8" } });
  if (!r.ok) throw new Error("http " + r.status);
  if (+r.headers.get("content-length") > MAX_BYTES) throw new Error("grande demais");
  return r.blob();
}

async function rodar(nome, tensor, lado) {
  const s = await carregar(nome);
  const saida = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", tensor, [1, 3, lado, lado]) }, [s.outputNames[0]]);
  return Array.from(saida[s.outputNames[0]].data, (x) => Math.round(x * 1000) / 1000);
}
async function verIA({ rgba, w, h }) {
  const [a] = await rodar("principal", preparar(rgba, w, h), LADO);
  if (!precisaReforco(a)) return { a };
  return { a, b: (await rodar("reforco", prepararReforco(rgba, w, h), LADO_REFORCO))[0] };
}
// A triagem é pequena e rápida, e dispensa as redes grandes na maioria das imagens.
async function verCorpo({ rgba, w, h }, quer) {
  const x = prepararCorpo(rgba, w, h), r = {}, tudo = quer.includes("violencia");
  const t = quer.some((q) => q === "roupa" || (q === "corpo" && !tudo)) && await rodar("triagem", x.slice(), LADO_CORPO);
  if (tudo || quer.includes("corpo")) r.c = tudo || passaTriagem(t, "corpo") ? await rodar("corpo", x, LADO_CORPO) : [];
  if (quer.includes("roupa")) r.r = passaTriagem(t, "roupa") ? [...await rodar("roupa", prepararRoupa(rgba, w, h), LADO_ROUPA), t[2]] : [];
  return r;
}
async function avaliar(im, quer, r) {
  if (quer.some((q) => q !== "ia")) Object.assign(r, await verCorpo(im, quer));
  if (quer.includes("ia") && !r.meta) Object.assign(r, await verIA(im));
  return r;
}

export async function analisar({ url, maior, base64, quer }) {
  clearTimeout(relogio);
  try {
    const blob = base64 ? new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))]) : await (maior ? baixar(maior).catch(() => baixar(url)) : baixar(url));
    if (blob.size > MAX_BYTES) throw new Error("grande demais");
    const r = {}, meta = quer.includes("ia") && lerMetadados(await blob.arrayBuffer());
    if (meta) r.meta = meta;
    if (meta && quer.length === 1) return r;
    const im = await abrir(blob);
    if (Math.min(im.largura, im.altura) < MENOR) return { ...r, pequena: true };
    const vez = fila.then(() => avaliar(im, quer, r));
    fila = vez.catch(() => {});
    return await vez;
  } finally {
    clearTimeout(relogio);
    relogio = setTimeout(async () => {
      await fila;
      for (const n in sessoes) { const s = sessoes[n]; delete sessoes[n]; await (await s).release().catch(() => {}); }
      aoDescansar();
    }, OCIOSO);
  }
}
