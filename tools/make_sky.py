"""일월오봉도풍 밤하늘 파노라마(정방위도법)를 그린다. 가운데(u=.5)가 정면.
실행: python tools/make_sky.py <출력 폴더>  → sky1~3.jpg"""
import sys, numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageFilter

W, H = 3072, 1536
hexc = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
PAL = [  # 달밤 / 안개 숲 / 붉은 달
    dict(top='#0a1230', mid='#1f3c74', low='#6f93b8', moon='#fff2cf', halo='#9fc4ff', far='#39608c', near='#12465a', lit='#58b7a0', gold='#e9c46a', mist='#87a9c9', cloud='#c9dcf0'),
    dict(top='#04181c', mid='#0f4a4a', low='#7fc0a4', moon='#f2ffe0', halo='#a8f0cc', far='#2c7268', near='#0c3a34', lit='#7ccf86', gold='#e0d078', mist='#8fcbb0', cloud='#d4f2dc'),
    dict(top='#16081c', mid='#5a1838', low='#e08058', moon='#ff6a48', halo='#ff9a5a', far='#7a3050', near='#331436', lit='#d8604e', gold='#ffce74', mist='#e09a78', cloud='#ffd0ac'),
]


def fbm(x, seed, octs=6, f0=3):
    r = np.random.default_rng(seed); y = np.zeros_like(x); a = 1
    for o in range(octs):
        f = f0 * 2 ** o; k = r.random(f); p = x * f; i = np.floor(p).astype(int); t = p - i; t = t * t * (3 - 2 * t)
        y += a * (k[i % f] * (1 - t) + k[(i + 1) % f] * t - .5); a *= .5
    return y


def noise2(u, v, seed, f=6, octs=5):
    r = np.random.default_rng(seed); out = np.zeros_like(u); a = 1
    for o in range(octs):
        n = f * 2 ** o; g = r.random((n + 1, n)); x, y = u * n, v * n; i, j = np.floor(x).astype(int), np.clip(np.floor(y).astype(int), 0, n - 1)
        s, t = x - i, y - j; s = s * s * (3 - 2 * s); t = t * t * (3 - 2 * t); i0, i1 = i % n, (i + 1) % n
        out += a * ((g[j, i0] * (1 - s) + g[j, i1] * s) * (1 - t) + (g[j + 1, i0] * (1 - s) + g[j + 1, i1] * s) * t - .5); a *= .5
    return out


