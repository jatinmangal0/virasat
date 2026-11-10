# Builds the 3D Gaju (purple elephant, red lotus blanket) in Blender, hanging by his trunk from a rope, and renders
# him from every angle round it. Needs Blender's Python module: pip install bpy (Blender 5.2), plus Pillow.
#   python blanket.py                                   paints blanket.png (the cloth pattern)
#   EXPO=-0.75 python gaju.py spin spin 640 36 48        36 angles, 640 px, 48 samples -> spin/f00..f35.png + info.json
#   python pack.py spin ../../server/public/assets 400 260 80   -> gaju-3d.webp (desktop) and gaju-3d-sm.webp (phones)
# If the frame size, grip point or 'behind' list printed by pack.py changes, update G3D in server/public/js/city.js.
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix, Euler

MODE = sys.argv[1] if len(sys.argv) > 1 else 'still'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'out'
SIZE = int(sys.argv[3]) if len(sys.argv) > 3 else 512
FRAMES = int(sys.argv[4]) if len(sys.argv) > 4 else 36
SAMPLES = int(sys.argv[5]) if len(sys.argv) > 5 else 96
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
col = scn.collection

# ------------------------------------------------------------------ materials
def mat(name, base, rough=0.5, sss=0.0, metal=0.0, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if sss:
        b.inputs['Subsurface Weight'].default_value = sss
        b.inputs['Subsurface Radius'].default_value = (0.35, 0.15, 0.5)
        b.inputs['Subsurface Scale'].default_value = 0.08
    if coat: b.inputs['Coat Weight'].default_value = coat
    return m

def skin_mat():
    m = mat('skin', (0.20, 0.10, 0.42), rough=0.62, sss=0.12)
    nt = m.node_tree; N = nt.nodes; L = nt.links
    b = N['Principled BSDF']
    tc = N.new('ShaderNodeTexCoord')
    # wrinkles: stretched wave + noise, into bump
    noise = N.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 9; noise.inputs['Detail'].default_value = 12; noise.inputs['Roughness'].default_value = 0.65
    L.new(tc.outputs['Object'], noise.inputs['Vector'])
    vor = N.new('ShaderNodeTexVoronoi'); vor.feature = 'DISTANCE_TO_EDGE'; vor.inputs['Scale'].default_value = 26
    L.new(tc.outputs['Object'], vor.inputs['Vector'])
    wave = N.new('ShaderNodeTexWave'); wave.wave_type = 'BANDS'; wave.bands_direction = 'Z'
    wave.inputs['Scale'].default_value = 7; wave.inputs['Distortion'].default_value = 6; wave.inputs['Detail'].default_value = 6
    L.new(tc.outputs['Object'], wave.inputs['Vector'])
    mx = N.new('ShaderNodeMath'); mx.operation = 'MULTIPLY_ADD'
    L.new(vor.outputs['Distance'], mx.inputs[0]); mx.inputs[1].default_value = 0.8
    L.new(noise.outputs['Fac'], mx.inputs[2])
    mx2 = N.new('ShaderNodeMath'); mx2.operation = 'MULTIPLY_ADD'
    L.new(wave.outputs['Fac'], mx2.inputs[0]); mx2.inputs[1].default_value = 0.0
    L.new(mx.outputs[0], mx2.inputs[2])
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.35; bump.inputs['Distance'].default_value = 0.02
    L.new(mx2.outputs[0], bump.inputs['Height'])
    L.new(bump.outputs['Normal'], b.inputs['Normal'])
    # colour variation: deeper purple in creases, a little lighter, warmer on top
    ramp = N.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.0; ramp.color_ramp.elements[0].color = (0.11, 0.05, 0.25, 1)
    ramp.color_ramp.elements[1].position = 0.75; ramp.color_ramp.elements[1].color = (0.27, 0.14, 0.52, 1)
    L.new(mx.outputs[0], ramp.inputs['Fac'])
    L.new(ramp.outputs['Color'], b.inputs['Base Color'])
    rr = N.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = 0.5; rr.inputs['To Max'].default_value = 0.75
    L.new(noise.outputs['Fac'], rr.inputs['Value']); L.new(rr.outputs['Result'], b.inputs['Roughness'])
    return m

def blanket_mat():
    """Red cloth: gold-bordered edge, a big white/orange lotus medallion in the middle, petals around it."""
    m = mat('blanket', (0.75, 0.06, 0.03), rough=0.85, sss=0.0)
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Sheen Weight'].default_value = 0.6
    b.inputs['Sheen Tint'].default_value = (1, 0.6, 0.4, 1)
    nt = m.node_tree; N = nt.nodes; L = nt.links
    # the pattern lives in a small OSL-free node math graph in UV space; easiest done as script image
    img = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'blanket.png'))
    img.alpha_mode = 'CHANNEL_PACKED'
    tex = N.new('ShaderNodeTexImage'); tex.image = img; tex.interpolation = 'Cubic'
    uv = N.new('ShaderNodeTexCoord'); L.new(uv.outputs['UV'], tex.inputs['Vector'])
    L.new(tex.outputs['Color'], b.inputs['Base Color'])
    # woven bump
    w = N.new('ShaderNodeTexWave'); w.inputs['Scale'].default_value = 140; w.wave_type = 'BANDS'
    w2 = N.new('ShaderNodeTexWave'); w2.inputs['Scale'].default_value = 140; w2.wave_type = 'BANDS'; w2.bands_direction = 'Y'
    L.new(uv.outputs['UV'], w.inputs['Vector']); L.new(uv.outputs['UV'], w2.inputs['Vector'])
    add = N.new('ShaderNodeMath'); L.new(w.outputs['Fac'], add.inputs[0]); L.new(w2.outputs['Fac'], add.inputs[1])
    tb = N.new('ShaderNodeMath'); tb.operation = 'ADD'
    L.new(add.outputs[0], tb.inputs[0]); L.new(tex.outputs['Alpha'], tb.inputs[1])
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.25; bump.inputs['Distance'].default_value = 0.004
    L.new(tb.outputs[0], bump.inputs['Height']); L.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m

