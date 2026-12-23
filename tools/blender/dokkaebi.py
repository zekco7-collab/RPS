"""도깨비 14명 — 부위별 노드(몸·머리·눈·눈꺼풀·눈썹·입·팔)로 나눠 내보낸다. 애니메이션은 게임 코드가 맡는다.
실행: blender -b --python dokkaebi.py -- <출력 폴더> [glb|portrait|all] [id ...]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
import random

BLACK, WHITE, BONE, GOLD = lin('#17151b'), lin('#f6f0e2'), lin('#efe0bd'), lin('#e8b23a')
RED, INK = lin('#b8322a'), lin('#241f2b')

SPECS = {
    'kkoma':   dict(skin='#7fcf9b', deep='#2f8a6a', horns=1, hsize=.7, hair='#2b2433', cloth='#e9dcc0', trim='#c8443a', body=.86, brow=0, extra='sprout'),
    'tal':     dict(skin='#e58a4e', deep='#a8452a', horns=2, hsize=.8, hair='#1c1a22', cloth='#3d6fb4', trim='#f3e6c6', body=.98, brow=.25, extra='mask'),
    'jangseung': dict(skin='#b98552', deep='#6b4427', horns=0, hsize=1, hair='#3a2a1e', cloth='#6f4a2c', trim='#c8443a', body=1.05, brow=.5, extra='jangseung'),
    'bulkkun': dict(skin='#d9553b', deep='#7d1f22', horns=2, hsize=.8, hair='#ffb02e', cloth='#33272f', trim='#ffb02e', body=1.0, brow=.55, extra='fire'),
    'angae':   dict(skin='#a9b8cf', deep='#5b6b8c', horns=1, hsize=.9, hair='#e6ebf4', cloth='#6e7f9e', trim='#e6ebf4', body=.94, brow=-.25, extra='satgat'),
    'munjigi': dict(skin='#6b9fd4', deep='#2c4f8a', horns=2, hsize=.75, hair='#1a1a26', cloth='#4b3a66', trim='#e8b23a', body=1.14, brow=.6, extra='helmet'),
    'kkeopjil': dict(skin='#9cc45c', deep='#4d7a34', horns=1, hsize=.6, hair='#2d3a22', cloth='#5e7d3c', trim='#e6d8a4', body=1.08, brow=-.1, extra='shell'),
    'byeondeok': dict(skin='#d47bb5', deep='#5f3f9e', horns=2, hsize=.9, hair='#3b2a5e', cloth='#f0c35a', trim='#3fa7a0', body=.94, brow=.1, extra='half'),
    'gudusoe': dict(skin='#e3b45e', deep='#9a6424', horns=1, hsize=.6, hair='#2a211b', cloth='#7a2f58', trim='#e8b23a', body=1.22, brow=-.15, extra='rich'),
    'eoreum':  dict(skin='#8fd8ee', deep='#3d7fc0', horns=2, hsize=.95, hair='#eafaff', cloth='#dcefff', trim='#4aa3df', body=.98, brow=.35, extra='ice'),
    'tujeon':  dict(skin='#8d78c9', deep='#43317f', horns=1, hsize=.85, hair='#17141f', cloth='#1f2a3d', trim='#c8443a', body=1.0, brow=.3, extra='gambler'),
    'kim':     dict(skin='#4f9f86', deep='#1f5a55', horns=1, hsize=1.35, hair='#1b1820', cloth='#d9772f', trim='#1b1820', body=1.2, brow=.6, extra='club'),
    'ssang':   dict(skin='#c8504f', deep='#742436', horns=2, hsize=1.0, hair='#17141d', cloth='#d9772f', trim='#1b1820', body=1.28, brow=.55, extra='twin'),
    'wang':    dict(skin='#7a4fb0', deep='#3a1f66', horns=2, hsize=1.5, hair='#14101c', cloth='#a8242c', trim='#e8b23a', body=1.32, brow=.6, extra='king'),
}
HEAD_R = .60


def tiger(base=lin('#d9772f'), stripe=BLACK):
    def f(co):
        n = math.sin(co.z * 17 + 5 * noise.noise(co * 2.6) + 2.2 * math.sin(co.x * 5))
        return mix(base, stripe, smooth(.35, .55, n))
    return f


def tuft(p, base, dirv, length, r, color, bend=.35, n=6):
    base, d = Vector(base), Vector(dirv).normalized()
    pts, rad = [], []
    for i in range(n):
        t = i / (n - 1)
        pts.append(base + d * length * t + Vector((0, 0, -bend * length * t * t)))
        rad.append(r * (1 - t) ** .75 + .004)
    p.tube(pts, rad, color, seg=7)


def horn(p, base, side, size, color_a, color_b):
    """마디가 있는 굽은 뿔."""
    bx, by, bz = base
    pts, rad, n = [], [], 16
    L = .46 * size
    for i in range(n):
        t = i / (n - 1)
        pts.append((bx + side * (.13 * size * math.sin(t * 2.2)), by - .10 * size * t * t, bz + L * t))
        rad.append((.118 * size * (1 - t) ** .8 + .008) * (1 + .07 * math.sin(t * 34)))
    p.tube(pts, rad, lambda c: mix(color_a, color_b, smooth(bz, bz + L, c.z)), seg=12)


def build(kid, ox=0.0):
    s = SPECS[kid]
    rnd = random.Random(kid)
    skin, deep = lin(s['skin']), lin(s['deep'])
    hairc, cloth, trim = lin(s['hair']), lin(s['cloth']), lin(s['trim'])
    B = s['body']; ex = s['extra']
    matte, shiny = vmat('matte', .62), vmat('shiny', .26, 0, 0, .5)
    root = empty('dk_' + kid)
    hz = .98 + .30 * B                     # 머리 중심 높이
    neck = empty('head_' + kid, (0, 0, hz - .42), root)

    # ── 몸통 ──
    p = Part()
    p.ball((0, 0, .46), (.60 * B, .50 * B, .62), cloth, seg=28)
    p.ball((0, -.03, .86), (.44 * B, .36 * B, .30), cloth, seg=24)
    body = meld(p.obj('body_' + kid, matte, root), .05, 5, 2200, (
        tiger(cloth) if ex in ('club', 'twin') else
        (lambda c: mix(mix(cloth, INK, .55), cloth, smooth(-.1, .7, c.z)))))
    bvh = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())

    def on_body(x, z, off=.012):
        h = bvh.ray_cast(Vector((x, -3, z)), Vector((0, 1, 0)))[0]
        return Vector((x, (h.y if h else -.3) - off, z))
    d = Part()
    if ex in ('club', 'twin'):             # 가죽 끈
        d.tube([on_body(-.34 * B + .68 * B * t / 12, 1.02 - .70 * t / 12, .0) for t in range(13)], .05, trim, seg=8, flat=.5)
        d.ball(on_body(0.0, .67), (.10, .04, .10), GOLD)
    else:                                  # 저고리 깃·동정·고름
        for sx in (-1, 1):
            d.tube([on_body(sx * (.25 * B) * (1 - t / 9) - .05 * t / 9, 1.06 - .42 * t / 9, .0) for t in range(10)], .062, trim, seg=8, flat=.45)
            d.tube([on_body(sx * (.21 * B) * (1 - t / 9) - .05 * t / 9, 1.08 - .36 * t / 9, .02) for t in range(10)], .026, WHITE, seg=8, flat=.5)
        d.tube([on_body(-.05 + .16 * t / 6, .62 - .34 * t / 6, .02) for t in range(7)], [.03, .034, .036, .038, .04, .042, .044], trim, seg=8, flat=.4)
        d.tube([on_body(-.05 - .02 * t / 6, .62 - .40 * t / 6, .02) for t in range(7)], [.03, .034, .036, .038, .04, .042, .044], trim, seg=8, flat=.4)
        d.ball(on_body(-.05, .62), (.05, .035, .05), trim)
    if ex == 'rich':
        for i, (x, z) in enumerate([(.30, .46), (.40, .30), (-.36, .36)]):
            q = on_body(x, z, .05)
            d.ball(q, (.13, .10, .14), lin(['#c8443a', '#3f8f6a', '#3d6fb4'][i]))
            d.cyl(q + Vector((0, 0, .14)), .05, .085, .07, GOLD, seg=14)
    if ex == 'shell':
        def sh(c):
            v = noise.voronoi(Vector((c.x * 3.4, c.y * 3.4, c.z * 3.4)))[0]
            return mix(lin('#2f4a20'), lin('#8fae4a'), smooth(.02, .16, v[1] - v[0]))
        d.ball((0, .34, .62), (.78, .46, .80), sh, seg=56)
        d.tube([(.76 * math.cos(a), .22, .62 + .78 * math.sin(a)) for a in [TAU * i / 40 for i in range(41)]], .06, lin('#e6d8a4'), seg=8)
    if ex == 'king':
        d.ball(on_body(0, .52, -.02), (.23, .05, .23), GOLD, seg=28)
        d.tube([on_body(.13 * math.cos(a), .52 + .13 * math.sin(a), .035) for a in [i * .42 for i in range(16)]], [.012 + .001 * i for i in range(16)], RED, seg=6)
        for sx in (-1, 1):
            d.ball((sx * .52, -.02, .98), (.24, .22, .11), GOLD, seg=20)
    if ex == 'helmet':
        for sx in (-1, 1):
            for k in range(3):
                d.ball((sx * (.50 + .06 * k), -.02, 1.0 - .11 * k), (.22, .24, .075), mix(cloth, GOLD, .25 if k % 2 else .7), rot=(0, sx * .35, 0), seg=16)
    if ex == 'gambler':
        for i, a in enumerate((-.35, -.05, .25)):
            q = on_body(.30, .72, .03 + .012 * i)
            d.box(q + Vector((math.sin(a) * .13, 0, math.cos(a) * .13)), (.085, .012, .27), WHITE, rot=(0, a, 0))
            d.box(q + Vector((math.sin(a) * .20, -.009, math.cos(a) * .20)), (.045, .006, .05), RED, rot=(0, a + .78, 0))
    d.obj('trim_' + kid, shiny, root)

    # ── 머리 ──
    def head_at(cx, name, parent, sc=1.0, face=True):
        c0 = Vector((cx, 0, hz)); R = HEAD_R * sc
        P = lambda x, y, z: (c0.x + x * sc, c0.y + y * sc, c0.z + z * sc)
        p = Part()
        p.ball(P(0, 0, 0), (R * 1.05, R * .95, R * .96), skin, seg=32)
        p.ball(P(0, -.10, -.22), (R * .92, R * .78, R * .60), skin, seg=24)
        for sx in (-1, 1):
            p.ball(P(sx * .33, -.33, -.13), (R * .33, R * .27, R * .28), skin)
            pts = [P(sx * (.50 + .34 * t), .04 + .10 * t, .02 + .26 * t * t + .03) for t in [i / 7 for i in range(8)]]
            p.tube(pts, [.15 * sc, .17 * sc, .165 * sc, .14 * sc, .11 * sc, .075 * sc, .045 * sc, .015], skin, seg=12, flat=.45)
        p.ball(P(0, -.60, -.03), (.165 * sc, .145 * sc, .125 * sc), skin)
        for sx in (-1, 1): p.ball(P(sx * .105, -.565, -.055), (.082 * sc, .08 * sc, .07 * sc), skin)

        def col(c):
            q = (c - c0) / sc
            k = mix(deep, skin, smooth(-.62, .12, q.z + .10 * noise.noise(c * 3)))
            nose = 1 - smooth(.12, .24, (q - Vector((0, -.62, -.03))).length)
            ear = smooth(.62, .84, abs(q.x))
            cheek = 1 - smooth(.10, .27, min((q - Vector((sx * .38, -.44, -.14))).length for sx in (-1, 1)))
            blush = mix(skin, lin('#e8504a'), .55)
            k = mix(k, blush, max(nose * .75, ear * .6, cheek * .5))
            if ex == 'half' and q.x > .012 + .05 * math.sin(q.z * 9):
                k = mix(k, lin('#4a5fc0'), .82)
            if ex == 'jangseung':
                k = mix(k, deep, .55 * smooth(.2, .7, math.sin(q.x * 34 + 6 * noise.noise(Vector((q.x * 2, q.y * 2, q.z * .8))))))
            return k
        head = meld(p.obj(name, matte, parent, origin=tuple(world_loc(parent))), .034 * sc, 4, 4200)
        hw = world_loc(head)
        paint(head, lambda c: col(c + hw))
        bv = BVHTree.FromObject(head, bpy.context.evaluated_depsgraph_get())

        def on(x, z, off=.0):
            o = c0 + Vector((x * sc, -4, z * sc)) - hw
            h = bv.ray_cast(o, Vector((0, 1, 0)))[0]
            return (h if h else Vector((x * sc, -R * .8, z * sc))) + hw + Vector((0, -off * sc, 0))

        # 눈·눈꺼풀·눈썹
        ey, ez, er = .225, .155, .165
        for sx, tagc in ((-1, 'L'), (1, 'R')):
            q = on(sx * ey, ez); c = q + Vector((0, .085 * sc, 0))
            patch = ex == 'gambler' and sx == 1
            iris = lin({'fire': '#ffcf3a', 'ice': '#2f7fd6', 'king': '#ff4a3a', 'twin': '#ffcf3a', 'satgat': '#9fd0ff'}.get(ex, '#f0a52a'))

            def ec(co, c=c):
                v = (co - c).normalized(); a = math.degrees(math.acos(max(-1, min(1, v.dot(Vector((-sx * .10, -1, -.04)).normalized())))))
                if (v - Vector((.26, -.93, .30)).normalized()).length < .20: return (1, 1, 1)
                return BLACK if a < 17 else iris if a < 32 else mix(iris, BLACK, .6) if a < 37 else WHITE
            e = Part()
            if patch:
                e.ball(c, (er * sc * 1.16, er * sc * .95, er * sc * 1.12), BLACK, seg=28)
                e.tube([on(sx * ey + t * .16, ez + t * .17, .012) for t in (-3.2, -2.4, -1.6, -.8, 0, .8, 1.4, 1.9)], .02 * sc, BLACK, seg=6)
            else:
                e.ball(c, er * sc, ec, rot=(math.pi / 2, 0, 0), seg=44)
            e.obj('eye%s_%s' % (tagc, name), shiny, parent, origin=c)
            if not patch:
                l = Part()
                prof = [(math.sin(a) * er * 1.09 * sc, math.cos(a) * er * 1.09 * sc) for a in [math.pi / 2 * i / 9 for i in range(10)]]
                l.lathe(prof, mix(deep, skin, .55), loc=c, seg=24)
                l.obj('lid%s_%s' % (tagc, name), matte, parent, origin=c)
            b = Part(); bc = on(sx * .24, ez + .235, .02); tilt = s['brow']
            pts, rad = [], []
            for i in range(9):
                t = i / 8; x = .07 + .33 * t
                pts.append(on(sx * x, ez + .215 + .05 * math.sin(t * math.pi) + tilt * (t - .45) * .32, .025)); rad.append((.050 * math.sin(math.pi * (.16 + .80 * t)) + .012) * sc)
            b.tube(pts, rad, hairc if ex not in ('ice', 'satgat') else WHITE, seg=8, flat=.8)
            for i in (3, 5, 7):
                tuft(b, pts[i], (sx * .55, -.35, .75), .11 * sc, .03 * sc, hairc if ex not in ('ice', 'satgat') else WHITE, 0, 4)
            b.obj('brow%s_%s' % (tagc, name), matte, parent, origin=bc)

        # 입 — 초승달 모양 웃음 + 송곳니
        m = Part(); W, N = .30, 18; mc = on(0, -.27)
        up = [on(W * (2 * i / N - 1), -.235 + .075 * (2 * i / N - 1) ** 2, .010) for i in range(N + 1)]
        lo = [on(W * (2 * i / N - 1), -.235 + .075 * (2 * i / N - 1) ** 2 - .155 * (1 - (2 * i / N - 1) ** 2) ** .8 - .004, .010) for i in range(N + 1)]
        va = [m.bm.verts.new(v) for v in up]; vb = [m.bm.verts.new(v) for v in lo]
        vm = [m.bm.verts.new((a + b) / 2 + Vector((0, -.004, 0))) for a, b in zip(up, lo)]
        for x in range(N):
            m.bm.faces.new((va[x], va[x + 1], vm[x + 1], vm[x])); m.bm.faces.new((vm[x], vm[x + 1], vb[x + 1], vb[x]))
        m._paint(va + vm, lin('#4a1018')); m._paint(vb, lin('#c8464a'))
        m.tube(up, [.012 * sc + .010 * sc * math.sin(math.pi * i / N) for i in range(N + 1)], mix(deep, BLACK, .3), seg=6)
        for i in range(5, N - 4, 2):
            m.box(up[i] + Vector((0, -.004, -.022 * sc)), (.026 * sc, .014, .036 * sc), WHITE, bevel=.004)
        for sx in (-1, 1):
            i = N // 2 + sx * 5; j = up[i]
            m.tube([j + Vector((sx * .01, -.012, -.05 * sc)), j + Vector((sx * .015, -.028, .03 * sc)), j + Vector((sx * .02, -.03, .11 * sc))], [.032 * sc, .027 * sc, .002], BONE, seg=8)
        m.obj('mouth_' + name, shiny, parent, origin=mc)

        # 머리카락·뿔·쓰개
        h, g = Part(), Part()
        if ex == 'fire':
            for i in range(46):
                a, el = rnd.uniform(0, TAU), rnd.uniform(.55, 1.5)
                v = Vector((math.cos(a) * math.cos(el), .25 + math.sin(a) * math.cos(el) * .8, math.sin(el)))
                if v.y < -.25 and el < 1.05: continue
                b0 = c0 + v.normalized() * R * .9; L = rnd.uniform(.32, .68) * sc
                tuft(h, b0, v + Vector((0, .1, 1.1)), L, .11 * sc, lambda c, b0=b0, L=L: mix(lin('#fff0a0'), lin('#ff5a1e'), smooth(0, .8, (c - b0).length / L)), -.35)
        elif ex not in ('satgat', 'helmet', 'king'):
            top = {'sprout': 26, 'jangseung': 0, 'rich': 18}.get(ex, 40)
            for i in range(top):
                a, el = rnd.uniform(0, TAU), rnd.uniform(.35, 1.45)
                v = Vector((math.cos(a) * math.cos(el), .22 + math.sin(a) * math.cos(el) * .85, math.sin(el)))
                if v.y < -.42 or (v.y < -.12 and el < .95): continue
                b0 = c0 + v.normalized() * R * .90
                tuft(h, b0, v + Vector((0, .25, .35)), rnd.uniform(.20, .40) * sc, .10 * sc, mix(hairc, WHITE, rnd.uniform(0, .10)), .5)
            if top: h.ball(P(0, .10, .13), (R * .99, R * .93, R * .90), hairc, seg=22)
        else:
            h.ball(P(0, .12, .06), (R * 1.0, R * .92, R * .92), hairc, seg=22)
        if ex == 'satgat':
            straw = lambda c: mix(lin('#8a6a34'), lin('#d9bd7c'), .5 + .5 * math.sin(math.atan2(c.y - c0.y, c.x - c0.x) * 46) * (.6 + .4 * math.sin(c.z * 70)))
            h.lathe([(1.02, .16), (1.0, .19), (.72, .36), (.40, .56), (.12, .72), (0, .75), (0, .70), (.40, .50), (1.02, .16)], straw, loc=P(0, .04, .10), scale=sc, rot=(-.10, 0, 0), seg=72)
            for sx in (-1, 1): h.tube([P(sx * .56, -.05, .30), P(sx * .52, -.30, -.10), P(sx * .30, -.42, -.42), P(0, -.44, -.55)], .014, RED, seg=6)
        if ex == 'helmet':
            g.lathe([(.68, 0), (.70, .05), (.63, .09), (.60, .22), (.50, .40), (.30, .54), (.10, .60), (.06, .72), (.10, .78), (.05, .86), (0, .96)], lambda c: GOLD if (c.z - c0.z) > .70 or (c.z - c0.z) < .30 else lin('#2b2f45'), loc=P(0, .05, .20), scale=sc, seg=40)
            for a in range(8):
                t = TAU * a / 8; g.tube([P(math.cos(t) * r, .05 + math.sin(t) * r, .20 + z) for r, z in ((.61, .22), (.51, .40), (.31, .54), (.11, .60))], .022, GOLD, seg=6)
            for i in range(14): tuft(h, P(0, .05, 1.10), (rnd.uniform(-.7, .7), rnd.uniform(.1, 1), rnd.uniform(.2, .9)), .42, .05, RED, .9)
        if ex == 'rich':
            for k in range(3):
                w = .46 - .03 * k
                g.lathe([(w, 0), (w * .86, .10), (w * 1.02, .26), (w * .94, .26), (w * .80, .10), (w * .9, 0)], BLACK, loc=P(0, .06, .46 + .10 * k), scale=(sc, sc * .8, sc), seg=6)
        if ex == 'mask':          # 이마 위로 밀어 올린 하회탈
            M = Matrix.Translation(P(.10, -.36, .60)) @ Euler((-.85, .1, -.12)).to_matrix().to_4x4()
            base = lin('#f0e2c4')
            g.lathe([(0, .10), (.12, .095), (.22, .06), (.27, 0), (.25, -.03), (0, -.02)], base, loc=P(.10, -.36, .60), scale=(1.0, 1.22, 1), rot=(.75, .1, -.12), seg=30)
            M = Matrix.Translation(P(.10, -.36, .60)) @ Euler((.75, .1, -.12)).to_matrix().to_4x4()
            for sx in (-1, 1): g.tube([M @ Vector((sx * (.05 + .11 * t), .10 - .05 * (2 * t - 1) ** 2, .115 - .05 * t)) for t in [i / 6 for i in range(7)]], .016, BLACK, seg=6)
            g.tube([M @ Vector((-.11 + .22 * t, -.17 + .07 * (2 * t - 1) ** 2, .092)) for t in [i / 8 for i in range(9)]], .02, RED, seg=6)
            g.ball(M @ Vector((0, -.02, .115)), (.032, .07, .035), mix(base, RED, .2), rot=(.75, .1, -.12))
            for sx in (-1, 1): g.ball(M @ Vector((sx * .14, -.06, .085)), (.03, .03, .012), RED, rot=(.75, .1, -.12))
        if ex == 'sprout':
            g.tube([P(0, 0, .55), P(.02, -.02, .74), P(.05, -.04, .86)], [.028, .022, .016], lin('#5f9a3a'), seg=8)
            for sx in (-1, 1): g.ball(P(.05 + sx * .13, -.04, .92), (.15, .05, .065), lin('#7cc24a'), rot=(0, -sx * .45, 0))
        if ex == 'jangseung':
            g.lathe([(.60, 0), (.64, .05), (.50, .08), (.42, .34), (.36, .36), (0, .37)], BLACK, loc=P(0, .05, .40), scale=sc, seg=30)
            g.box(P(0, -.40, .50), (.10, .06, .13), RED, bevel=.01)
            for sx in (-1, 1): g.cyl(P(sx * .66, .06, .46), .05, .05, .34, BLACK, rot=(0, math.pi / 2, 0), seg=14)
        if ex == 'king':          # 면류관
            g.lathe([(.56, 0), (.60, .02), (.58, .30), (.54, .30), (.54, .02)], lambda c: GOLD if math.sin(math.atan2(c.y - c0.y, c.x - c0.x) * 12) > -.2 and c.z - c0.z > .40 else BLACK, loc=P(0, .05, .34), scale=sc, seg=48)
            g.box(P(0, -.02, .72), (.98 * sc, 1.20 * sc, .05), BLACK, rot=(.08, 0, 0), bevel=.015)
            g.box(P(0, -.02, .75), (.86 * sc, 1.06 * sc, .012), RED, rot=(.08, 0, 0))
            for i in range(7):
                x = -.39 + .13 * i
                for k in range(5): g.ball(P(x, -.60, .60 - .062 * k), .026, [RED, GOLD, lin('#3f8fd0'), WHITE, GOLD][(k + i) % 5], seg=8)
        if ex == 'half':
            for sx in (-1, 1): g.ball(P(sx * .30, .02, .66), (.16, .15, .15), [lin('#f0c35a'), lin('#3fa7a0')][(sx + 1) // 2], seg=18)
        n, hs = s['horns'], s['hsize']
        ca, cb = (lin('#8fd0ff'), WHITE) if ex == 'ice' else (GOLD, lin('#fff0b8')) if ex == 'king' else (lin('#8a6a44'), BONE)
        topz = {'helmet': .30, 'king': .22, 'rich': .30, 'satgat': .52}.get(ex, .42)
        if n == 1: horn(g, P(0, -.24 if ex != 'satgat' else -.05, topz + .06), .3, hs * sc, ca, cb)
        elif n == 2:
            for sx in (-1, 1): horn(g, P(sx * (.52 if ex in ('helmet', 'king') else .30), -.14, topz), sx * 1.2, hs * sc, ca, cb)
        if ex == 'ice':
            for i in range(9):
                a = rnd.uniform(-2.6, -.5); g.tube([P(.36 * math.cos(a), -.35 + .15 * math.sin(a), -.44), P(.40 * math.cos(a), -.42 + .15 * math.sin(a), -.62 - rnd.uniform(0, .16))], [.045, .003], lin('#dff6ff'), seg=6)
        if ex in ('club', 'king', 'jangseung', 'rich'):          # 수염
            wc = hairc if ex != 'jangseung' else lin('#d8cbb0')
            for i in range(15):
                t = i / 14 * 2 - 1; tuft(h, on(t * .34, -.44 + .10 * t * t, -.03), (t * .5, -.45, -1), (.34 - .12 * abs(t)) * (1.5 if ex in ('king', 'jangseung') else .8) * sc, .055 * sc, wc, .1)
            for sx in (-1, 1): h.tube([on(sx * .05, -.17, .02), on(sx * .18, -.165, .035), on(sx * .30, -.20, .06), on(sx * .36, -.28, .10)], [.03, .036, .026, .004], wc, seg=8)
        if len(h.bm.verts): h.obj('hair_' + name, vmat('glow', .5, 0, .8) if ex == 'fire' else matte, parent, origin=tuple(world_loc(parent)))
        else: h.bm.free()
        if len(g.bm.verts): g.obj('horn_' + name, shiny, parent, origin=tuple(world_loc(parent)))
        else: g.bm.free()

    if ex == 'twin':
        n2 = empty('head2_' + kid, (.50, 0, hz - .42), root); neck.location.x = -.50
        head_at(-.50, 'h_' + kid, neck, .78); head_at(.50, 'h2_' + kid, n2, .78)
    else:
        head_at(0, 'h_' + kid, neck, 1.0)

    # ── 팔 ──
    for sx, tagc in ((-1, 'L'), (1, 'R')):
        sh = Vector((sx * .46 * B, -.02, .92)); hand = Vector((sx * .66 * B, -.60, .50))
        mid = Vector((sx * .80 * B, -.18, .58))
        curve = [sh.lerp(mid, t).lerp(mid.lerp(hand, t), t) for t in [i / 8 for i in range(9)]]
        a = Part()
        a.tube(curve[:7], [.15, .165, .175, .185, .195, .205, .215], cloth, seg=14)
        a.ball(sh, .16, cloth)
        sleeve_end = curve[6]

        def ac(c, sl=sleeve_end):
            if ex in ('club', 'twin'): return mix(deep, skin, smooth(.3, .9, c.z))
            return mix(cloth, trim, smooth(.10, .06, (c - sl).length - .13) if c.z < sl.z + .05 else 0)
        arm = a.obj('arm%s_%s' % (tagc, kid), matte, root, origin=sh)
        paint(arm, lambda c, s0=sh: ac(c + s0))
        q = Part()
        q.ball(hand, (.145, .16, .115), skin)
        for k in range(4):
            fx = hand.x + (k - 1.5) * .078
            q.tube([(fx, hand.y - .06, hand.z), (fx + (k - 1.5) * .008, hand.y - .17, hand.z - .01), (fx + (k - 1.5) * .010, hand.y - .22, hand.z - .075)], [.052, .05, .044], skin, seg=10)
        q.ball((hand.x - sx * .13, hand.y - .07, hand.z + .02), (.06, .085, .055), skin)
        qo = meld(q.obj('hand%s_%s' % (tagc, kid), matte, arm, origin=hand), .024, 3, 900)
        paint(qo, lambda c: mix(deep, skin, smooth(-.16, .05, c.z)))
        if ex in ('club', 'king') and sx == 1:       # 도깨비 방망이
            c = Part(); g0, g1 = hand + Vector((0, -.06, -.10)), hand + Vector((.30, -.12, 1.25))
            n = 12; pts = [g0.lerp(g1, i / (n - 1)) for i in range(n)]
            wood, dark = (GOLD, lin('#a8741c')) if ex == 'king' else (lin('#8a5a30'), lin('#4a2d18'))
            c.tube(pts, [.055, .055, .058, .07, .095, .125, .150, .168, .178, .180, .165, .10], lambda v: mix(dark, wood, .5 + .5 * math.sin(v.z * 22 + v.x * 30)), seg=16)
            ax = (g1 - g0).normalized(); u = ax.orthogonal().normalized(); w = ax.cross(u)
            for r in range(5):
                for k in range(7):
                    an = TAU * (k + .5 * (r % 2)) / 7; rr = [.12, .148, .168, .178, .172][r]; v = u * math.cos(an) + w * math.sin(an)
                    b0 = g0.lerp(g1, .42 + .115 * r) + v * rr * .92
                    c.tube([b0, b0 + v * .075], [.034, .003], lin('#d8d4c8') if ex != 'king' else RED, seg=8)
            c.obj('club_' + kid, shiny, arm, origin=hand)
    return root


def go(out):
    a = args()[1:]
    what = a[0] if a else 'all'
    ids = a[1:] or list(SPECS)
    if what in ('glb', 'all'):
        reset(); _roots = [build(k) for k in ids]
        tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
        print('tris', tris)
        export_glb(os.path.join(out, 'dokkaebi.glb'), _roots)
    if what in ('portrait', 'all'):
        for k in ids:
            reset(); import lib; lib._mats.clear()
            build(k)
            lift = {'kkoma': 62, 'half': 55, 'mask': 50}.get(k if k == 'kkoma' else SPECS[k]['extra'], 34)
            for o in bpy.data.objects:                # 눈꺼풀을 걷어 올린 표정 (게임에서는 코드가 움직인다)
                if o.name.startswith('lid'): o.rotation_euler.x = -math.radians(lift)
            cycles(48, (384, 384)); world((.10, .11, .18), .9)
            light('AREA', (-2.2, -3.2, 3.6), 210, (1, .86, .68), 1.6, (0, 0, 1.1))
            light('AREA', (2.8, .9, 2.6), 260, (.45, .62, 1), 1.2, (0, 0, 1.2))
            light('AREA', (-2.6, 1.6, 1.6), 120, (1, .4, .35), 1.0, (0, 0, 1.2))
            tall = SPECS[k]['extra'] in ('king', 'helmet', 'fire', 'satgat', 'rich', 'club')
            camera((.55, -6.2, 1.75), (0, 0, 1.22 if tall else 1.08), 74 if tall else 82)
            render(os.path.join(out, k + '.webp'), 'WEBP', 88)
            print('portrait', k)


if __name__ == '__main__':
    main(go)
