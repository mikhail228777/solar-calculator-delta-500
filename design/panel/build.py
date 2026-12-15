"""Generate a lightweight layered PV model in Blender 4.3. All design coordinates in mm."""
import bpy, math, os
from mathutils import Vector
from math import pi, sin, cos
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
S.unit_settings.system='METRIC'
S.unit_settings.length_unit='MILLIMETERS'
out=os.path.dirname(os.path.abspath(__file__))
def mat(name,c,metal=0,rough=.3,alpha=1):
 m=bpy.data.materials.new(name);m.use_nodes=True
 b=m.node_tree.nodes.get('Principled BSDF')
 m.diffuse_color=(*c,alpha)
 for k,v in [('Base Color',m.diffuse_color),('Metallic',metal),('Roughness',rough),('Alpha',alpha)]: b.inputs[k].default_value=v
 return m
rim=mat('Black anodized alloy',(.044,.051,.056),.79,.24)
trim=mat('Edge',(.125,.138,.145),.92,.17)
seal=mat('Seal',(.003,.004,.005),.1,.47)
cell=mat('Silicon',(.012,.017,.024),.34,.28)
glass=mat('SolarGlass',(.23,.32,.38),.2,.12,.17)
plastic=mat('Polymer',(.024,.027,.03),.12,.47)
wire=mat('Insulation',(.009,.010,.011),.08,.38)
label=mat('Plate',(.60,.62,.56),.22,.39)
gold=mat('Terminal',(.65,.27,.044),.63,.18)
groups={n:[] for n in ('Frame','Front','Cells','Rear','Harness')}
def pos(x,y,z): return (x*.001,-z*.001,y*.001)
def add(o,g,m):
 o.data.materials.append(m);groups[g].append(o)
 return o
def mesh(g,m,verts,faces,bevel=0):
 data=bpy.data.meshes.new(g)
 data.from_pydata([pos(*p) for p in verts],[],faces);data.update()
 o=bpy.data.objects.new(g,data);S.collection.objects.link(o)
 if bevel:
  mod=o.modifiers.new('Radius','BEVEL');mod.width=bevel/1000;mod.segments=2
  mod.harden_normals=True
 return add(o,g,m)
def slab(g,m,outline,z,d,b=0):
 n=len(outline)
 points=[(x,y,z+h) for h in [-d/2,d/2] for x,y in outline]
 faces=[list(range(n-1,-1,-1)),list(range(n,n*2))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
 return mesh(g,m,points,faces,b)
def box(g,m,x,y,z,w,h,d,b=0):
 return slab(g,m,[(x+i*w/2,y+j*h/2) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]],z,d,b)
def cyl(g,m,x,y,z,r,d,axis=0,n=16):
 bpy.ops.mesh.primitive_cylinder_add(vertices=n,radius=r*.001,depth=d*.001,rotation=(0 if axis else pi/2,axis*pi/2,0),location=pos(x,y,z))
 return add(bpy.context.object,g,m)
# Mitered front lips, side channels and return flanges.
def rails(w,h,t,z,d,material,b):
 for a in [-1,1]:
  corners=[(-w,h),(w,h),(w-t,h-t),(-w+t,h-t)]
  slab('Frame',material,[(x*a,y*a) for x,y in reversed(corners)],z,d,b)
  slab('Frame',material,[(y*a,-x*a) for x,y in reversed([(-h,w),(h,w),(h-t,w-t),(-h+t,w-t)])],z,d,b)
rails(567,980.5,12,14,2,rim,.48)
rails(567,980.5,2,-.25,26.5,rim,.36)
rails(567,980.5,24,-14,2,rim,.44)
rails(555,968.5,2,13,.9,trim,.18)
rails(554,967.5,2.4,12.42,1.1,seal,.17)
rails(565,978.5,9,7.1,1.7,rim,.45)
for s in (-1,1):
 for y in [-813,-490,490,813]:
  box('Frame',seal,555*s,y,-15.08,9,19,.3,.11)
 for y in [-940,940]:
  cyl('Frame',trim,555*s,y,-15.14,4.35,.8)
  cyl('Frame',seal,555*s,y,-15.65,2.6,.4,n=6)
box('Front',glass,0,0,11.9,1121,1948,2,.79)
box('Rear',glass,0,0,8.65,1121,1948,2,.79)
box('Cells',seal,0,0,10.17,1113,1940,.14)
# 6 by 18 half cells with clipped corners on both faces.
for r in range(18):
 for c in range(6):
  x=(c-2.5)*184;y=(r-8.5)*107+(-2.2 if r<9 else 2.2)
  pts=[(x+i,y+j) for i,j in [(-87,-52.5),(87,-52.5),(91,-48.5),(91,48.5),(87,52.5),(-87,52.5),(-91,48.5),(-91,-48.5)]]
  slab('Cells',cell,pts,10.2,1.06)
