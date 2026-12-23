"""달밤 마당 세트 — 담장·석등·장승·소나무·장독대·북. Cycles로 등불 빛을 구워 텍스처 한 장으로 만든다.
게임 좌표: 당구대 윗면이 y=0, 바닥은 y=-2.6. (Blender z = 게임 y, 앞쪽이 -y)
실행: blender -b --python set.py -- <출력 폴더> [preview|floor|props] """
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
import random

G = -2.6
rnd = random.Random(7)
STONE, STONE_D = lin('#8d8f97'), lin('#4c4f5a')
WOOD, WOOD_D = lin('#8a5a34'), lin('#3e2719')
TILE, TILE_D = lin('#4a5160'), lin('#1f232d')


def nz(c, f=2.0): return .5 + .5 * noise.noise(Vector(c) * f)
def stone(c): return mix(STONE_D, STONE, .25 + .75 * nz(c, 2.3) * (.55 + .45 * nz(c, 9)))
def wood(c): return mix(WOOD_D, WOOD, .3 + .7 * nz((c.x * 5, c.y * 5, c.z * .9), 1.6))


def pavers():
    """박석 바닥 — 크기가 제각각인 얇은 돌을 깐다."""
    p = Part(); pts = []
    for _ in range(5200):
        a, r = rnd.uniform(0, TAU), 12.5 * math.sqrt(rnd.random())
        q = (r * math.cos(a), r * math.sin(a)); s = .30 + .42 * rnd.random()
        if all((q[0] - x) ** 2 + (q[1] - y) ** 2 > (s + t) ** 2 * .82 for x, y, t in pts): pts.append((*q, s))
    for x, y, s in pts:
        n = rnd.randint(6, 9); a0 = rnd.uniform(0, TAU); h = rnd.uniform(.05, .11)
        base = mix(lin('#5d6470'), lin('#8b8c90'), rnd.random()); base = mix(base, lin('#7c6a58'), .35 * rnd.random())
        prof = [(s * .98 * (1 + .10 * math.sin(3 * a0 + i * 2.4)), a0 + TAU * i / n) for i in range(n)]
        lo = [p.bm.verts.new((x + r * math.cos(a), y + r * math.sin(a), G - .05)) for r, a in prof]
        md = [p.bm.verts.new((x + r * math.cos(a), y + r * math.sin(a), G + h * .7)) for r, a in prof]
        hi = [p.bm.verts.new((x + r * .90 * math.cos(a), y + r * .90 * math.sin(a), G + h)) for r, a in prof]
        for i in range(n):
            j = (i + 1) % n
            p.bm.faces.new((lo[i], lo[j], md[j], md[i])); p.bm.faces.new((md[i], md[j], hi[j], hi[i]))
        p.bm.faces.new(hi)
        p._paint(lo, mix(base, BLACK_, .7)); p._paint(md, mix(base, BLACK_, .25)); p._paint(hi, base)
    return p.obj('pavers', vmat('ground', .8), flat=True)


BLACK_ = lin('#121318')


def ground():
    p = Part()
    p.lathe([(0, G + .015), (6, G + .01), (13, G - .02), (17, G - .3)], lin('#23271f'), seg=48)
    p.obj('soil', vmat('ground', .8))
    pavers()
    # 화문석 돗자리
    m = Part(); W, D = 6.6, 4.5; nx, ny = 132, 90
    def mc(x, y):
        u, v = abs(x) / W, abs(y) / D; e = min((1 - u) * W, (1 - v) * D)
        straw = mix(lin('#b79a5e'), lin('#d8c088'), .5 + .5 * math.sin(x * 46) * math.sin(y * 60))
        if e < .16: return lin('#8f2a26')
        if e < .24: return lin('#e0c27a')
        if e < .85:
            k = math.sin((x if (1 - v) * D < (1 - u) * W else y) * 5.2); z = (e - .54) / .24
            if abs(z - k * .75) < .30: return lin('#2c5f78')
            if abs(z + k * .75) < .22: return lin('#8f2a26')
        return straw
    grid = [[m.bm.verts.new((W * (2 * i / nx - 1), D * (2 * j / ny - 1), G + .135)) for i in range(nx + 1)] for j in range(ny + 1)]
    for j in range(ny):
        for i in range(nx): m.bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    for row in grid:
        for v in row: v[m.lay] = (*mc(v.co.x, v.co.y), 1)
    m.box((0, 0, G + .09), (2 * W + .02, 2 * D + .02, .08), lin('#8f2a26'))
    m.obj('mat', vmat('ground', .8), flat=True)


