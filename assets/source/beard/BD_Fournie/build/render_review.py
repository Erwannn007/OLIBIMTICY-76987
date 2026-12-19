# rendus de controle : seule (comme photo 1) et sur la tete (comme photo 2)
import bpy, math, os, sys
from mathutils import Vector
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.open_mainfile(filepath=os.path.join(HERE, "BD_Fournie_master.blend"))
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
sc.display.shading.show_cavity = True; sc.display.shading.cavity_type = 'BOTH'
sc.render.film_transparent = True
sc.render.resolution_x = sc.render.resolution_y = 700
beard = bpy.data.objects["Beard_fournie"]
beard.data.materials[0].diffuse_color = (0.50, 0.50, 0.54, 1)
keep = {"Head", "Torso", "Beard_fournie"}
for o in bpy.data.objects:
    if o.type == 'MESH': o.hide_render = o.name not in keep
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
def shot(name, az, el, tgt, dist, ortho, alone):
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.name in ("Head", "Torso"): o.hide_render = alone
    a, e = math.radians(az), math.radians(el)
    t = Vector(tgt)
    cam.location = t + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = ortho
    sc.render.filepath = os.path.join(HERE, "review", name + ".png"); bpy.ops.render.render(write_still=True)
shot("seule_haut", 0, 38, (0, -0.01, 0.765), 2, 0.30, True)
shot("seule_face", 0, 0, (0, -0.01, 0.775), 2, 0.30, True)
shot("tete_face", 0, 4, (0, 0, 0.79), 2, 0.30, False)
shot("tete_34", 35, 8, (0, 0, 0.79), 2, 0.30, False)
shot("tete_profil", 90, 0, (0, 0, 0.79), 2, 0.30, False)
shot("tete_dessous", 0, -35, (0, 0, 0.77), 2, 0.30, False)
