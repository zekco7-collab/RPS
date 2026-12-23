"""신물·벼리기 아이콘. 실행: blender -b --python icons.py -- <출력 폴더> [id ...]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib
from lib import *
import random

K, W, GOLD, GOLD_D = lin('#17151b'), lin('#f6f0e2'), lin('#eab544'), lin('#9a6420')
RED, BLUE, YEL, JADE = lin('#d23a2a'), lin('#2a7fd0'), lin('#f0b429'), lin('#4fae8a')
WD, WL = lin('#4a2a18'), lin('#a06a3a')
wood = lambda c: mix(WD, WL, .5 + .5 * math.sin(c.x * 9 + 3 * noise.noise(c * 2.2) + c.z * 3))
stone = lambda c: mix(lin('#55585f'), lin('#b4b4b2'), .5 + .5 * noise.noise(c * 3.4))
S = lambda: vmat('shiny', .25, 0, 0, .5)
M = lambda: vmat('matte', .6)
G = lambda: vmat('metal', .24, 1)
IC = {}


def icon(f): IC[f.__name__] = f; return f


def tri(c, r=.62):                      # 삼태극 색
    a = math.atan2(c.z, c.x) + (c.x ** 2 + c.z ** 2) ** .5 / r * 2.2
    return [RED, YEL, BLUE][int((a / TAU * 3) % 3)]


def fan_disc(p, R, y, col, n=72, m=14):
    prev = None
    for i in range(m + 1):
        r = R * i / m
        ring = [p.bm.verts.new((r * math.cos(TAU * k / n), y, r * math.sin(TAU * k / n))) for k in range(n)] if i else [p.bm.verts.new((0, y, 0))]
        p._paint(ring, col)
        if prev:
            for k in range(n):
                j = (k + 1) % n; p.bm.faces.new(list(dict.fromkeys([prev[k % len(prev)], prev[j % len(prev)], ring[j], ring[k]])))
        prev = ring


@icon
def maetdol():   # 맷돌
    p = Part(); p.lathe([(0, -.55), (.80, -.55), (.86, -.48), (.86, -.12), (.80, -.05), (0, -.05)], stone, seg=44)
    p.lathe([(0, .0), (.66, .0), (.72, .06), (.72, .42), (.66, .48), (.20, .48), (.16, .40), (0, .40)], lambda c: mix(stone(c), W, .15), seg=44); p.obj('a', M())
    q = Part(); q.cyl((.52, -.1, .74), .07, .07, .6, wood); q.ball((.52, -.1, 1.04), .10, wood); q.obj('b', S())
@icon
def gawi():      # 엿장수 가위
    p = Part()
    for s in (-1, 1):
        p.poly([(-.05 * s, -.1), (.13 * s, -.05), (.30 * s, .98), (.12 * s, .90)], .09, lin('#c9ced6'), Matrix.Translation((0, .05 * s, 0)))
        p.tube(arc((-.30 * s, .05 * s, -.52), .27, 0, 360, 25), .065, lin('#3a3d48')); p.tube([(-.02 * s, .05 * s, -.08), (-.14 * s, .05 * s, -.32)], .075, lin('#3a3d48'))
    p.obj('a', vmat('steel', .28, .9)); q = Part(); q.cyl((0, -.08, -.02), .09, .09, .14, GOLD, rot=(math.pi / 2, 0, 0)); q.obj('b', G())
@icon
def bojagi():    # 비단 보자기
    p = Part(); p.ball((0, 0, -.18), (.78, .70, .58), lambda c: [RED, YEL, BLUE, JADE, lin('#c06aa8')][int((math.atan2(c.y, c.x) / TAU + .5) * 10) % 5] if c.z < .2 else RED, seg=48)
    for a in (.5, 2.6, 3.9, 5.6): p.tube([(0, 0, .34), (.22 * math.cos(a), .16 * math.sin(a), .56), (.55 * math.cos(a), .4 * math.sin(a), .62), (.74 * math.cos(a), .5 * math.sin(a), .40)], [.10, .15, .20, .02], lin('#e8604a'), flat=.4)
    p.ball((0, -.02, .42), (.17, .15, .13), lin('#f07a5a')); p.obj('a', S())
@icon
def kkwaenggwari():  # 꽹과리
    p = Part(); p.lathe([(0, .12), (.46, .12), (.70, .08), (.76, .02), (.78, -.16), (.72, -.16), (.70, .0), (0, .04)], lambda c: mix(GOLD_D, GOLD, .7 + .3 * math.sin((c.x ** 2 + c.z ** 2) ** .5 * 40)), rot=(math.pi / 2, 0, 0), seg=56); p.obj('a', G())
    q = Part(); q.tube([(-.25, -.02, .74), (-.12, 0, 1.0), (.12, 0, 1.0), (.25, -.02, .74)], .035, RED); q.tube([(.95, -.35, -.80), (.35, -.35, -.05)], .045, wood); q.ball((.32, -.35, 0), .13, lin('#f0e4c8')); q.obj('b', S())
@icon
def jumeoni():   # 복주머니
    p = Part(); p.ball((0, 0, -.2), (.74, .46, .64), lambda c: YEL if (c.x ** 2 + (c.z + .2) ** 2) ** .5 < .28 and c.y < 0 else RED, seg=56)
    p.lathe([(.26, .32), (.22, .42), (.44, .74), (.40, .76), (.18, .46)], lin('#e85a48'), seg=20); p.tube(arc((0, 0, .41), .25, 0, 360, 28, 'xy'), .05, YEL)
    for s in (-1, 1): p.tube([(s * .16, -.22, .40), (s * .42, -.40, .20), (s * .36, -.50, -.20)], .035, YEL); p.ball((s * .36, -.50, -.26), .08, JADE)
    p.obj('a', S())
@icon
def jipsin():    # 짚신
    p = Part(); st = lambda c: mix(lin('#8a6426'), lin('#e6c67c'), .5 + .5 * math.sin(c.x * 34) * math.cos(c.y * 20))
    for s in (-1, 1):
        o = Vector((0, s * .36, -.25 + .12 * s)); p.ball(o, (.92, .30, .10), st, seg=40)
        p.tube([o + Vector((.34, -.27, .06)), o + Vector((.44, -.16, .34)), o + Vector((.46, 0, .42)), o + Vector((.44, .16, .34)), o + Vector((.34, .27, .06))], [.06, .10, .12, .10, .06], st)
        for t in (-1, 1): p.tube([o + Vector((-.80, t * .10, .05)), o + Vector((-.66, t * .22, .30)), o + Vector((0, t * .29, .22)), o + Vector((.42, t * .16, .32))], .04, st)
    p.obj('a', M())
@icon
def horibyeong(): # 호리병
    p = Part(); p.lathe([(0, -.86), (.38, -.86), (.62, -.60), (.66, -.34), (.50, -.06), (.24, .10), (.30, .26), (.36, .42), (.28, .58), (.12, .70), (.12, .82), (0, .82)], lambda c: mix(lin('#8a3a1c'), lin('#f0a04a'), smooth(-.9, .7, c.z)), seg=48); p.cyl((0, 0, .90), .10, .07, .18, WD)
    p.tube(arc((0, 0, .10), .26, 0, 360, 24, 'xy'), .055, RED); p.tube([(.2, -.2, .10), (.48, -.36, -.12), (.44, -.52, -.55)], [.04, .04, .07], RED); p.obj('a', S())
@icon
def deungjan():  # 등잔
    p = Part(); p.lathe([(0, -.80), (.46, -.80), (.48, -.70), (.14, -.58), (.10, -.10), (.20, .0), (.52, .10), (.60, .26), (.54, .28), (.42, .16), (0, .14)], GOLD, seg=44); p.obj('a', G())
    q = Part(); q.lathe([(0, .24), (.15, .32), (.21, .50), (.15, .74), (.05, .96), (0, 1.08)], lambda c: mix(lin('#fff3a8'), lin('#ff6a1e'), smooth(.3, 1.0, c.z)), seg=20); q.obj('b', vmat('glow', .5, 0, 3.0))
@icon
def buchae():    # 삼태극 부채
    p = Part(); fan_disc(p, .74, -.03, lambda c: tri(c, .74) if (c.x ** 2 + c.z ** 2) ** .5 < .60 else W); fan_disc(p, .74, .03, W)
    p.tube(arc((0, 0, 0), .74, 0, 360, 48), .045, GOLD); p.tube([(0, 0, -.72), (0, 0, -1.24)], [.07, .055], wood); p.tube([(0, 0, -1.24), (.10, 0, -1.40)], [.03, .05], RED); p.obj('a', S())
@icon
def bangmangi():  # 도깨비 방망이
    p = Part(); g0, g1 = Vector((-.62, 0, -.85)), Vector((.50, 0, .80)); n = 14
    p.tube([g0.lerp(g1, i / (n - 1)) for i in range(n)], [.10, .085, .085, .09, .11, .15, .20, .25, .285, .305, .31, .30, .25, .12], wood, seg=22)
    ax = (g1 - g0).normalized(); u = ax.orthogonal().normalized(); w = ax.cross(u)
    for r in range(5):
        for k in range(8):
            a = TAU * (k + .5 * (r % 2)) / 8; v = u * math.cos(a) + w * math.sin(a); b = g0.lerp(g1, .46 + .115 * r) + v * [.17, .225, .275, .295, .27][r]; p.tube([b, b + v * .14], [.06, .004], GOLD, seg=8)
    p.obj('a', S())
@icon
def bangul():    # 방울
    p = Part()
    for x, z, s in ((-.38, -.28, .42), (.38, -.28, .42), (0, .18, .46)): p.ball((x, -.1 if z < 0 else 0, z), s, GOLD, seg=36)
    p.obj('a', G()); q = Part()
    for x, z, s in ((-.38, -.28, .42), (.38, -.28, .42), (0, .18, .46)): q.box((x, -.1 - s * .93 if z < 0 else -s * .93, z - .12 * s), (.40 * s, .10, .09), K, bevel=.02)
    q.tube([(-.38, 0, .1), (0, 0, .78), (.38, 0, .1)], .045, RED); q.tube(arc((0, 0, .86), .13, 0, 360, 18), .045, RED); q.obj('b', S())
@icon
def gat():       # 갓
    p = Part(); p.lathe([(1.10, -.10), (1.06, -.13), (.44, -.02), (.36, .60), (.30, .66), (0, .68), (0, .62), (.40, 0), (1.10, -.07)], lambda c: mix(K, lin('#4a4a58'), .5 + .5 * math.sin(math.atan2(c.y, c.x) * 60)), seg=120, rot=(.18, 0, 0))
    p.tube(arc((0, -.0, .05), .415, 0, 360, 40, 'xy'), .035, lin('#6a2a3a')); 
    for s in (-1, 1): p.tube([(s * .42, -.05, -.08), (s * .40, -.2, -.45), (s * .14, -.3, -.86), (0, -.3, -.95)], .035, YEL); p.ball((s * .40, -.2, -.45), .07, RED)
    p.obj('a', S())
@icon
def hopae():     # 호패
    p = Part(); p.poly([(-.34, -.86), (.34, -.86), (.38, -.80), (.38, .50), (.22, .72), (-.22, .72), (-.38, .50), (-.38, -.80)], .18, wood); p.tube(arc((0, 0, .60), .07, 0, 360, 14), .03, GOLD); p.tube([(0, 0, .64), (-.12, 0, .95), (.12, 0, .95), (0, 0, .64)], .03, RED)
    for z, w in ((.28, .40), (.12, .26), (-.04, .40), (-.30, .34), (-.46, .34)): p.box((0, -.10, z), (w, .03, .055), K)
    for x, z, h in ((0, .12, .42), (-.14, -.40, .30), (.14, -.40, .30)): p.box((x, -.10, z), (.055, .03, h), K)
    p.obj('a', S())
@icon
def buk():       # 북
    p = Part(); p.lathe([(.70, -.40), (.82, -.20), (.86, 0), (.82, .20), (.70, .40)], lambda c: [RED, JADE, YEL][int(math.atan2(c.z, c.x) / TAU * 18) % 3], rot=(math.pi / 2, 0, 0), seg=72)
    fan_disc(p, .72, -.41, lambda c: tri(c, .42) if (c.x ** 2 + c.z ** 2) ** .5 < .42 else lin('#f0e4c8'))
    for i in range(20): p.ball((.70 * math.cos(TAU * i / 20), -.41, .70 * math.sin(TAU * i / 20)), .04, GOLD, seg=8)
    p.obj('a', S())
@icon
def geoul():     # 청동거울
    p = Part(); p.lathe([(0, .06), (.70, .06), (.74, .12), (.84, .10), (.84, -.06), (0, -.06)], lambda c: mix(lin('#2f6a5a'), lin('#c89a4a'), .55 + .45 * math.sin(math.atan2(c.z, c.x) * 24)), rot=(math.pi / 2, 0, 0), seg=96); p.obj('a', G())
    q = Part(); fan_disc(q, .68, -.075, lambda c: mix(lin('#a8d8f0'), lin('#ffffff'), .5 + .5 * math.sin((c.x + c.z) * 5))); q.obj('b', vmat('mirror', .08, .6)); r = Part(); r.tube([(0, 0, .84), (.1, 0, 1.08), (-.1, 0, 1.08), (0, 0, .84)], .035, RED); r.obj('c', S())
@icon
def gamtu():     # 도깨비 감투
    p = Part()
    for z, w, h in ((-.50, .76, .50), (-.02, .66, .46), (.40, .48, .40)): p.lathe([(w * 1.02, 0), (w * 1.04, .05), (w * .92, h * .9), (w * .7, h), (0, h)], lambda c: mix(K, lin('#3a3a5a'), .5 + .5 * math.sin(c.z * 40)), loc=(0, 0, z), seg=48)
    p.lathe([(.80, -.52), (.82, -.44), (.79, -.38)], GOLD, seg=48); p.ball((0, -.74, -.24), (.12, .07, .12), JADE); p.obj('a', S())
    q = Part()
    for i in range(3): q.tube([(-.7 + .7 * i, -.7, -.62), (-.6 + .7 * i, -.8, -.75), (-.74 + .7 * i, -.75, -.92)], [.08, .06, .004], lin('#7fd8ff')); 
    q.obj('b', vmat('glow', .5, 0, 3.0))
@icon
def garakji():   # 쌍가락지
    for s, col in ((-1, JADE), (1, lin('#e8604a'))):
        p = Part(); p.lathe([(.42, -.13), (.56, -.10), (.60, 0), (.56, .10), (.42, .13), (.40, 0), (.42, -.13)], col, loc=(s * .28, s * .08, s * .04), rot=(math.pi / 2 - .3, 0, s * .55), seg=56); p.obj('a', S())
@icon
def hwaro():     # 화로
    p = Part(); p.lathe([(0, -.30), (.50, -.30), (.78, .0), (.80, .22), (.90, .24), (.90, .32), (.70, .32), (.64, .12), (0, .10)], GOLD_D, seg=48)
    for a in (.5, 2.6, 4.7): p.tube([(.48 * math.cos(a), .48 * math.sin(a), -.24), (.62 * math.cos(a), .62 * math.sin(a), -.55), (.56 * math.cos(a), .56 * math.sin(a), -.80)], [.10, .08, .11], GOLD_D)
    p.obj('a', G()); q = Part(); r = random.Random(4)
    for i in range(16): a, d = r.uniform(0, TAU), .5 * math.sqrt(r.random()); q.ball((d * math.cos(a), d * math.sin(a), .24), .14, mix(lin('#4a0f08'), lin('#ff5a1e'), r.random()), seg=8)
    for i in range(7): a, d = r.uniform(0, TAU), r.uniform(0, .3); x, y = d * math.cos(a), d * math.sin(a); q.tube([(x, y, .3), (x * 1.3, y * 1.3, .6), (x * .6, y * .6, r.uniform(.8, 1.15))], [.15, .13, .003], lambda c: mix(lin('#fff0a0'), lin('#ff5a1e'), smooth(.3, 1, c.z)))
    q.obj('b', vmat('glow', .5, 0, 2.4))
@icon
def yeopjeon():  # 엽전 꾸러미
    r = random.Random(2)
    for i in range(6):
        p = Part(); o = (-.52 + .20 * i, .05 * i - .1, -.30 + .13 * i); n = 48; R, q = .50, .15
        outer = [(R * math.cos(TAU * k / n), R * math.sin(TAU * k / n)) for k in range(n)]; inner = []
        for x, y in outer: m = max(abs(x), abs(y)); inner.append((x / m * q, y / m * q))
        X = xf(o, 1, (math.pi / 2 - .25, .5, .5))
        for y in (-.05, .05):
            a = [p.bm.verts.new(X @ Vector((*v, y))) for v in outer]; b = [p.bm.verts.new(X @ Vector((*v, y))) for v in inner]; p._paint(a + b, mix(GOLD_D, GOLD, .75))
            for k in range(n): p.bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
        p.tube([X @ Vector((x, y, 0)) for x, y in outer + outer[:1]], .075, GOLD, seg=8); p.tube([X @ Vector((x * 1.25, y * 1.25, 0)) for x, y in ((-q, -q), (q, -q), (q, q), (-q, q), (-q, -q))], .035, GOLD, seg=6); p.obj('a', G())
    p = Part(); p.tube([(-.95, -.35, -.62), (-.5, -.1, -.3), (.55, .15, .38), (.90, .1, .75)], .05, RED); p.obj('b', S())
@icon
def ppul():      # 황소 뿔
    p = Part(); p.ball((0, .1, -.30), (.46, .34, .40), lin('#7a4a2a'), seg=28)
    for s in (-1, 1): p.tube([(s * (.30 + .62 * math.sin(t * 1.9)), .05 - .15 * t, -.14 + .22 * t + 1.0 * t * t) for t in [i / 15 for i in range(16)]], [.20 * (1 - i / 15) ** .7 + .01 for i in range(16)], lambda c: mix(lin('#f4e6c4'), K, smooth(.45, .95, c.z)), seg=16)
    p.tube(arc((0, -.24, -.52), .13, 180, 360, 14), .04, GOLD); p.obj('a', S())
@icon
def yut():       # 윷
    for i, (x, z, a) in enumerate(((-.48, .05, .32), (-.12, -.05, -.22), (.22, .08, .14), (.55, -.04, -.38))):
        p = Part(); f = i % 2; prof = [(.17 * math.cos(math.pi * k / 10), .17 * math.sin(math.pi * k / 10)) for k in range(11)]
        X = Matrix.Translation((x, -.1 * i, z)) @ Euler((0, a, 0)).to_matrix().to_4x4() @ Euler((0, 0, math.pi if f else 0)).to_matrix().to_4x4(); rings = []
        for h, s in ((-.88, .72), (-.78, .95), (0, 1.1), (.78, .95), (.88, .72)): rings.append([p.bm.verts.new(X @ Vector((u * s, v * s, h))) for u, v in prof])
        for a0, b0 in zip(rings, rings[1:]):
            for k in range(11): j = (k + 1) % 11; p.bm.faces.new((a0[k], a0[j], b0[j], b0[k]))
        p.bm.faces.new(rings[0]); p.bm.faces.new(rings[-1]); p._paint([v for r in rings for v in r], wood if not f else lin('#e8cf9c'))
        if not f:
            for z0 in (-.45, 0, .45):
                for t in (-1, 1): p.tube([X @ Vector((-.09 * t, -.025, z0 - .09)), X @ Vector((.09 * t, -.025, z0 + .09))], .022, RED, seg=6)
        p.obj('a', S())
@icon
def siltarae():  # 삼신할매 실타래
    p = Part()
    for i in range(9): z = -.44 + .11 * i; p.tube(arc((0, 0, z), .46 - .3 * abs(z) ** 2, 0, 360, 36, 'xy'), .075, mix(RED, lin('#ff8a6a'), i % 2 * .6), seg=8)
    for z in (-.62, .62): p.lathe([(0, z - .07), (.56, z - .07), (.60, z), (.56, z + .07), (0, z + .07)], wood, seg=36)
    p.tube([(.42, -.2, -.3), (.8, -.3, -.5), (.62, -.4, -.85), (.95, -.4, -.95)], .035, RED); p.obj('a', S())
@icon
def yeouiju():   # 여의주
    p = Part(); p.ball((0, 0, .08), .62, lambda c: mix(lin('#2a6aff'), lin('#c8fff4'), smooth(-.5, .6, c.z + .3 * noise.noise(c * 2.5))), seg=56); p.obj('a', vmat('orb', .05, 0, .55, 1))
    q = Part()
    for i in range(5): a = -2.4 + 1.2 * i; q.tube([(.56 * math.cos(a), .15 + .1 * math.sin(a), -.50), (.86 * math.cos(a), .1, -.10), (.70 * math.cos(a), .05, .42 + .2 * (i % 2)), (.86 * math.cos(a), .0, .72 + .2 * (i % 2))], [.12, .10, .07, .004], lambda c: mix(lin('#ffd84a'), RED, smooth(-.4, .8, c.z)))
    q.obj('b', vmat('glow', .5, 0, 1.2))
@icon
def deungbul():  # 등불 (목숨)
    p = Part(); p.lathe([(.34, -.62), (.52, -.55), (.60, -.02), (.60, .02), (.52, .55), (.34, .62)], lambda c: RED if c.z > 0 else BLUE, seg=44); p.obj('a', vmat('paper', .7, 0, 1.0))
    q = Part()
    for z in (-.64, .64): q.lathe([(.2, z - .05), (.38, z - .05), (.38, z + .05), (.2, z + .05)], GOLD, seg=32)
    q.tube(arc((0, 0, .76), .16, 0, 180, 14), .035, GOLD); q.tube([(0, 0, -.68), (0, 0, -1.02)], [.05, .10], RED); q.obj('b', G())


def ball(col, extra=None):
    p = Part(); p.ball((0, 0, 0), .70, col, seg=64); p.obj('a', S())
@icon
def soetmul():   # 쇳물 — 무거운 공
    p = Part(); p.ball((0, 0, 0), .72, lambda c: mix(lin('#2b2e38'), lin('#8a90a0'), smooth(-.5, .6, c.z)), seg=48); p.obj('a', vmat('steel', .3, .9)); q = Part()
    for k in range(3): q.tube([(.74 * math.cos(a) * math.cos(k * 1.05), .74 * math.cos(a) * math.sin(k * 1.05), .74 * math.sin(a)) for a in [TAU * i / 48 for i in range(49)]], .045, lin('#c8a05a'))
    q.obj('b', G())
@icon
def geumchil():  # 금칠
    p = Part(); p.ball((0, 0, 0), .72, lambda c: mix(GOLD_D, lin('#ffd45a'), smooth(-.6, .5, c.z)), seg=48); p.obj('a', G()); q = Part()
    for x, z, s in ((.66, .60, .2), (-.70, .42, .14), (.42, -.78, .12)): q.poly([(0, s), (s * .22, s * .22), (s, 0), (s * .22, -s * .22), (0, -s), (-s * .22, -s * .22), (-s, 0), (-s * .22, s * .22)], .04, W, Matrix.Translation((x, -.5, z)))
    q.obj('b', vmat('glow', .5, 0, 2.4))
@icon
def bulssi():    # 불씨
    p = Part(); p.ball((0, 0, -.18), .60, lambda c: mix(lin('#ffb030'), lin('#8a1408'), smooth(-.05, .30, abs(noise.noise(c * 4)))), seg=48); p.obj('a', vmat('ember', .4, 0, .9)); q = Part(); r = random.Random(5)
    for i in range(16): a, e = r.uniform(0, TAU), r.uniform(.2, 1.4); v = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))) * .56; b = v + Vector((0, 0, -.18)); L = r.uniform(.4, .8); q.tube([b, b + v * .25 + Vector((0, 0, L * .5)), b + Vector((v.x * .1, 0, L))], [.17, .12, .003], lambda c, b=b, L=L: mix(lin('#fff0a0'), lin('#ff4a1a'), smooth(0, .8, (c - b).length / L)))
    q.obj('b', vmat('glow', .5, 0, 1.6))
@icon
def bunsin():    # 분신
    for i, (x, y, z, s, c) in enumerate(((-.40, .5, .26, .42, lin('#8ab8e8')), (.44, .4, .20, .42, lin('#8ab8e8')), (0, -.1, -.16, .60, BLUE))): p = Part(); p.ball((x, y, z), s, lambda v, c=c, z=z: mix(c, W, .5 * smooth(0, .6, v.z - z)), seg=40); p.obj('a', S())
@icon
def dungap():    # 둔갑
    p = Part(); p.ball((0, 0, 0), .62, lambda c: tri(c, .62), seg=72); p.obj('a', S()); q = Part()
    for k in range(3):
        a0 = 120 * k + 20; pts = arc((0, -.1, 0), .88, a0, a0 + 78, 14); q.tube(pts, [.05] * 14, GOLD); e, f = Vector(pts[-1]), Vector(pts[-2]); q.tube([e, e + (e - f).normalized() * .24], [.13, .002], GOLD)
    q.obj('b', G())
@icon
def geoin():     # 거인
    p = Part(); p.ball((.10, 0, .06), .82, lambda c: mix(lin('#8f1d14'), lin('#f0583f'), smooth(-.7, .7, c.z)), seg=48); p.ball((-.70, -.5, -.66), .22, lin('#f0b429'), seg=24); p.obj('a', S())
@icon
def saegong():   # 새 공
    for x, z, c in ((0, .40, RED), (-.44, -.32, YEL), (.44, -.32, BLUE)): p = Part(); p.ball((x, 0, z), .43, lambda v, c=c, z=z: mix(mix(c, K, .4), c, smooth(-.4, .3, v.z - z)), seg=40); p.obj('a', S())


def go(out):
    ids = args()[1:] or list(IC)
    for k in ids:
        reset(); lib._mats.clear(); IC[k]()
        cycles(40, (160, 160)); world((.32, .34, .42), .8)
        light('AREA', (-2.6, -3.4, 4.2), 330, (1, .92, .80), 1.8); light('AREA', (3.2, 1.2, 1.8), 260, (.55, .70, 1), 1.4); light('AREA', (0, -4, -2.5), 60, (1, .8, .7), 2)
        meshes = [o for o in bpy.data.objects if o.type == 'MESH']; bpy.context.view_layer.update()
        pts = [o.matrix_world @ v.co for o in meshes for v in o.data.vertices]
        cam = camera((1.6, -6, 2.6), (0, 0, 0), ortho=3); Rm = cam.rotation_euler.to_matrix(); r, u = Rm @ Vector((1, 0, 0)), Rm @ Vector((0, 1, 0))
        a, b = [q.dot(r) for q in pts], [q.dot(u) for q in pts]
        cam.location += r * ((min(a) + max(a)) / 2 - cam.location.dot(r)) + u * ((min(b) + max(b)) / 2 - cam.location.dot(u))
        cam.data.ortho_scale = max(max(a) - min(a), max(b) - min(b)) * 1.08
        render(os.path.join(out, 'i_' + k + '.png')); print('icon', k)


if __name__ == '__main__':
    main(go)
