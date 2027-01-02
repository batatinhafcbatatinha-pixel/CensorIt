// Acha as imagens da página, pede a análise (primeiro as que estão na tela) e esconde as que os filtros pegam.
(() => {
  if (globalThis.__peneira) return;
  globalThis.__peneira = true;
  const { PADRAO, decidir, precisa, maior, POSTAGEM } = globalThis.PeneiraRegras;
  const t = chrome.i18n.getMessage;
  const MENOR = 90, AO_MESMO_TEMPO = 2, ATR = "data-peneira";
  const dados = new Map();   // elemento -> { url, texto, r, visivel, estado }
  const raizes = new Set();
  let aj = { ...PADRAO }, andando = 0, ultimaConta = -1;

  // Só CSS, sem imagem: a política de segurança de alguns sites barraria uma imagem embutida.
  const TARJAS = "linear-gradient(#1d1d1b 0 82%,#4a4a45 82% 100%)";
  const CSS = `
    img[${ATR}="cobrir"],video[${ATR}="cobrir"]{object-position:-99999px -99999px!important;background:${TARJAS} 0 0/100% 34px!important}
    [${ATR}="cobrir"]:not(img,video){background-image:${TARJAS}!important;background-size:100% 34px!important;background-position:0 0!important;background-repeat:repeat!important}
    [${ATR}="sumir"]{display:none!important}
    [${ATR}="espera"]{filter:blur(22px)!important}`;

  const site = location.hostname || (() => { try { return new URL(document.referrer).hostname; } catch { return ""; } })();
  const ativo = () => aj.ligado && precisa(aj).length > 0 && !aj.sitesFora.includes(site);

  // ---- achar imagens ----
  const doFundo = (el) => /url\(["']?((?:https?:|data:image|blob:|\/)[^"')]+)["']?\)/.exec(el.style.backgroundImage)?.[1];
  function endereco(el) {
    // Em vídeo, a análise é da capa.
    const s = el.tagName === "IMG" ? (el.currentSrc || el.src) : el.tagName === "VIDEO" ? el.poster : doFundo(el);
    if (!s) return null;
    let u; try { u = new URL(s, document.baseURI).href; } catch { return null; }
    if (!/^(https?:|blob:|data:image\/)/.test(u) || /^data:image\/(svg|gif)/.test(u) || /\.(svg|gif|ico)($|[?#])/i.test(u)) return null;
    return u;
  }
  function textoDe(el) {
    // innerText pularia o que está escondido, mas obriga o navegador a refazer o layout.
    const post = el.closest(POSTAGEM)?.textContent || "";
    return [el.alt, el.title, el.getAttribute("aria-label"), post.slice(0, 600)].filter(Boolean).join(" | ");
  }

  function olhar(el) {
        const url = endereco(el), d = dados.get(el);
    if (d && d.url === url) return;
    if (d) { pintar(el, null); visao.unobserve(el); dados.delete(el); }
    if (!url) return;
    dados.set(el, { url, visivel: false, estado: "novo" });
    visao.observe(el);
  }
  function varrer(no) {
    if (![1, 9, 11].includes(no.nodeType)) return; // elemento, documento, raiz de componente
    const seletor = "img,video[poster],[style*='background']";
    if (no.nodeType === 1 && no.matches(seletor)) olhar(no);
    for (const el of no.querySelectorAll(seletor)) olhar(el);
    if (no.nodeType === 1) entrar(no);
    for (const el of no.querySelectorAll("*")) entrar(el);
  }
  function entrar(el) {
    if (!el.localName.includes("-") && !el.shadowRoot) return;
    const r = globalThis.chrome?.dom?.openOrClosedShadowRoot?.(el) || el.shadowRoot;
    if (r) vigiar(r);
  }
  function vigiar(raiz) {
    if (raizes.has(raiz)) return;
    raizes.add(raiz);
    const st = document.createElement("style");
    st.textContent = CSS;
    (raiz.head || (raiz === document ? raiz.documentElement : raiz)).append(st);
    raiz.addEventListener("load", (e) => { if (e.target?.tagName === "IMG") { olhar(e.target); andar(); } }, true);
    mudancas.observe(raiz, { childList: true, subtree: true, attributes: true, attributeFilter: ["src", "srcset", "poster", "style"] });
    varrer(raiz);
  }
  const mudancas = new MutationObserver((lista) => {
    let saiu = false;
    for (const m of lista) {
      if (m.type === "attributes") olhar(m.target);
      else { m.addedNodes.forEach(varrer); saiu ||= m.removedNodes.length > 0; }
    }
    if (saiu) for (const el of dados.keys()) if (!el.isConnected) { visao.unobserve(el); dados.delete(el); }
    andar(); contar();
  });
  const visao = new IntersectionObserver((lista) => {
    for (const e of lista) {
      const d = dados.get(e.target);
      if (!d) continue;
      d.visivel = e.isIntersecting;
    }
    andar();
  }, { rootMargin: "700px" });

  // ---- fila ----
  function andar() {
    if (!ativo() || document.hidden) return;
    const lista = [];
    for (const [el, d] of dados) {
      if (d.estado !== "novo" || !d.visivel) continue;
      // Medido agora, e não quando a imagem foi achada: antes de carregar ela tem altura zero.
      const q = el.getBoundingClientRect();
      d.pequeno = q.width < MENOR || q.height < MENOR;
      if (!d.pequeno) lista.push([Math.max(0, q.top - innerHeight, -q.bottom), el, d]);
    }
    if (aj.borrar) for (const [, el] of lista) pintar(el, "espera");
    lista.sort((a, b) => a[0] - b[0]); // primeiro o que está na tela
    for (const [, alvo, d] of lista) {
      if (andando >= AO_MESMO_TEMPO) return;
      d.estado = "andando"; andando++;
      const quer = precisa(aj);
      pedir(alvo, d, quer).then((r) => { d.r = r; }, (e) => { d.r = { erro: String(e) }; }).finally(() => {
        andando--; d.quer = quer; d.estado = "pronto"; faltou(d);
        if (dados.get(alvo) === d) aplicar(alvo, d);
        andar();
      });
    }
  }
  // Ligar um filtro pode pedir uma rede que ainda não passou por esta imagem.
  function faltou(d) {
    if (d.estado === "pronto" && !d.r?.manual && !d.r?.erro && precisa(aj).some((q) => !d.quer?.includes(q))) d.estado = "novo";
  }
  async function pedir(el, d, quer) {
    const local = /^(blob|data):/.test(d.url);
    let r = local ? null : await chrome.runtime.sendMessage({ t: "ver", quer, url: d.url, maior: grande(el, d.url) });
    // Alguns sites só entregam a imagem para a própria página: nesse caso ela é lida daqui.
    if (!r || r.erro) {
      try { r = await chrome.runtime.sendMessage({ t: "ver", quer, url: d.url, base64: await lerAqui(d.url) }); } catch (e) { r ??= { erro: String(e) }; }
    }
    return r;
  }
  function grande(el, url) {
    if (Math.min(el.naturalWidth || el.videoWidth || 0, el.naturalHeight || el.videoHeight || 0) >= 640) return null;
    const m = maior(url, el.srcset);
    try { const u = m && new URL(m, document.baseURI).href; return u && u !== url ? u : null; } catch { return null; }
  }
  async function lerAqui(url) {
    const b = await (await fetch(url)).blob();
    return new Promise((ok, ruim) => {
      const l = new FileReader();
      l.onload = () => ok(l.result.slice(l.result.indexOf(",") + 1)); l.onerror = ruim; l.readAsDataURL(b);
    });
  }

  // ---- mostrar o resultado ----
  function aplicar(el, d) {
    if (!ativo() || !d.r) return pintar(el, null);
    d.v = decidir({ ...d.r, texto: aj.ia ? textoDe(el) : "", url: d.url }, aj);
    pintar(el, d.v.esconder ? aj.modo : null);
    if (d.v.esconder && !d.contada) { d.contada = true; chrome.runtime.sendMessage({ t: "escondeu", url: d.url }).catch(() => {}); }
    contar();
  }
  // Sobe até a maior moldura que só tem esta imagem e nenhum texto, para não sobrar um buraco na página.
  function moldura(el) {
    let m = el;
    for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      if (p.textContent.trim() || p.querySelectorAll("img,video,canvas,iframe,input,button").length > 1) break;
      m = p;
    }
    return m;
  }
  function pintar(el, estado) {
    const d = dados.get(el), alvo = estado === "sumir" ? (d?.moldura?.contains(el) ? d.moldura : moldura(el)) : el;
    for (const x of new Set([el, d?.moldura])) if (x && (x !== alvo || !estado) && x.hasAttribute(ATR)) x.removeAttribute(ATR);
    if (d) d.moldura = estado === "sumir" ? alvo : null;
    if (estado && alvo.getAttribute(ATR) !== estado) alvo.setAttribute(ATR, estado);
  }
  function numeros() {
    let escondidas = 0, vistas = 0, espera = 0, falhas = 0;
    const ja = new Set(); // o X, por exemplo, põe a mesma foto em dois elementos
    if (ativo()) for (const d of dados.values()) {
      if (ja.has(d.url)) continue;
      if (d.r || (d.visivel && !d.pequeno)) ja.add(d.url);
      if (d.v?.esconder) escondidas++;
      if (d.r?.erro) falhas++; else if (d.r) vistas++;
      if (d.estado !== "pronto" && d.visivel && !d.pequeno) espera++;
    }
    return { escondidas, vistas, espera, falhas };
  }
  function contar() {
    const n = numeros().escondidas;
    if (n === ultimaConta) return;
    ultimaConta = n;
    chrome.runtime.sendMessage({ t: "conta", n }).catch(() => {});
  }
  function refazer() { for (const [el, d] of dados) { faltou(d); aplicar(el, d); } contar(); andar(); }
  function marcada(url, valor) {
    for (const [el, d] of dados) if (d.url === url) { d.r = { manual: valor }; d.estado = "pronto"; aplicar(el, d); }
  }

  // ---- botão "mostrar" ----
  let caixa, botao, alvoAtual;
  function criarBotao() {
    caixa = document.createElement("div");
    caixa.style.cssText = "all:initial;position:fixed;z-index:2147483647;display:none";
    const s = caixa.attachShadow({ mode: "closed" });
    const st = document.createElement("style"); // sem innerHTML: YouTube, Google e Facebook proíbem (Trusted Types)
    st.textContent = `button{font:600 13px/1 Bahnschrift,"DIN Alternate","Roboto Condensed",sans-serif;color:#f5c518;background:#1d1d1b;border:0;
      border-radius:3px;padding:9px 12px;cursor:pointer;white-space:nowrap}button:hover{background:#000}button:focus-visible{outline:2px solid #f5c518}`;
    botao = document.createElement("button"); botao.type = "button";
    s.append(st, botao);
    for (const t of ["pointerdown", "mousedown", "mouseup", "click"]) botao.addEventListener(t, (e) => {
      e.stopPropagation(); e.preventDefault();
      if (t !== "click" || !alvoAtual) return;
      const url = dados.get(alvoAtual)?.url;
      caixa.style.display = "none";
      if (url) { chrome.runtime.sendMessage({ t: "marcar", url, valor: "real" }); marcada(url, "real"); }
    });
    document.documentElement.append(caixa);
  }
  function embaixo(raiz, x, y) {
    for (const el of raiz.elementsFromPoint(x, y)) {
      if (el.getAttribute(ATR) === "cobrir") return el;
      for (const r of raizes) if (r.host === el && r !== raiz) { const a = embaixo(r, x, y); if (a) return a; }
    }
    return null;
  }
  let ultimo = 0;
  document.addEventListener("pointermove", (e) => {
    if (e.timeStamp - ultimo < 90 || ultimaConta <= 0) return;
    ultimo = e.timeStamp;
    if (e.composedPath()[0] === caixa || e.target === caixa) return;
    const el = embaixo(document, e.clientX, e.clientY);
    if (el === alvoAtual && (!el || caixa?.style.display === "block")) return;
    alvoAtual = el;
    if (!el) { if (caixa) caixa.style.display = "none"; return; }
    if (!caixa?.isConnected) criarBotao();
    const d = dados.get(el), q = el.getBoundingClientRect();
    botao.textContent = t("mostrar");
    // Resultado guardado por uma versão antiga traz o nome da assinatura por extenso, e não a chave.
    botao.title = t("escondidaPor", t("motivo_" + d?.v?.motivo, String(d?.v?.certeza)) || t("motivo_assinatura"));
    caixa.style.left = Math.max(4, q.left + 8) + "px"; caixa.style.top = Math.max(4, q.top + 8) + "px"; caixa.style.display = "block";
  }, { passive: true });
  addEventListener("scroll", () => { if (caixa) caixa.style.display = "none"; alvoAtual = null; }, { passive: true, capture: true });

  // ---- começo ----
  chrome.runtime.onMessage.addListener((m, _de, responder) => {
    if (m.t === "marcada") marcada(m.url, m.valor);
    if (m.t === "estado" && window === top) responder({ ...numeros(), site });
  });
  chrome.storage.onChanged.addListener((c) => { if (c.ajustes) { aj = { ...PADRAO, ...c.ajustes.newValue }; refazer(); } });
  document.addEventListener("visibilitychange", andar);
  setInterval(andar, 2000); // pega o que cresceu sem avisar
  chrome.storage.local.get("ajustes").then((g) => { aj = { ...PADRAO, ...g.ajustes }; contar(); vigiar(document); });
})();
