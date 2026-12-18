"""Render the Longhand lunar satellite. Run Blender 5.3 -b -t 4 -P design/lunar-relief.py."""
from pathlib import Path
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = 512
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.quality = 95
scene.render.filepath = str(Path(__file__).resolve().parents[1] / 'lunar-relief.webp')
scene.world = bpy.data.worlds.new('Umbra')
scene.world.color = (.019, .022, .027)
bpy.ops.object.camera_add(location=(0, -5, 0), rotation=(1.570796327, 0, 0))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 2.05
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=6, radius=1)
moon = bpy.context.object
bpy.ops.object.shade_smooth()
mat = bpy.data.materials.new('Highland basalt')
mat.use_nodes = True
moon.data.materials.append(mat)
nodes = mat.node_tree.nodes
wire = mat.node_tree.links.new
shader = nodes.get('Principled BSDF')
shader.inputs['Roughness'].default_value = .96
noise = nodes.new('ShaderNodeTexNoise')
noise.inputs['Scale'].default_value = 4.7
noise.inputs['Detail'].default_value = 9
noise.inputs['Roughness'].default_value = .74
tone = nodes.new('ShaderNodeValToRGB')
tone.color_ramp.elements[0].position = .34
tone.color_ramp.elements[0].color = (.06,.055,.05,1)
tone.color_ramp.elements[1].position = .62
tone.color_ramp.elements[1].color = (.75,.71,.64,1)
wire(noise.outputs['Fac'],tone.inputs[0])
wire(tone.outputs[0],shader.inputs['Base Color'])
last = None
for scale, strength in [(10,.18),(26,.14),(86,.095)]:
    pits = nodes.new('ShaderNodeTexVoronoi')
    pits.inputs['Scale'].default_value = scale
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation = 'EASE'
    ramp.color_ramp.elements[1].position = .23
    ramp.color_ramp.elements.new(.14).color = (1,1,1,1)
    ramp.color_ramp.elements[1].color = (1,1,1,1)
    ramp.color_ramp.elements[2].color = (.67,.67,.67,1)
    wire(pits.outputs['Distance'],ramp.inputs[0])
    bump = nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = strength
    bump.inputs['Distance'].default_value = .55/scale
    wire(ramp.outputs[0],bump.inputs['Height'])
    if last:
        wire(last,bump.inputs['Normal'])
    last = bump.outputs[0]
bump = nodes.new('ShaderNodeBump')
bump.inputs['Strength'].default_value = .4
bump.inputs['Distance'].default_value = .055
wire(noise.outputs['Fac'],bump.inputs['Height'])
wire(last,bump.inputs['Normal'])
wire(bump.outputs[0],shader.inputs['Normal'])
for xyz, power, color in [((-4,-.6,2),6.2,(1,.91,.80)),((1,-4,2),.29,(.54,.64,.8)),((1,3,1),1.9,(1,.84,.55))]:
    bpy.ops.object.light_add(type='SUN',location=xyz)
    light=bpy.context.object
    light.rotation_euler=(-Vector(xyz)).to_track_quat('-Z','Y').to_euler()
    light.data.energy=power
    light.data.angle=.047
    light.data.color=color
bpy.ops.render.render(write_still=True)
