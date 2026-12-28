import numpy as np
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Ro
P=np.array([[729.5,513],[1782,662],[1572,934.5],[507,744]]);c=np.array([1184,888])
# world: roof plane, X along ridge (left->right), Y up the slope, Z normal outwards. metres
def model(p,f):
    L=14.0;H=p[6]
    W=np.array([[-L/2,H/2,0],[L/2,H/2,0],[L/2,-H/2,0],[-L/2,-H/2,0]])
    C=Ro.from_rotvec(p[:3]).apply(W)+p[3:6]     # camera looks down -Z, y up
    return np.c_[c[0]+f*C[:,0]/-C[:,2], c[1]-f*C[:,1]/-C[:,2]]
for f in (5800,):
    best=None
    for ax in(-.6,-1,-1.3):
      for az in(-.5,0,.5):
        for ay in(-.5,.5):
          r=least_squares(lambda p:(model(p,f)-P).ravel(),[ax,ay,az,0,1,-f*14/1100,5],x_scale=[.1,.1,.1,1,1,5,1])
          R=Ro.from_rotvec(r.x[:3]);
          if R.apply([0,0,1])[2]>0 and r.x[6]>0 and r.x[5]<0 and(best is None or r.cost<best.cost):best=r
    if best is None: print(f,'none');continue
    n=Ro.from_rotvec(best.x[:3])
    print(f,'rms',(2*best.cost/8)**.5,'slope len',best.x[6],best.x.round(4).tolist(),'normal',n.apply([0,0,1]).round(3))
