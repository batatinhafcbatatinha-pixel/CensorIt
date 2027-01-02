[English](README.md) | **Português (Brasil)**

# Censored

Extensão de navegador que esconde o que você não quer ver: imagens feitas por IA, nudez, roupa íntima e violência. Você liga só os filtros que quiser. Tudo roda no seu computador: grátis, sem conta, sem servidor, e nenhuma imagem sai daí. Fica em português quando o navegador está em português do Brasil, e em inglês nos outros casos.

![O painel do Censored: de fábrica, com filtros ligados e desativado](imagens/painel.png)

## Instalar

1. Baixe este repositório (**Code > Download ZIP**, uns 350 MB) e descompacte.
2. Abra `chrome://extensions` e ligue o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e escolha a pasta `ext`.

Funciona em Chrome, Edge, Brave, Opera e Vivaldi. No Firefox 128 ou mais novo, rode `node ferramentas/empacotar.mjs` e carregue `dist/firefox/manifest.json` em `about:debugging`. Ela fica até você fechar o navegador, e é bem mais lenta lá, porque o Firefox só deixa usar um núcleo do processador.

## Filtros

| Filtro | Acertou | Escondeu por engano |
|---|---|---|
| Imagens feitas por IA (já vem ligado) | 115 de 121 | 1 de 87 fotos reais |
| Nudez de mulher | 19 de 22 | 3 de 21 fotos de homem nu |
| Nudez de homem | 14 de 21 | 3 de 22 fotos de mulher nua |
| Roupa íntima de mulher | 19 de 19 | 0 de 16 fotos de praia |
| Roupa íntima de homem | 6 de 7 | 0 de 24 homens sem camisa |
| Violência: sangue à vista | 8 de 8 | 2 de 98 fotos comuns |
| Violência: armas | 6 de 13 | 3 de 7 fotos de facas de cozinha |

Em 98 fotos comuns, os filtros de nudez e roupa íntima não esconderam nenhuma. **Todos** junta mulher e homem e acerta mais, porque não precisa separar (nudez: 35 de 43). Homem só sem camisa, biquíni e sunga não contam (1 de 24 fotos sem camisa sumiu como nudez).

As amostras são pequenas, e os cortes foram escolhidos com estas mesmas fotos: espere um resultado pior no uso real. Os filtros erram, então **não servem como controle parental nem como prova**. O sexo é decidido pela aparência do corpo. Desenhos, miniaturas, fotos de longe e briga sem sangue passam mais. De vídeo, só a capa é analisada.

## Usar

As imagens somem conforme você rola a página. O painel tem os filtros, o botão de desativar (em tudo ou só no site), quantas foram escondidas na página e desde a instalação, e a opção de **cobrir** em vez de tirar da página.

Errou? No modo Cobrir, passe o mouse na imagem e clique em **Mostrar**. Deixou passar? Botão direito nela, **Esconder esta imagem**.

## Velocidade

Cada filtro ligado soma tempo e memória; desligado, não gasta nada. Nudez e roupa íntima passam antes por uma rede pequena, que libera a maioria das imagens. Violência não passa, então é o mais pesado. Imagem já vista sai na hora.

## Desenvolver

Não precisa compilar: `ext` é a extensão. `node --test testes/unidade.test.mjs` roda os testes de unidade. Os de navegador ficam em `testes`, e `node ferramentas/empacotar.mjs` gera os pacotes. Os textos ficam em `ext/_locales`.

## Licença

O código é MIT. As redes dos filtros de corpo são [NotSoSafety](https://huggingface.co/NotSoCompany) e [SigLIP 2](https://huggingface.co/google/siglip2-base-patch16-224), Apache 2.0. As duas de imagens de IA são de [s-gehring](https://github.com/s-gehring/ai-watermark-addon), que também faz a extensão AI Watermark, e têm licença [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.pt-br): **só uso não comercial**. Veja [CREDITOS.txt](ext/CREDITOS.txt).
