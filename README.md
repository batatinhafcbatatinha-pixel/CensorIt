# Peneira

Extensão de navegador que reconhece imagens feitas por IA e esconde. O modelo roda no seu computador: não tem conta, chave, saldo nem servidor, e nenhuma imagem sai daí.

> **Primeira versão, ainda em teste.** Veja [o que já foi testado](#o-que-já-foi-testado).

## Instalar

**Chrome, Edge, Brave, Opera, Vivaldi**

1. Clone este repositório, ou baixe em **Code > Download ZIP** e descompacte.
2. Abra `chrome://extensions` e ligue o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e escolha a pasta `ext`.

**Firefox** (128 ou mais novo)

Ainda não testado. `node ferramentas/empacotar.mjs` gera a versão em `dist/firefox`, que dá para carregar em `about:debugging`.

## Usar

A Peneira olha primeiro as imagens que estão na tela. As de IA somem da página. No painel dá para trocar por **Cobrir**, que deixa um padrão de furinhos no lugar.

- No modo Cobrir, passe o mouse sobre a imagem e clique em **Mostrar** se foi engano. Ela lembra.
- Passou uma de IA? Botão direito na imagem, **É IA: esconder esta imagem**.
- No painel: ligar e desligar (em tudo ou só no site), quantas foram escondidas na página e desde a instalação, rigor, cobrir ou tirar da página, e borrar até analisar.

## Como reconhece

Três sinais, do mais certo para o menos:

1. **Metadados** do arquivo: assinatura C2PA/IPTC de mídia gerada, dados do Stable Diffusion, ComfyUI, NovelAI, Midjourney e Google.
2. **Modelo**: duas redes neurais que procuram as marcas que o gerador deixa nos pixels. A menor analisa tudo, e a maior confirma quando a menor não descarta sozinha.
3. **Texto** da postagem (`#aiart`, "gerada por IA", avisos das redes). Sozinho não esconde nada, só baixa a exigência do modelo.

Quando o site oferece uma versão maior da miniatura (Pinterest, YouTube, X, Reddit e qualquer um que use `srcset`), a análise usa a maior.

## Quanto acerta

Medido em 208 imagens: 121 de IA (51 de geradores como FLUX.2, Midjourney 7, GPT-Image 1.5 e Z-Image, e 70 que circularam no Reddit) e 87 reais, em JPEG de até 1024 px.

| Rigor | IA encontrada | Reais escondidas por engano |
|---|---|---|
| Cauteloso | 108 de 121 (89%) | 0 de 87 |
| Equilibrado (padrão) | 116 de 121 (96%) | 0 de 87 |
| Máximo | 119 de 121 (98%) | 2 de 87 |

Esses números são das redes originais, sempre usando as duas, fora do navegador. A extensão usa uma versão convertida para rodar mais rápido e pula a segunda rede quando a primeira tem certeza, e essa combinação ainda não foi medida nas 208 imagens. Os cortes foram escolhidos olhando para estas mesmas imagens, então espere um resultado um pouco pior no uso real. O autor das redes mediu com [muito mais imagens](https://github.com/s-gehring/ai-watermark-addon/blob/main/docs/accuracy.md).

## O que já foi testado

- **Chrome 159 no Windows**: teste automático completo em uma página de teste (`testes/chrome.mjs`).
- **YouTube e Pinterest**: abriram e as imagens foram analisadas. No YouTube, duas foram escondidas.
- **Google Imagens, Reddit, Tumblr e X**: não testados, porque barraram o navegador automático.
- **Instagram, Facebook, TikTok, Bing e Firefox**: ainda não testados.

## Limites

- Erra nos dois sentidos. É um palpite bom, não uma prova. Não use para acusar ninguém.
- Miniaturas, imagens muito comprimidas e geradores novos passam mais.
- Só imagens, fundos e capas de vídeo. O conteúdo do vídeo não é analisado.
- Imagens menores que 90 pixels na tela, SVG e GIF são ignorados.
- Roda no processador. Num notebook antigo (i5-4210U), cerca de 1,5 s por foto real e 4 s por imagem de IA, em uma amostra de 10. Imagem já vista sai na hora.

## Privacidade

A imagem é baixada de novo do mesmo site em que você está (quase sempre vem do cache) e analisada localmente. Os resultados ficam no navegador, guardados por um resumo numérico do endereço, sem o endereço. Não há telemetria.

## Desenvolver

```
node --test testes/unidade.test.mjs
node testes/chrome.mjs <pasta com ia*.jpg e real*.jpg>
node testes/precisao.mjs <pasta com meta.json> <saida.json>
node testes/sites.mjs <pasta das capturas>
node ferramentas/empacotar.mjs
```

Sem dependências e sem compilação: a pasta `ext` é a extensão.

## Licença

Código: MIT. As duas redes em `ext/modelo` são de [s-gehring](https://github.com/s-gehring/ai-watermark-addon), treinadas com o [OpenFake](https://huggingface.co/datasets/ComplexDataLab/OpenFake), e têm licença [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/): **uso não comercial**. O mesmo autor mantém a extensão AI Watermark, que marca as imagens com um selo. Créditos completos em [ext/CREDITOS.txt](ext/CREDITOS.txt).