def wall(x0, y0, x1, y1):
    """기와를 얹은 토석담."""
    p, t = Part(), Part()
    a, b = Vector((x0, y0, 0)), Vector((x1, y1, 0)); L = (b - a).length; d = (b - a) / L; ang = math.atan2(d.y, d.x); n = Vector((-d.y, d.x, 0))
    H = 2.1
    p.box((a + b) / 2 + Vector((0, 0, G + H / 2)), (L, .42, H), lambda c: mix(lin('#b89a72'), lin('#8a6c4a'), nz(c, 1.4)), rot=(0, 0, ang))
    x = .25
    for row in range(5):
        x = .1 + .2 * (row % 2)
        while x < L - .15:
            w = rnd.uniform(.30, .52)
            c = a + d * (x + w / 2) + Vector((0, 0, G + .22 + row * .36))
            col = mix(STONE_D, STONE, rnd.uniform(.35, 1))
            for s in (-1, 1): p.ball(c + n * s * .17, (w * .46, .11, .145), col, rot=(0, 0, ang), seg=12)
            x += w + .05
    for s in (-1, 1):                      # 암키와 경사면 + 수키와
        c = (a + b) / 2 + n * s * .28 + Vector((0, 0, G + H + .17))
        t.box(c, (L + .3, .74, .06), TILE_D, rot=(-s * .48, 0, ang) if True else 0)
        k = 0.0
        while k < L + .2:
            q = a + d * (k - .05)
            p0 = q + n * s * .02 + Vector((0, 0, G + H + .36)); p1 = q + n * s * .64 + Vector((0, 0, G + H + .04))
            t.tube([p0, p1], .085, mix(TILE_D, TILE, rnd.uniform(.5, 1)), seg=8)
            t.ball(p1 + n * s * .01, (.10, .10, .10), TILE, seg=10)
            k += .30
    for z, r in ((.40, .10), (.52, .085)):
        t.tube([a + Vector((0, 0, G + H + z)) - d * .12, b + Vector((0, 0, G + H + z)) + d * .12], r, TILE, seg=8)
    p.obj('wall', vmat('ground', .8)); t.obj('tiles', vmat('tile', .45))


def seokdeung(x, y, s=1.0):
    """석등"""
    p = Part(); o = (x, y, G)
    p.lathe([(.62, 0), (.62, .16), (.50, .20), (.46, .34), (.30, .42), (.17, .50), (.15, .95), (.17, 1.30), (.34, 1.40), (.46, 1.52), (.46, 1.60), (0, 1.60)], stone, loc=o, scale=s, seg=8)
    for i in range(4):
        a = TAU * (i + .5) / 4; p.box((x + .30 * s * math.cos(a), y + .30 * s * math.sin(a), G + 1.85 * s), (.12 * s, .12 * s, .52 * s), stone, rot=(0, 0, a), bevel=.01)
    p.lathe([(.40, 2.10), (.72, 2.14), (.74, 2.22), (.46, 2.42), (.20, 2.56), (.16, 2.62), (.20, 2.70), (.12, 2.80), (0, 2.92)], stone, loc=o, scale=s, seg=8)
    p.obj('seokdeung', vmat('ground', .8), flat=True)
    e = Part(); e.ball((x, y, G + 1.84 * s), (.20 * s, .20 * s, .23 * s), lin('#ffc46a')); e.obj('flame', emis('#ffb45a', 14))
    light('POINT', (x, y, G + 1.86 * s), 150 * s, (1, .58, .26), .16)


def emis(h, k):
    m = bpy.data.materials.new('emit'); m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Emission Color'].default_value = (*lin(h), 1); p.inputs['Emission Strength'].default_value = k; p.inputs['Base Color'].default_value = (0, 0, 0, 1)
    return m


