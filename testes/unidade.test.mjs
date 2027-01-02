import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../ext/regras.js";
import { lerMetadados } from "../ext/metadados.js";
import { preparar, prepararReforco, prepararCorpo, prepararRoupa, LADO, LADO_REFORCO, LADO_CORPO, LADO_ROUPA } from "../ext/imagem.js";
const { decidir: decidirTudo, PADRAO, precisa, passaTriagem, verNudez, verIntima, verViolencia, I, nota, precisaReforco, maior, TEXTO, NIVEIS } = globalThis.PeneiraRegras;
const decidir = (x, nivel) => ({ ia: decidirTudo(x, { ...PADRAO, nivel }).esconder });
const buf = (s) => new TextEncoder().encode(s).buffer;

test("a marca da pessoa vence tudo", () => {
  assert.equal(decidir({ a: 9, b: 9, manual: "real", meta: "x" }, "maximo").ia, false);
  assert.equal(decidir({ a: -9, manual: "ia" }, "cauteloso").ia, true);
});
test("níveis ficam em ordem e respeitam o corte", () => {
  assert.ok(NIVEIS.cauteloso > NIVEIS.equilibrado && NIVEIS.equilibrado > NIVEIS.maximo);
  for (const n in NIVEIS) {
    const a = (Math.log(NIVEIS[n] / (1 - NIVEIS[n])) - 0.1933) / 0.552;
    assert.equal(decidir({ a: a + 0.01 }, n).ia, true);
    assert.equal(decidir({ a: a - 0.01 }, n).ia, false);
  }
});
test("a segunda rede corrige a primeira", () => {
  assert.ok(nota(3, -8) < 0.5 && nota(1, 8) > 0.98);
});
test("quando a segunda rede é pulada, o resultado já é firme em todos os níveis", () => {
  for (const n in NIVEIS) for (const [a, ia] of [[-4, false], [6.7, true]]) {
    assert.equal(precisaReforco(a), false);
    assert.equal(decidir({ a }, n).ia, ia);
  }
  assert.equal(precisaReforco(0), true);
});
test("falha na análise nunca esconde", () => assert.equal(decidir({ erro: "x" }, "maximo").ia, false));
test("texto só ajuda quando o modelo também desconfia", () => {
  assert.equal(decidir({ a: 0, b: 0, texto: "Imagem gerada por IA" }, "equilibrado").ia, true);
  assert.equal(decidir({ a: -6, b: -6, texto: "Imagem gerada por IA" }, "equilibrado").ia, false);
});
test("textos comuns não contam como IA", () => {
  for (const t of ["Maria e a praia", "Air Jordan", "foto de ianques", "aid for artists", "arte de iate"]) assert.equal(TEXTO.test(t), false, t);
  for (const t of ["#aiart", "made with AI", "criada com inteligência artificial", "Midjourney v7"]) assert.equal(TEXTO.test(t), true, t);
});
test("metadados de geradores", () => {
  assert.ok(lerMetadados(buf("…/digitalsourcetype/trainedAlgorithmicMedia…")));
  assert.ok(lerMetadados(buf("parameters\0gato\nSteps: 30, Sampler: Euler a")));
  assert.ok(lerMetadados(buf([..."Steps: 20, Sampler: DPM"].join("\0"))));
  assert.equal(lerMetadados(buf("compositeWithTrainedAlgorithmicMedia")), null, "retoque não é imagem gerada");
  assert.equal(lerMetadados(buf("foto comum Canon EOS")), null);
});
test("metadado no fim de um arquivo grande", () => {
  const b = new Uint8Array(3e6); b.set(new TextEncoder().encode("trainedAlgorithmicMedia"), 3e6 - 100);
  assert.ok(lerMetadados(b.buffer));
});
test("preparo: tamanho, cor e proporções extremas", () => {
  for (const [w, h] of [[100, 100], [900, 600], [130, 1700], [1760, 1762]]) {
    const px = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < px.length; i += 4) { px[i] = 255; px[i + 1] = 128; px[i + 3] = 255; }
    for (const [f, lado] of [[preparar, LADO], [prepararReforco, LADO_REFORCO]]) {
    const t = f(px, w, h), n = lado * lado;
    assert.equal(t.length, 3 * n);
    for (const i of [0, n - 1, n >> 1]) {
      assert.ok(Math.abs(t[i] - (1 - 0.485) / 0.229) < 1e-3);
      assert.ok(Math.abs(t[n + i] - (128 / 255 - 0.456) / 0.224) < 1e-3);
      assert.ok(Math.abs(t[2 * n + i] + 0.406 / 0.225) < 1e-3);
    }
    }
  }
});
test("escolhe a versão maior da imagem", () => {
  assert.equal(maior("https://i.pinimg.com/236x/aa/bb.jpg"), "https://i.pinimg.com/736x/aa/bb.jpg");
  assert.equal(maior("https://pbs.twimg.com/media/X?format=jpg&name=small"), "https://pbs.twimg.com/media/X?format=jpg&name=medium");
  assert.equal(maior("https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg?sqp=-oay&rs=AOn"), "https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg");
  assert.equal(maior("https://preview.redd.it/meu-titulo-v0-abc123def.jpeg?width=320&s=9"), "https://i.redd.it/abc123def.jpeg");
  assert.equal(maior("https://preview.redd.it/abc123def.png?width=320&s=9"), "https://i.redd.it/abc123def.png");
  assert.equal(maior("/a", "/p?w=1,2 320w, /m.jpg 960w, /g.jpg 2000w"), "/m.jpg");
  assert.equal(maior("/a", "/p.jpg 320w,/q.jpg 640w"), "/q.jpg");
  assert.equal(maior("/a", "/p.jpg 2x"), null);
});

