// Regras que transformam os sinais (modelo, metadados, texto) em "esconder ou não".
// Script clássico, porque é usado também dentro das páginas.
globalThis.PeneiraRegras = (() => {
  // Nota de 0 a 1 a partir das duas redes. Pesos ajustados pelo autor delas (s-gehring/ai-watermark-addon).
  // Os cortes foram medidos em 208 imagens (ver README).
  const sigmoide = (x) => 1 / (1 + Math.exp(-x));
  const nota = (a, b) => typeof b === "number" ? sigmoide(0.333 * a + 0.353 * b + 1) : sigmoide(0.552 * a + 0.1933);
  const NIVEIS = { cauteloso: 0.95, equilibrado: 0.8, maximo: 0.5 };
  // A segunda rede é a mais lenta. Só roda quando a primeira fica em dúvida:
  // abaixo de DESCARTE é foto real, acima de CERTEZA (nota 0,98) é IA.
  const DESCARTE = -4, CERTEZA = 6.7;
  const precisaReforco = (a) => a > DESCARTE && a < CERTEZA;
  const PADRAO = { ligado: true, ia: true, nudez: false, nudezM: false, nudezH: false, intima: false, intimaM: false, intimaH: false,
    violencia: false, nivel: "equilibrado", modo: "sumir", borrar: false, sitesFora: [] };
  // Quando o texto da imagem já fala em IA, basta uma suspeita fraca do modelo.
  const COM_TEXTO = 0.4;

  const TEXTO = new RegExp([
    "midjourney", "stable ?diffusion", "\\bnano banana\\b", "\\bdall[-·. ]?e\\b",
    "\\bai[- ]generated\\b", "\\b(generated|made|created) (by|with|using) (an )?ai\\b", "\\bai (art|artwork|influencer|girl)\\b",
    "#ai(art|artwork|generated|girl|model|influencer|photo|photography|creator)\\b",
    "\\b(gerad|feit|criad)[oa]s? (por|com|pela) (ia|ai|intelig[eê]ncia artificial)\\b",
    "\\b(arte|imagem|foto) (de|com|por) ia\\b",
    // avisos das próprias redes
    "\\bai info\\b", "informações de ia", "\\bai modified\\b", "modificad[oa] (por|com) ia", "altered or synthetic content", "conteúdo (alterado ou )?sintético",
    "creator labeled as ai", "rotulad[oa] pelo criador como"
  ].join("|"), "i");

  // Endereços que só servem imagens geradas.
  const ORIGEM = /^https?:\/\/(cdn\.midjourney\.com|oaidalleapiprodscus\.blob\.core\.windows\.net|image\.lexica\.art|images\.openai\.com\/generated|image\.pollinations\.ai|images\.playground\.com)\b/i;

  // Miniatura perde os sinais de IA. Quando o site oferece a mesma imagem maior, a análise usa ela.
  const MAIORES = [
    [/^(https:\/\/i\.pinimg\.com\/)(?:\d+x(?:\d+)?(?:_RS)?)\//, "$1736x/"],
    [/^(https:\/\/pbs\.twimg\.com\/media\/.+[?&]name=)(?:\d+x\d+|small|thumb|tiny)\b/, "$1medium"],
    [/^https:\/\/i\d?\.ytimg\.com\/vi(?:_webp)?\/([\w-]{11})\/.*$/, "https://i.ytimg.com/vi/$1/maxresdefault.jpg"],
    [/^https:\/\/preview\.redd\.it\/(?:[^/?]*-v\d+-)?(\w+\.(?:jpe?g|png|webp))\?.*$/, "https://i.redd.it/$1"]
  ];
  // A postagem em volta da imagem, para ler legenda, hashtags e avisos como "Conteúdo gerado por IA".
  const POSTAGEM = [
    "figure", "[data-testid=tweet]", "shreddit-post", "[data-testid=post-container]", "[data-test-id=pin]", "[data-test-id=pinWrapper]",
    "ytd-rich-item-renderer", "yt-lockup-view-model", "ytd-video-renderer", "ytd-compact-video-renderer", "ytm-shorts-lockup-view-model",
    "[data-e2e=recommend-list-item-container]", "[data-e2e=user-post-item]", "[data-e2e=search_top-item]", "[data-ad-preview]", "[role=article]", "article"
  ].join(",");
  function maior(url, srcset) {
    for (const [re, por] of MAIORES) if (re.test(url)) return url.replace(re, por);
    if (!srcset) return null;
    const op = [...srcset.matchAll(/([^\s,]\S*)\s+(\d+)w/g)].map((m) => ({ u: m[1], w: +m[2] })).sort((a, b) => a.w - b.w);
    return (op.find((o) => o.w >= 800) || op.at(-1))?.u || null;
  }

  // ---- nudez, roupa íntima e violência ----
  // Quais análises os filtros ligados pedem.
  const precisa = (aj) => [aj.ia && "ia", (aj.nudez || aj.nudezM || aj.nudezH) && "corpo", aj.violencia && "violencia", (aj.intima || aj.intimaM || aj.intimaH) && "roupa"].filter(Boolean);
  // Posição de cada nota na saída da rede do corpo (NotSoSafety small).
  const I = { genH: 0, genM: 1, anus: 2, seios: 3, sexo: 4, bunda: 8, peito: 12, coberto: 13, artistico: 25, sangue: 14, autolesao: 15, agressao: 16, foto: 20, arma: 17 };
  // Notas da triagem: [nudez, sangue, sensual, foto]. Abaixo disto a rede grande nem roda.
  // Briga sem sangue a triagem não vê, por isso o filtro de violência não passa por ela.
  const passaTriagem = (t, para) => para === "roupa" ? t[2] >= 0.1 || t[0] >= 0.3 : t[0] >= 0.1;
  const quem = (m, h) => ({ m: m >= h - 0.2, h: h >= m - 0.2 }); // notas parecidas: na dúvida, vale para os dois
  function verNudez(c) {
    if (!c?.length) return null;
    const v = (k) => c[I[k]], corte = v("foto") >= 0.5 ? 0.5 : 0.9; // em desenho a rede se empolga mais
    const seios = v("peito") >= 0.8 && v("seios") < 0.92 ? 0 : v("seios"); // peito de homem não é nudez
    const nua = Math.max(v("genH"), v("genM"), v("anus"), v("sexo")) >= corte || seios >= Math.max(corte, 0.6)
      || v("bunda") >= 0.9 || (v("bunda") >= 0.5 && v("artistico") >= 0.9 && v("coberto") < 0.9);
    return nua ? quem(Math.max(v("genM"), v("seios")), Math.max(v("genH"), v("peito"))) : null;
  }
  const verViolencia = (c) => !!c?.length && (c[I.sangue] >= 0.5 || c[I.autolesao] >= 0.5 || c[I.agressao] >= 0.7 || c[I.arma] >= 0.4);
  // Rede de roupa: quanto a imagem parece com cada grupo de frases (ferramentas/frases.json), e no fim a nota "sensual" da
  // triagem. Biquíni e sunga ficam de fora, por isso a conta é sempre roupa íntima contra roupa de banho.
  function verIntima(r) {
    if (!r?.length) return null;
    const [nua, nu, intM, intH, , , biquini, sunga, mulher, homem, outro, sensual] = r;
    const fem = Math.max(nua, intM, biquini, mulher), mas = Math.max(nu, intH, sunga, homem);
    const m = fem > mas && ((sensual >= 0.65 && intM - biquini >= 0.4 && (intM - outro >= -0.5 || intM - biquini >= 1))
      || (sensual >= 0.15 && intM - biquini >= 1.7 && intM - outro >= 1));
    const h = mas > fem && intH >= 10 && intH - sunga >= 0.15;
    return m || h ? { m, h } : null;
  }
  function corpo(r, aj) {
    const n = (aj.nudez || aj.nudezM || aj.nudezH) && verNudez(r.c);
    if (n && (aj.nudez || (aj.nudezM && n.m) || (aj.nudezH && n.h))) return "nudez";
    const i = (aj.intima || aj.intimaM || aj.intimaH) && verIntima(r.r);
    if (i && (aj.intima || (aj.intimaM && i.m) || (aj.intimaH && i.h))) return "intima";
    return aj.violencia && verViolencia(r.c) ? "violencia" : null;
  }

  // O motivo é uma chave de ext/_locales ("motivo_" + chave), traduzida só na hora de mostrar.
  function decidir({ a, b, c, r, meta, manual, texto, url }, aj) {
    if (manual === "real") return { esconder: false, motivo: "marcou" };
    if (manual === "ia") return { esconder: true, motivo: "marcou" };
    const motivo = corpo({ c, r }, aj);
    if (motivo) return { esconder: true, motivo };
    if (!aj.ia) return { esconder: false, motivo: "filtros" };
    const { nivel } = aj;
    if (meta) return { esconder: true, motivo: meta };
    if (url && ORIGEM.test(url)) return { esconder: true, motivo: "gerador" };
    if (typeof a !== "number") return { esconder: false, motivo: "sem análise" };
    const corte = NIVEIS[nivel] ?? NIVEIS.equilibrado, n = nota(a, b);
    if (n >= corte) return { esconder: true, motivo: "modelo", certeza: Math.floor(n * 100) };
    if (texto && TEXTO.test(texto) && n >= Math.min(corte, COM_TEXTO)) return { esconder: true, motivo: "texto" };
    return { esconder: false, motivo: "modelo" };
  }

  return { NIVEIS, PADRAO, TEXTO, ORIGEM, nota, precisaReforco, precisa, passaTriagem, verNudez, verIntima, verViolencia, I, POSTAGEM, maior, decidir };
})();
