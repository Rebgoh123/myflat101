# Renders a Myflat101 home with Blender's Cycles. Runs only on this Mac. blender -b --factory-startup -P render.py -- folder out.jpg width samples
import bpy, json, sys, math, os
from mathutils import Matrix, Vector
import numpy as np
D, OUT, W, N = sys.argv[sys.argv.index('--') + 1:][:4]; W = int(W); N = int(N); J = json.load(open(D + '/flat.json')); CUT = J['kind'] == 'cut'; PANO = J['kind'] == '360'
# Each mood is what a photographer would change: how bright, how warm, how much the lamps count, how deep the shadows, and how much glow.
MOOD = {'day': (.28, .05, 0, 'Medium High Contrast', .025), 'warm': (.27, .36, 0, 'High Contrast', .05), 'lamps': (.30, .07, .4, 'High Contrast', .035), 'moody': (.17, .07, .55, 'High Contrast', .05), 'evening': (.25, .12, 1, 'Medium High Contrast', .06)}
MID, WARM, LAMPS, LOOK, GLOW = MOOD.get(J.get('mood'), MOOD['lamps' if J.get('lampsOn', True) else 'day'] if J['day'] > .5 else MOOD['evening'])
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=D + '/flat.glb'); sc = bpy.context.scene
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
mat = lambda m: C @ Matrix([m[i::4] for i in range(4)])
info = {m['n']: m for m in J['mats']}
for m in bpy.data.materials:
    q = info.get(m.name.split('.')[0]); nt = m.node_tree
    if not q or not nt: continue
    b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not b: continue
    k = q['key'] or ''
    if CUT and k == 'f|#3c3e42|0.85|0': b.inputs['Base Color'].default_value = (.82, .81, .79, 1); k = 'p|'
    new = nt.nodes.new; link = nt.links.new
    def normal_in(): return b.inputs['Normal'].links[0].from_socket if b.inputs['Normal'].links else None
    # Real edges are never perfectly sharp: a tiny rounding catches the light.
    if k.startswith(('f|', 's|oak', 's|walnut', 's|travertine')) or not k:
        bv = new('ShaderNodeBevel'); bv.samples = 6; bv.inputs['Radius'].default_value = .0025; s = normal_in()
        if s: link(s, bv.inputs['Normal'])
        link(bv.outputs[0], b.inputs['Normal'])
    # Roller-painted walls: faint orange-peel and uneven sheen.
    if k.startswith('p|'):
        for l in list(b.inputs['Normal'].links): nt.links.remove(l)
        g = new('ShaderNodeNewGeometry'); n = new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 260; n.inputs['Detail'].default_value = 3; bp = new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .09; bp.inputs['Distance'].default_value = .002
        link(g.outputs['Position'], n.inputs['Vector']); link(n.outputs[0], bp.inputs['Height']); link(bp.outputs[0], b.inputs['Normal']); b.inputs['Roughness'].default_value = .88
    if k.startswith(('s|linen', 's|wool', 's|boucle', 'st|')):
        b.inputs['Sheen Weight'].default_value = .25; b.inputs['Sheen Roughness'].default_value = .5
    # Tiles and timber carry a thin sealed surface, so the window shows softly in the floor.
    if k.startswith(('fl|', 's|oak', 's|walnut', 's|concrete', 's|stone', 's|tile', 's|planks')) and 'Coat Weight' in b.inputs:
        b.inputs['Coat Weight'].default_value = .12; b.inputs['Coat Roughness'].default_value = .28
    # Thin clear panes: light goes straight through, edges and shallow angles reflect.
    if k == 'glass':
        o_ = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); t = new('ShaderNodeBsdfTransparent'); t.inputs[0].default_value = (.975, .992, .987, 1); g = new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value = .02; fr = new('ShaderNodeFresnel'); fr.inputs[0].default_value = 1.45; x = new('ShaderNodeMixShader'); mu = new('ShaderNodeMath'); mu.operation = 'MULTIPLY'
        link(fr.outputs[0], mu.inputs[0]); ge = new('ShaderNodeNewGeometry'); fr_ = new('ShaderNodeMath'); fr_.operation = 'SUBTRACT'; fr_.inputs[0].default_value = 1; link(ge.outputs['Backfacing'], fr_.inputs[1]); link(fr_.outputs[0], mu.inputs[1]); link(mu.outputs[0], x.inputs[0]); link(t.outputs[0], x.inputs[1]); link(g.outputs[0], x.inputs[2]); link(x.outputs[0], o_.inputs['Surface']); continue
    if k.startswith(('slat|', 'sheer|')):
        t = new('ShaderNodeBsdfTranslucent'); x = new('ShaderNodeMixShader'); x.inputs[0].default_value = .3 if k.startswith('slat') else .45; o = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); t.inputs[0].default_value = (*q['color'], 1); link(b.outputs[0], x.inputs[1]); link(t.outputs[0], x.inputs[2]); link(x.outputs[0], o.inputs['Surface'])
    if k == 'glow':
        e = b.inputs['Emission Color']; e.default_value = (1, .83, .64, 1); b.inputs['Emission Strength'].default_value = (14 if CUT else 14 * (.35 + .65 * LAMPS)) if J.get('lampsOn', True) else 0
