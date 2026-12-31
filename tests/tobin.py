import sys,glob,os,struct,numpy as np
H=os.path.dirname(os.path.abspath(__file__)); os.makedirs(H+"/pose/bin",exist_ok=True)
for f in glob.glob(H+"/pose/*.npz"):
    try: d=np.load(f); t,P,W=d["t"],d["p"],d["w"]
    except Exception: continue
    with open(f"{H}/pose/bin/{os.path.basename(f)[:-4]}.bin","wb") as o:
        o.write(struct.pack(">i",len(t)))
        for a,p,w in zip(t,P,W): o.write(struct.pack(">d",a)+p.astype(">f4").tobytes()+w[:,:3].astype(">f4").tobytes())
