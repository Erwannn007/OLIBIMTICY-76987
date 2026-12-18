"""Planche de controle : blender -b <figure.blend> --python render_preview.py -- <dossier> [hair] [hat] [action] [frame]"""
import bpy, math, sys, os
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
out = argv[0]
hair = argv[1] if len(argv) > 1 else "court"
hat = argv[2] if len(argv) > 2 else "none"
action = argv[3] if len(argv) > 3 else ""
frame = int(argv[4]) if len(argv) > 4 else 0
beard = argv[5] if len(argv) > 5 else "none"
os.makedirs(out, exist_ok=True)

for ob in bpy.data.objects:
    if ob.type != "MESH":
        continue
    n = ob.name
    hide = (n.startswith("Hair_") and not (n == f"Hair_{hair}" or n.startswith(f"Hair_{hair}_"))) or \
           (n.startswith("Hat_") and not (n == f"Hat_{hat}" or n.startswith(f"Hat_{hat}_"))) or n == "Skirt" or n.startswith("LegBoots") or \
           (n.startswith("Beard_") and n != f"Beard_{beard}")
    ob.hide_render = hide

rig = bpy.data.objects["Rig"]
for t in rig.animation_data.nla_tracks:
    t.mute = t.name != action
for pb in rig.pose.bones:
    pb.rotation_euler = (0, 0, 0); pb.location = (0, 0, 0)
bpy.context.scene.frame_set(frame)

sc = bpy.context.scene
sc.render.engine = "BLENDER_WORKBENCH"
sc.display.shading.light = "STUDIO"
sc.display.shading.color_type = "MATERIAL"
sc.display.shading.show_cavity = True
sc.render.resolution_x, sc.render.resolution_y = 360, 560
sc.render.film_transparent = False
sc.world = bpy.data.worlds.new("w") if not sc.world else sc.world
sc.display.shading.background_type = "VIEWPORT"

cam_data = bpy.data.cameras.new("cam")
cam_data.type = "ORTHO"
cam_data.ortho_scale = 1.25
cam = bpy.data.objects.new("cam", cam_data)
sc.collection.objects.link(cam)
sc.camera = cam
target = Vector((0, 0, 0.55))
for name, ang in (("front", 0), ("34", 35), ("side", 90), ("back", 180)):
    a = math.radians(ang)
    cam.location = target + Vector((math.sin(a) * 3, -math.cos(a) * 3, 0.5))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = os.path.join(out, f"{hair}_{hat}_{action or 'rest'}{frame}{'' if beard == 'none' else beard}_{name}.png")
    bpy.ops.render.render(write_still=True)