def jangseung(x, y, turn, female=False):
    """장승"""
    p = Part(); H = 3.9
    M = Matrix.Translation((x, y, G)) @ Euler((0, 0, turn)).to_matrix().to_4x4()
    prof = [(.36, 0), (.37, 1.0), (.38, 1.9), (.42, 2.4), (.42, 3.2), (.36, 3.5)]
    lean = .06
    p.lathe(prof, lambda c: mix(wood(c), lin('#a03a2c') if not female else lin('#3b6a78'), .28), loc=(x, y, G), rot=(0, lean if female else -lean, turn), seg=26)
    P = lambda a, b, c: M @ Vector((a + (c * (lean if female else -lean)), b, c))
    for s in (-1, 1):
        p.ball(P(s * .17, -.33, 2.92), (.135, .12, .155), lin('#f2ead2'), seg=18); p.ball(P(s * .165, -.43, 2.90), (.06, .05, .075), BLACK_, seg=12)
        p.tube([P(s * (.04 + .30 * t), -.40 + .06 * t, 3.10 + .15 * math.sin(t * 2.6)) for t in [i / 6 for i in range(7)]], [.03, .045, .055, .055, .05, .035, .015], BLACK_, seg=8)
        p.ball(P(s * .42, -.02, 2.72), (.07, .10, .22), wood)
    p.ball(P(0, -.44, 2.62), (.12, .14, .19), lin('#b5543a'), seg=16)
    p.box(P(0, -.37, 2.24), (.46, .14, .20), lin('#5a1c1a'), rot=(0, 0, turn), bevel=.03)
    for i in range(6): p.box(P(-.185 + .074 * i, -.445, 2.265), (.062, .03, .11), lin('#f2ead2'), rot=(0, 0, turn), bevel=.008)
    if not female:
        for i in range(9):
            t = i / 8 * 2 - 1; p.tube([P(t * .20, -.40, 2.10), P(t * .24, -.44, 1.88), P(t * .16, -.42, 1.62 + .10 * abs(t))], [.035, .03, .003], lin('#d8d0bc'), seg=6)
        p.lathe([(.50, 0), (.52, .05), (.42, .09), (.36, .34), (.42, .52), (.30, .54), (0, .5)], BLACK_, loc=P(0, 0, 3.42), rot=(0, -lean, turn), seg=24)
    else:
        p.ball(P(0, .02, 3.55), (.34, .32, .18), BLACK_); p.ball(P(0, .02, 3.78), (.17, .17, .15), BLACK_)
        for s in (-1, 1): p.ball(P(s * .30, -.32, 2.62), (.075, .04, .075), lin('#c8443a'))
    p.box(P(0, -.37, 1.10), (.40, .10, 1.10), lin('#e8dcc0'), rot=(0, 0, turn), bevel=.02)
    for i in range(4):                         # 글자처럼 보이는 붓자국
        z = 1.46 - .24 * i
        p.box(P(0, -.425, z), (.20, .012, .028), BLACK_, rot=(0, .10, turn)); p.box(P(-.02 + .04 * (i % 2), -.425, z - .06), (.028, .012, .15), BLACK_, rot=(0, .15 * (-1) ** i, turn))
        p.box(P(.02, -.425, z - .10), (.15, .012, .024), BLACK_, rot=(0, -.12, turn))
    p.obj('jangseung', vmat('ground', .8))