SKIN = skin_mat()
BLANKET = blanket_mat()
GOLD = mat('gold', (0.95, 0.66, 0.22), rough=0.28, metal=1.0)
IVORY = mat('ivory', (0.93, 0.89, 0.78), rough=0.3, sss=0.1, coat=0.4)
EYE = mat('eye', (0.02, 0.012, 0.01), rough=0.08, coat=1.0)
NAIL = mat('nail', (0.62, 0.55, 0.62), rough=0.4)
TASSEL = mat('tassel', (0.85, 0.07, 0.10), rough=0.9)
ORANGE = mat('orange', (0.98, 0.42, 0.06), rough=0.85)


# ------------------------------------------------------------------ helpers
def smooth_obj(o):
    for p in o.data.polygons: p.use_smooth = True

def sub(o, n=1):
    s = o.modifiers.new('sub', 'SUBSURF'); s.levels = n; s.render_levels = n

def apply_all(o):
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)

# ------------------------------------------------------------------ body: metaballs, then a real mesh (facing +X)
mb = bpy.data.metaballs.new('gajuMB'); mb.resolution = 0.045; mb.threshold = 0.6
mbo = bpy.data.objects.new('gajuMB', mb); col.objects.link(mbo)

def ball(p, r, kind='BALL', size=(1, 1, 1), rot=(0, 0, 0), stiff=2.0):
    e = mb.elements.new(); e.type = kind; e.co = Vector(p); e.radius = r; e.stiffness = stiff
    if kind in ('ELLIPSOID', 'CAPSULE'):
        e.size_x, e.size_y, e.size_z = size
    e.rotation = Euler(rot).to_quaternion()