def paint(n):
    P = {k: hexc(v) for k, v in PAL[n].items()}
    u, v = np.meshgrid((np.arange(W) + .5) / W, (np.arange(H) + .5) / H); u, v = u.astype(np.float32), v.astype(np.float32)
    el = (.5 - v) * 180; az = (u - .5) * 360
    mixc = lambda a, b, t: a + (b - a) * np.clip(t, 0, 1)[..., None]
    img = mixc(P['low'][None, None], P['mid'][None, None], el / 24); img = mixc(img, P['top'][None, None], (el - 18) / 48)
    r = np.random.default_rng(3 + n)                                            # 별
    for _ in range(1500):
        x, y = r.integers(2, W - 2), int(H * (.5 - .5 * r.random() ** .7 * .95)); b = r.random() ** 4 * .9 + .1
        if .5 - (y + .5) / H < .10: continue
        img[y, x] += b * np.array([.9, .95, 1]);
        if b > .55: img[y, x - 1:x + 2] += b * .35; img[y - 1:y + 2, x] += b * .35
    ma, me, R = -11.5, 21.5, 4.7                                                    # 달
    d = np.sqrt(((az - ma) * np.cos(np.radians(el))) ** 2 + (el - me) ** 2)
    img += P['halo'] * (.55 * np.exp(-np.maximum(d - R, 0) / 6.5) + .22 * np.exp(-np.maximum(d - R, 0) / 24))[..., None]
    crater = 1 - .16 * np.clip(noise2(u * 9 % 1, v * 4.5 % 1, 9, 5) * 1.8 + .1, 0, 1)
    img = mixc(img, P['moon'][None, None] * 1.12 * crater[..., None], (R - d) / .14 + .5)
    for k, (h, th, ca) in enumerate(((13, 1.5, 0), (20, 1.3, 40), (33, 1.6, 95), (17, 1.2, -80), (41, 1.4, -45))):   # 구름 띠
        c = noise2((u + ca / 360) % 1, np.clip(v * 3 % 1, 0, 1), 20 + k + n * 9, 5, 4); env = np.exp(-((el - h - 5 * c) / (th * (1 + .8 * np.sin(np.radians(az * 2 + ca * 3))))) ** 2)
        img = mixc(img, P['cloud'][None, None], env * .30 * np.clip(.5 + c * 1.6, 0, 1))
    x = u[0]; A = az[0]
    peaks = lambda ps: np.max([h * np.exp(-np.abs((A - a) / w) ** e) for a, h, w, e in ps], axis=0)
    layers = [
        (6 + 6 * (fbm(x, 1, 6, 5) + .5) + 2.0 * fbm(x, 2, 5, 60), .0),
        (peaks([(0, 21, 9.5, 1.5), (-21, 16.5, 8, 1.5), (22, 17, 8, 1.5), (-43, 14, 8, 1.6), (43, 14.5, 8.5, 1.6), (-75, 12, 14, 1.6), (78, 13, 14, 1.6), (120, 12, 18, 1.6), (-125, 13, 18, 1.6), (165, 12, 20, 1.6)]) + 1.6 * fbm(x, 4, 6, 40), .45),
        (3.0 + 5 * (fbm(x, 6, 7, 9) + .4) + 1.2 * fbm(x, 7, 4, 90), .85),
    ]
    for li, (ridge, k) in enumerate(layers):
        ridge = np.maximum(ridge, .5); top = ridge[None, :]; dep = top - el; inside = np.clip(dep / .12 + .5, 0, 1)
        slope = np.gradient(ridge, A)[None, :]; tex = noise2(u, np.clip(v * 2 - .5, 0, 1), 40 + li, 28, 5)
        fold = np.sin(az * 2.3 + 1.6 * np.sin(dep * .55) + tex * 5) * .5 + .5                      # 산주름
        base = P['far'] * (1 - k) + P['near'] * k; c = mixc(base[None, None] * .72, base[None, None] * 1.12, fold)
        shade = np.clip(.52 - .30 * slope + .45 * tex, 0, 1)
        c = mixc(c, P['lit'][None, None], np.clip(1 - dep / (7 if li == 1 else 4), 0, 1) * shade * (.95 if li == 1 else .5))
        c = mixc(c, P['mist'][None, None], np.clip(dep / top, 0, 1) ** 1.7 * (.80 - .22 * li) + (.30 if li == 0 else 0))
        img = mixc(img, c, inside)
        g = np.exp(-(dep / (.17 if li == 1 else .11)) ** 2) * (.95 if li == 1 else .40); g2 = np.exp(-((dep - 1.5 - 1.1 * fold) / .10) ** 2) * (.38 if li == 1 else 0) * (dep < top * .6)
        img = mixc(img, P['gold'][None, None], np.maximum(g, g2))
    img = mixc(img, P['mist'][None, None] * .8, np.exp(-((el + .5) / 3.2) ** 2) * .55)
    ground = P['near'] * .35; img = mixc(img, ground[None, None], (-el - 1) / 7)
    im = Image.fromarray((np.clip(img, 0, 1) * 255 + np.random.default_rng(1).random(img.shape) * .9).clip(0, 255).astype(np.uint8))
    im.save(f'{sys.argv[1]}/sky{n + 1}.jpg', quality=84, optimize=True); return n


if __name__ == '__main__':
    with ProcessPoolExecutor(3) as ex: print(list(ex.map(paint, range(3))))
