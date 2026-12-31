from PIL import Image,ImageDraw,ImageFilter
from math import *
from random import *
import numpy as np

def grad(y,colors):
    arr=np.array([[i,*bytes.fromhex(c)] for i,c in colors])
    return np.stack([np.interp(y,arr[:,0],c) for c in arr.T[1:]],axis=-1)
def rect(x,y,w,h,c):
    d.rectangle((int(x),int(y),int(x)+int(w)-1,int(y)+int(h)-1),'#'+c)
def line(a,b,c,w=1):
    d.line((a,b),'#'+c,w)
def poly(xy,c):
    d.polygon(xy,'#'+c)
def spark(x,y,r,c):
    rect(x-r,y,2*r+1,1,c);rect(x,y-r,1,2*r+1,c)
    if r>=3:rect(x-1,y-1,3,3,c);rect(x,y,1,1,'ffffff')
def cloud(x,y,w,h):
    # Broad flat anvils made of rising rounded steps
    shape=[]
    for i in range(18):
        a=uniform(-.83,.83);r=uniform(.06,.22)
        shape.append((a,r,uniform(.32,1)*(1-.7*abs(a))))
    for i in range(-w,w):
        t=i/w
        k=max([round(h*b*sqrt(1-((t-a)/r)**2)) for a,r,b in shape if abs(t-a)<r] or [0])
        if not k:continue
        rect(x+i,y-k,1,k,'ff9897')
        if k>1:rect(x+i,y-k,1,k-1,'ff5a96')
        if k>3:rect(x+i,y-k,1,k-3,'d437a2')
        if k>6:rect(x+i,y-k,1,k-6,'9b2a9b')
    for j in range(5):
        rect(x+randint(-w,w),y+randint(1,5),randint(2,16),1,choice(['ff9687','ff5493']))