def pine(x, y, s, lean):
    """일월오봉도풍 소나무 — 구불구불한 줄기와 구름 모양 잎 덩이."""
    p, q = Part(), Part(); pts, rad = [], []
    for i in range(18):
        t = i / 17
        pts.append((x + s * (lean * 1.5 * t + .42 * math.sin(t * 6.2) * (1 - .3 * t)), y + s * .25 * math.sin(t * 4.1), G + s * 4.6 * t)); rad.append(s * (.27 * (1 - t) ** .8 + .05) * (1 + .10 * math.sin(i * 2.1)))
    p.tube(pts, rad, lambda c: mix(lin('#3a2018'), lin('#9a5236'), nz(c, 3.2)), seg=12)
    tips = [(Vector(pts[-1]), 1.0)]
    for i, side in ((8, 1), (10, -1), (13, 1), (15, -1)):
        b = Vector(pts[i]); e = b + Vector((side * s * rnd.uniform(.9, 1.35), rnd.uniform(-.35, .35) * s, s * rnd.uniform(.35, .6)))
        p.tube([b, b.lerp(e, .5) + Vector((0, 0, -.12 * s)), e], [rad[i] * .6, rad[i] * .42, .05 * s], lin('#6a3a28'), seg=8); tips.append((e, .82))
    def leaf(c0, R):
        def f(c):
            k = smooth(-.35 * R, .55 * R, c.z - c0.z)
            return mix(mix(lin('#0f2a26'), lin('#2f7a58'), k), lin('#8fc48a'), smooth(.55, .95, k) * .5 * nz(c, 5))
        return f
    for c, r in tips:
        for k in range(8):
            a = TAU * k / 8; R = s * r * rnd.uniform(.40, .56)
            c1 = c + Vector((math.cos(a) * R * 1.35, math.sin(a) * R * .8, rnd.uniform(-.10, .12) * s))
            q.ball(c1, (R, R * .85, R * .46), leaf(c1, R * .5), seg=16)
        c1 = c + Vector((0, 0, .22 * s)); q.ball(c1, (s * r * .72, s * r * .6, s * r * .42), leaf(c1, s * r * .4), seg=18)
    p.obj('trunk', vmat('ground', .8)); q.obj('needles', vmat('ground', .8))


def jars(x, y):
    """장독대"""
    p = Part(); p.box((x, y, G + .14), (3.1, 1.9, .28), stone, bevel=.05)
    for dx, dy, s in ((-1.05, .35, 1.05), (-.15, .42, 1.25), (.85, .35, .95), (-.65, -.40, .70), (.15, -.42, .58), (.85, -.45, .72)):
        p.lathe([(.28, 0), (.42, .25), (.50, .55), (.46, .85), (.34, 1.02), (.37, 1.07), (.37, 1.12), (.44, 1.14), (.40, 1.22), (.12, 1.30), (.09, 1.38), (0, 1.40)],
                lambda c: mix(lin('#3a1d14'), lin('#8f4a2a'), .3 + .7 * nz(c, 1.7)), loc=(x + dx, y + dy, G + .28), scale=s, seg=26)
    p.obj('jars', vmat('glaze', .28))


def drum(x, y, turn):
    """받침대에 걸린 큰북"""
    p = Part(); M = Matrix.Translation((x, y, G)) @ Euler((0, 0, turn)).to_matrix().to_4x4()
    dan = [lin('#a8342a'), lin('#2f7f74'), lin('#e0b04a'), lin('#2c5590')]
    for s in (-1, 1):
        p.box(M @ Vector((s * .98, 0, 1.25)), (.15, .15, 2.5), dan[0], rot=(0, 0, turn), bevel=.02); p.box(M @ Vector((s * .98, 0, .10)), (.24, 1.1, .20), dan[0], rot=(0, 0, turn), bevel=.03)
        p.ball(M @ Vector((s * .98, 0, 2.60)), .13, dan[2])
    p.box(M @ Vector((0, 0, 2.36)), (2.5, .14, .16), dan[1], rot=(0, 0, turn), bevel=.02)
    r = Euler((math.pi / 2, 0, turn)); q = M @ Vector((0, 0, 1.34))
    def dc(c):
        v = (M.inverted() @ c) - Vector((0, 0, 1.34)); a = math.atan2(v.z, v.x)
        return dan[int((a / TAU * 24) % 3)] if math.sin(a * 24) > -.5 else lin('#e8dcc0')
    p.lathe([(.70, -.40), (.80, -.22), (.84, 0), (.80, .22), (.70, .40)], dc, loc=q, rot=(math.pi / 2, 0, turn), seg=72)
    ink = [lin('#a8342a'), lin('#e0b04a'), lin('#2c5590')]
    for s in (-1, 1):
        n = 30; disc = []
        for i in range(9):
            rr = .72 * i / 8; ring = [p.bm.verts.new(M @ Vector((rr * math.cos(TAU * k / 60), s * .405, 1.34 + rr * math.sin(TAU * k / 60)))) for k in range(60)] if i else [p.bm.verts.new(M @ Vector((0, s * .405, 1.34)))]
            for k, v in enumerate(ring):
                th = TAU * k / 60 + rr * 4.2; v[p.lay] = (*(ink[int((th / TAU * 3) % 3)] if rr < .42 else lin('#eadfc4')), 1)
            if disc:
                for k in range(60):
                    j = (k + 1) % 60; f = [disc[k % len(disc)], disc[j % len(disc)], ring[j], ring[k]]; f = list(dict.fromkeys(f)); p.bm.faces.new(f)
            disc = ring
    for a in range(20):
        t = TAU * a / 20
        for s in (-1, 1): p.ball(M @ Vector((.71 * math.cos(t), s * .39, 1.34 + .71 * math.sin(t))), .035, dan[2], seg=8)
    p.obj('drum', vmat('ground', .8))