def chain(pts, r0, r1, step=0.07, stiff=2.0):
    segs = [(Vector(a), Vector(b)) for a, b in zip(pts, pts[1:])]
    total = sum((b - a).length for a, b in segs); s = 0
    for a, b in segs:
        L = (b - a).length; n = max(1, int(L / step))
        for i in range(n):
            ball(a.lerp(b, i / n), r0 + (r1 - r0) * (s + L * i / n) / total, stiff=stiff)
        s += L
    ball(segs[-1][1], r1, stiff=stiff)

# a round, stout barrel: Gaju is a friendly, chunky elephant
ball((0.0, 0, 1.5), 1.25, 'ELLIPSOID', (1.3, 0.98, 0.95))
ball((0.6, 0, 1.72), 1.05, 'ELLIPSOID', (0.95, 0.95, 1.0))        # shoulders, the high point
ball((-0.8, 0, 1.55), 1.0, 'ELLIPSOID', (0.95, 0.95, 1.0))         # rump
ball((0.1, 0, 1.05), 0.9, 'ELLIPSOID', (1.2, 0.9, 0.7))            # belly
# head: big domed skull with the two bumps, cheeks, and a broad trunk base
ball((1.55, 0, 2.25), 0.82, 'ELLIPSOID', (0.95, 0.95, 1.05))
ball((1.6, 0.26, 2.68), 0.42); ball((1.6, -0.26, 2.68), 0.42)
ball((1.85, 0.2, 1.95), 0.42); ball((1.85, -0.2, 1.95), 0.42)    # cheeks
ball((2.0, 0, 1.85), 0.5, 'ELLIPSOID', (0.9, 0.8, 1.1))
ball((1.1, 0, 2.0), 0.75)                                          # neck
LEGS = ((0.72, 0.47), (0.72, -0.47), (-0.88, 0.45), (-0.88, -0.45))
for (x, y) in LEGS:
    front = x > 0
    chain([(x, y, 1.25), (x + (0.03 if front else -0.06), y, 0.7), (x, y, 0.2)], 0.48, 0.42, 0.07)
    ball((x + 0.03, y, 0.16), 0.46, 'ELLIPSOID', (1.05, 1.0, 0.55))
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
body = bpy.data.objects.new('body', bpy.data.meshes.new_from_object(mbo.evaluated_get(dg))); col.objects.link(body)
bpy.data.objects.remove(mbo)
r = body.modifiers.new('re', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = 0.025
s = body.modifiers.new('sm', 'CORRECTIVE_SMOOTH'); s.iterations = 8; s.use_only_smooth = True
apply_all(body); sub(body, 1); smooth_obj(body)
body.data.materials.append(SKIN)

def surface(p, toward):
    """the point on his skin hit by a ray from p toward `toward`"""
    d = (Vector(toward) - Vector(p)).normalized()
    ok, loc, nrm, _ = body.ray_cast(Vector(p), d)
    return (loc, nrm) if ok else (Vector(toward), d)

# ------------------------------------------------------------------ tubes (trunk, tusks, tail)
def tube(name, pts, r0, r1, material, taper_pow=1.0, res=24, order=4):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'
    sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        t = i / (len(pts) - 1)
        sp.points[i].co = (*p, 1); sp.points[i].radius = r0 + (r1 - r0) * (t ** taper_pow)
    sp.use_endpoint_u = True; sp.order_u = min(order, len(pts))
    cu.bevel_depth = 1.0; cu.bevel_resolution = 8; cu.use_fill_caps = True; cu.resolution_u = res
    o = bpy.data.objects.new(name, cu); col.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.convert(target='MESH')
    o = bpy.context.active_object; o.select_set(False)
    smooth_obj(o); o.data.materials.append(material)
    return o

# ------------------------------------------------------------------ ears: thick, cupped, with a rolled rim
def ear(side):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1)
    o = bpy.context.active_object; o.name = 'ear'
    for v in o.data.vertices:          # an elephant-ear outline: wider at the top, a lobe hanging down
        x, y, z = v.co
        z2 = z * (1.0 if z > 0 else 1.25)
        y2 = y * (1.0 + 0.15 * z)
        v.co = Vector((x * (0.10 + 0.05 * (1 - abs(z))), y2 * 0.62, z2 * 0.72))
    o.location = (1.2, side * 0.78, 2.18)
    o.rotation_euler = (side * -0.15, 0.2, side * 0.45)
    sd = o.modifiers.new('bend', 'SIMPLE_DEFORM'); sd.deform_method = 'BEND'; sd.angle = side * 0.7; sd.deform_axis = 'Z'
    o.data.materials.append(SKIN); smooth_obj(o); sub(o)
    return o