if not J.get('lampsOn', True): J['lamps'] = []
if not CUT:
    for l_ in J['lamps']: l_['i'] *= LAMPS
def area(l, name, power, portal=False):
    L = bpy.data.lights.new(name, 'AREA'); L.shape = 'RECTANGLE'; L.size = l['w']; L.size_y = l['h']; L.color = l['c'][:3]; L.energy = power; o = bpy.data.objects.new(name, L); o.matrix_world = mat(l['m']); sc.collection.objects.link(o); o.visible_camera = False
    if portal: L.cycles.is_portal = True
    return o
for i, l in enumerate(J['lamps']): area(l, f'lamp{i}', l['i'] * l['w'] * l['h'] * math.pi)
for i, l in enumerate(J['windows']): area(l, f'window{i}', 1, True)
# Daylight: a real sky with a real sun, in the direction Myflat101 uses.
if CUT:
    for o_ in [o for o in bpy.data.objects if o.name.startswith('window')]: bpy.data.objects.remove(o_)
w = sc.world = bpy.data.worlds.new('sky'); w.use_nodes = True; nt = w.node_tree; bg = next(n for n in nt.nodes if n.type == 'BACKGROUND'); sky = nt.nodes.new('ShaderNodeTexEnvironment'); sky.image = bpy.data.images.load(D + '/sky.hdr'); nt.links.new(sky.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .04 + 4.96 * J['day']
S = bpy.data.lights.new('sun', 'SUN'); S.energy = 26 * J['day']; S.angle = math.radians(.6); S.color = (1, .93, .84); o = bpy.data.objects.new('sun', S); d = C.to_3x3() @ (Vector(J['sun']['t']) - Vector(J['sun']['p'])); o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
c = bpy.data.cameras.new('cam'); c.sensor_fit = 'VERTICAL'; c.angle_y = math.radians(J['cam']['fov']); c.clip_start = .03; o = bpy.data.objects.new('cam', c); o.matrix_world = mat(J['cam']['m'])
if CUT:
    # One room cut open, standing on its own measured plan, in low afternoon sun.
    V = lambda p: C.to_3x3() @ Vector(p)
    T = V(J['target']); eye = V([J['cam']['m'][12], J['cam']['m'][13], J['cam']['m'][14]]); az = math.atan2(eye.y - T.y, eye.x - T.x)
    xs = [q[0] for q in J['room']]; zs = [q[1] for q in J['room']]; size = max(max(xs) - min(xs), max(zs) - min(zs)); y0 = J['y0']
    mid = V([(min(xs) + max(xs)) / 2, y0 + .95, (min(zs) + max(zs)) / 2]); el = math.radians(36); dist = size * 1.55 / math.tan(math.radians(11)) * .56
    o.location = mid + Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el))) * dist; o.rotation_euler = (mid - o.location).to_track_quat('-Z', 'Y').to_euler(); c.sensor_fit = 'VERTICAL'; c.angle_y = math.radians(22); c.clip_end = 500
    for ob in [q for q in bpy.data.objects if q.type == 'MESH' and max(q.dimensions) > 60]: bpy.data.objects.remove(ob)
    def plane(name, x0, z0, x1, z1, y):
        m = bpy.data.meshes.new(name); m.from_pydata([V((x0, y, z1)), V((x1, y, z1)), V((x1, y, z0)), V((x0, y, z0))], [], [(0, 1, 2, 3)]); l = m.uv_layers.new(); [setattr(l.data[i], 'uv', u) for i, u in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)])]; q = bpy.data.objects.new(name, m); sc.collection.objects.link(q); a = bpy.data.materials.new(name); a.use_nodes = True; m.materials.append(a); return a, next(n for n in a.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    low = min((ob.matrix_world @ Vector(co)).z for ob in bpy.data.objects if ob.type == 'MESH' for co in ob.bound_box)
    a, b = plane('paper', -60, -60, 60, 60, low - .004); b.inputs['Base Color'].default_value = (.93, .93, .93, 1); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0
    P0 = [q / 100 for q in J['plan']]; a, b = plane('plan', *P0, low - .002); t = a.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(D + '/plan.jpg'); mx = a.node_tree.nodes.new('ShaderNodeVectorMath'); mx.operation = 'SCALE'; mx.inputs['Scale'].default_value = .93; a.node_tree.links.new(t.outputs[0], mx.inputs[0]); a.node_tree.links.new(mx.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0
    # Soft white studio light all round, and one warm low sun from beside the viewer.
    for n in list(nt.nodes):
        if n.type == 'TEX_ENVIRONMENT': nt.nodes.remove(n)
    bg.inputs[0].default_value = (.93, .96, 1, 1); bg.inputs[1].default_value = .62
    S.energy = 3.4; S.angle = math.radians(1.6); S.color = (1, .9, .76); sa = az + math.radians(52); se = math.radians(33); so = bpy.data.objects['sun']; so.rotation_euler = (-Vector((math.cos(sa) * math.cos(se), math.sin(sa) * math.cos(se), math.sin(se)))).to_track_quat('-Z', 'Y').to_euler()
    for ob in bpy.data.objects:
        if ob.name.startswith('lamp'): ob.data.energy *= .25
    CUTEV = .32
if PANO:
    c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'
sc.collection.objects.link(o); sc.camera = o
if not CUT and not PANO:
    # A real lens: focused on what is in the middle of the room, with things right by the camera a touch soft.
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); R3 = o.matrix_world.to_3x3(); hits = []
    for ax, ay in [(0, -.12), (-.18, -.14), (.18, -.14), (0, -.28), (-.3, -.1), (.3, -.1), (0, 0)]:
        q, at = o.matrix_world.translation, (R3 @ Vector((ax, ay, -1))).normalized()
        for _ in range(5):
            ok, p, n, i_, ob, m_ = sc.ray_cast(dg, q, at)
            if not ok: break
            nm = ob.material_slots[0].material.name.split('.')[0] if ob.material_slots and ob.material_slots[0].material else ''
            if (info.get(nm, {}).get('key') or '') == 'glass': q = p + at * .01; continue
            hits.append((p - o.matrix_world.translation).length); break
    if hits: c.dof.use_dof = True; c.dof.focus_distance = max(1.6, sorted(hits)[len(hits) // 2]); c.dof.aperture_fstop = 2.8; c.sensor_width = 36; c.sensor_height = 24; c.angle_y = math.radians(J['cam']['fov']); print('FOCUS', c.dof.focus_distance)
bpy.app.handlers.render_stats.append(lambda s_, *a: print('STAT', s_, flush=True))
r = sc.render; r.engine = 'CYCLES'; cy = sc.cycles; P = bpy.context.preferences.addons['cycles'].preferences; P.compute_device_type = 'METAL'; P.get_devices(); [setattr(v, 'use', v.type == 'METAL') for v in P.devices]; cy.device = 'GPU'; print('DEVICE', [v.name for v in P.devices if v.use])
cy.max_bounces = 12; cy.transparent_max_bounces = 16; cy.diffuse_bounces = 8; cy.glossy_bounces = 6; cy.sample_clamp_indirect = 6; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .015; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; r.use_persistent_data = True
v = sc.view_settings; v.view_transform = 'Khronos PBR Neutral' if CUT else 'AgX'; r.image_settings.file_format = 'OPEN_EXR'; r.resolution_percentage = 100
# A tiny test shot works like a light meter, and reads the colour of the light too.
WB = np.ones(3)
r.resolution_x, r.resolution_y = 240, 120 if PANO else 160; cy.samples = 48; r.filepath = OUT + '.meter.exr'; cm_ = r.image_settings.color_mode; r.film_transparent = not CUT; r.image_settings.color_mode = 'RGBA'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(r.filepath); px = np.array(im.pixels[:]).reshape(-1, 4); r.film_transparent = False; r.image_settings.color_mode = cm_; solid = px[:, 3] > .6; px = px[solid if not CUT and solid.sum() > 2000 else slice(None), :3]; LUM = np.array([.21, .72, .07]); a = px @ LUM; top = np.sort(a)[int(a.size * .88) - 1]; keep = a <= top; mean = float(np.exp(np.log(np.maximum(a[keep], 1e-4)).mean()))
if CUT: v.exposure = CUTEV
else:
    # Set for the room, but never so bright that the lit half of the picture washes out.
    v.exposure = min(math.log2(MID / mean), math.log2(1.25 / max(1e-4, float(np.sort(a)[int(a.size * .8)]))))
    # The view outside is far brighter than any room. Show it as the eye does: bright, but still there.
    si = sky.image; sp = np.array(si.pixels[:]).reshape(si.size[1], si.size[0], 4)[int(si.size[1] * .5):int(si.size[1] * .75), :, :3] @ LUM; lp = nt.nodes.new('ShaderNodeLightPath'); b2 = nt.nodes.new('ShaderNodeBackground'); mx_ = nt.nodes.new('ShaderNodeMixShader'); out_ = next(n for n in nt.nodes if n.type == 'OUTPUT_WORLD')
    b2.inputs[1].default_value = (2.4 if J['day'] > .5 else .06) / 2 ** v.exposure / max(1e-4, float(np.median(sp))); nt.links.new(sky.outputs[0], b2.inputs[0]); nt.links.new(lp.outputs['Is Camera Ray'], mx_.inputs[0]); nt.links.new(bg.outputs[0], mx_.inputs[1]); nt.links.new(b2.outputs[0], mx_.inputs[2]); nt.links.new(mx_.outputs[0], out_.inputs[0])
    # White balance: judge the light by the paler, plainer surfaces, take most of its tint away, then lean as warm as the mood wants.
    hi, lo = px.max(1), px.min(1); pale = keep & (a > mean * .7) & ((hi - lo) / np.maximum(hi, 1e-4) < .3)
    if pale.sum() > 400:
        t = px[pale].mean(0); g = (t @ LUM) / t; WB = 1 + (g - 1) * .8
    WB = WB * np.array([1 + WARM * .55, 1, 1 - WARM * .8]); WB /= WB @ LUM
print('EXPOSURE', v.exposure, mean, 'WB', WB.round(3))
for look in ('None',) if CUT else ('AgX - ' + LOOK, LOOK):
    try: v.look = look; break
    except TypeError: pass
W2, H2 = W, W // 2 if PANO else round(W / 1.5); r.resolution_x, r.resolution_y = W2, H2; cy.samples = N; r.image_settings.quality = 95; print('FINAL', flush=True)
if CUT: r.image_settings.file_format = 'JPEG'; r.filepath = OUT; bpy.ops.render.render(write_still=True)
else:
    r.filepath = OUT + '.raw.exr'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(r.filepath); p = np.empty(W2 * H2 * 4, np.float32); im.pixels.foreach_get(p); p = p.reshape(H2, W2, 4); c3 = p[:, :, :3] * WB.astype(np.float32)
    # Glow: bright windows and lamps spill a little light over what is next to them, as they do in a lens.
    def shrink(q, k): h, w = q.shape[0] // k * k, q.shape[1] // k * k; return q[:h, :w].reshape(h // k, k, w // k, k, 3).mean((1, 3))
    def grow(q, h, w):
        y = np.clip((np.arange(h) + .5) * q.shape[0] / h - .5, 0, q.shape[0] - 1); x = np.clip((np.arange(w) + .5) * q.shape[1] / w - .5, 0, q.shape[1] - 1); y0 = y.astype(int); x0 = x.astype(int); y1 = np.minimum(y0 + 1, q.shape[0] - 1); x1 = np.minimum(x0 + 1, q.shape[1] - 1); fx = (x - x0)[None, :, None].astype(np.float32); fy = (y - y0)[:, None, None].astype(np.float32)
        t = q[y0]; b_ = q[y1]; return (t[:, x0] * (1 - fx) + t[:, x1] * fx) * (1 - fy) + (b_[:, x0] * (1 - fx) + b_[:, x1] * fx) * fy
    def soft(q, n, wrap):
        for _ in range(3):
            for ax in (0, 1):
                e = np.concatenate([q[:, -n:], q, q[:, :n]], 1) if wrap and ax == 1 else np.concatenate([np.repeat(q.take([0], ax), n, ax), q, np.repeat(q.take([-1], ax), n, ax)], ax); s_ = np.cumsum(np.concatenate([np.zeros_like(e.take([0], ax)), e], ax), ax); m = s_.shape[ax]; q = (s_.take(range(2 * n + 1, m), ax) - s_.take(range(0, m - 2 * n - 1), ax)) / (2 * n + 1)
        return q
    k = max(1, W2 // 480); white = 4 / 2 ** v.exposure; s0 = shrink(np.minimum(c3, white * 3), k).astype(np.float64); s0 = s0 * np.clip((s0 @ LUM / white - .22) / .5, 0, 1)[:, :, None]
    c3 = c3 + GLOW * grow((soft(s0, 4, PANO) * .6 + soft(s0, 20, PANO) * .4).astype(np.float32), H2, W2)
    if not PANO:
        y, x = np.mgrid[-1:1:H2 * 1j, -1:1:W2 * 1j].astype(np.float32); d2 = (x * x * .69 + y * y * .31); c3 = c3 * (1 - .20 * d2 ** 1.4)[:, :, None]
        g_ = (c3 @ LUM.astype(np.float32))[:, :, None]; c3 = g_ + (c3 - g_) * 1.1
        c3 = c3 * (1 + np.random.default_rng(3).normal(0, .010, (H2, W2, 1)).astype(np.float32))
    p[:, :, :3] = np.maximum(c3, 0); im.pixels.foreach_set(p.reshape(-1)); im.update(); r.image_settings.file_format = 'JPEG'; im.save_render(OUT, scene=sc); os.remove(r.filepath)
print('LOOK', v.look)
