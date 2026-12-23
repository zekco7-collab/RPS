"""Blender 에셋 스크립트 공용 도우미."""
import bpy, bmesh, math, os, sys, traceback
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree

TAU = math.tau


def args():
    return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def main(fn):
    """로그를 파일로 남기며 실행한다 (Store판 Blender는 콘솔 출력이 보이지 않는다)."""
    out = args()[0]
    os.makedirs(out, exist_ok=True)
    name = os.path.splitext(os.path.basename(fn.__code__.co_filename))[0]
    tag = '_'.join([name] + [a for a in args()[1:]])
    log = open(os.path.join(out, tag + '.log'), 'w', encoding='utf-8', buffering=1)
    sys.stdout = log
    try:
        fn(out)
        print('DONE')
    except Exception:
        traceback.print_exc(file=log)
        print('FAILED')
    log.close()


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def lin(h, k=1.0):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x / 12.92) if x <= .04045 else ((x + .055) / 1.055) ** 2.4) * k for x in c)


def mix(a, b, t):
    t = max(0, min(1, t))
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def smooth(a, b, x):
    t = max(0, min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


_mats = {}


def vmat(name='matte', rough=.6, metal=0.0, emit=0.0, coat=0.0):
    """버텍스 컬러를 쓰는 재질."""
    if name in _mats:
        try:
            _mats[name].name
            return _mats[name]
        except ReferenceError:
            pass
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    c = nt.nodes.new('ShaderNodeVertexColor')
    c.layer_name = 'Col'
    nt.links.new(c.outputs['Color'], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    if coat:
        p.inputs['Coat Weight'].default_value = coat
    if emit:
        nt.links.new(c.outputs['Color'], p.inputs['Emission Color'])
        p.inputs['Emission Strength'].default_value = emit
    _mats[name] = m
    return m


def xf(loc=(0, 0, 0), scale=1, rot=(0, 0, 0)):
    if isinstance(scale, (int, float)):
        scale = (scale,) * 3
    return Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*scale, 1))


