# Barbe "fournie" : bande en C ouverte a l'arriere + 2 languettes, pont de moustache, meches dentelees.
# Construite directement autour de la vraie tete de la figurine (assets/figure.glb), coordonnees du jeu.
# blender -b --python assets/source/beard/BD_Fournie/build/02_forme.py
import bpy, bmesh, math, os, json
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", "..", ".."))
OUT_OBJ = os.path.join(ROOT, "assets", "source", "beard", "fournie.obj")
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "assets", "figure.glb"))
for _o in [o for o in bpy.data.objects if o.name.startswith(("Beard", "Hair", "Hat"))]:
    bpy.data.objects.remove(_o, do_unlink=True)   # l'ancienne version importee du jeu ne doit pas rester
head = bpy.data.objects["Head"]
dg = bpy.context.evaluated_depsgraph_get()
hm = head.evaluated_get(dg).to_mesh()
hb = bmesh.new(); hb.from_mesh(hm); hb.transform(head.matrix_world)
BVH = BVHTree.FromBMesh(hb)
_t = bpy.data.objects["Torso"]
tb = bmesh.new(); tb.from_mesh(_t.evaluated_get(dg).to_mesh()); tb.transform(_t.matrix_world)
TBVH = BVHTree.FromBMesh(tb)

def RT(z, th):
    """rayon du torse (col / epaules) : la barbe reste devant"""
    o = Vector((0, -0.004, z)); d = Vector((math.sin(th), -math.cos(th), 0))
    hit = TBVH.ray_cast(o + d * 0.3, -d)
    return (hit[0] - o).length if hit[0] else 0.0
CY = -0.004                      # axe vertical de la tete
D2R = math.radians

def ss(a, b, x):
    t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)

def lerp(a, b, t): return a + (b - a) * t

def dirv(th): return Vector((math.sin(th), -math.cos(th), 0))   # th=0 : face (-Y)

def R(z, th):
    """rayon de la tete a la hauteur z dans la direction th"""
    o = Vector((0, CY, z)); d = dirv(th)
    hit = BVH.ray_cast(o + d * 0.3, -d)
    return (hit[0] - o).length if hit[0] else 0.09

def Rs(z, th):
    """rayon lisse (ignore le creux de la bouche et des yeux)"""
    return max(R(z, th), R(z, math.radians(50)) + 0.0028 * math.cos(th))

# ---------------------------------------------------------------- parametres (lus sur les 2 photos)
TH_END = 122          # bout de la bande, derriere l'oreille (degres)
LOCK_A = 82           # zone des meches
N_LOCK = 11
CHIN = 0.758          # sous cette hauteur la barbe pend sous le menton

def z_top(a):
    if a <= 24: return 0.756                          # juste sous la bouche (trou sous la moustache)
    if a <= 72: return lerp(0.756, 0.812, ss(24, 72, a))
    return lerp(0.812, 0.822, ss(72, TH_END, a))

def z_bot(a):
    if a <= 74: return 0.706 + 0.006 * (a / 74) ** 2             # bas presque plat jusqu'au coin
    if a <= 96: return lerp(0.712, 0.792, ss(74, 96, a))
    return lerp(0.792, 0.806, ss(96, TH_END, a))

def lock(thd):
    """profil d'une meche : 1 au centre, 0 dans le creux"""
    a = abs(thd)
    if a > LOCK_A + 6: return 0.0, 0.0
    f = (thd + LOCK_A) / (2 * LOCK_A) * N_LOCK
    t = f % 1.0
    p = (1 - abs(2 * t - 1)) ** 0.8                    # profil en pointe : arete vive au sommet, creux en V
    fade = 1 - ss(LOCK_A - 6, LOCK_A + 6, a)
    return p * fade, fade

def r_in(z, th):
    zz = max(z, CHIN)
    r = Rs(zz, th) + 0.0015
    if z < CHIN:
        dz = CHIN - z
        r += (0.22 - 2.2 * dz) * dz * math.cos(th) ** 2               # devant : leger arc vers l'avant en descendant
        r -= 0.30 * abs(math.sin(th)) * dz * (1 + 4 * dz)             # cotes : rentrent sous la machoire (redresses ensuite)
    return max(r, RT(z, th) + 0.004)

# ---------------------------------------------------------------- coque : meches a arete vive, pointes en bas
bm = bmesh.new()
NV = 12
N_LOCK = 15                                       # ~11 degres par meche, comme sur la photo
FAN = 0.10                                        # les meches s'ecartent en eventail vers le bas