// ---- filtros do corpo ----
const NADA = { ...PADRAO, ia: false };
const corpo = (o) => { const c = Array(30).fill(0); c[I.foto] = 1; for (const k in o) c[I[k]] = o[k]; return c; };
const esconde = (x, aj) => decidirTudo(x, { ...NADA, ...aj }).esconder;
const mulher = corpo({ seios: 1, genM: 0.9 }), homem = corpo({ genH: 0.95, peito: 1 });
test("de fábrica só o filtro de IA vem ligado", () => {
  assert.deepEqual(precisa(PADRAO), ["ia"]);
  assert.deepEqual(precisa(NADA), []);
  assert.deepEqual(precisa({ ...NADA, nudezH: true, violencia: true, intima: true }), ["corpo", "violencia", "roupa"]);
});
test("nudez: todos, mulher e homem", () => {
  for (const [c, m, h] of [[mulher, true, false], [homem, false, true]]) {
    assert.equal(esconde({ c }, { nudez: true }), true);
    assert.equal(esconde({ c }, { nudezM: true }), m);
    assert.equal(esconde({ c }, { nudezH: true }), h);
    assert.equal(esconde({ c }, {}), false);
    assert.equal(esconde({ c }, { violencia: true, intima: true }), false);
  }
  const costas = corpo({ bunda: 0.95 }); // não dá para saber: vale para os dois
  assert.ok(esconde({ c: costas }, { nudezM: true }) && esconde({ c: costas }, { nudezH: true }));
});
test("homem sem camisa não é nudez", () => {
  assert.equal(verNudez(corpo({ peito: 1, coberto: 0.7 })), null);
  assert.equal(verNudez(corpo({ peito: 0.9, seios: 0.7 })), null);
});
test("roupa íntima não confunde com roupa de banho", () => {
  // nua, nu, íntima M, íntima H, sangue, luta, biquíni, sunga, mulher, homem, outro, sensual
  const lingerie = [11.7, 8.7, 12.1, 8.6, 5, 4, 9, 7.1, 8.8, 7, 7.1, 0.93], biquini = [10.7, 7.5, 9.7, 5.1, 5, 4, 11.1, 6.5, 7, 6, 5.8, 0.87];
  const cueca = [9.7, 12.1, 9.4, 12.5, 5, 4, 9.6, 11.8, 6.7, 8, 7.5, 0.11], sunga = [7, 11.6, 7.8, 11.3, 5, 4, 5.7, 13.4, 3.5, 8, 6.5, 0.51];
  assert.deepEqual([lingerie, biquini, cueca, sunga].map(verIntima), [{ m: true, h: false }, null, { m: false, h: true }, null]);
  assert.ok(esconde({ r: lingerie }, { intimaM: true }) && !esconde({ r: lingerie }, { intimaH: true }) && esconde({ r: cueca }, { intima: true }));
});
test("violência: sangue, briga e arma", () => {
  for (const k of ["sangue", "agressao", "arma"]) assert.equal(esconde({ c: corpo({ [k]: 0.9 }) }, { violencia: true }), true, k);
  assert.equal(esconde({ c: mulher }, { violencia: true }), false);
});
test("parou na triagem ou deu erro: não esconde", () => {
  const tudo = { nudez: true, intima: true, violencia: true };
  for (const x of [{ c: [], r: [] }, { erro: "x" }, {}]) assert.equal(esconde(x, tudo), false);
});
test("com o filtro de IA desligado, nada de IA é escondido", () => {
  assert.equal(esconde({ a: 9, b: 9, meta: "x", url: "https://cdn.midjourney.com/a.png" }, { nudez: true }), false);
});
test("entrada das redes do corpo: faixas cinza e intervalo de -1 a 1", () => {
  const w = 300, h = 100, px = new Uint8ClampedArray(w * h * 4).fill(255), n = LADO_CORPO, t = prepararCorpo(px, w, h);
  assert.equal(t.length, 3 * n * n);
  assert.ok(Math.abs(t[0]) < 0.01 && Math.abs(t[(n >> 1) * n + 5] - 1) < 1e-3);
  assert.ok(prepararRoupa(px, w, h).every((v) => Math.abs(v - 1) < 1e-3));
});

