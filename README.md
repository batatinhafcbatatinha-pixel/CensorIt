**English** | [Português (Brasil)](README.pt-BR.md)

# Censored

A browser extension that hides what you don't want to see: AI-generated images, nudity, underwear and violence. You turn on only the filters you want. Everything runs on your computer: free, no account, no server, and no image ever leaves it. It is in Portuguese when the browser is in Brazilian Portuguese, and in English otherwise.

![The Censored panel: default, with filters on, and turned off](imagens/painel-en.png)

## Install

1. Download this repository (**Code > Download ZIP**, about 350 MB) and unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the `ext` folder.

Works in Chrome, Edge, Brave, Opera and Vivaldi. On Firefox 128 or newer, run `node ferramentas/empacotar.mjs` and load `dist/firefox/manifest.json` in `about:debugging`. It stays until you close the browser, and it is much slower there because Firefox only allows one processor core.

## Filters

| Filter | Caught | Hidden by mistake |
|---|---|---|
| AI-generated images (on by default) | 115 of 121 | 1 of 87 real photos |
| Nudity, women | 19 of 22 | 3 of 21 photos of nude men |
| Nudity, men | 14 of 21 | 3 of 22 photos of nude women |
| Underwear, women | 19 of 19 | 0 of 16 beach photos |
| Underwear, men | 6 of 7 | 0 of 24 shirtless men |
| Violence: visible blood | 8 of 8 | 2 of 98 everyday photos |
| Violence: weapons | 6 of 13 | 3 of 7 kitchen knife photos |

In 98 everyday photos, the nudity and underwear filters hid none. **All** covers women and men and catches more, since it doesn't have to tell them apart (nudity: 35 of 43). Shirtless men, bikinis and swim trunks don't count (1 of 24 shirtless photos was hidden as nudity).

The samples are small and the cut-offs were chosen on these same photos, so expect worse results in real use. The filters make mistakes: **don't rely on them as parental control or as proof**. Sex is guessed from how the body looks. Drawings, thumbnails, distant shots and fights without blood slip through more often. For videos, only the cover is checked.

## Use

Images disappear as you scroll. The panel has the filters, the off button (everywhere or just on this site), how many images were hidden on the page and since you installed it, and the option to **cover** images instead of removing them.

Wrong call? In cover mode, hover the image and click **Show**. Missed one? Right-click it and choose **Hide this image**.

## Speed

Each filter you turn on adds time and memory; turned off, it costs nothing. Nudity and underwear go through a small network first, which clears most images. Violence doesn't, so it is the heaviest. Images already seen are instant.

## Develop

No build step: `ext` is the extension. `node --test testes/unidade.test.mjs` runs the unit tests. Browser tests are in `testes`, and `node ferramentas/empacotar.mjs` makes the packages. The texts are in `ext/_locales`.

## License

The code is MIT. The body filter networks are [NotSoSafety](https://huggingface.co/NotSoCompany) and [SigLIP 2](https://huggingface.co/google/siglip2-base-patch16-224), Apache 2.0. The two AI-image networks are by [s-gehring](https://github.com/s-gehring/ai-watermark-addon), who also makes the AI Watermark extension, and are licensed [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/): **non-commercial use only**. See [CREDITOS.txt](ext/CREDITOS.txt).
