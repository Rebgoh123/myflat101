# Makes a bed with simulated bedding. blender -b --factory-startup -P bed.py -- out.glb width depth height(m) preview.jpg
import bpy, sys, math, random, time
from mathutils import Vector, Matrix, noise
OUT, W, D, H, PIC = sys.argv[sys.argv.index('--') + 1:][:5]; W, D, H = float(W), float(D), float(H); T0 = time.time(); random.seed(4); import os; E = lambda k, d: float(os.environ.get(k, d))
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; col = sc.collection
HB = .06; MW = W - .06; ML = D - HB - .04; TOP = .52; HEAD = D / 2 - HB; single = W < 1.25
def mesh(name, vs, fs, uvs=None):
    m = bpy.data.meshes.new(name); m.from_pydata(vs, [], fs); m.update()
    if uvs:
        l = m.uv_layers.new(name='UVMap')
        for p in m.loops: l.data[p.index].uv = uvs[p.vertex_index]
    for p in m.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, m); col.objects.link(o); return o
def box(name, x0, x1, y0, y1, z0, z1, r=0):
    o = mesh(name, [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
    if r: b = o.modifiers.new('b', 'BEVEL'); b.width = r; b.segments = 5
    return o
def solid(o, t=.004, fr=12): m = o.modifiers.new('hit', 'COLLISION'); o.collision.thickness_outer = t; o.collision.cloth_friction = fr; o.collision.use_culling = False; return o
def still(o):
    d = bpy.context.evaluated_depsgraph_get(); m = bpy.data.meshes.new_from_object(o.evaluated_get(d)); n = o.name; bpy.data.objects.remove(o); q = bpy.data.objects.new(n, m); col.objects.link(q); return q
def cloth(o, frames, mass, stiff, bend, dist, press=0, grow=0, self_d=.006, damp=5, quality=7):
    c = o.modifiers.new('cloth', 'CLOTH'); s = c.settings; s.quality = quality; s.mass = mass; s.tension_stiffness = s.compression_stiffness = stiff; s.shear_stiffness = stiff * .4; s.bending_stiffness = bend; s.tension_damping = s.compression_damping = damp; s.air_damping = 2; s.shrink_min = -grow
    if press: s.use_pressure = True; s.uniform_pressure_force = press
    k = c.collision_settings; k.collision_quality = 4; k.distance_min = dist; k.use_self_collision = True; k.self_distance_min = self_d; k.self_friction = 8
    c.point_cache.frame_start = 1; c.point_cache.frame_end = frames; sc.frame_start = 1; sc.frame_end = frames
    for f in range(1, frames + 1): sc.frame_set(f)
    q = still(o); sc.frame_set(1); print('SIM', q.name, len(q.data.vertices), round(time.time() - T0), 's'); return q
LUMP = E('LUMP', 3)
solid(box('floor', -3, 3, -3, 3, -.1, 0)); solid(box('frame', -W / 2, W / 2, -D / 2, HEAD, .16, .29, .008)); solid(box('board', -W / 2 - .06, W / 2 + .06, HEAD, D / 2, 0, H + .3))
mat = box('Mattress', -MW / 2, MW / 2, HEAD - ML, HEAD - .005, .27, TOP, .055); solid(mat, .004, 25)
parts = []
# Pillows: flat cases filled with air, dropped so that they settle against the headboard.
def pillow(name, w, h, at, lean, turn, press, frames=int(E('PF', 46)), step=.016):
    nx, ny = round(w / step), round(h / step); vs, uv, fs, ix = [], [], [], {}
    for side in (1, -1):
        for j in range(ny + 1):
            for i in range(nx + 1):
                rim = i in (0, nx) or j in (0, ny)
                if side < 0 and rim: ix[(side, i, j)] = ix[(1, i, j)]; continue
                x, y = i / nx - .5, j / ny - .5; e = max(0, (1 - (2 * x) ** 4) * (1 - (2 * y) ** 4)); r = 1 - .05 * (abs(2 * x) * abs(2 * y)) ** 3
                ix[(side, i, j)] = len(vs); vs.append((x * w * r, y * h * r, side * (.045 * e ** .5) + .002 * noise.noise(Vector((x * 9, y * 9, at[0] * 7 + side))))); uv.append((x * w + at[0] * 3, y * h + at[1] * 3))
        for j in range(ny):
            for i in range(nx):
                f = [ix[(side, i, j)], ix[(side, i + 1, j)], ix[(side, i + 1, j + 1)], ix[(side, i, j + 1)]]; fs.append(f if side > 0 else f[::-1])
    o = mesh(name, vs, fs, uv); M = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(lean, 4, 'X'); o.data.transform(M); o.data.update()
    q = cloth(o, frames, .22, 14, .35, .005, press * E('PP', 8), E('PG', .0), E('PSELF', .004)); parts.append(q); solid(q, .004, 20); return q
P = lambda deg: math.radians(deg)
xs = [0] if single else [-W / 4 + .005, W / 4 - .005]; pw = .7 if single else min(.74, W / 2 - .04)
for i, x in enumerate(xs): pillow(f'Pillow_a{i}', pw, .48, (x, HEAD - .17, TOP + .25), P(62), P(random.uniform(-2, 2)), 4.2)
for i, x in enumerate(xs): pillow(f'Pillow_b{i}', pw * .95, .46, (x * .98, HEAD - .37, TOP + .23), P(52), P(random.uniform(-5, 5)), 4.2)
low = min((v.co.y for p in parts for v in p.data.vertices))
# The duvet: one big sheet, its top edge already turned back, let fall over the mattress.
def sheet(name, wide, y_foot, y_turn, back, z, step, thick, skew=0, r=.035, lump=1):
    L1 = y_turn - y_foot; arc = math.pi * r; Lt = L1 + (arc + back if back else 0); nx, ny = round(wide / step), round(Lt / step); vs, uv, fs = [], [], []
    for j in range(ny + 1):
        s = Lt * j / ny
        if s <= L1: y, zz = y_foot + s, 0
        elif s <= L1 + arc: a = (s - L1) / r; y, zz = y_turn + math.sin(a) * r, r - math.cos(a) * r
        else: y, zz = y_turn - (s - L1 - arc), 2 * r
        for i in range(nx + 1):
            x = (i / nx - .5) * wide; k = noise.noise(Vector((x * 2.3 + 3, s * 2.1, W))) * .02 * LUMP * lump + noise.noise(Vector((x * 7, s * 6, W + 4))) * .008 * LUMP * lump
            vs.append((x + skew * (y - y_foot), y + skew * -x * .6, z + zz + k)); uv.append((x, s))
    for j in range(ny):
        for i in range(nx): a = j * (nx + 1) + i; fs.append((a, a + 1, a + nx + 2, a + nx + 1))
    return mesh(name, vs, fs, uv)
def thicken(o, t, hem, levels=0):
    # Full in the middle, thin at the hem.
    g = o.vertex_groups.new(name='t'); uv = o.data.uv_layers[0].data; U = {}
    for p in o.data.loops: U[p.vertex_index] = uv[p.index].uv.copy()
    x1 = max(u.x for u in U.values()); y1 = max(u.y for u in U.values())
    for i, u in U.items(): e = min(x1 - abs(u.x), u.y, y1 - u.y); q = max(.12, min(1, e / hem) ** .5); g.add([i], q * (.8 + .2 * noise.noise(Vector((u.x * 6, u.y * 6, 2)))), 'REPLACE')
    m = o.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = 2
    s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = t; s.offset = 0; s.vertex_group = 't'; s.use_even_offset = False
    return still(o)
turn = min(low - .04, HEAD - .6); foot = HEAD - ML - .27
dv = sheet('Duvet', MW + .56, foot, turn, .3, TOP + .05, E('DSTEP', .021), .03); dv = cloth(dv, 70, .5, E('DST', 15), E('DB', .3), .012, 0, E('DG', .07), E('DSELF', .009), 8); dv = thicken(dv, E('DT', .05), .1); parts.append(dv); solid(dv, .004, 25)
topz = max(v.co.z for v in dv.data.vertices); pillow('Cushion', .52, .32, (.03, low - .1, topz + .16), P(56), P(-4), E('CP', 14)); topz = max(v.co.z for v in dv.data.vertices if v.co.y < HEAD - ML + .8); th = sheet('Throw', MW + .5, HEAD - ML + .1, HEAD - ML + .68, 0, topz + .02, .0165, .01, .05, lump=.15); th = cloth(th, 60, .35, 12, .5, .007, 0, .03, .007); th = thicken(th, .009, .02); parts.append(th)
mat.modifiers.remove(mat.modifiers['hit']); mat = still(mat)
for p in mat.data.polygons: p.use_smooth = True
# Simple colours for the preview only.
def paint(o, c): m = bpy.data.materials.new(o.name); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = .9; o.data.materials.clear(); o.data.materials.append(m)
for p in parts: paint(p, (.27, .28, .3) if p.name.startswith('Pillow_b') else (.5, .33, .18) if p.name.startswith(('Throw', 'Cushion')) else (.82, .8, .76))
paint(mat, (.85, .84, .82))
bpy.ops.object.select_all(action='DESELECT')
for o in parts + [mat]:
    for k in list(o.modifiers): o.modifiers.remove(k)
    if o is not mat:
        for p in o.data.polygons: p.use_smooth = True
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = .5 if o.name in ('Duvet', 'Throw') else .8
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_apply=True, export_materials='NONE', export_animations=False); print('TOTAL', round(time.time() - T0), 's', [(o.name, len(o.data.vertices)) for o in parts])
# A quick look.
for n in ('frame', 'board'): paint(bpy.data.objects[n], (.42, .25, .13))
bpy.data.objects['board'].scale.z = H / (H + .3); paint(bpy.data.objects['floor'], (.6, .58, .55)); box('wall', -3, 3, D / 2 + .01, D / 2 + .1, 0, 3); paint(bpy.data.objects['wall'], (.8, .79, .77))
w = sc.world = bpy.data.worlds.new('w'); w.color = (1, 1, 1); w.use_nodes = True; next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[1].default_value = 1.1
L = bpy.data.lights.new('k', 'AREA'); L.energy = 60; L.size = 1.6; o = bpy.data.objects.new('k', L); o.location = (-1.6, -2.3, 2.5); o.rotation_euler = (Vector((0, 0, .5)) - o.location).to_track_quat('-Z', 'Y').to_euler(); col.objects.link(o)
c = bpy.data.cameras.new('c'); c.lens = 32; o = bpy.data.objects.new('c', c); o.location = (1.5, -2.2, 1.45); o.rotation_euler = (Vector((0, .05, .5)) - o.location).to_track_quat('-Z', 'Y').to_euler(); col.objects.link(o); sc.camera = o
r = sc.render; r.engine = 'CYCLES'; P_ = bpy.context.preferences.addons['cycles'].preferences; P_.compute_device_type = 'METAL'; P_.get_devices(); sc.cycles.device = 'GPU'; sc.cycles.samples = 64; sc.cycles.use_denoising = True; r.resolution_x, r.resolution_y = 1100, 800; r.image_settings.file_format = 'JPEG'; r.filepath = PIC; bpy.ops.render.render(write_still=True)