def crates(x, y):
    p = Part()
    p.box((x, y, G + .42), (1.25, .95, .84), wood, rot=(0, 0, .2), bevel=.03)
    for z in (.16, .68): p.box((x, y, G + z), (1.29, .99, .07), WOOD_D, rot=(0, 0, .2))
    p.lathe([(.16, 0), (.27, .14), (.29, .32), (.17, .52), (.08, .66), (.09, .76), (.12, .80), (0, .80)], lin('#dfe6e2'), loc=(x - .22, y, G + .84), seg=22)
    for dx, dy in ((.22, -.18), (.34, .18)): p.lathe([(.07, 0), (.15, .06), (.18, .13), (.16, .13), (.05, .05), (0, .05)], lin('#cfd8d2'), loc=(x + dx, y + dy, G + .84), seg=18)
    for i in range(46):
        a = rnd.uniform(0, TAU); r = .62 * math.sqrt(rnd.random()); h = .24 * (1 - r / .7)
        p.cyl((x + 1.35 + r * math.cos(a), y - .15 + r * math.sin(a), G + .16 + h * rnd.random()), .105, .105, .03, mix(lin('#8a6420'), lin('#e8b84a'), rnd.random()), rot=(rnd.uniform(-.5, .5), rnd.uniform(-.5, .5), 0), seg=12)
    p.obj('crates', vmat('glaze', .28))


def lantern(out):
    """청사초롱 하나 (게임에서 줄에 매달아 흔든다)"""
    p = Part()
    def c(co):
        k = 1 if co.z > 0 else 0; g = .55 + .45 * (1 - abs(co.z) / .46)
        rib = .78 + .22 * abs(math.sin(math.atan2(co.y, co.x) * 4))
        return tuple(x * g * rib for x in (lin('#ff4a2e') if k else lin('#2f7dff')))
    p.lathe([(.20, -.42), (.27, -.40), (.30, -.24), (.31, -.01), (.31, .01), (.30, .24), (.27, .40), (.20, .42)], c, seg=32)
    a = p.obj('lantern_paper', vmat('paper', .7, 0, 2))
    q = Part(); gold = lin('#d8a83a')
    for z in (-.42, .42): q.lathe([(.12, z - .035), (.225, z - .035), (.225, z + .035), (.12, z + .035)], BLACK_, seg=24)
    q.lathe([(.318, -.02), (.318, .02)], gold, seg=32)
    q.tube([(0, 0, .44), (0, 0, .62)], .012, BLACK_); q.tube([(0, 0, -.44), (0, 0, -.56)], .012, gold); q.ball((0, 0, -.58), .04, gold)
    q.tube([(0, 0, -.60), (0, 0, -.90)], [.03, .055], lin('#c8342a'))
    b = q.obj('lantern_frame', vmat('matte', .5))
    b.parent = a
    export_glb(os.path.join(out, 'lantern.glb'), [a]); bpy.data.objects.remove(b); bpy.data.objects.remove(a)


