import cv2, numpy as np, json, random
random.seed(7); np.random.seed(7)
OUT='/tmp/bench/docs'
docs=json.load(open(f'{OUT}/truth.json'))
def crop(img):
    g=cv2.cvtColor(img,cv2.COLOR_BGR2GRAY); ys=np.where((g<200).any(axis=1))[0]
    return img[:min(img.shape[0],ys.max()+90)]
def photo(img):
    h,w=img.shape[:2]; s=1500/w; img=cv2.resize(img,None,fx=s,fy=s,interpolation=cv2.INTER_AREA); h,w=img.shape[:2]
    pad=90; canvas=np.full((h+2*pad,w+2*pad,3),(150,160,170),np.uint8); canvas[pad:pad+h,pad:pad+w]=img
    ang=random.uniform(-3.5,3.5); M=cv2.getRotationMatrix2D((canvas.shape[1]/2,canvas.shape[0]/2),ang,1)
    d=random.randint(8,28); src=np.float32([[0,0],[canvas.shape[1],0],[canvas.shape[1],canvas.shape[0]],[0,canvas.shape[0]]])
    dst=src+np.float32([[random.randint(0,d),random.randint(0,d)],[-random.randint(0,d),random.randint(0,d)],[-random.randint(0,d),-random.randint(0,d)],[random.randint(0,d),-random.randint(0,d)]])
    P=cv2.getPerspectiveTransform(src,dst); out=cv2.warpAffine(canvas,M,(canvas.shape[1],canvas.shape[0]),borderValue=(120,125,130)); out=cv2.warpPerspective(out,P,(out.shape[1],out.shape[0]),borderValue=(120,125,130))
    yy,xx=np.mgrid[0:out.shape[0],0:out.shape[1]]; gx=random.choice([-1,1]); grad=0.72+0.28*((xx*gx/out.shape[1])%1 if gx>0 else 1-xx/out.shape[1]); grad*=0.85+0.15*(1-yy/out.shape[0])
    out=(out*grad[...,None]).clip(0,255).astype(np.uint8)
    out=cv2.GaussianBlur(out,(0,0),random.uniform(0.8,1.6)); out=(out.astype(np.float32)+np.random.normal(0,6,out.shape)).clip(0,255).astype(np.uint8)
    return out
def stamp(img):
    ov=img.copy(); h,w=img.shape[:2]; c=(int(w*random.uniform(.55,.8)),int(h*random.uniform(.45,.75)))
    cv2.ellipse(ov,c,(110,70),random.randint(-25,25),0,360,(200,60,40),5); cv2.putText(ov,'PAYE',(c[0]-55,c[1]+12),cv2.FONT_HERSHEY_SIMPLEX,1.6,(200,60,40),4)
    return cv2.addWeighted(ov,0.55,img,0.45,0)
for d in docs:
    img=crop(cv2.imread(f"{OUT}/{d['id']}.clean.png"))
    cv2.imwrite(f"{OUT}/{d['id']}.scan.png",cv2.resize(img,None,fx=.78,fy=.78,interpolation=cv2.INTER_AREA))
    p=photo(img); cv2.imwrite(f"{OUT}/{d['id']}.photo.jpg",p,[cv2.IMWRITE_JPEG_QUALITY,random.randint(45,65)])
    lo=stamp(cv2.resize(img,None,fx=.56,fy=.56,interpolation=cv2.INTER_AREA)); cv2.imwrite(f"{OUT}/{d['id']}.low.jpg",lo,[cv2.IMWRITE_JPEG_QUALITY,60])
print('ok')