def lockp(thd):
    """1 sur l'arete de la meche, 0 au fond du creux (profil en V)"""
    a = abs(thd)
    if a > LOCK_A + 4: return 0.0
    f = (thd + LOCK_A) / (2 * LOCK_A) * N_LOCK
    p = (1 - abs(2 * (f % 1.0) - 1)) ** 0.75
    return p * (1 - ss(LOCK_A - 8, LOCK_A + 4, a))

def shell(thd, v, outer=True):
    th = D2R(thd); a = abs(thd)
    front = ss(0, 25, 58 - a)                       # pointes seulement devant : le coin des cotes reste net
    p0 = lockp(thd / (1 + FAN))
    zb = z_bot(a) + 0.006 - 0.019 * p0 * front      # pic au bout de chaque meche, encoche en V entre deux
    z = lerp(zb, z_top(a), v)
    ri = r_in(z, th)
    if not outer: return th, z, ri
    strap = ss(LOCK_A - 4, LOCK_A + 14, a)
    T = lerp(0.0085, 0.0042, strap)
    T *= (0.5 + 0.5 * ss(0, 0.2, v)) * (0.55 + 0.45 * ss(1, 0.72, v))
    p = lockp(thd / (1 + FAN * (1 - v)))
    # devant : plaque lisse sous la bouche, les meches sortent dessous ; cotes : meches sur toute la hauteur
    reach = lerp(0.12, 0.75, ss(20, 60, a)) + (1 - lerp(0.12, 0.75, ss(20, 60, a))) * ss(0.78, 0.45, v)
    ridge = 0.0105 * p * reach * (1 - strap)
    bulge = 0.006 * (1 - v) ** 1.5 * (1 - strap)
    return th, z, ri + T + ridge + bulge

# echantillonnage : serre dans les meches (8 par meche), large sur la bande
step = 2 * LOCK_A / N_LOCK / 8
ths = []
t = -TH_END
while t < -LOCK_A - 4: ths.append(t); t += 4
t = -LOCK_A - 4
while t <= LOCK_A + 4 + 1e-6: ths.append(t); t += step
t = LOCK_A + 4 + 4
while t < TH_END: ths.append(t); t += 4
ths.append(TH_END)
NT = len(ths) - 1
outer, inner = [], []
for thd in ths:
    co, ci = [], []
    for j in range(NV + 1):
        th, z, ro = shell(thd, j / NV); _, _, ri = shell(thd, j / NV, False)
        d = dirv(th)
        co.append(bm.verts.new((d.x * ro, CY + d.y * ro, z)))
        ci.append(bm.verts.new((d.x * ri, CY + d.y * ri, z)))
    outer.append(co); inner.append(ci)

# ---- cotes droits vue de face : la largeur suit une ligne droite (pas l'arrondi de la tete)
Z_SIDE_TOP, Z_SIDE_BOT, W_TOP, W_BOT = 0.800, 0.722, 0.118, 0.118   # vertical : tombe droit
def W(z): return lerp(W_BOT, W_TOP, min(1, max(0, (z - Z_SIDE_BOT) / (Z_SIDE_TOP - Z_SIDE_BOT))))
BIN = 0.002
env = {}
for col in outer:
    for v in col:
        if v.co.y < CY + 0.01:
            k = round(v.co.z / BIN); env[k] = max(env.get(k, 0), abs(v.co.x))
def xcur(z):
    k = round(z / BIN)
    return max(env.get(k + d, 0) for d in (-2, -1, 0, 1, 2))
for cols in (outer, inner):
    for col in cols:
        for v in col:
            if v.co.y > CY + 0.01: continue                         # seulement la partie avant (pas la bande derriere l'oreille)
            xc = xcur(v.co.z)
            if xc < 0.05: continue
            f = max(1.0, W(v.co.z) / xc)
            wgt = ss(0.03, 0.085, abs(v.co.x)) * (1 - ss(CY - 0.02, CY + 0.01, v.co.y))
            v.co.x *= 1 + (f - 1) * wgt
            ax = abs(v.co.x); w = W(v.co.z)
            if ax > w: v.co.x = math.copysign(w + (ax - w) * 0.15, v.co.x)   # bord net : les aretes ne depassent pas

def quad(a, b, c, d): bm.faces.new((a, b, c, d))
for i in range(NT):
    for j in range(NV):
        quad(outer[i][j], outer[i + 1][j], outer[i + 1][j + 1], outer[i][j + 1])
        quad(inner[i][j + 1], inner[i + 1][j + 1], inner[i + 1][j], inner[i][j])
    quad(inner[i][0], inner[i + 1][0], outer[i + 1][0], outer[i][0])                  # dessous
    quad(outer[i][NV], outer[i + 1][NV], inner[i + 1][NV], inner[i][NV])              # dessus
for i, s in ((0, 1), (NT, -1)):                                                       # bouts
    for j in range(NV):
        f = (outer[i][j], outer[i][j + 1], inner[i][j + 1], inner[i][j])
        bm.faces.new(f if s > 0 else f[::-1])