def city(base,layer):
    colors=[('bc3f96','db4a92',['ffae77','ff8c81']),('682986','972f90',['fb579f','fd9c86','ba48cf']),('2f1966','551d81',['ea42ad','9750ee','ff9898','5e37b1']),('180f44','302067',['6436bf','ac41e3','fa428f','3d268c','575ad8'])]
    a,b,lights=colors[layer]
    x=-10
    while x<W:
        dist=abs(x-X)
        w=randint(4,10+layer*4)
        size=min(1,max(.04,(dist-14-layer*9)/(80+layer*10)))
        h=round(size*(randint(6,32+layer*4)+(17 if random()<.14 else 0)))
        if layer>=2:h=round(h*(.9 if layer==2 else .56))
        if h<3:x+=w;continue
        y=base-h
        rect(x,y,w,h,a)
        side=randint(1,w//2)
        f=x+w-side if x<X else x
        rect(f,y,side,h,b)
        if random()<.6:
            rect(x+2,y-randint(1,4),w-3,5,a)
            if random()<.4:
                n=randint(6,14)
                rect(x+w//2,y-n,1,n,a)
                rect(x+w//2,y-n,1,1,'ffddd1')
        if random()<.16:rect(f,y,1,h-1,choice(lights))
        color=choice(lights)
        for j in range(y+2,base-2,randint(2,4)):
            for i in range(x+1,x+w-1,3):
                if random()<.4:rect(i,j,choice([1,1,2]),1,choice(lights) if random()<.3 else color)
        x+=w+randint(-2,3)
def palm(x,y,h,flip=1):
    c='100b33';shade='421563';s=h/100
    def p(a,b):return (round(x+flip*a*s),round(y+b*s))
    for i in range(99,-1,-1):
        a=i/100;z=7*a-22*a*a
        line(p(z-2-3*a,i),p(z+2+3*a,i),c,max(1,ceil(s)))
        line(p(z+1+3*a,i),p(z+2+3*a,i),shade,max(1,ceil(s)))
        if i%5==0:line(p(z-2-3*a,i),p(z-1,i+1),'26104d')
    for side in [-1,1]:
        for m,(width,high,end) in enumerate([(28,20,-19),(46,20,1),(46,13,18),(29,5,33),(15,0,34)]):
            width+=randint(-4,5);high+=randint(-4,3);end+=randint(-6,6)
            def stem(t):return (side*width*t,-high*sin(t*pi)+end*t)
            for j in range(40):
                t=j/40;u,v=stem(t);U,V=stem(t+.03)
                line(p(u,v),p(U,V),c,max(1,round((3-2*t)*s)))
                if side>0 or m<2:line(p(u,v-1),p(U,V-1),shade)
                if j%2: continue
                length=(uniform(6,15) if j%8!=0 else 5)*(.4+sin(t*pi)*.7)
                k=side*(t*9-3)
                poly([p(u,v),p(U+side*2,V),p(u+k,v+length)],c)
                if j%6==0:line(p(u,v+1),p(u+k-1,v+length*.65),'211047')
def scene(name,width,spacing):
    global I,d,W,X
    seed(325)
    W=width;X=W//2
    Y,A=np.mgrid[0:480,0:W]
    g=grad(Y,[(0,'0b0632'),(47,'200d5c'),(105,'512095'),(140,'a327a4'),(168,'fa5091'),(192,'ff9568'),(212,'ffc664'),(213,'9f2c96'),(235,'411582'),(284,'1b0c4a'),(340,'0c0825'),(480,'080620')])
    dist=np.hypot(A-X,Y-192)
    for r,color in [(180,'fd4470'),(93,'ff8e57'),(75,'ffff75')]:
        g+=np.clip((1-dist/r),0,1)[:,:,None]**2*np.array(list(bytes.fromhex(color)))*.58
    I=Image.fromarray(np.uint8(g.clip(0,255)));d=ImageDraw.Draw(I)
    for i in range(W*2):
        x=randrange(W);y=randrange(150)
        col=choice(['9954de','673cc7','8746d6','e993ff','ffebff'])
        if i%27==0:spark(x,y,choice([1,2]),col)
        else:rect(x,y,1,1,col)
    for side in (-1,1):
        for i in range(12):
            x=X+side*randint(74,max(85,X))
            y=randint(50,144)
            if i%4==0:spark(x,y,randint(2,3),'fff0bd')
        for j in range(3):
            x=X+side*randint(99,350);y=randint(43,110)
            for k in range(27):
                rect(x+k,y-k//2,2,1,choice(['b485fd','f8d1ff']) if k<4 else ('9c50fa' if k<13 else '692ab2'))
    sun=grad(np.arange(224),[(125,'fffec4'),(165,'fffd80'),(179,'ffce4b'),(190,'ff8349'),(212,'ff3272')])
    for y in range(143,216):
        if y in (170,177,178,185,186,187,195,196,197,198,206,207,208,209,210):continue
        w=round(sqrt(52**2-(y-195)**2))
        d.line((X-w,y,X+w,y),tuple(np.uint8(sun[y])))
    for sign in (-1,1):
        for x,y,w,h in [(77,167,36,9),(123,143,57,15),(199,123,67,27),(265,150,72,18),(370,122,89,17),(430,160,97,23),(540,140,86,26),(660,120,113,29)]:
            cloud(X+sign*(x+randint(-14,14)),y+randint(-10,9),w,h)
        for i in range(50):
            rect(X+sign*randint(50,490),randint(152,192),randint(3,32),1,choice(['ffac80','ff7681','ffcc7a']))
    for layer in range(4):city(210+layer,layer)
    for i in range(W*3):
        x=randrange(W);y=randint(214,279)
        col=choice(['4e1c90','6d2bbb','9e2ed0','c432c5'] if y<238 else ['29125e','321766','53228b'])
        if abs(x-X)<80 and y<248:col=choice(['ff579d','ff994e','ed437e','d23483'])
        rect(x,y,randint(1,15),1,col)
    for side in (-1,1):
        for ix in range(3):
            x=X+side*(spacing+ix*146)
            h=[148 if spacing>=160 else 99,183,119][ix]+randint(-11,11)
            palm(x,278-h,h,side*-1)
            palm(x-side*round(h*.40),254-round(h*.52),h*.54,side*-1)
        for i in range(X-spacing+54):
            x=X+side*(spacing-54+i)
            y=round(284-min(i,180)*.25+6*sin(i*.17))+randint(-5,4)
            rect(x,y,1,342-y,'100a35')
            if i%5==0:
                for j in range(7):
                    poly([(x,y+9),(x+5,y+8),(x+randint(-13,13),y-randint(1,13))],'100a35')
    I.save('public/'+name+'.png')
if __name__=='__main__':
    scene('sunset',1440,246)
    scene('mid',700,160)
    scene('narrow',400,99)
