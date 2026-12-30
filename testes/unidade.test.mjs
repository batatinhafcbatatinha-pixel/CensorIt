import test from "node:test";
import assert from "node:assert/strict";
import "../ext/regras.js";
import { lerMetadados } from "../ext/metadados.js";
import { preparar, prepararReforco, LADO, LADO_REFORCO } from "../ext/imagem.js";
const { decidir, nota, precisaReforco, maior, TEXTO, NIVEIS } = globalThis.PeneiraRegras;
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