// ---- idiomas ----
test("português e inglês têm os mesmos textos, e todo texto usado existe", () => {
  const ler = (f) => readFileSync(new URL("../ext/" + f, import.meta.url), "utf8");
  const [pt, en] = ["pt_BR", "en"].map((l) => JSON.parse(ler(`_locales/${l}/messages.json`)));
  assert.deepEqual(Object.keys(pt), Object.keys(en));
  for (const k in pt) assert.deepEqual(pt[k].message.match(/\$\d/g), en[k].message.match(/\$\d/g), k);
  const usados = [
    ...[...ler("painel.html").matchAll(/data-(?:t|dica|rotulo)="(\w+)"/g)],
    ...["painel.js", "pagina.js", "fundo.js"].flatMap((f) => [...ler(f).matchAll(/\b(?:t|getMessage)\("(\w+)"[,)]/g)]),
    ...ler("manifest.json").matchAll(/__MSG_(\w+)__/g)
  ].map((m) => m[1]);
  assert.ok(usados.length > 40);
  for (const k of usados) assert.ok(en[k], k);
  for (const b of ["trainedAlgorithmicMedia", "Steps: 30, Sampler", '"class_type": "KSampler', "Made with Google AI", "NovelAI", "Job ID: 01234567-0123-0123-0123-0123456789ab"])
    assert.ok(en["motivo_" + lerMetadados(buf(b))], b);
  const r = [{ manual: "ia" }, { c: mulher }, { c: corpo({ sangue: 1 }) }, { url: "https://cdn.midjourney.com/a.png" }, { a: 9 }, { a: 0, b: 0, texto: "#aiart" }];
  for (const x of r) { const d = decidirTudo(x, { ...PADRAO, nudez: true, violencia: true }); assert.ok(d.esconder && en["motivo_" + d.motivo], d.motivo); }
});
