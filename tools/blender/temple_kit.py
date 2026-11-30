# THE TEMPLE modular kit (GFX NEXT, Phase 1). Headless:  blender -b --python tools/blender/temple_kit.py -- <out.glb>
# Every piece is authored in GAME coordinates (Babylon: X right, Y up, Z towards the east window) and converted with
# P(X,Y,Z) -> Blender (X, Z, Y). The runtime loader bakes the glTF root and a 180 deg Y turn so positions come back 1:1.
# Objects are named  <piece>__<material>. Materials are placeholders; the runtime swaps in the PBR library (KTX2).
# UVs are box-mapped in METRES (runtime sets the tiling per material). Dimensions follow temple.js (nave half-width 5,
# aisles to 9.6, nave 0..40, chancel 40..46, bays every 6 m) so collision, crowd zones and the stage stay valid.
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else '/tmp/temple_kit.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)

def P(X, Y, Z): return Vector((X, Z, Y))
ACC = {}  # (piece, mat) -> bmesh
def acc(piece, mat):
    k = (piece, mat)
    if k not in ACC: ACC[k] = bmesh.new()
    return ACC[k]

def _new(bm, fn):
    before = set(bm.verts); fn(); return [v for v in bm.verts if v not in before]

def box(bm, c, s, bevel=0.0):  # centre (game), size (game sx, sy, sz)
    M = Matrix.Translation(P(*c)) @ Matrix.Diagonal((s[0], s[2], s[1], 1.0))
    vs = _new(bm, lambda: bmesh.ops.create_cube(bm, size=1.0, matrix=M))
    if bevel > 0:
        es = list({e for v in vs for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=1, affect='EDGES', profile=0.5)
    return vs

def cyl(bm, c, r1, r2, h, seg=16, caps=True):  # vertical, base centre c (game)
    M = Matrix.Translation(P(c[0], c[1] + h / 2, c[2]))
    return _new(bm, lambda: bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=h, matrix=M))

def align(a, b):  # matrix taking Blender +Z (unit, centred) to the segment a->b (Blender coords)
    d = b - a; L = d.length; z = d.normalized()
    x = Vector((0, 0, 1)).cross(z)
    if x.length < 1e-4: x = Vector((1, 0, 0)).cross(z)
    x.normalize(); y = z.cross(x)
    R = Matrix(((x[0], y[0], z[0]), (x[1], y[1], z[1]), (x[2], y[2], z[2]))).to_4x4()
    return Matrix.Translation((a + b) / 2) @ R, L

def cylb(bm, a, b, r, seg=8, caps=True):  # cylinder between game points
    M, L = align(P(*a), P(*b))
    return _new(bm, lambda: bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=L, matrix=M))

def boxb(bm, a, b, w, d, bevel=0.0):  # box between game points, cross-section w x d
    M, L = align(P(*a), P(*b)); M = M @ Matrix.Diagonal((w, d, L, 1.0))
    vs = _new(bm, lambda: bmesh.ops.create_cube(bm, size=1.0, matrix=M))
    if bevel > 0:
        es = list({e for v in vs for e in v.link_edges}); bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=1, affect='EDGES', profile=0.5)
    return vs

def ico(bm, c, s, sub=1):
    M = Matrix.Translation(P(*c)) @ Matrix.Diagonal((s[0], s[2], s[1], 1.0))
    return _new(bm, lambda: bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0, matrix=M))

def tube(bm, pts, r, seg=8, closed=False, caps=True):  # sweep a circle along game points
    B = [P(*p) for p in pts]; n = len(B); rings = []
    for i in range(n):
        if closed: t = (B[(i + 1) % n] - B[i - 1])
        else: t = (B[min(i + 1, n - 1)] - B[max(i - 1, 0)])
        t.normalize(); up = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
        x = t.cross(up).normalized(); y = x.cross(t)
        rings.append([bm.verts.new(B[i] + (x * math.cos(a) + y * math.sin(a)) * r) for a in [k / seg * 2 * math.pi for k in range(seg)]])
    for i in range(n if closed else n - 1):
        A, C = rings[i], rings[(i + 1) % n]
        for k in range(seg): bm.faces.new((A[k], A[(k + 1) % seg], C[(k + 1) % seg], C[k]))
    if caps and not closed:
        bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])

def band(bm, pts, w, d):  # rectangular-section sweep (w across, d depth) along game points (planar paths)
    B = [P(*p) for p in pts]; n = len(B); rings = []
    for i in range(n):
        t = (B[min(i + 1, n - 1)] - B[max(i - 1, 0)]).normalized()
        nrm = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
        x = t.cross(nrm).normalized(); y = x.cross(t)
        rings.append([bm.verts.new(B[i] + x * sx * w / 2 + y * sy * d / 2) for sx, sy in [(-1, -1), (1, -1), (1, 1), (-1, 1)]])
    for i in range(n - 1):
        A, C = rings[i], rings[i + 1]
        for k in range(4): bm.faces.new((A[k], A[(k + 1) % 4], C[(k + 1) % 4], C[k]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])

