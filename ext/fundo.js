// Recebe os pedidos das páginas, guarda os resultados e repassa ao motor.
import "./regras.js";
const { PADRAO } = globalThis.PeneiraRegras;
const LIMITE = 6000;

// ---- memória dos resultados (só um resumo numérico do endereço, nunca o endereço) ----
let memoria; // Map: chave -> { a, b } notas das redes | { m: metadado } | { p: 1 }
let marcas;  // chave -> "ia" | "real"
let contadas; // imagens que já entraram no total, para não contar a mesma duas vezes
let total;
const pronto = chrome.storage.local.get(["memoria", "marcas", "contadas", "total"]).then((g) => {
  contadas = new Set(g.contadas || []); total = g.total || 0;
  memoria = new Map(g.memoria || []);
  marcas = g.marcas || {};
});
let salvando;
function salvar() {
  salvando ??= setTimeout(() => { salvando = null; chrome.storage.local.set({ memoria: [...memoria], contadas: [...contadas].slice(-20000), total }); }, 1500);
}
export function chave(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

// ---- motor ----
let abrindo;
async function motor(pedido) {
  if (!chrome.offscreen) return (await import("./motor.js")).analisar(pedido); // Firefox
  for (let t = 0; ; t++) {
    try {
      if (!(await chrome.offscreen.hasDocument())) {
        abrindo ??= chrome.offscreen.createDocument({
          url: "oculto.html", reasons: ["WORKERS"], justification: "Rodar o modelo que reconhece imagens de IA neste computador."
        }).finally(() => { abrindo = null; });
        await abrindo;
      }
      const r = await chrome.runtime.sendMessage({ para: "motor", ...pedido });
      if (r) return r;
      throw new Error("motor sem resposta");
    } catch (e) {
      if (t >= 2) throw e;
      await new Promise((ok) => setTimeout(ok, 300));
    }
  }
}

const andamento = new Map(); // a mesma imagem pedida por duas abas é analisada uma vez só
async function ver({ url, maior, base64 }) {
  await pronto;
  const k = chave(url), manual = marcas[k];
  if (manual) return { manual };
  const g = memoria.get(k);
  if (g) return { a: g.a, b: g.b, meta: g.m, pequena: !!g.p };
  if (!andamento.has(k)) andamento.set(k, motor({ url, maior, base64 }).then((r) => {
    if (!r.erro) {
      memoria.set(k, r.meta ? { m: r.meta } : r.pequena ? { p: 1 } : { a: r.a, b: r.b });
      if (memoria.size > LIMITE) for (const v of memoria.keys()) { memoria.delete(v); if (memoria.size <= LIMITE * 0.9) break; }
      salvar();
    }
    return r;
  }).finally(() => andamento.delete(k)));
  return andamento.get(k);
}

async function escondeu(url) {
  await pronto;
  const k = chave(url);
  if (contadas.has(k)) return;
  contadas.add(k); total++;
  salvar();
}

async function marcar(url, valor) {
  await pronto;
  const k = chave(url);
  marcas[k] = valor;
  if (valor === "real" && contadas.delete(k)) { total--; salvar(); } // era engano: sai do total
  await chrome.storage.local.set({ marcas });
}

chrome.runtime.onMessage.addListener((m, de, responder) => {
  if (m?.para === "motor" || de.id !== chrome.runtime.id) return;
  if (m.t === "ver") { ver(m).then(responder, (e) => responder({ erro: String(e?.message || e) })); return true; }
  if (m.t === "marcar") { marcar(m.url, m.valor).then(() => responder(true)); return true; }
  if (m.t === "escondeu") escondeu(m.url);
  if (m.t === "total") { pronto.then(() => responder(total)); return true; }
  if (m.t === "conta" && de.tab) {
    contar(de.tab.id, de.frameId, m.n);
  }
});

const contas = new Map(); // aba -> Map(quadro -> quantidade)
function contar(aba, quadro, n) {
  if (quadro === 0 && n === 0) contas.delete(aba);
  const q = contas.get(aba) || new Map(); contas.set(aba, q); q.set(quadro, n);
  const total = [...q.values()].reduce((a, b) => a + b, 0);
  chrome.action.setBadgeText({ tabId: aba, text: total ? String(total) : "" }).catch(() => {});
}
chrome.tabs.onRemoved.addListener((id) => contas.delete(id));
chrome.action.setBadgeBackgroundColor({ color: "#1d1d1b" });
chrome.action.setBadgeTextColor?.({ color: "#f5c518" });

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: "ia", title: "É IA: esconder esta imagem", contexts: ["image"] });
    chrome.contextMenus.create({ id: "real", title: "Não é IA: sempre mostrar", contexts: ["image"] });
  });
  chrome.storage.local.get("ajustes").then((g) => chrome.storage.local.set({ ajustes: { ...PADRAO, ...g.ajustes } }));
});
chrome.contextMenus.onClicked.addListener(async (i, aba) => {
  if (!i.srcUrl || !aba) return;
  await marcar(i.srcUrl, i.menuItemId);
  chrome.tabs.sendMessage(aba.id, { t: "marcada", url: i.srcUrl, valor: i.menuItemId }).catch(() => {});
});
