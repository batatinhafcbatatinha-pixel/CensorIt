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
  const PADRAO = { ligado: true, nivel: "equilibrado", modo: "sumir", borrar: false, sitesFora: [] };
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

  function decidir({ a, b, meta, manual, texto, url }, nivel) {
    if (manual === "real") return { ia: false, motivo: "você marcou" };
    if (manual === "ia") return { ia: true, motivo: "você marcou" };
    if (meta) return { ia: true, motivo: meta };
    if (url && ORIGEM.test(url)) return { ia: true, motivo: "veio de um gerador" };
    if (typeof a !== "number") return { ia: false, motivo: "sem análise" };
    const corte = NIVEIS[nivel] ?? NIVEIS.equilibrado, n = nota(a, b);
    if (n >= corte) return { ia: true, motivo: `modelo, ${Math.floor(n * 100)}%` };
    if (texto && TEXTO.test(texto) && n >= Math.min(corte, COM_TEXTO)) return { ia: true, motivo: "texto e modelo" };
    return { ia: false, motivo: "modelo" };
  }

  return { NIVEIS, PADRAO, TEXTO, ORIGEM, nota, precisaReforco, POSTAGEM, maior, decidir };
})();