def arch2d(half, spring, r, n=10):
    """pointed (two-centred) arch from (-half, spring) over the apex to (+half, spring); r >= half.
    The left arc is centred on (r - half, spring), so it starts at the left springer and meets the apex on x = 0."""
    c = r - half; top = math.sqrt(r * r - c * c); a1 = math.atan2(top, -c); pts = []
    for i in range(n + 1):
        ang = math.pi - i / n * (math.pi - a1)
        pts.append((c + r * math.cos(ang), spring + r * math.sin(ang)))
    pts[-1] = (0.0, spring + top)
    return pts + [(-u, v) for (u, v) in reversed(pts[:-1])]

def lancet2d(half, spring, n=8): return arch2d(half, spring, 2 * half, n)  # equilateral

def prism(name, outline, plane, off, thick):
    """object from a 2D outline (list of (u,v)) extruded `thick`.
    plane 'XY': u->X, v->Y, at Z=off..off+thick.  plane 'ZY': u->Z, v->Y, at X=off..off+thick"""
    bm = bmesh.new()
    vs = []
    for (u, v) in outline:
        g = (u, v, off) if plane == 'XY' else (off, v, u)
        vs.append(bm.verts.new(P(*g)))
    f = bm.faces.new(vs); bmesh.ops.recalc_face_normals(bm, faces=[f])
    d = Vector((0, 0, 0)); d += (P(0, 0, thick) if plane == 'XY' else P(thick, 0, 0))
    r = bmesh.ops.extrude_face_region(bm, geom=[f]); nv = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=nv, vec=d); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob

def cut(ob, cutters):
    for c in cutters:
        m = ob.modifiers.new('b', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.solver = 'EXACT'; m.object = c
        with bpy.context.temp_override(object=ob, active_object=ob):
            bpy.ops.object.modifier_apply(modifier=m.name)
    for c in cutters: bpy.data.objects.remove(c, do_unlink=True)
    return ob

def bake_into(bm, ob):
    me = ob.data; tmp = bmesh.new(); tmp.from_mesh(me); tmp.transform(ob.matrix_world)
    me2 = bpy.data.meshes.new('t'); tmp.to_mesh(me2); tmp.free(); bm.from_mesh(me2); bpy.data.meshes.remove(me2)
    bpy.data.objects.remove(ob, do_unlink=True)

def wall(piece, mat, outline, plane, off, thick, holes=()):
    ob = prism('w', outline, plane, off, thick)
    cs = [prism('c', h, plane, off - 0.5, thick + 1.0) for h in holes]
    cut(ob, cs); bake_into(acc(piece, mat), ob)

# ------------------------------------------------------------------ dimensions (temple.js)
NW, AW, LZ, CH = 5.0, 9.6, 40.0, 46.0
SPRING = 6.5; CLER = 14.0; RIDGE = 20.5; HALF = NW + 0.45

# ------------------------------------------------------------------ K_column (origin = floor centre)
def column():
    pc = 'column'
    S, Rd, Pl = acc(pc, 'stone_pale'), acc(pc, 'stone_red'), acc(pc, 'stone_dark')
    cyl(Pl, (0, 0, 0), 0.92, 0.92, 0.42, 8); box(Pl, (0, 0.21, 0), (1.62, 0.42, 1.62), 0.03)       # square + octagonal plinth
    cyl(S, (0, 0.42, 0), 0.8, 0.74, 0.12, 24); cyl(S, (0, 0.54, 0), 0.7, 0.66, 0.1, 24)          # base mouldings
    tube(S, [(math.cos(a) * 0.72, 0.6, math.sin(a) * 0.72) for a in [k / 24 * 6.2832 for k in range(24)]], 0.06, 6, closed=True)
    y = 0.64; H = 5.0; n = 7; dh = H / n
    for k in range(n):  # banded drums, tiny chamfer so the joints catch the light
        bm = Rd if k % 2 else S
        vs = cyl(bm, (0, y + 0.012, 0), 0.62, 0.62, dh - 0.024, 24)
        cyl(acc(pc, 'stone_dark'), (0, y - 0.012, 0), 0.6, 0.6, 0.024, 24, caps=False)
        y += dh
    tube(S, [(math.cos(a) * 0.63, y + 0.04, math.sin(a) * 0.63) for a in [k / 24 * 6.2832 for k in range(24)]], 0.05, 6, closed=True)  # necking
    cyl(S, (0, y + 0.08, 0), 0.62, 0.98, 0.62, 24)                                                 # capital bell
    for row, (yy, rr, sc) in enumerate([(y + 0.3, 0.74, 0.17), (y + 0.55, 0.9, 0.2)]):         # two rows of stiff-leaf foliage
        for k in range(12):
            a = (k + 0.5 * row) / 12 * 6.2832
            ico(Rd if row else S, (math.cos(a) * rr, yy, math.sin(a) * rr), (sc * 0.75, sc * 1.25, sc * 0.75), 1)
            ico(S, (math.cos(a) * (rr + 0.12), yy + sc * 0.9, math.sin(a) * (rr + 0.12)), (sc * 0.6, sc * 0.45, sc * 0.6), 1)  # curled tip
    box(S, (0, y + 0.85, 0), (1.95, 0.3, 1.95), 0.04)                                              # abacus -> top 6.5
column()

# ------------------------------------------------------------------ K_arcade: one bay of nave arcade, centred on the opening (local z -3..3), wall centre x=0
ARCH_R = 3.6
def arcade():
    pc = 'arcade'; T = 0.9
    a = arch2d(2.5, SPRING, ARCH_R, 12)
    outline = [(-3, SPRING), (3, SPRING), (3, CLER), (-3, CLER)]
    hole = [(-2.5, SPRING - 1)] + a + [(2.5, SPRING - 1)]
    cl = [lancet2d(0.36, 12.3, 6) + [(0.36, 11.0), (-0.36, 11.0)]]
    cl = [[(u + dz, v) for (u, v) in ([(-0.36, 11.0)] + lancet2d(0.36, 12.3, 6) + [(0.36, 11.0)])] for dz in (-0.55, 0.55)]
    wall(pc, 'stone_wall', outline, 'ZY', -T / 2, T, [hole] + cl)
    S = acc(pc, 'stone_pale'); Rd = acc(pc, 'stone_red')
    for f in (-1, 1):  # two orders of roll moulding on both faces + hood mould
        x = f * (T / 2)
        tube(S, [(x - f * 0.12, v, u) for (u, v) in arch2d(2.5, SPRING, ARCH_R, 16)], 0.13, 8)
        tube(Rd, [(x + f * 0.02, v, u) for (u, v) in arch2d(2.85, SPRING, ARCH_R + 0.35, 16)], 0.11, 8)
        tube(S, [(x + f * 0.06, v, u) for (u, v) in arch2d(3.05, SPRING - 0.1, ARCH_R + 0.55, 16)], 0.07, 6)
        box(S, (x + f * 0.05, 10.75, 0), (0.22, 0.2, 6.0), 0.02)                                  # string course under the clerestory
        for dz in (-0.55, 0.55):                                                                    # clerestory surrounds
            tube(S, [(x + f * 0.02, v, u + dz) for (u, v) in ([(-0.36, 11.0)] + lancet2d(0.36, 12.3, 6) + [(0.36, 11.0)])], 0.05, 6)
        box(S, (x + f * 0.02, 13.8, 0), (0.2, 0.25, 6.0), 0.02)                                   # wall plate cornice
    for dz in (-0.55, 0.55):  # clerestory glass (set back in the reveal)
        g = acc(pc, 'glass_side'); vs = [g.verts.new(P(0.05, v, u + dz)) for (u, v) in ([(-0.36, 11.0)] + lancet2d(0.36, 12.3, 6) + [(0.36, 11.0)])]
        g.faces.new(vs); g.faces.new([g.verts.new(P(-0.05, v, u + dz)) for (u, v) in reversed([(-0.36, 11.0)] + lancet2d(0.36, 12.3, 6) + [(0.36, 11.0)])])
arcade()

def arcade_end():  # solid arcade wall from the last column (36) to the chancel wall (40), and a west respond (0..0.5)
    pc = 'arcadeEnd'
    wall(pc, 'stone_wall', [(0, 0), (4.0, 0), (4.0, CLER), (0, CLER)], 'ZY', -0.45, 0.9)
    S = acc(pc, 'stone_pale')
    for f in (-1, 1):
        box(S, (f * 0.5, 10.75, 2.0), (0.22, 0.2, 4.0), 0.02); box(S, (f * 0.47, 13.8, 2.0), (0.2, 0.25, 4.0), 0.02)
        box(acc(pc, 'stone_dark'), (f * 0.47, 0.25, 2.0), (0.12, 0.5, 4.0), 0.02)
arcade_end()

# ------------------------------------------------------------------ K_aisle: outer aisle wall bay (inner face at x=0, wall to +0.8), lancet window
def aisle():
    pc = 'aisle'; T = 0.8; sp = 5.4; half = 0.75
    lan = [(-half, 2.2)] + lancet2d(half, sp, 8) + [(half, 2.2)]
    wall(pc, 'stone_wall', [(-3, 0), (3, 0), (3, 7.8), (-3, 7.8)], 'ZY', 0, T, [lan])
    S = acc(pc, 'stone_pale')
    tube(S, [(0.0, v, u) for (u, v) in ([(-half - 0.05, 2.1)] + lancet2d(half + 0.05, sp, 10) + [(half + 0.05, 2.1)])], 0.07, 6)  # roll surround
    tube(S, [(-0.04, v, u) for (u, v) in lancet2d(half + 0.25, sp, 10)], 0.06, 6)                  # hood
    for s in (-1, 1): cylb(S, (0.02, 2.2, s * (half + 0.08)), (0.02, sp, s * (half + 0.08)), 0.055, 8)  # nook shafts
    box(S, (0.06, 2.12, 0), (0.25, 0.14, 2 * half + 0.4), 0.02)                                     # splayed sill
    box(acc(pc, 'stone_dark'), (0.05, 0.22, 0), (0.12, 0.44, 6.0), 0.02)                            # plinth
    box(S, (0.06, 7.65, 0), (0.18, 0.2, 6.0), 0.02)
    g = acc(pc, 'glass_side'); vs = [g.verts.new(P(0.45, v, u)) for (u, v) in lan]; g.faces.new(vs)
    g.faces.new([g.verts.new(P(0.4, v, u)) for (u, v) in reversed(lan)])
aisle()

def aisle_end():
    wall('aisleEnd', 'stone_wall', [(0, 0), (4.0, 0), (4.0, 7.8), (0, 7.8)], 'ZY', 0, 0.8)
    box(acc('aisleEnd', 'stone_dark'), (0.05, 0.22, 2.0), (0.12, 0.44, 4.0), 0.02)
aisle_end()

# ------------------------------------------------------------------ K_roof: nave roof bay, arch-braced truss (local z -3..3)
def roof():
    pc = 'roof'; Tm = acc(pc, 'timber'); Bd = acc(pc, 'timber_board'); St = acc(pc, 'stone_pale')
    rise = RIDGE - CLER
    def on(f, s):  # point on the rafter line, f 0 (wall plate) .. 1 (ridge), side s
        return (s * HALF * (1 - f), CLER + rise * f)
    for s in (-1, 1):
        boxb(Tm, (s * (HALF - 0.25), CLER + 0.15, -3), (s * (HALF - 0.25), CLER + 0.15, 3), 0.36, 0.3)  # wall plate
        x0, y0 = on(0, s); x1, y1 = on(1, s)
        boxb(Tm, (x0, y0 + 0.1, 0), (x1, y1, 0), 0.34, 0.26, 0.02)                                   # principal rafter
        boxb(Tm, (s * (HALF - 0.3), 11.9, 0), (s * (HALF - 0.3), CLER + 0.1, 0), 0.26, 0.26, 0.02)   # wall post
        box(St, (s * (HALF - 0.32), 11.75, 0), (0.5, 0.35, 0.5), 0.03)                                # stone corbel
        for f in (0.25, 0.5, 0.75):                                                                    # purlins
            x, y = on(f, s); boxb(Tm, (x - s * 0.12, y - 0.1, -3), (x - s * 0.12, y - 0.1, 3), 0.24, 0.22)
        for dz in (-2.25, -1.5, -0.75, 0.75, 1.5, 2.25):                                               # common rafters
            boxb(Tm, (x0, y0 + 0.2, dz), (x1, y1 + 0.05, dz), 0.1, 0.16)
        bx, by = on(0.0, s)                                                                            # boarding (inside face)
        v = [Bd.verts.new(P(*p)) for p in [(x0, y0 + 0.32, -3), (x0, y0 + 0.32, 3), (x1, y1 + 0.2, 3), (x1, y1 + 0.2, -3)]]
        Bd.faces.new(v if s < 0 else list(reversed(v)))
        # arch brace: wall-post foot up to the collar, curved
        pts = []
        for i in range(13):
            t = i / 12; a = math.pi * 0.5 * t
            pts.append((s * (HALF - 0.3) * (1 - math.sin(a)) + s * 1.3 * math.sin(a), 12.0 + (17.6 - 12.0) * (1 - math.cos(a)) ** 0.8 + 0.0, 0))
        band(Tm, pts, 0.24, 0.3)
    yc = CLER + rise * 0.55; xc = HALF * 0.45
    boxb(Tm, (-xc, yc, 0), (xc, yc, 0), 0.3, 0.26, 0.02)                                              # collar beam
    boxb(Tm, (0, yc, 0), (0, RIDGE, 0), 0.22, 0.22, 0.02)                                             # king post
    boxb(Tm, (0, RIDGE - 0.05, -3), (0, RIDGE - 0.05, 3), 0.26, 0.32)                                 # ridge
roof()

def aisle_roof():  # lean-to over the +x aisle, local z -3..3
    pc = 'aisleRoof'; Tm = acc(pc, 'timber'); Bd = acc(pc, 'timber_board')
    a = (NW + 0.45, 10.4); b = (AW + 0.8, 7.75)
    for dz in (-2.25, -0.75, 0.75, 2.25): boxb(Tm, (a[0], a[1], dz), (b[0], b[1], dz), 0.14, 0.22)
    boxb(Tm, (a[0] + 0.1, a[1] - 0.1, -3), (a[0] + 0.1, a[1] - 0.1, 3), 0.2, 0.2)
    v = [Bd.verts.new(P(*p)) for p in [(a[0], a[1] + 0.15, -3), (b[0], b[1] + 0.15, -3), (b[0], b[1] + 0.15, 3), (a[0], a[1] + 0.15, 3)]]
    Bd.faces.new(v)
aisle_roof()

# ------------------------------------------------------------------ K_east: chancel arch, chancel, five-lancet east window, frieze, steps (absolute temple coords)
def gable(xh, yw):  # nave + aisles outline
    return [(-xh, 0), (xh, 0), (xh, yw), (HALF, CLER), (0, RIDGE + 0.1), (-HALF, CLER), (-xh, yw)]
def east():
    pc = 'east'; S = acc(pc, 'stone_pale'); Rd = acc(pc, 'stone_red')
    ch = 4.6; csp = 8.2; cr = 6.5
    carch = [(-ch, -1)] + arch2d(ch, csp, cr, 16) + [(ch, -1)]
    wall(pc, 'stone_wall', gable(AW + 0.8, 10.6), 'XY', LZ, 0.9, [carch])
    for k, (dh, rr, tb) in enumerate([(0.0, 0.16, S), (0.36, 0.13, Rd), (0.68, 0.1, S)]):           # three orders on the nave face
        tube(tb, [(u, v, LZ - 0.05 - k * 0.02) for (u, v) in arch2d(ch + dh, csp, cr + dh, 20)], rr, 8)
    for s in (-1, 1):                                                                                 # clustered responds
        for k, dx in enumerate((0.0, 0.32, 0.62)):
            x = s * (ch + 0.05 + dx)
            cylb(S if k != 1 else Rd, (x, 0.5, LZ - 0.1), (x, csp - 0.3, LZ - 0.1), 0.13, 10)
            cyl(S, (x, csp - 0.35, LZ - 0.1), 0.15, 0.26, 0.35, 10)
        box(acc(pc, 'stone_dark'), (s * (ch + 0.4), 0.25, LZ - 0.1), (1.2, 0.5, 0.6), 0.03)
        box(S, (s * (ch + 0.4), csp + 0.05, LZ - 0.1), (1.3, 0.2, 0.7), 0.03)
        wall(pc, 'stone_wall', [(LZ + 0.9, 0), (CH, 0), (CH, 17.0), (LZ + 0.9, 17.0)], 'ZY', s * ch + (0 if s > 0 else -0.8), 0.8)  # chancel side walls
    # chancel ceiling: dark boarded pointed barrel + ribs
    Bd = acc(pc, 'timber_board'); Tm = acc(pc, 'timber')
    for s in (-1, 1):
        v = [Bd.verts.new(P(*p)) for p in [(s * ch, 15.6, LZ + 0.9), (0, 18.4, LZ + 0.9), (0, 18.4, CH), (s * ch, 15.6, CH)]]
        Bd.faces.new(v if s > 0 else list(reversed(v)))
        for z in (41.8, 43.2, 44.6): boxb(Tm, (s * ch, 15.6, z), (0, 18.4, z), 0.18, 0.2)
    # east wall with five graduated lancets
    lan = [(-3.2, 7.2, 11.6), (-1.6, 7.0, 12.8), (0.0, 7.0, 13.6), (1.6, 7.0, 12.8), (3.2, 7.2, 11.6)]
    hw = 0.6; holes = []; outl = []
    for (x, b, t) in lan:
        sp = t - math.sqrt(3) * hw
        o = [(x - hw, b)] + [(u + x, v) for (u, v) in lancet2d(hw, sp, 8)] + [(x + hw, b)]
        holes.append(o); outl.append(o)
    wall(pc, 'stone_wall', [(-ch, 0), (ch, 0), (ch, 18.5), (-ch, 18.5)], 'XY', CH, 0.8, holes)
    G = acc(pc, 'glass_east')
    for o in outl:
        G.faces.new([G.verts.new(P(u, v, CH + 0.42)) for (u, v) in o])
        G.faces.new([G.verts.new(P(u, v, CH + 0.38)) for (u, v) in reversed(o)])
        tube(S, [(u, v, CH - 0.02) for (u, v) in o[1:-1]], 0.07, 6)
    for x in (-4.0, -2.4, -0.8, 0.8, 2.4, 4.0):                                                       # detached shafts between the lights
        cylb(Rd, (x, 6.8, CH - 0.12), (x, 10.3, CH - 0.12), 0.07, 8); cyl(S, (x, 10.3, CH - 0.12), 0.08, 0.13, 0.22, 8)
    tube(S, [(u, v, CH - 0.06) for (u, v) in arch2d(4.45, 10.6, 6.0, 20)], 0.14, 8)                   # containing arch
    box(S, (0, 6.75, CH - 0.1), (2 * ch, 0.3, 0.4), 0.03)                                              # sill course
    # blind-arcade frieze (11 bays) in redder sandstone
    box(Rd, (0, 3.0, CH - 0.15), (2 * ch, 0.28, 0.45), 0.03); box(Rd, (0, 5.75, CH - 0.15), (2 * ch, 0.32, 0.5), 0.03)
    for k in range(11):
        x = -ch + 0.42 + k * (2 * ch - 0.84) / 10
        cylb(Rd, (x - 0.33, 3.15, CH - 0.12), (x - 0.33, 4.75, CH - 0.12), 0.06, 8)
        tube(Rd, [(u + x, v, CH - 0.1) for (u, v) in lancet2d(0.33, 4.8, 6)], 0.05, 6)
    cylb(Rd, (ch - 0.09, 3.15, CH - 0.12), (ch - 0.09, 4.75, CH - 0.12), 0.06, 8)
    # chancel steps (stone) -> the timber stage deck sits on top (stage piece)
    Dk = acc(pc, 'stone_dark')
    for k in range(2): box(Dk, (0, 0.15 + 0.3 * k, (36.0 + k * 0.8 + CH) / 2), (2 * NW + 1, 0.3, CH - 36.0 - k * 0.8), 0.02)
east()

# ------------------------------------------------------------------ K_west: entrance wall, three doors, Catherine-wheel window (absolute coords)
def west():
    pc = 'west'; S = acc(pc, 'stone_pale'); Rd = acc(pc, 'stone_red'); Z0 = -0.9
    doors = [(-5.5, 3.0, 1.2), (0.0, 3.6, 1.5), (5.5, 3.0, 1.2)]
    holes = [[(x - h, -1)] + [(u + x, v) for (u, v) in lancet2d(h, sp, 8)] + [(x + h, -1)] for (x, sp, h) in doors]
    RC, RR = 12.6, 2.6
    holes.append([(math.cos(-i / 40 * 6.2832) * RR, RC + math.sin(-i / 40 * 6.2832) * RR) for i in range(40)])
    wall(pc, 'stone_wall', gable(AW + 0.8, 10.6), 'XY', Z0, 0.9, holes)
    for (x, sp, h) in doors:
        for k, (dh, tb) in enumerate([(0.08, S), (0.3, Rd), (0.5, S)]):
            tube(tb, [(x - h - dh, 0.0, 0.05)] + [(u + x, v, 0.05) for (u, v) in lancet2d(h + dh, sp, 10)] + [(x + h + dh, 0.0, 0.05)], 0.09, 6)
        D = acc(pc, 'door')
        D.faces.new([D.verts.new(P(u + x, max(v, 0), -0.5)) for (u, v) in reversed([(-h, 0)] + lancet2d(h, sp, 8) + [(h, 0)])])
        Ir = acc(pc, 'iron')
        for y in (0.6, 1.4, 2.2): box(Ir, (x - h * 0.45, y, -0.46), (h * 0.8, 0.06, 0.03)); box(Ir, (x + h * 0.45, y, -0.46), (h * 0.8, 0.06, 0.03))
    # Catherine wheel: outer roll + dog-tooth ring, hub, 12 spokes (colonettes), cusped arches between spoke heads
    circ = lambda r, n=48, z=0.05: [(math.cos(i / n * 6.2832) * r, RC + math.sin(i / n * 6.2832) * r, z) for i in range(n)]
    tube(S, circ(RR + 0.05), 0.16, 8, closed=True); tube(Rd, circ(RR + 0.42), 0.12, 8, closed=True); tube(S, circ(RR + 0.7), 0.08, 6, closed=True)
    tube(S, circ(0.55, 24), 0.12, 8, closed=True)
    for k in range(12):
        a = k / 12 * 6.2832
        cylb(S, (math.cos(a) * 0.62, RC + math.sin(a) * 0.62, 0.05), (math.cos(a) * 2.2, RC + math.sin(a) * 2.2, 0.05), 0.07, 6)
        a1 = a; a2 = (k + 1) / 12 * 6.2832; pts = []
        for i in range(9):  # pointed cusp between neighbouring spoke heads
            t = i / 8; aa = a1 + (a2 - a1) * t; r = 2.2 + 0.32 * math.sin(math.pi * t) ** 0.7
            pts.append((math.cos(aa) * r, RC + math.sin(aa) * r, 0.05))
        tube(S, pts, 0.045, 6)
    G = acc(pc, 'glass_rose')
    G.faces.new([G.verts.new(P(x, y, -0.45)) for (x, y, z) in circ(RR, 40)])
    G.faces.new([G.verts.new(P(x, y, -0.5)) for (x, y, z) in reversed(circ(RR, 40))])
    box(S, (0, 9.4, 0.08), (2 * AW, 0.25, 0.3), 0.03)
west()

# ------------------------------------------------------------------ K_floor: worn stone flags (one slab, UVs in metres)
def floor():
    F = acc('floor', 'floor'); v = [F.verts.new(P(*p)) for p in [(-AW - 0.8, 0, -0.9), (AW + 0.8, 0, -0.9), (AW + 0.8, 0, CH + 0.8), (-AW - 0.8, 0, CH + 0.8)]]
    F.faces.new(v)
floor()

# ------------------------------------------------------------------ stage kit (pieces at origin; placed by the runtime)
PZ = 0.9
def stage_deck():  # timber deck on the steps, black skirt
    box(acc('deck', 'plywood_black'), (0, PZ - 0.04, 41.6), (2 * NW + 0.6, 0.08, 8.6), 0.01)
    box(acc('deck', 'black'), (0, PZ / 2, 37.32), (2 * NW + 0.6, PZ - 0.08, 0.04))
stage_deck()

def booth():  # DJ desk: dark rectangular booth with an LED edge (no logos)
    pc = 'booth'; B = acc(pc, 'black'); L = acc(pc, 'led_edge')
    box(B, (0, 0.55, 0), (3.6, 1.1, 1.0), 0.02); box(acc(pc, 'black_metal'), (0, 1.13, -0.02), (3.7, 0.06, 1.1), 0.01)
    box(L, (0, 1.06, -0.53), (3.6, 0.035, 0.035)); box(L, (0, 0.06, -0.53), (3.6, 0.035, 0.035))
    for s in (-1, 1): box(L, (s * 1.82, 0.56, -0.53), (0.035, 1.0, 0.035))
    box(acc(pc, 'mesh_grille'), (0, 0.58, -0.505), (3.4, 0.8, 0.01))
booth()

def cdj():  # generic pro media player (unbranded): body, jog wheel, screen, transport, tempo slider
    pc = 'cdj'; B = acc(pc, 'gear_body'); K = acc(pc, 'gear_knob'); Sc = acc(pc, 'screen'); Lb = acc(pc, 'led_btn')
    box(B, (0, 0.055, 0), (0.33, 0.11, 0.42), 0.012)
    box(acc(pc, 'gear_top'), (0, 0.111, 0), (0.32, 0.004, 0.41))
    cyl(K, (0, 0.112, 0.05), 0.105, 0.105, 0.012, 32); cyl(acc(pc, 'gear_metal'), (0, 0.124, 0.05), 0.09, 0.088, 0.006, 32)
    cyl(Sc, (0, 0.13, 0.05), 0.03, 0.03, 0.002, 24)
    vs = box(Sc, (0, 0.118, -0.14), (0.17, 0.01, 0.1)); 
    for (x, z) in ((-0.12, 0.17), (-0.12, 0.12)): cyl(Lb, (x, 0.112, z), 0.022, 0.022, 0.01, 16)
    box(acc(pc, 'gear_top'), (0.13, 0.113, 0.06), (0.012, 0.004, 0.2)); box(K, (0.13, 0.118, 0.08), (0.03, 0.012, 0.016))
    for i in range(6): box(K, (-0.13 + i * 0.022, 0.115, -0.07), (0.016, 0.006, 0.01))
cdj()

def mixer():  # generic 4-channel club mixer (unbranded)
    pc = 'mixer'; B = acc(pc, 'gear_body'); K = acc(pc, 'gear_knob'); L = acc(pc, 'led_btn')
    box(B, (0, 0.055, 0), (0.4, 0.11, 0.42), 0.012); box(acc(pc, 'gear_top'), (0, 0.111, 0), (0.39, 0.004, 0.41))
    for c in range(4):
        x = -0.135 + c * 0.09
        for r in range(6): cyl(K, (x, 0.112, -0.17 + r * 0.04), 0.011, 0.01, 0.018, 12)
        box(acc(pc, 'gear_top'), (x, 0.113, 0.11), (0.006, 0.003, 0.09)); box(K, (x, 0.118, 0.1), (0.02, 0.012, 0.012))
        for k in range(8): box(L, (x + 0.03, 0.113, 0.06 + k * 0.012), (0.006, 0.003, 0.008))
    box(acc(pc, 'gear_top'), (0, 0.113, 0.18), (0.1, 0.003, 0.006)); box(K, (0, 0.118, 0.18), (0.014, 0.012, 0.022))
mixer()

def truss():  # 290 mm box truss, 1 m segment along +Y from y=0
    pc = 'truss'; A = acc(pc, 'alu'); h = 0.145
    for (x, z) in ((-h, -h), (h, -h), (h, h), (-h, h)): cylb(A, (x, 0, z), (x, 1.0, z), 0.024, 8)
    faces = [((-h, -h), (h, -h)), ((h, -h), (h, h)), ((h, h), (-h, h)), ((-h, h), (-h, -h))]
    for (a, b) in faces:
        for k in range(2):
            y0 = k * 0.5; cylb(A, (a[0], y0, a[1]), (b[0], y0 + 0.5, b[1]), 0.01, 6)
        cylb(A, (a[0], 0.02, a[1]), (b[0], 0.02, b[1]), 0.012, 6)
truss()

def movinghead():  # base / yoke / head / lens as separate meshes (pan + tilt driven at runtime)
    box(acc('mhBase', 'black_metal'), (0, 0.07, 0), (0.36, 0.14, 0.3), 0.02)
    Y = acc('mhYoke', 'black_metal')
    box(Y, (0, 0.17, 0), (0.42, 0.05, 0.12), 0.01)
    for s in (-1, 1): box(Y, (s * 0.2, 0.36, 0), (0.04, 0.38, 0.1), 0.01)
    H = acc('mhHead', 'black_metal')  # head pivot at (0, 0.42, 0); beam axis = local -Y (pointing down at rest)
    cylb(H, (0, 0.6, 0), (0, 0.2, 0), 0.15, 20); cylb(H, (0, 0.21, 0), (0, 0.17, 0), 0.165, 20)
    cylb(acc('mhLens', 'lens'), (0, 0.172, 0), (0, 0.165, 0), 0.13, 20)
movinghead()

def strobe():
    box(acc('strobe', 'black_metal'), (0, 0, 0), (0.55, 0.16, 0.12), 0.015)
    box(acc('strobeLens', 'strobe_panel'), (0, 0, -0.062), (0.48, 0.1, 0.005))
strobe()

def laser():
    box(acc('laser', 'black_metal'), (0, 0, 0), (0.3, 0.16, 0.36), 0.015)
    cylb(acc('laserLens', 'lens'), (0, 0, -0.18), (0, 0, -0.185), 0.03, 12)
laser()

def co2():
    cyl(acc('co2', 'black_metal'), (0, 0, 0), 0.16, 0.16, 0.06, 16); cyl(acc('co2', 'alu'), (0, 0.06, 0), 0.06, 0.05, 0.45, 12)
    cyl(acc('co2', 'black_metal'), (0, 0.51, 0), 0.035, 0.02, 0.12, 10)
co2()

def linearray():  # one cabinet (trapezoid), grille front at -Z
    pc = 'lineArray'; B = acc(pc, 'cab'); bm = B
    w, h, d = 1.1, 0.34, 0.6
    vs = box(B, (0, 0, 0), (w, h, d), 0.02)
    box(acc(pc, 'mesh_grille'), (0, 0, -d / 2 - 0.005), (w - 0.06, h - 0.06, 0.01))
    for s in (-1, 1): box(acc(pc, 'black_metal'), (s * (w / 2 + 0.02), 0, 0.05), (0.03, h, 0.4))
linearray()

def sub():
    pc = 'sub'; box(acc(pc, 'cab'), (0, 0.375, 0), (1.2, 0.75, 0.9), 0.02)
    for s in (-1, 1): cylb(acc(pc, 'cone'), (s * 0.28, 0.375, -0.45), (s * 0.28, 0.375, -0.43), 0.24, 24)
    box(acc(pc, 'mesh_grille'), (0, 0.375, -0.455), (1.14, 0.69, 0.005))
sub()

def barrier():  # 1 m mojo-style crowd barrier, front face at -Z (towards the crowd)
    pc = 'barrier'; St = acc(pc, 'steel')
    box(St, (0, 0.6, 0), (1.0, 1.2, 0.04), 0.01); box(St, (0, 0.02, 0.35), (1.0, 0.04, 0.8))
    for s in (-0.45, 0.45): boxb(St, (s, 1.15, 0.02), (s, 0.04, 0.72), 0.05, 0.05)
    box(acc(pc, 'black'), (0, 1.12, -0.03), (1.0, 0.12, 0.02))
barrier()

def flightcase():
    box(acc('case', 'case'), (0, 0.3, 0), (1.2, 0.6, 0.7), 0.02)
    A = acc('case', 'alu')
    for y in (0.01, 0.59):
        for z in (-0.35, 0.35): box(A, (0, y, z), (1.22, 0.03, 0.03))
    for x in (-0.6, 0.6):
        for z in (-0.35, 0.35): box(A, (x, 0.3, z), (0.03, 0.6, 0.03))
flightcase()

def ledframe():  # rectangular LED-strip frame 1.4 x 3.0 (AFTERS-style), centred, facing -Z
    L = acc('ledFrame', 'led_frame'); M = acc('ledFrameBack', 'black_metal'); w, h = 1.4, 3.0
    for (a, b) in [((-w / 2, -h / 2), (w / 2, -h / 2)), ((w / 2, -h / 2), (w / 2, h / 2)), ((w / 2, h / 2), (-w / 2, h / 2)), ((-w / 2, h / 2), (-w / 2, -h / 2))]:
        boxb(L, (a[0], a[1], -0.03), (b[0], b[1], -0.03), 0.045, 0.02); boxb(M, (a[0], a[1], 0.0), (b[0], b[1], 0.0), 0.08, 0.05)
ledframe()

# ------------------------------------------------------------------ finish: box-map UVs in metres, smooth by angle, materials, export
mats = {}
def getmat(n):
    if n not in mats: mats[n] = bpy.data.materials.new(n)
    return mats[n]
for (piece, mname), bm in ACC.items():
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.0005)
    bm.normal_update()
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            co = l.vert.co  # blender (x=X, y=Z, z=Y)
            if ax == 0: l[uv].uv = (co.y, co.z)
            elif ax == 1: l[uv].uv = (co.x, co.z)
            else: l[uv].uv = (co.x, co.y)
    me = bpy.data.meshes.new(piece + '__' + mname); bm.to_mesh(me); bm.free()
    me.materials.append(getmat(mname))
    try:
        me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(38))
    except Exception as e:
        print('smooth', e)
    ob = bpy.data.objects.new(piece + '__' + mname, me); bpy.context.scene.collection.objects.link(ob)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True, export_texcoords=True, export_normals=True, export_materials='EXPORT', export_animations=False)
tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
print('KIT_OK', OUT, len(ACC), 'meshes', tris, 'tris')