ears = [ear(1), ear(-1)]
tusks = [tube('tusk', [(2.05, s * 0.3, 1.72), (2.3, s * 0.36, 1.52), (2.55, s * 0.34, 1.5), (2.72, s * 0.28, 1.62)], 0.08, 0.02, IVORY) for s in (1, -1)]
for s in (1, -1):
    loc, n = surface((3.5, s * 0.75, 2.38), (1.55, s * 0.3, 2.3))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=0.07, location=loc - n * 0.02)
    e = bpy.context.active_object; e.data.materials.append(EYE); smooth_obj(e)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.08, minor_radius=0.025, location=loc + n * 0.005)
    lid = bpy.context.active_object; lid.rotation_euler = n.to_track_quat('Z', 'Y').to_euler(); lid.data.materials.append(SKIN); smooth_obj(lid)

for (x, y) in LEGS:
    for k in (-1, 0, 1):
        a = k * 0.5
        loc, n = surface((x + 2.0 * math.cos(a), y + 2.0 * math.sin(a), 0.12), (x, y, 0.12))
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=0.09, location=loc - n * 0.03)
        nl = bpy.context.active_object; nl.scale = (0.75, 1, 0.7); nl.rotation_euler = (0, 0, a); nl.data.materials.append(NAIL); smooth_obj(nl)
    # anklet: a gold band hugging the leg
    ds = sorted(Vector((v.co.x - x, v.co.y - y)).length for v in body.data.vertices
                if abs(v.co.z - 0.36) < 0.03 and Vector((v.co.x - x, v.co.y - y)).length < 0.6)
    rad = ds[int(len(ds) * 0.85)] if ds else 0.42
    print('ANKLET', x, y, rad, len(ds))
    bpy.ops.mesh.primitive_torus_add(major_radius=rad + 0.005, minor_radius=0.035, location=(x, y, 0.36), major_segments=64, minor_segments=12)
    t = bpy.context.active_object; t.data.materials.append(GOLD); smooth_obj(t)
    bpy.ops.mesh.primitive_torus_add(major_radius=rad - 0.01, minor_radius=0.025, location=(x, y, 0.44), major_segments=64, minor_segments=12)
    t = bpy.context.active_object; t.data.materials.append(GOLD); smooth_obj(t)

tl, _ = surface((-3, 0, 1.95), (0, 0, 1.75))
tube('tail', [tl + Vector((0.08, 0, 0)), tl + Vector((-0.2, 0, -0.1)), tl + Vector((-0.32, 0, -0.45)), tl + Vector((-0.35, 0.02, -0.75))], 0.07, 0.03, SKIN)
bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.08, depth=0.22, location=tl + Vector((-0.35, 0.02, -0.86)))
tuft = bpy.context.active_object; tuft.rotation_euler = (math.pi, 0, 0); tuft.data.materials.append(TASSEL)

# ------------------------------------------------------------------ cloth: blanket on the back, cap on the head
def drape(name, x0, x1, arc, cz, rad, material, offset=0.035, y_off=0.0, tilt=0.0):
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=60, y_subdivisions=60, size=1)
    o = bpy.context.active_object; o.name = name
    for v in o.data.vertices:
        u, w = v.co.x + 0.5, v.co.y + 0.5
        ang = (w - 0.5) * math.radians(arc)
        x = x0 + u * (x1 - x0)
        z = cz + math.cos(ang) * rad + tilt * (x - x0)
        v.co = Vector((x, y_off + math.sin(ang) * rad, z))
    sw = o.modifiers.new('wrap', 'SHRINKWRAP'); sw.target = body; sw.offset = offset; sw.wrap_method = 'NEAREST_SURFACEPOINT'
    so = o.modifiers.new('thick', 'SOLIDIFY'); so.thickness = 0.03; so.offset = 1
    sub(o); smooth_obj(o); o.data.materials.append(material)
    return o

