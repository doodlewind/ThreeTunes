# The icon's scene, for Blender. Run by tools/icon.ts, which says what the mark looks like.
# The icon's body is -1..1 in x and y; z comes towards the eye, which looks straight down.
import bpy, json, math, os, sys, tempfile
import numpy as np
from mathutils import Vector

JOB = json.loads(sys.argv[sys.argv.index("--") + 1])
CORNERS = [math.atan2(y, x) for x, y in JOB["mesh"]]
def rgb(h): return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))) + (1.0,)
EMBER, TUNGSTEN, FILAMENT = (rgb(JOB["color"][k]) for k in ("ember", "tungsten", "filament"))

# ---- Shapes
def fillet(pts, r, n=14):
    """The closed polygon with round corners."""
    out, k = [], len(pts)
    for i in range(k):
        p, a, b = Vector(pts[i]), Vector(pts[i - 1]), Vector(pts[(i + 1) % k]); u, v = (a - p).normalized(), (b - p).normalized(); half = u.angle(v) / 2
        r1 = min(r, 0.49 * min((a - p).length, (b - p).length) * math.tan(half)); d = r1 / math.tan(half); c = p + (u + v).normalized() * (r1 / math.sin(half)); s, e = p + u * d - c, p + v * d - c
        a0 = math.atan2(s.y, s.x); da = (math.atan2(e.y, e.x) - a0 + math.pi) % (2 * math.pi) - math.pi
        out += [(c.x + r1 * math.cos(a0 + da * t / n), c.y + r1 * math.sin(a0 + da * t / n)) for t in range(n + 1)]
    return out
def mesh_tri(R, r): return fillet([(R * math.cos(a), R * math.sin(a)) for a in CORNERS], r)
def path_tri(R, r): return fillet([(-R / 2 * math.cos(a), -R / 2 * math.sin(a)) for a in CORNERS], r)
def circle(r, n=280): return [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)]
def plate(loops, z, h, bevel, material):
    """A flat piece with holes, from z up to z + h, its edges rounded."""
    c = bpy.data.curves.new("plate", "CURVE"); c.dimensions = "2D"; c.fill_mode = "BOTH"; c.extrude = max(0.0001, h / 2 - bevel); c.bevel_depth = bevel; c.bevel_resolution = 5; c.offset = -bevel; c.materials.append(material)
    for l in loops:
        s = c.splines.new("POLY"); s.points.add(len(l) - 1); s.use_cyclic_u = True
        for q, p in zip(s.points, l): q.co = (p[0], p[1], 0, 1)
    o = bpy.data.objects.new("plate", c); bpy.context.collection.objects.link(o); o.location.z = z + h / 2
def table(z, material, size=6):
    m = bpy.data.meshes.new("table"); m.from_pydata([(-size, -size, z), (size, -size, z), (size, size, z), (-size, size, z)], [], [(0, 1, 2, 3)]); m.materials.append(material); bpy.context.collection.objects.link(bpy.data.objects.new("table", m))

# ---- Materials
def principled(color, rough, **more):
    m = bpy.data.materials.new("m"); b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = color; b.inputs["Roughness"].default_value = rough
    for k, v in more.items(): b.inputs[k.replace("_", " ")].default_value = v
    return m
def maths(t, op, *of):
    n = t.nodes.new("ShaderNodeMath"); n.operation = op
    for i, v in enumerate(of):
        if isinstance(v, (int, float)): n.inputs[i].default_value = v
        else: t.links.new(v, n.inputs[i])
    return n.outputs[0]
def place(t):
    s = t.nodes.new("ShaderNodeSeparateXYZ"); t.links.new(t.nodes.new("ShaderNodeNewGeometry").outputs["Position"], s.inputs[0]); return s.outputs[0], s.outputs[1]
def bump(m, height, strength, distance):
    t = m.node_tree; n = t.nodes.new("ShaderNodeBump"); n.inputs["Strength"].default_value = strength; n.inputs["Distance"].default_value = distance; t.links.new(height, n.inputs["Height"]); t.links.new(n.outputs[0], t.nodes["Principled BSDF"].inputs["Normal"])
def noise(t, scale, detail, at): n = t.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = scale; n.inputs["Detail"].default_value = detail; t.links.new(at, n.inputs["Vector"]); return n.outputs[0]

