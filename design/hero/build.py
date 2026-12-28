"""Cut the scale model out of the generated plates and pack the rendered modules.
python3 design/hero/build.py RENDER_DIR   (after render-array.cjs)"""
import sys, json
import numpy as np
from PIL import Image
from scipy import ndimage as nd
R=sys.argv[1]; SRC='research/hf-out/'; OUT='media/model/'
X0,Y0,X1,Y1=96,486,2276,1478
day=np.asarray(Image.open(SRC+'dio-day-grok.png').convert('RGB')).astype(float)
night=np.asarray(Image.open(SRC+'dio-night-grok.png').convert('RGB')).astype(float)
H,W,_=day.shape
# Backdrop is a smooth card: fit a quadratic surface to it from the border.
yy,xx=np.mgrid[0:H,0:W]; u=xx/W-.5; v=yy/H-.5
A=np.stack([np.ones_like(u),u,v,u*u,v*v,u*v],-1)
seed=np.linalg.norm(day-np.median(day[:120].reshape(-1,3),0),axis=-1)<14
lab,_=nd.label(seed); outer=lab==lab[5,5]
pick=outer&(np.random.default_rng(1).random((H,W))<.05)
B=np.stack([A@np.linalg.lstsq(A[pick],day[...,k][pick],rcond=None)[0] for k in range(3)],-1)
d=np.linalg.norm(day-B,axis=-1)
lab,_=nd.label(d<15); outer=lab==lab[5,5]
peak=nd.maximum_filter(d,7)
birch=(xx<510)&(yy<945)
# Openings between the leaves are not connected to the backdrop.
soft=np.clip((d-7)/np.maximum(peak-7,55),0,1)
band=nd.binary_dilation(outer,iterations=2)
alpha=np.where(birch,np.clip((d-9)/np.maximum(np.minimum(peak,130)-9,70),0,1),np.where(outer,0,np.where(band,soft,1)))
lab,_=nd.label(alpha>.05)                      # drop specks on the card
sizes=np.bincount(lab.ravel()); keep=sizes>400; keep[0]=False
near=nd.binary_dilation(keep[lab],iterations=5)|birch
alpha=np.where(near,alpha,0)
a=alpha[...,None]
fg=np.where(a>.02,(day-(1-a)*B)/np.maximum(a,.02),day)
def save(rgb,name):
    im=np.dstack([np.clip(rgb,0,255),alpha*255]).round().astype(np.uint8)
    im=Image.fromarray(im,'RGBA').crop((X0,Y0,X1,Y1))
    im.save(f'{OUT}{name}.webp',quality=88,method=6,alpha_quality=92)
    im.resize((1200,round(1200*im.height/im.width)),Image.LANCZOS).save(f'{OUT}{name}-1200.webp',quality=85,method=6)
save(fg,'house-day'); save(night,'house-night')
w,h=X1-X0,Y1-Y0
def layer(n): return Image.open(f'{R}/pv-{n}.png').resize((W,H),Image.LANCZOS).crop((X0,Y0,X1,Y1))
mods=[layer(i) for i in range(10)]
boxes=[m.getchannel('A').point(lambda x:255*(x>3)).getbbox() for m in mods]
cw=max(b[2]-b[0] for b in boxes)+4; ch=max(b[3]-b[1] for b in boxes)+4
atlas=Image.new('RGBA',(cw*5,ch*2)); places=[]
for i,(m,b) in enumerate(zip(mods,boxes)):
    x,y=b[0]-2,b[1]-2
    atlas.paste(m.crop((x,y,x+cw,y+ch)),(cw*(i%5),ch*(i//5)))
    places.append([round(100*x/w,3),round(100*y/h,3)])
atlas.save(OUT+'modules.webp',quality=90,method=6)
s=layer('shadow'); b=s.getchannel('A').getbbox(); s=s.crop(b)
s.resize((s.width//2,s.height//2),Image.LANCZOS).save(OUT+'array-shadow.webp',quality=80)
print(json.dumps({'size':[w,h],'cell':[round(100*cw/w,3),round(100*ch/h,3)],'places':places,
 'shadow':[round(100*b[0]/w,3),round(100*b[1]/h,3),round(100*(b[2]-b[0])/w,3),round(100*(b[3]-b[1])/h,3)]}))
