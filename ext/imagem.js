// Preparo das imagens igual ao do treino de cada rede (mesma conta do Pillow).
export const LADO = 384, CURTO = 440, LADO_REFORCO = 256, LADO_CORPO = 256, LADO_ROUPA = 224;
const MEDIA = [0.485, 0.456, 0.406], DESVIO = [0.229, 0.224, 0.225];

const triangulo = (x) => Math.max(0, 1 - Math.abs(x));
const cubico = (x) => { // a = -0.5, como o BICUBIC do Pillow
  x = Math.abs(x);
  return x < 1 ? (1.5 * x - 2.5) * x * x + 1 : x < 2 ? ((-0.5 * x + 2.5) * x - 4) * x + 2 : 0;
};
function pesos(origem, destino, inicio, n, nucleo, alcance) {
  const escala = origem / destino, f = Math.max(1, escala), saida = [];
  for (let i = 0; i < n; i++) {
    const c = (i + inicio + 0.5) * escala;
    const a = Math.max(0, Math.trunc(c - f * alcance + 0.5)), b = Math.min(origem, Math.trunc(c + f * alcance + 0.5));
    const w = new Float32Array(b - a);
    let soma = 0;
    for (let k = a; k < b; k++) soma += w[k - a] = nucleo((k + 0.5 - c) / f);
    for (let k = 0; k < w.length; k++) w[k] /= soma;
    saida.push({ a, w });
  }
  return saida;
}

function reduzir(rgba, w, px, py, lado, media = MEDIA, desvio = DESVIO) {
  const y0 = py[0].a, y1 = py[lado - 1].a + py[lado - 1].w.length;
  const meio = new Float32Array((y1 - y0) * lado * 3);
  for (let y = y0; y < y1; y++) for (let x = 0; x < lado; x++) {
    const { a, w: p } = px[x];
    let r = 0, g = 0, b = 0, q = (y * w + a) * 4;
    for (let i = 0; i < p.length; i++, q += 4) { r += rgba[q] * p[i]; g += rgba[q + 1] * p[i]; b += rgba[q + 2] * p[i]; }
    const o = ((y - y0) * lado + x) * 3;
    meio[o] = r; meio[o + 1] = g; meio[o + 2] = b;
  }
  const s = new Float32Array(3 * lado * lado), area = lado * lado;
  for (let y = 0; y < lado; y++) {
    const { a, w: p } = py[y];
    for (let x = 0; x < lado; x++) for (let c = 0; c < 3; c++) {
      let v = 0;
      for (let i = 0; i < p.length; i++) v += meio[((a - y0 + i) * lado + x) * 3 + c] * p[i];
      v = Math.min(255, Math.max(0, v)); // o cúbico passa um pouco dos limites
      s[c * area + y * lado + x] = (v / 255 - media[c]) / desvio[c];
    }
  }
  return s;
}

// Rede de roupa: a imagem inteira espremida em 224 por 224, de -1 a 1.
export function prepararRoupa(rgba, w, h) {
  const n = LADO_ROUPA, meio = [0.5, 0.5, 0.5];
  return reduzir(rgba, w, pesos(w, n, 0, n, cubico, 2), pesos(h, n, 0, n, cubico, 2), n, meio, meio);
}
// Triagem e rede do corpo: a imagem inteira em 256 por 256, com faixas cinza no que sobrar. Vai de -1 a 1.
export function prepararCorpo(rgba, w, h) {
  const n = LADO_CORPO, k = n / Math.max(w, h), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
  const px = pesos(w, W, 0, W, cubico, 2), py = pesos(h, H, 0, H, cubico, 2);
  const x0 = (n - W) >> 1, y0 = (n - H) >> 1, area = n * n, s = new Float32Array(3 * area).fill(128 / 127.5 - 1);
  const meio = new Float32Array(h * W * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) {
    const { a, w: p } = px[x]; let r = 0, g = 0, b = 0, q = (y * w + a) * 4;
    for (let i = 0; i < p.length; i++, q += 4) { r += rgba[q] * p[i]; g += rgba[q + 1] * p[i]; b += rgba[q + 2] * p[i]; }
    const o = (y * W + x) * 3; meio[o] = r; meio[o + 1] = g; meio[o + 2] = b;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) {
    const { a, w: p } = py[y]; let v = 0;
    for (let i = 0; i < p.length; i++) v += meio[((a + i) * W + x) * 3 + c] * p[i];
    s[c * area + (y + y0) * n + x + x0] = Math.min(255, Math.max(0, v)) / 127.5 - 1;
  }
  return s;
}

// Rede principal: lado menor em 440 e recorte central de 384. Devolve [3, 384, 384].
export function preparar(rgba, w, h) {
  const k = CURTO / Math.min(w, h);
  const W = Math.max(CURTO, Math.round(w * k)), H = Math.max(CURTO, Math.round(h * k));
  return reduzir(rgba, w, pesos(w, W, (W - LADO) >> 1, LADO, triangulo, 1), pesos(h, H, (H - LADO) >> 1, LADO, triangulo, 1), LADO);
}
// Rede de reforço: a imagem inteira espremida em 256 por 256.
export function prepararReforco(rgba, w, h) {
  const n = LADO_REFORCO;
  return reduzir(rgba, w, pesos(w, n, 0, n, cubico, 2), pesos(h, n, 0, n, cubico, 2), n);
}

const MAIOR_LADO = 1320; // acima disso o canvas reduz antes, para não gastar memória à toa

export async function abrir(blob) {
  const bmp = await createImageBitmap(blob);
  try {
    const { width, height } = bmp;
    const k = Math.min(1, MAIOR_LADO / Math.min(width, height));
    const w = Math.max(1, Math.round(width * k)), h = Math.max(1, Math.round(height * k));
    if (w * h > 16e6) throw new Error("comprida demais");
    const ctx = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, w, h);
    return { rgba: ctx.getImageData(0, 0, w, h).data, w, h, largura: width, altura: height };
  } finally { bmp.close(); }
}
