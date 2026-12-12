from PIL import Image, ImageDraw
import sys, pathlib
out = pathlib.Path(sys.argv[1])
BG = (21, 25, 30, 255)
Z = ['#8d939c', '#2f7fe0', '#178a4c', '#f7a21b', '#e23b30']
def draw(size, safe, rounded):
    S = size * 4  # dessin sur-échantillonné puis réduit
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if rounded:
        d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.22), fill=BG)
    else:
        d.rectangle([0, 0, S, S], fill=BG)
    box = S * safe
    x0 = (S - box) / 2; y0 = (S - box) / 2
    n = 5; gap = box * 0.045; bw = (box - gap * (n - 1)) / n
    for i in range(n):
        h = box * (0.28 + 0.18 * i)
        x = x0 + i * (bw + gap)
        y = y0 + box - h
        d.rounded_rectangle([x, y, x + bw, y0 + box], radius=int(bw * 0.28), fill=Z[i])
    return im.resize((size, size), Image.LANCZOS)
draw(192, 0.62, False).save(out / 'icon-192.png')
draw(512, 0.62, False).save(out / 'icon-512.png')
draw(512, 0.50, False).save(out / 'icon-maskable-512.png')
draw(180, 0.62, False).save(out / 'apple-touch-icon.png')
draw(64, 0.70, True).save(out / 'favicon-64.png')
print('icônes OK')