def paper(color):
    m = principled(color, 0.6); t = m.node_tree; bump(m, noise(t, 220, 3, t.nodes.new("ShaderNodeNewGeometry").outputs["Position"]), 0.06, 0.002); return m
def vinyl():
    """Clear, and so full of colour that only a strong lamp close by comes through."""
    m = principled((1, 1, 1, 1), 0.04, IOR=1.5, Transmission_Weight=1.0); t = m.node_tree; a = t.nodes.new("ShaderNodeVolumeAbsorption"); a.inputs["Color"].default_value = (0.80, 0.745, 0.60, 1); a.inputs["Density"].default_value = 150; t.links.new(a.outputs[0], t.nodes["Material Output"].inputs["Volume"])
    # grooves: no two alike, and none between the tunes or on the label
    x, y = place(t); r = maths(t, "SQRT", maths(t, "ADD", maths(t, "MULTIPLY", x, x), maths(t, "MULTIPLY", y, y))); c = t.nodes.new("ShaderNodeCombineXYZ"); t.links.new(r, c.inputs[0]); F = 380
    h = maths(t, "ADD", maths(t, "MULTIPLY", maths(t, "SINE", maths(t, "MULTIPLY", r, F)), 0.5), maths(t, "MULTIPLY", noise(t, F * 0.35, 2, c.outputs[0]), 1.2))
    for at, half in ((0.70, 0.010), (0.80, 0.010), (0.24, 0.24)):
        k = t.nodes.new("ShaderNodeClamp"); t.links.new(maths(t, "MULTIPLY", maths(t, "SUBTRACT", maths(t, "ABSOLUTE", maths(t, "SUBTRACT", r, at)), half), 1 / 0.006), k.inputs[0]); h = maths(t, "MULTIPLY", h, k.outputs[0])
    bump(m, h, 0.45, 0.003); return m
def glow(strength, color=None, R=0.0, seen=0.0):
    """A lamp. With R it has the colours of the path in a mark of that size: to the eye exactly those, to all else `strength`."""
    m = bpy.data.materials.new("glow"); t = m.node_tree; t.nodes.clear(); e = t.nodes.new("ShaderNodeEmission"); t.links.new(e.outputs[0], t.nodes.new("ShaderNodeOutputMaterial").inputs[0]); e.inputs[1].default_value = strength
    if color: e.inputs[0].default_value = color; return m
    x, y = place(t); (ax, ay), (bx, by) = [(p[0] * R, p[1] * R) for p in JOB["axis"]]; dx, dy = bx - ax, by - ay; q = dx * dx + dy * dy
    r = t.nodes.new("ShaderNodeValToRGB"); t.links.new(maths(t, "ADD", maths(t, "MULTIPLY", maths(t, "SUBTRACT", x, ax), dx / q), maths(t, "MULTIPLY", maths(t, "SUBTRACT", y, ay), dy / q)), r.inputs[0]); s = r.color_ramp.elements; s[0].color = EMBER; s[1].color = FILAMENT; s.new(0.5).color = TUNGSTEN; t.links.new(r.outputs[0], e.inputs[0])
    t.links.new(maths(t, "ADD", maths(t, "MULTIPLY", t.nodes.new("ShaderNodeLightPath").outputs["Is Camera Ray"], seen - strength), strength), e.inputs[1]); return m

# ---- The room: a window to the upper left, a narrow one to the lower right, and more light above than below
def lamp(at, w, h, power):
    l = bpy.data.lights.new("lamp", "AREA"); l.shape = "RECTANGLE"; l.size = w; l.size_y = h; l.energy = power; l.color = (1, 0.96, 0.9); o = bpy.data.objects.new("lamp", l); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = (-Vector(at)).to_track_quat("-Z", "Y").to_euler(); o.visible_camera = False
def room(low, high):
    w = bpy.data.worlds.new("room"); bpy.context.scene.world = w; t = w.node_tree; s = t.nodes.new("ShaderNodeSeparateXYZ"); t.links.new(t.nodes.new("ShaderNodeTexCoord").outputs["Generated"], s.inputs[0])
    r = t.nodes.new("ShaderNodeMapRange"); r.interpolation_type = "SMOOTHSTEP"; t.links.new(s.outputs[1], r.inputs[0])
    for i, v in enumerate((-0.5, 0.9, low, high)): r.inputs[i + 1].default_value = v
    t.nodes["Background"].inputs[0].default_value = (1, 0.97, 0.93, 1); t.links.new(r.outputs[0], t.nodes["Background"].inputs[1])