# Illustrative sealed junction boxes and strain relief on the back.
def cable(controls):
 cu=bpy.data.curves.new('Cable','CURVE');cu.dimensions='3D';cu.resolution_u=10;cu.bevel_depth=.00305;cu.bevel_resolution=2
 sp=cu.splines.new('BEZIER');sp.bezier_points.add(len(controls)-1)
 for bp,co in zip(sp.bezier_points,controls):
  bp.co=pos(*co);bp.handle_left_type=bp.handle_right_type='AUTO'
 o=bpy.data.objects.new('Insulation',cu);S.collection.objects.link(o);add(o,'Harness',wire)
for x in [-368,0,368]:
 box('Harness',seal,x,0,4,92,51,7,2)
 box('Harness',plastic,x,0,-4,84,46,16,5)
 box('Harness',rim,x,0,-12,69,34,2,.9)
 for j in [-1,1]:
  cyl('Harness',seal,x+27*j,0,-13.1,2.4,1,n=6)
for s in (-1,1):
 cable([(s*335,0,-5),(s*281,0,-5),(s*244,-45,-16),(s*226,-145,-31),(s*159,-207,-35),(s*89,-207,-35)])
 for x,r,d,m in [(320,7,16,plastic),(309,5,7,seal),(87,8,15,plastic),(72,10,19,wire),(55,9,20,plastic),(39,7,16,seal),(30,5,4,gold)]:
  inner=x<100;cyl('Harness',m,s*x,-207 if inner else 0,-35 if inner else -5,r,d,1)
 for x in [65,69,73,77]:
  cyl('Harness',plastic,s*x,-207,-35,10.5,2,1)
box('Harness',label,0,152,7.31,136,82,.6)
for a in range(8):
 box('Harness',seal,0,179-a*8,6.83,109 if a else 65,1 if a else 4,.44)
for a in range(29):
 box('Harness',seal,-40+a*2.9,122,6.82,1+a%2,9,.42)
# Join by layer and material. Keep each layer's origin at the centre.
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.convert(target='MESH')
objects={}
for key,ls in groups.items():
 bpy.ops.object.select_all(action='DESELECT')
 for o in ls:o.select_set(True)
 bpy.context.view_layer.objects.active=ls[0]
 if len(ls)>1:bpy.ops.object.join()
 ob=bpy.context.object;ob.name=key;objects[key]=ob
 bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
bpy.ops.export_scene.gltf(filepath=out+'/delta500.glb',export_format='GLB',export_animations=False,export_cameras=False,export_lights=False,export_yup=True)
# Editable animation / turntable, suitable for offline rendering in Cycles.
bpy.ops.object.empty_add(type='PLAIN_AXES');root=bpy.context.object;root.name='Delta 500 | turntable'
for key,obj in objects.items():
 obj.parent=root
 for t,spread in [(1,0),(46,0),(88,1),(117,1),(150,0),(220,0)]:
  obj.location.y=spread*dict(Frame=-.68,Front=-.34,Cells=0,Rear=.34,Harness=.58)[key]
  obj.keyframe_insert('location',frame=t)
for t,roll,yaw,pitch in [(1,-.35,-.76,-.22),(46,-.14,-.27,.1),(88,.19,-1.03,-.21),(117,.08,-1.15,-.09),(150,-.12,-1.42,.08),(193,-.19,-3.47,.08),(220,-.12,-3.68,-.08)]:
 root.rotation_euler=(pitch,roll,yaw);root.keyframe_insert('rotation_euler',frame=t)
def aim(o):o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
for xyz,w,size,color in [((-3,-3,3),340,4,(1,.91,.77)),((2,1,1),450,2,(1,.66,.29)),((3,-2,0),140,2,(.55,.7,1))]:
 bpy.ops.object.light_add(type='AREA',location=xyz);o=bpy.context.object;o.data.energy=w;o.data.shape='RECTANGLE';o.data.size=size;o.data.size_y=.6;o.data.color=color;aim(o)
bpy.ops.object.camera_add(location=(0,-5.7,.1));S.camera=bpy.context.object;aim(S.camera);S.camera.data.lens=75
S.world=bpy.data.worlds.new('Studio');S.world.color=(.023,.024,.021)
S.frame_end=220;S.render.fps=24;S.frame_set(1);S.render.resolution_x=1200;S.render.resolution_y=1200
S.render.engine='CYCLES';S.cycles.samples=10;S.cycles.use_denoising=True
bpy.ops.wm.save_as_mainfile(filepath=out+'/Delta-500.blend')
