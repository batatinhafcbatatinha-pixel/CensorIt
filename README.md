**English** | [Português (Brasil)](README.pt-BR.md)

# Peneira

Browser extension that detects AI-generated images and removes them from the page. The model runs on your computer: free, no account, no server, and no image is ever uploaded.

## Install

1. Download this repository (**Code > Download ZIP**) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the `ext` folder.

Works in Chrome, Edge, Brave, Opera and Vivaldi. For Firefox 128 or newer, run `node ferramentas/empacotar.mjs` and load `dist/firefox/manifest.json` in `about:debugging`. It stays until you close the browser, and it is slower there, because Firefox only lets it use one CPU core. The interface is in Portuguese.

## Use

AI images disappear as you scroll. The popup has an on/off button (everywhere or just this site), how many images were hidden on this page and since you installed it, the strictness, and the option to **cover** images instead of removing them.

Got one wrong? In cover mode, hover it and click **Mostrar**. Missed one? Right-click it and choose **É IA: esconder esta imagem**.

## How it works

It combines file metadata (C2PA, Stable Diffusion, Midjourney...), two neural networks that look for the traces generators leave in the pixels, and hints in the post text, such as `#aiart`.

| Strictness | AI images caught | Real photos hidden by mistake |
|---|---|---|
| Cautious | 108 of 121 (89%) | 0 of 87 |
| Balanced (default) | 115 of 121 (95%) | 1 of 87 |
| Maximum | 117 of 121 (97%) | 4 of 87 |

Measured in Chrome on 208 images. The thresholds were picked on these same images, so expect somewhat worse results in the wild. On a 2014 laptop (i5-4210U) a real photo takes about 1.5 s and an AI image about 4 s, more if the computer is busy. Images it has already seen are instant.

**Tested on:** Chrome 159 and Firefox 162 on Windows, with a test page; and in Chrome, without logging in, on YouTube, Pinterest, Instagram, Facebook and Bing Images. Google Images, Reddit, Tumblr, X and TikTok block automated browsers, so they are untested.

**Limits:** it makes mistakes, so don't use it as proof. Thumbnails, heavily compressed images and brand-new generators slip through more often. Video content isn't analyzed, only thumbnails.

## Develop

No build step: `ext` is the extension. Run `node --test testes/unidade.test.mjs` for the unit tests. The browser tests are in `testes`, and `node ferramentas/empacotar.mjs` builds the packages.

## License

The code is MIT. The two networks are by [s-gehring](https://github.com/s-gehring/ai-watermark-addon), who also makes the AI Watermark extension, and are [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/): **non-commercial use only**. See [CREDITOS.txt](ext/CREDITOS.txt).
