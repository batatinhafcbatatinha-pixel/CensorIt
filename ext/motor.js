// Baixa a imagem, lê os metadados e passa pelo modelo. Roda no documento oculto (Chrome)
// ou na página de fundo (Firefox).
import * as ort from "./vendor/ort.wasm.min.mjs";
import "./regras.js";
import { abrir, preparar, prepararReforco, LADO, LADO_REFORCO } from "./imagem.js";
import { lerMetadados } from "./metadados.js";

const MAX_BYTES = 25 * 1024 * 1024, MENOR = 100, OCIOSO = 3 * 60 * 1000;
const { precisaReforco } = globalThis.PeneiraRegras;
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
  const entrada = { pixel_values: new ort.Tensor("float32", tensor, [1, 3, lado, lado]) };
  if (s.inputNames.includes("video")) entrada.video = new ort.Tensor("bool", [false], [1]);
  const saida = await s.run(entrada, ["logits"]);
  return Math.round(saida.logits.data[0] * 1000) / 1000;
}
async function avaliar({ rgba, w, h }) {
  const a = await rodar("principal", preparar(rgba, w, h), LADO);
  if (!precisaReforco(a)) return { a };
  return { a, b: await rodar("reforco", prepararReforco(rgba, w, h), LADO_REFORCO) };
}

export async function analisar({ url, maior, base64 }) {
  clearTimeout(relogio);
  try {
    const blob = base64 ? new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))]) : await (maior ? baixar(maior).catch(() => baixar(url)) : baixar(url));
    if (blob.size > MAX_BYTES) throw new Error("grande demais");
    const meta = lerMetadados(await blob.arrayBuffer());
    if (meta) return { meta };
    const im = await abrir(blob);
    if (Math.min(im.largura, im.altura) < MENOR) return { pequena: true };
    const vez = fila.then(() => avaliar(im));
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
