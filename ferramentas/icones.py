# Gera os ícones: um rosto com a tarja nos olhos. uso: python ferramentas/icones.py
from PIL import Image, ImageDraw
T, A, B = (29, 29, 27, 255), (245, 197, 24, 255), (255, 255, 255, 255)
def icone(n):
    k = 8; N = n * k; im = Image.new("RGBA", (N, N), A); d = ImageDraw.Draw(im); p = lambda *v: [round(N * x) for x in v]
    d.ellipse(p(.10, .74, .90, 1.5), fill=B)          # ombros
    d.ellipse(p(.25, .08, .75, .72), fill=B)          # cabeça
    d.rectangle(p(.08, .28, .92, .48), fill=T)        # tarja
    return im.resize((n, n), Image.LANCZOS)
for n in (16, 32, 48, 128): icone(n).save(f"ext/icones/{n}.png", optimize=True)
