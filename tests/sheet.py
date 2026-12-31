import cv2,glob,sys,numpy as np
fs=[f for f in sorted(glob.glob("*.jpg")) if f.startswith(tuple(sys.argv[2:]))]; r=[]
for f in fs:
    i=cv2.imread(f); cv2.putText(i,f[:-4],(5,20),0,.7,(0,0,255),2); r.append(i)
cv2.imwrite(sys.argv[1],np.vstack(r))