# ---------------------------------------------------------------- languettes a l'arriere (posees contre la tete)
def tab(sign):
    thd = sign * (TH_END - 3.5)
    W, TK = 0.0170, 0.0036
    zs = [0.803, 0.815, 0.83, 0.845, 0.856]
    rings = []
    for k, z in enumerate(zs):
        hook = 0.0035 if k == len(zs) - 1 else 0.0        # le haut se replie vers la tete
        ring = []
        for (u, t) in ((-1, 0), (1, 0), (1, 1), (-1, 1)):
            th = D2R(thd) + u * (W / 2) / 0.105
            ri = R(min(z, 0.84), th) + 0.0012 - hook
            r = ri + t * TK
            d = dirv(th)
            ring.append(bm.verts.new((d.x * r, CY + d.y * r, z)))
        rings.append(ring)
    for a_, b_ in zip(rings, rings[1:]):
        for q in range(4):
            bm.faces.new((a_[q], a_[(q + 1) % 4], b_[(q + 1) % 4], b_[q]))
    bm.faces.new(rings[-1]); bm.faces.new(rings[0][::-1])
tab(-1); tab(1)

# ---------------------------------------------------------------- moustache en pont (guidon, bouts plongent dans la barbe)
def must_z(s):
    q = s * s
    a = abs(s)
    return 0.7805 - 0.0165 * ss(0.0, 0.86, a) + 0.0045 * ss(0.84, 1.0, a)   # arc + pointes relevees

NS, NR = 36, 12
rings = []
for i in range(NS + 1):
    s = lerp(-1, 1, i / NS)
    x = 0.061 * s
    z = must_z(s)
    hh = 0.0090 * (1 - 0.42 * s * s)                     # demi-hauteur
    hd = 0.0062 * (1 - 0.30 * s * s)                     # demi-epaisseur
    th = math.asin(max(-1, min(1, x / 0.095)))
    rc = Rs(z, th) + hd * 0.85
    # tangente de la courbe dans le plan (x,z) pour orienter la section
    ds = 0.01; tz = (must_z(s + ds) - must_z(s - ds)) / (2 * ds) / 0.061
    ang = math.atan(tz)
    d = dirv(th)
    ring = []
    for k in range(NR):
        a = 2 * math.pi * k / NR
        up, out = math.sin(a) * hh, math.cos(a) * hd
        # vague du haut : petit creux au centre deja dans must_z ; section un peu plate cote tete
        if out < 0: out *= 0.6
        px = x - up * math.sin(ang) * (1 if s >= 0 else 1)
        pz = z + up * math.cos(ang)
        rr = rc + out
        thp = math.asin(max(-1, min(1, px / max(rr, 1e-4))))
        dp = dirv(thp)
        ring.append(bm.verts.new((dp.x * rr, CY + dp.y * rr, pz)))
    rings.append(ring)
for a_, b_ in zip(rings, rings[1:]):
    for k in range(NR):
        bm.faces.new((a_[k], a_[(k + 1) % NR], b_[(k + 1) % NR], b_[k]))
bm.faces.new(rings[-1]); bm.faces.new(rings[0][::-1])

bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
me = bpy.data.meshes.new("Beard_fournie"); bm.to_mesh(me); bm.free()
ob = bpy.data.objects.new("Beard_fournie", me); bpy.context.scene.collection.objects.link(ob)
me.shade_smooth()
try: me.set_sharp_from_angle(angle=math.radians(40))
except Exception: pass
mat = bpy.data.materials.new("BeardGrey"); mat.diffuse_color = (0.34, 0.34, 0.37, 1)
me.materials.append(mat)

xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]; zs = [v.co.z for v in me.vertices]
info = dict(width=max(xs) - min(xs), miny=min(ys), maxz=max(zs), tris=sum(len(p.vertices) - 2 for p in me.polygons))
# reglages pour build_figure.import_external : il remet la largeur a 0.215, le haut a 0.83, l'avant a -0.124
cy = (max(ys) + min(ys)) / 2
info["parts_json"] = {"scale": round(info["width"] / 0.215, 6), "dy": round(min(ys) + 0.124, 6),
                      "dz": round(max(zs) - 0.83, 6), "max_tris": 9000}
print("BEARD_INFO", json.dumps(info))

# export : seulement la barbe
for o in bpy.data.objects: o.select_set(o is ob)
bpy.context.view_layer.objects.active = ob
bpy.ops.wm.obj_export(filepath=OUT_OBJ, export_selected_objects=True, export_materials=False,
                      export_normals=True, export_uv=False, apply_modifiers=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "BD_Fournie_master.blend"))