class Part:
    """bmesh 조각을 색과 함께 모아 하나의 오브젝트로 만든다."""

    def __init__(self):
        self.bm = bmesh.new()
        self.lay = self.bm.verts.layers.float_color.new('Col')

    def _paint(self, verts, color):
        for v in verts:
            c = color(v.co) if callable(color) else color
            v[self.lay] = (c[0], c[1], c[2], 1)

    def ball(self, loc, scale, color, rot=(0, 0, 0), seg=20):
        r = bmesh.ops.create_uvsphere(self.bm, u_segments=seg, v_segments=max(6, seg * 2 // 3), radius=1, matrix=xf(loc, scale, rot))
        self._paint(r['verts'], color)
        return self

    def box(self, loc, scale, color, rot=(0, 0, 0), bevel=0.0):
        r = bmesh.ops.create_cube(self.bm, size=1, matrix=xf(loc, scale, rot))
        vs = r['verts']
        if bevel:
            es = list({e for v in vs for e in v.link_edges})
            b = bmesh.ops.bevel(self.bm, geom=es, offset=bevel, segments=2, affect='EDGES', profile=.6)
            vs = b['verts']
            stack, seen = list(vs), set(vs)
            while stack:
                for e in stack.pop().link_edges:
                    for w in e.verts:
                        if w not in seen:
                            seen.add(w); stack.append(w)
            vs = seen
        self._paint(vs, color)
        return self

    def cyl(self, loc, r1, r2, h, color, rot=(0, 0, 0), seg=24):
        r = bmesh.ops.create_cone(self.bm, cap_ends=True, segments=seg, radius1=r1, radius2=max(r2, 1e-4), depth=h, matrix=xf(loc, 1, rot))
        self._paint(r['verts'], color)
        return self

    def lathe(self, prof, color, loc=(0, 0, 0), scale=1, rot=(0, 0, 0), seg=32):
        """prof: [(반지름, 높이), ...]"""
        M = xf(loc, scale, rot)
        rings = []
        for r, z in prof:
            if r < 1e-5:
                rings.append([self.bm.verts.new(M @ Vector((0, 0, z)))])
            else:
                rings.append([self.bm.verts.new(M @ Vector((r * math.cos(TAU * i / seg), r * math.sin(TAU * i / seg), z))) for i in range(seg)])
        for a, b in zip(rings, rings[1:]):
            for i in range(seg):
                j = (i + 1) % seg
                q = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]
                q = list(dict.fromkeys(q))
                if len(q) > 2:
                    try: self.bm.faces.new(q)
                    except ValueError: pass
        self._paint([v for r in rings for v in r], color)
        return self

    def tube(self, pts, radii, color, seg=10, flat=1.0, cap=True):
        """점을 따라 원을 쓸어 만든 관. flat<1이면 납작해진다."""
        pts = [Vector(p) for p in pts]
        if isinstance(radii, (int, float)):
            radii = [radii] * len(pts)
        rings, up = [], None
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            if up is None:
                up = Vector((0, 0, 1)) if abs(t.z) < .9 else Vector((0, 1, 0))
            side = t.cross(up).normalized()
            up = side.cross(t).normalized()
            r = max(radii[i], 1e-4)
            rings.append([self.bm.verts.new(p + side * (r * math.cos(TAU * k / seg)) + up * (r * flat * math.sin(TAU * k / seg))) for k in range(seg)])
        for a, b in zip(rings, rings[1:]):
            for k in range(seg):
                self.bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
        if cap:
            self.bm.faces.new(rings[0][::-1]); self.bm.faces.new(rings[-1])
        self._paint([v for r in rings for v in r], color)
        return self

    def poly(self, pts, depth, color, M=None, bevel=0.0):
        """2D 다각형(xz 평면)을 y 방향으로 두껍게."""
        M = M or Matrix()
        f = [self.bm.verts.new(M @ Vector((x, -depth / 2, z))) for x, z in pts]
        b = [self.bm.verts.new(M @ Vector((x, depth / 2, z))) for x, z in pts]
        n = len(pts)
        self.bm.faces.new(f); self.bm.faces.new(b[::-1])
        for i in range(n):
            j = (i + 1) % n
            self.bm.faces.new((f[j], f[i], b[i], b[j]))
        self._paint(f + b, color)
        return self

    def obj(self, name, mat=None, parent=None, origin=(0, 0, 0), flat=False):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        o = Vector(origin)
        for v in self.bm.verts:
            v.co -= o
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob.location = o
        me.materials.append(mat or vmat())
        for p in me.polygons:
            p.use_smooth = not flat
        me.color_attributes.active_color_index = 0
        me.color_attributes.render_color_index = 0
        if parent:
            ob.parent = parent
            ob.location = o - world_loc(parent)
        return ob


def world_loc(ob):
    v = Vector(ob.location)
    while ob.parent:
        ob = ob.parent
        v += ob.location
    return v


def apply_mods(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    ob.modifiers.clear()
    ob.data = me


def meld(ob, voxel=.04, iters=6, faces=2600, color=None):
    """겹친 조각들을 하나의 매끈한 덩어리로 녹인 뒤 색을 다시 칠한다."""
    m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel
    s = ob.modifiers.new('s', 'SMOOTH'); s.iterations = iters; s.factor = .6
    apply_mods(ob)
    n = len(ob.data.polygons)
    if n > faces:
        d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = faces / (n * 2) if faces < n * 2 else 1
        apply_mods(ob)
    if color is not None:
        paint(ob, color)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def paint(ob, color):
    me = ob.data
    for a in list(me.color_attributes):
        me.color_attributes.remove(a)
    at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for i, v in enumerate(me.vertices):
        c = color(v.co) if callable(color) else color
        at.data[i].color = (*c[:3], 1)
    me.color_attributes.active_color_index = 0
    me.color_attributes.render_color_index = 0


def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.location = loc
    if parent:
        e.parent = parent
        e.location = Vector(loc) - world_loc(parent)
    return e


def arc(c, r, a0, a1, n, plane='xz'):
    pts = []
    for i in range(n):
        a = math.radians(a0 + (a1 - a0) * i / (n - 1))
        u, v = r * math.cos(a), r * math.sin(a)
        pts.append((c[0] + u, c[1], c[2] + v) if plane == 'xz' else (c[0] + u, c[1] + v, c[2]) if plane == 'xy' else (c[0], c[1] + u, c[2] + v))
    return pts


def cycles(samples=64, res=(512, 512), transparent=True):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    try:
        p.compute_device_type = 'OPTIX'; p.get_devices()
        for d in p.devices: d.use = d.type == 'OPTIX'
        sc.cycles.device = 'GPU'
    except Exception as e:
        print('GPU 사용 불가', e)
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.film_transparent = transparent
    sc.view_settings.view_transform = 'Standard'
    return sc


def world(color=(.05, .06, .1), strength=1.0):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w
    w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (*color, 1); bg.inputs[1].default_value = strength


def light(kind, loc, energy, color=(1, 1, 1), size=1.0, target=(0, 0, 0)):
    d = bpy.data.lights.new('l', kind); d.energy = energy; d.color = color
    if kind == 'AREA': d.size = size
    elif kind == 'POINT': d.shadow_soft_size = size
    o = bpy.data.objects.new('l', d); bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o


def camera(loc, target, lens=70, ortho=None):
    d = bpy.data.cameras.new('c'); d.lens = lens
    if ortho: d.type = 'ORTHO'; d.ortho_scale = ortho
    o = bpy.data.objects.new('c', d); bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = o
    return o


def render(path, fmt='PNG', quality=88, mode='RGBA'):
    s = bpy.context.scene.render
    s.image_settings.file_format = fmt
    s.image_settings.color_mode = mode
    s.image_settings.quality = quality
    s.filepath = path
    bpy.ops.render.render(write_still=True)


def export_glb(path, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
        for c in o.children_recursive: c.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True,
                              export_vertex_color='ACTIVE', export_animations=False, export_yup=True)