blank = drape('blanket', -0.85, 0.85, 200, 1.5, 1.6, BLANKET)
cap = drape('cap', 1.3, 2.05, 150, 2.4, 0.8, BLANKET, offset=0.03, tilt=-0.35)

# tassels along the blanket's lower edges and a big one on the cap
def tassel(at, big=False, colr=TASSEL):
    s = 1.6 if big else 1.0
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.035 * s, location=at)
    k = bpy.context.active_object; k.data.materials.append(GOLD); smooth_obj(k)
    # a bundle of threads: a slim waisted tuft, wider at the bottom
    bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=0.03 * s, depth=0.17 * s, location=at - Vector((0, 0, 0.1 * s)))
    t = bpy.context.active_object
    for v in t.data.vertices:
        k = 0.5 - v.co.z / (0.17 * s)          # 0 at the top, 1 at the bottom
        v.co.x *= 0.7 + 0.8 * k; v.co.y *= 0.7 + 0.8 * k
    t.data.materials.append(colr); smooth_obj(t)

dg = bpy.context.evaluated_depsgraph_get()
m = blank.evaluated_get(dg).to_mesh()
for side in (1, -1):
    cand = [v.co.copy() for v in m.vertices if v.co.y * side > 0.3]
    xs = [c.x for c in cand]; x0, x1 = min(xs), max(xs)
    for i in range(11):
        x = x0 + 0.07 + (x1 - x0 - 0.14) * i / 10
        near = [c for c in cand if abs(c.x - x) < 0.04]
        if near:
            lo = min(near, key=lambda c: c.z)
            tassel(lo - Vector((0, 0, 0.01)), colr=ORANGE if i % 2 else TASSEL)
blank.evaluated_get(dg).to_mesh_clear()
cm = cap.evaluated_get(dg).to_mesh()
front = max((v.co.copy() for v in cm.vertices if abs(v.co.y) < 0.05), key=lambda c: c.x)
cap.evaluated_get(dg).to_mesh_clear()
tassel(front + Vector((0.03, 0, -0.02)), big=True)

# ------------------------------------------------------------------ pose: hanging by his trunk from the rope
# The rope is the world Z axis. `spin` turns him round it; `pose` tilts him nose up and hangs him off to one side.
spin = bpy.data.objects.new('spin', None); col.objects.link(spin)
pose = bpy.data.objects.new('pose', None); col.objects.link(pose); pose.parent = spin
for o in list(col.objects):
    if o.type == 'MESH' and o.parent is None:
        o.parent = pose

PITCH = math.radians(float(os.environ.get('PITCH', '-38')))
pose.rotation_euler = (0, PITCH, 0)
bpy.context.view_layer.update()
base_local = Vector((2.12, 0, 1.75))             # where the trunk leaves the face
up_local = Vector((0.55, 0, -0.35)).normalized()  # trunk heads forward/down out of the face first
# put the trunk base a fixed distance below and beside the rope
target = Vector((-0.55, 0, -1.25))
pose.location = target - pose.matrix_world.to_3x3() @ base_local
bpy.context.view_layer.update()
B = pose.matrix_world @ base_local
D = (pose.matrix_world.to_3x3() @ up_local).normalized()
# trunk: out of the face, curving up to the rope, then wrapped round it twice (helix round Z), tip curling out
pts = [tuple(B - D * 0.15), tuple(B), tuple(B + D * 0.35 + Vector((0, 0, 0.15))), (-0.48, 0.02, -0.55), (-0.3, 0.0, -0.25)]
RC = 0.13      # coil radius around the rope
turns = 1.75
n = 18
for i in range(n + 1):
    t = i / n
    a = math.pi + t * turns * 2 * math.pi
    rr = RC * (1.05 - 0.15 * t)
    pts.append((math.cos(a) * rr, math.sin(a) * rr, -0.15 + t * 0.32))
