// Abre sites de verdade, sem login, e mostra o que a extensão achou em cada um.
// uso: node testes/sites.mjs <pasta das capturas> [nome do site ...]
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { abrirChrome } from "./navegador.mjs";
const SITES = {
  google: "https://www.google.com/search?udm=2&q=ai+generated+portrait",
  youtube: "https://www.youtube.com/results?search_query=ai+generated+art",
  reddit: "https://www.reddit.com/r/aiArt/",
  pinterest: "https://br.pinterest.com/ideas/ai-generated-art/910870457410/",
  tumblr: "https://www.tumblr.com/tagged/ai%20art",
  twitter: "https://x.com/midjourney",
  instagram: "https://www.instagram.com/midjourney/",
  facebook: "https://www.facebook.com/nasa",
  tiktok: "https://www.tiktok.com/tag/aiart",
  bing: "https://www.bing.com/images/search?q=ai+generated+portrait"
};
const [saida, ...so] = process.argv.slice(2);
const { cdp, abrirAba, js, dormir, fechar } = await abrirChrome();
try {
  const painel = await abrirAba(`chrome-extension://${globalThis.peneira.ext}/painel.html`);
  for (const nome of so.length ? so : Object.keys(SITES)) {
    const p = await abrirAba(SITES[nome]);
    const { targetInfo } = await cdp("Target.getTargetInfo", {}, p);
    await cdp("Target.activateTarget", { targetId: targetInfo.targetId });
    await dormir(+process.env.ESPERA || 35000);
    const e = await js(painel, `chrome.tabs.query({}).then(async a=>{const t=a.find(x=>x.active&&!x.url.startsWith("chrome"));return t?{url:t.url,...await chrome.tabs.sendMessage(t.id,{t:"estado"},{frameId:0}).catch(e=>({erro:String(e)}))}:null})`);
    const estilo = await js(p, `(()=>{const e=document.querySelector('img[data-peneira=cobrir]');return e?getComputedStyle(e).backgroundImage.slice(0,15):"-"})()`).catch(() => "?");
    console.log(nome.padEnd(10), JSON.stringify(e), "estilo:", estilo);
    writeFileSync(join(saida, nome + ".png"), Buffer.from((await cdp("Page.captureScreenshot", { format: "png" }, p)).data, "base64"));
    await cdp("Target.closeTarget", { targetId: targetInfo.targetId });
  }
} catch (e) { console.log("FALHA", e.message); } finally { await fechar(); process.exit(0); }