def go(out):
    what = args()[1] if len(args()) > 1 else 'preview'
    reset(); lantern(out)
    ground()
    wall(-9.6, 8.6, 9.6, 8.6); wall(-9.6, 8.6, -9.6, -2); wall(9.6, 8.6, 9.6, -2)
    seokdeung(-6.7, 5.1, 1.15); seokdeung(6.7, 5.1, 1.15)
    jangseung(-4.9, 7.1, .10); jangseung(4.9, 7.1, -.10, True)
    pine(-8.6, 9.8, 1.35, .5); pine(8.9, 10.2, 1.5, -.5); pine(-11.5, 6.0, 1.2, -.2); pine(11.8, 5.4, 1.25, .2)
    jars(7.7, 1.9); drum(-7.8, 1.9, .95); crates(-7.4, -1.4)
    # 줄에 매단 청사초롱이 비추는 빛
    for x in range(-6, 7, 3): light('POINT', (x, 6.0, 1.7), 60, (1, .52, .34), .3)
    for x in (-7.2, 7.2):
        for y in (-1, 3): light('POINT', (x, y, 1.7), 48, (1, .52, .34), .3)
    light('AREA', (0, 0, 5.2), 620, (1, .80, .56), 2.4, (0, 0, G))             # 당구대 위 등
    sun = light('SUN', (0, 0, 9), 1.1, (.48, .62, 1.0), target=(-2.5, -5.5, 0)); sun.data.angle = .03
    world((.055, .085, .17), 1.0)
    cycles(96, (1280, 720), False)
    # 당구대가 드리우는 그림자
    t = Part(); t.box((0, 0, -.35), (9.8, 5.4, .6), BLACK_)
    for sx in (-1, 1):
        for sy in (-1, 1): t.box((sx * 3.9, sy * 1.8, -1.6), (.5, .5, 2.2), BLACK_)
    dummy = t.obj('dummy_table', vmat('ground', .8))
    if what == 'preview':
        camera((0, -9.6, 6.6), (0, .8, -.6), 32); bpy.context.scene.cycles.samples = 48
        render(os.path.join(out, 'set_preview.png'), mode='RGB'); return
    sc = bpy.context.scene
    meshes = [o for o in bpy.data.objects if o.type == 'MESH' and o is not dummy]
    floor = [o for o in meshes if o.name.split('.')[0] in ('soil', 'pavers', 'mat')]
    if what == 'floor':                      # 바닥: 위에서 내려다본 직교 렌더를 평면에 입힌다
        dummy.visible_camera = False
        for o in meshes: o.visible_camera = o in floor
        camera((0, 0, 9), (0, 0, G), ortho=22); bpy.context.scene.camera.rotation_euler = (0, 0, 0)
        cycles(128, (2048, 2048), False); render(os.path.join(out, 'floor.png'), mode='RGB'); return
    # 소품: 빛을 버텍스 컬러로 굽는다 (타일·돌이 모두 실제 형태라 텍스처가 필요 없다)
    props = [o for o in meshes if o not in floor and not o.name.startswith('flame')]
    bpy.ops.object.select_all(action='DESELECT')
    for o in props: o.select_set(True)
    bpy.context.view_layer.objects.active = props[0]; bpy.ops.object.join(); ob = bpy.context.object; ob.name = 'set_props'
    bm = bmesh.new(); bm.from_mesh(ob.data)
    eyes = [Vector(e) for e in ((0, -9, 8), (0, -15, 2), (-7, -11, 4), (7, -11, 4), (0, -8, 12))]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bad = [f for f in bm.faces if all(f.normal.dot(e - f.calc_center_median()) < 0 for e in eyes)]
    bmesh.ops.delete(bm, geom=bad, context='FACES')
    for _ in range(5):                       # 넓은 면은 빛이 고이도록 잘게 나눈다
        es = [e for e in bm.edges if e.calc_length() > .42]
        if not es: break
        bmesh.ops.subdivide_edges(bm, edges=es, cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(ob.data); bm.free()
    print('tris', len(ob.data.polygons), 'verts', len(ob.data.vertices))
    at = ob.data.color_attributes.new('Bake', 'FLOAT_COLOR', 'POINT'); ob.data.color_attributes.active_color = at
    b = sc.render.bake; b.target = 'VERTEX_COLORS'; b.use_pass_direct = b.use_pass_indirect = b.use_pass_color = True
    sc.cycles.samples = 256; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type='DIFFUSE')
    ob.data.color_attributes.remove(ob.data.color_attributes['Col'])
    m = bpy.data.materials.new('props'); ob.data.materials.clear(); ob.data.materials.append(m)
    for q in ob.data.polygons: q.material_index = 0
    fl = [o for o in bpy.data.objects if o.name.startswith('flame')]
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, 'set.glb'), export_format='GLB', use_selection=True, export_normals=False, export_vertex_color='ACTIVE', export_animations=False, export_yup=True)


if __name__ == '__main__':
    main(go)
