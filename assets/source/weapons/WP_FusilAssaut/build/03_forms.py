"""Phase 03 : détails sur le profil validé (02_blockout).
Reprend les mesures de 02_blockout.py, supprime la version grossière et construit la version détaillée :
trous ovales en creux sur la face visible (-X), bords arrondis, canon et poignée lisses, noir mat, sockets.
Relancer 02_blockout.py remet la version grossière.

  blender --background --python build/03_forms.py -- --master WP_FusilAssaut_master.blend
"""
import os
_src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "02_blockout.py")).read()
exec(_src.split('if __name__ == "__main__":')[0])
PHASE = "03_forms"
OWNER_TAG = "phase:" + PHASE

EVENT_DEPTH = 0.4 * T          # profondeur des trous ovales (photo : creux, pas traversants)  # inferred


def forms(scene, args):
    noir = material("WP_Noir", (0.035, 0.035, 0.04, 1), roughness=0.75)
    gris = material("WP_Canon", (0.09, 0.09, 0.1, 1), roughness=0.55, metallic=0.3)

    corps = plaque("WP_FusilAssaut_Corps_LOD0", PROFIL, -T / 2, T)
    # trous ovales sur la face visible : cylindres aplatis le long de X, centrés sur la face
    for i, (x, y) in enumerate(EVENTS):
        L_, H_ = EVENT_SIZE
        c = cylinder(f"CUT_Event{i}", H_ / 2 * PX, 2 * EVENT_DEPTH, segments=16, axis="X",
                     location=(-T / 2, Y(x), Z(y)))
        c.scale = (1, L_ / H_, 1)
        boolean(corps, c, solver="EXACT")
    for i, (xa, ya, xb, yb, w) in enumerate(RAINURES):
        lg = math.hypot(xb - xa, yb - ya) * PX
        c = box(f"CUT_Rainure{i}", (2 * EVENT_DEPTH * 0.6, lg, w * PX),
                location=(-T / 2, Y((xa + xb) / 2), Z((ya + yb) / 2)),
                rotation=(math.atan2(-(yb - ya), -(xb - xa)) if xb != xa else 0, 0, 0))
        boolean(corps, c, solver="EXACT")
    bevel(corps, width=0.0012, segments=2, angle_limit=40, harden=False)
    apply_all_modifiers(corps)
    for o in [o for o in bpy.data.objects if o.name.startswith("CUT_")]:
        bpy.data.objects.remove(o, do_unlink=True)
    assign(corps, noir)

    x0, x1, yc, r = CANON
    canon = cylinder("WP_FusilAssaut_Canon_LOD0", r * PX, (x1 - x0 + 4) * PX, segments=12, axis="Y",
                     location=(0, Y((x0 + x1 - 4) / 2), Z(yc)))
    bevel(canon, width=0.0008, segments=1, angle_limit=60, harden=False)
    apply_all_modifiers(canon)
    shade_smooth(canon)
    assign(canon, gris)

    poignee = cylinder("WP_FusilAssaut_Poignee_LOD0", GRIP_R, GRIP_LEN + T / 2, segments=16, axis="X",
                       location=((GRIP_LEN + T / 2) / 2, 0, 0))
    bevel(poignee, width=0.0015, segments=2, angle_limit=60, harden=False)
    apply_all_modifiers(poignee)
    shade_smooth(poignee)
    assign(poignee, noir)

    # prise : axe du cylindre (+X), à mi-longueur de la partie qui dépasse ; bouche du canon
    socket("SOCKET_grip", (T / 2 + GRIP_LEN / 2, 0, 0), size=0.02)
    socket("SOCKET_muzzle", (0, Y(x0), Z(yc)), size=0.02)
    tris = sum(len(o.data.polygons) for o in (corps, canon, poignee))
    log("forms ok, faces", tris)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--master", required=True)
    a = p.parse_args(argv_after_dashes())
    scene = open_master(a.master)
    clear_owned("phase:02_blockout")
    clear_owned()
    forms(scene, a)
    save_master(a.master)
    log("saved", a.master)