def scene():
    room(0.10, 0.75); lamp((-2.6, 3.6, 4.6), 2.2, 2.2, 330); lamp((3.4, -2.4, 3.4), 0.7, 2.4, 70)
    table(-0.15, paper(rgb("#f1eadd")))
    plate([circle(0.90), circle(0.035, 160)], -0.10, 0.10, 0.016, vinyl())
    R, W = 0.80, 0.07; P = R - 0.01
    plate([path_tri(0.82, 0.04), path_tri(0.77, 0.012)], -0.14, 0.02, 0.004, glow(75, rgb("#ff9a3c")))
    plate([mesh_tri(R + W, 0.055), mesh_tri(R - W * 1.1, 0.02)], 0.002, 0.03, 0.010, principled(rgb("#f6efe3"), 0.28, Coat_Weight=0.45, Coat_Roughness=0.08))
    plate([path_tri(P + W * 1.05, 0.05), path_tri(P - W * 1.25, 0.012)], 0.002, 0.046, 0.013, glow(5, None, P, 1.1))
    c = bpy.data.cameras.new("eye"); o = bpy.data.objects.new("eye", c); bpy.context.collection.objects.link(o); o.location = (0, 0, 9); c.sensor_width = 36; c.lens = 18 * 9; bpy.context.scene.camera = o

def render(size):
    s = bpy.context.scene; s.render.engine = "CYCLES"; p = bpy.context.preferences.addons["cycles"].preferences
    try: p.compute_device_type = "METAL"; p.get_devices(); [setattr(d, "use", d.type == "METAL") for d in p.devices]; s.cycles.device = "GPU"
    except TypeError: pass  # (no such Blender: slower, the same picture)
    s.view_settings.view_transform = "Khronos PBR Neutral"; s.cycles.samples = JOB["samples"]; s.cycles.max_bounces = s.cycles.transmission_bounces = 14; s.cycles.sample_clamp_indirect = 8; s.cycles.blur_glossy = 0.4; s.cycles.use_denoising = True
    s.render.resolution_x = s.render.resolution_y = size; s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_depth = "16"; s.render.filepath = os.path.join(tempfile.mkdtemp(), "body.png"); bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(s.render.filepath); im.colorspace_settings.name = "Non-Color"; return np.array(im.pixels[:], np.float32).reshape(size, size, 4)[..., :3]

# ---- Apple's shape for icons: 824 of 1024, corners that begin gently, an edge that catches light, a soft shadow below
HALF, CORNER = 412 / 1024, 0.245
def edge(x, y):
    u, v = np.maximum(0, np.abs(x) - HALF + CORNER), np.maximum(0, np.abs(y) - HALF + CORNER); return np.where((u > 0) & (v > 0), (u ** 2.75 + v ** 2.75) ** (1 / 2.75) - CORNER, np.maximum(np.abs(x), np.abs(y)) - HALF)
def soft(t): t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)
def write(body, file, size):
    n = body.shape[0] * 1024 // 824; k = n // size; o = (n - body.shape[0]) // 2; full = np.pad(body, ((o, o), (o, o), (0, 0)), "edge")
    g = (np.arange(n) + 0.5) / n - 0.5; x, y = np.meshgrid(g, g); d = edge(x, y); a = np.clip(0.5 - d * n, 0, 1)[..., None]
    full = full + (1 - full) * (soft((d + 0.0045) / 0.0045) * (0.05 + 0.2 * soft((y + HALF) / (2 * HALF))))[..., None]
    mean = lambda z: z.reshape(size, k, size, k, -1).mean((1, 3)); A = mean(a); T = A + mean((0.24 * np.exp(-((np.maximum(0, edge(x, y + 0.009)) / 0.016) ** 2)))[..., None]) * (1 - A)
    im = bpy.data.images.new("icon", size, size, alpha=True); im.colorspace_settings.name = "Non-Color"; im.alpha_mode = "STRAIGHT"; im.pixels = np.concatenate([mean(full * a) / np.maximum(T, 1e-5), T], -1).astype(np.float32).ravel(); im.filepath_raw = file; im.file_format = "PNG"; im.save(); print("icon:", file)

bpy.ops.wm.read_factory_settings(use_empty=True); scene(); body = render(1648)
for file, size in JOB["files"].items(): write(body, file, size)