a = math.pi + turns * 2 * math.pi
pts.append((math.cos(a + 0.5) * 0.2, math.sin(a + 0.5) * 0.2, 0.24))
trunk = tube('trunk', pts, 0.27, 0.055, SKIN, taper_pow=0.7, res=12, order=4)
tex = bpy.data.textures.new('rings', 'WOOD'); tex.wood_type = 'RINGS'; tex.noise_scale = 0.05; tex.turbulence = 1
dm = trunk.modifiers.new('ring', 'DISPLACE'); dm.texture = tex; dm.strength = 0.01; dm.texture_coords = 'OBJECT'
sub(trunk)
trunk.parent = spin

ROPE = os.environ.get('ROPE', '0') == '1'
if ROPE:     # for checking only: the site draws its own rope
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.05, depth=8, location=(0, 0, -1))
    rp = bpy.context.active_object; rp.data.materials.append(mat('rope', (0.55, 0.42, 0.28), rough=0.9))

# ------------------------------------------------------------------ light, camera, render
w = scn.world = bpy.data.worlds.new('w'); w.use_nodes = True
w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.06, 0.05, 0.07, 1)
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.7

def area(name, loc, energy, size, color, target=(-1, 0, -1.8)):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = energy; l.size = size; l.color = color
    o = bpy.data.objects.new(name, l); col.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()

area('key', (4, -7, 5), 2200, 4, (1.0, 0.86, 0.7))
area('rim', (-6, 6, 3), 2600, 3, (0.6, 0.7, 1.0))
area('fill', (6, 2, -3), 350, 5, (1.0, 0.8, 0.85))

cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); col.objects.link(cam); scn.camera = cam
cam.data.lens = 85
CAMD = 22
cam.location = (0, -CAMD, -1.3 + CAMD * math.tan(math.radians(8)))
cam.rotation_euler = (Vector((0, 0, -1.3)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.sensor_width = 36
cam.data.shift_y = 0.0

scn.render.engine = 'CYCLES'; scn.cycles.device = 'CPU'
scn.cycles.samples = SAMPLES; scn.cycles.use_denoising = True
scn.render.film_transparent = True
scn.render.resolution_x = SIZE; scn.render.resolution_y = SIZE
scn.render.image_settings.file_format = 'PNG'; scn.render.image_settings.color_mode = 'RGBA'
scn.view_settings.view_transform = os.environ.get('VT', 'AgX'); scn.view_settings.look = os.environ.get('LOOK', 'AgX - Punchy')
scn.view_settings.exposure = float(os.environ.get('EXPO', '-0.45'))

import json
from bpy_extras.object_utils import world_to_camera_view
def px(p):
    v = world_to_camera_view(scn, cam, Vector(p))
    return [v.x * SIZE, (1 - v.y) * SIZE]

info = {'size': SIZE, 'grip': px((0, 0, 0.05)), 'frames': []}
if MODE == 'still':
    angles = [float(a) for a in os.environ.get('ANGLES', '0,60,120,180,240,300').split(',')]
else:
    angles = [360 * i / FRAMES for i in range(FRAMES)]
for i, a in enumerate(angles):
    spin.rotation_euler = (0, 0, math.radians(a))
    bpy.context.view_layer.update()
    body_c = pose.matrix_world @ Vector((0, 0, 1.5))
    info['frames'].append({'angle': a, 'behind': body_c.y > 0.05})   # +Y is away from the camera
    scn.render.filepath = f'{OUT}/f{i:02d}.png'
    bpy.ops.render.render(write_still=True)
json.dump(info, open(f'{OUT}/info.json', 'w'), indent=1)
if os.environ.get('SAVE'): bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/gaju.blend')
