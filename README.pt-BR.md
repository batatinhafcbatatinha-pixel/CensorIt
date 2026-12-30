[English](README.md) | **Português (Brasil)**

# Peneira

Extensão de navegador que reconhece imagens feitas por IA e tira da página. O modelo roda no seu computador: grátis, sem conta, sem servidor, e nenhuma imagem sai daí.

## Instalar

1. Baixe este repositório (**Code > Download ZIP**) e descompacte.
2. Abra `chrome://extensions` e ligue o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e escolha a pasta `ext`.

Funciona em Chrome, Edge, Brave, Opera e Vivaldi. No Firefox 128 ou mais novo, rode `node ferramentas/empacotar.mjs` e carregue `dist/firefox/manifest.json` em `about:debugging`. Ela fica até você fechar o navegador, e é mais lenta lá, porque o Firefox só deixa usar um núcleo do processador.

## Usar

As imagens de IA somem conforme você rola a página. O painel tem o botão de desativar (em tudo ou só no site), quantas foram escondidas na página e desde a instalação, o rigor e a opção de **cobrir** em vez de tirar da página.

Errou? No modo Cobrir, passe o mouse na imagem e clique em **Mostrar**. Deixou passar? Botão direito nela, **É IA: esconder esta imagem**.

## Como funciona

Junta os metadados do arquivo (C2PA, Stable Diffusion, Midjourney...), duas redes neurais que procuram as marcas que os geradores deixam nos pixels e pistas no texto da postagem, como `#aiart`.

| Rigor | Imagens de IA encontradas | Fotos reais escondidas por engano |
|---|---|---|
| Cauteloso | 108 de 121 (89%) | 0 de 87 |
| Equilibrado (padrão) | 115 de 121 (95%) | 1 de 87 |
| Máximo | 117 de 121 (97%) | 4 de 87 |

Medido no Chrome em 208 imagens. Os cortes foram escolhidos com estas mesmas imagens, então espere um resultado um pouco pior no uso real. Num notebook de 2014 (i5-4210U), uma foto real leva cerca de 1,5 s e uma imagem de IA cerca de 4 s, ou mais se o computador estiver ocupado. Imagem já vista sai na hora.

**Testado em:** Chrome 159 e Firefox 162 no Windows, com uma página de teste; e no Chrome, sem login, em YouTube, Pinterest, Instagram, Facebook e Bing Imagens. Google Imagens, Reddit, Tumblr, X e TikTok bloqueiam navegador automático, então não foram testados.

**Limites:** ela erra, então não use como prova. Miniaturas, imagens muito comprimidas e geradores novos passam mais. O conteúdo de vídeos não é analisado, só a capa.

## Desenvolver

Não precisa compilar: `ext` é a extensão. `node --test testes/unidade.test.mjs` roda os testes de unidade. Os de navegador ficam em `testes`, e `node ferramentas/empacotar.mjs` gera os pacotes.

## Licença

O código é MIT. As duas redes são de [s-gehring](https://github.com/s-gehring/ai-watermark-addon), que também faz a extensão AI Watermark, e têm licença [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.pt-br): **só uso não comercial**. Veja [CREDITOS.txt](ext/CREDITOS.txt).
