from PIL import Image,ImageDraw,ImageFilter,ImageOps
from math import *
# Custom slanted block lettering
paths={
'S':[(21,0),(21,5),(7,5),(7,8),(18,8),(21,11),(21,19),(18,22),(0,22),(0,17),(14,17),(14,14),(3,14),(0,11),(0,3),(3,0)],
'T':[(0,0),(21,0),(21,5),(14,5),(14,22),(7,22),(7,5),(0,5)],
'E':[(0,0),(20,0),(20,5),(7,5),(7,8),(18,8),(18,13),(7,13),(7,17),(20,17),(20,22),(0,22)],
'P':[(0,0),(18,0),(21,3),(21,12),(18,15),(7,15),(7,22),(0,22)],
'Y':[(0,0),(7,0),(7,7),(10,10),(11,10),(14,7),(14,0),(21,0),(21,9),(14,16),(14,22),(7,22),(7,16),(0,9)],
'N':[(0,0),(7,0),(14,11),(14,0),(21,0),(21,22),(14,22),(7,11),(7,22),(0,22)],
'C':[(3,0),(21,0),(21,5),(8,5),(7,6),(7,16),(8,17),(21,17),(21,22),(3,22),(0,19),(0,3)]
}
navy='#100931'
def shine(im,x,y,r):
    d=ImageDraw.Draw(im)
    for i in range(-r,r+1):
        w=round((1-abs(i)/r)**3*(r-1))
        d.line((x-w,y+i,x+w,y+i),'#fff')
def logo():
    im=Image.new('RGBA',(158,70))
    for k,word in enumerate(['STEP','SYNC']):
        y=5+k*25
        mask=Image.new('L',im.size)
        d=ImageDraw.Draw(mask)
        for i,c in enumerate(word):
            x=34+i*24+3-k*6
            d.polygon([(a+x,b+y) for a,b in paths[c]],255)
            if c=='P':d.rectangle((x+8,y+5,x+14,y+9),0)
        mask=mask.transform(im.size,Image.Transform.AFFINE,(1,.24,-y*.24-2,0,1,0))
        for n,dx,dy,col in [(3,0,4,navy),(3,0,2,navy),(2,0,0,navy),(1,0,4,'#412289' if k else '#27309b'),(1,0,2,'#a01f72' if k else '#2d62e2'),(1,0,0,navy)]:
            im.paste(col,(dx,dy,dx+158,dy+70),mask.filter(ImageFilter.MaxFilter(2*n+1)))
        colors=['ffffff','ffffff','ffffff','edffff','c8fbff','a7faff','6aeaff','57dfff','2bd0ff'] if not k else ['fffba9','ffea50','ffe434','ffcb23','ffb321','ff9323','ff7329','ff5633','ff3c37']
        for j in range(23):
            color=colors[0 if j==0 else 1 if j<=6 else 2 if j<11 else 3 if j==11 else 4 if j<14 else 5 if j<17 else 6 if j<20 else 7 if j<22 else 8]
            im.paste('#'+color,(0,y+j,158,y+j+1),mask.crop((0,y+j,158,y+j+1)))
    d=ImageDraw.Draw(im)
    for i in range(3):
        for s in (1,-1):
            x=23-i*2 if s==-1 else 134-i*2
            y=23+i*7
            coords=[(x,y),(x+s*(21-i*5),y),(x+s*(17-i*5),y+4),(x-1,y+4)]
            d.polygon(coords,navy,navy)
            d.polygon([(a,b+2) for a,b in coords],navy)
            d.polygon(coords,['#6feaff','#ff4595','#ff3173'][i])
    for x,y,r in [(43,6,6),(117,29,5),(70,52,4),(138,10,3),(16,49,3)]:shine(im,x,y,r)
    im.save('public/logo.png')
logo()
def sneaker(right):
    im=Image.new('RGBA',(39,68))
    d=ImageDraw.Draw(im)
    palette=['#0c0827','#493c80','#9397cf','#d6e2ff','#ffffff']+(['#1431a4','#0777f6','#05cefe','#6cffff'] if right else ['#941052','#ee175a','#ff3980','#ff91b6'])
    def p(c,*v):d.polygon(v,palette[c])
    def r(c,*v):d.rectangle(v,palette[c])
    p(0,11,0,22,0,27,2,32,7,35,14,36,22,34,34,36,46,36,55,33,62,27,67,13,67,7,63,4,57,3,44,0,29,0,14,5,5)
    p(2,11,2,23,2,29,6,33,15,34,23,32,33,34,47,34,56,30,62,26,65,14,65,8,61,5,54,5,44,2,29,2,15,6,7)
    p(4,11,2,22,2,29,7,32,14,32,24,29,35,32,45,32,57,28,61,22,63,14,63,9,59,6,53,6,43,2,28,2,15,6,7)
    p(5,11,4,22,4,28,9,31,16,30,24,27,33,31,44,30,53,26,58,14,58,9,54,7,42,4,30,4,15,7,8)
    p(7,11,4,22,4,27,8,29,13,29,21,26,27,24,20,12,20,8,31,5,26,4,15,7,8)
    p(8,11,4,22,4,26,7,13,6,8,11,6,18,5,13,7,8)
    p(3,12,9,21,9,25,12,27,16,25,22,22,19,12,19,9,23,7,19,8,13)
    p(4,12,9,20,9,24,12,25,17,13,16,8,19,8,13)
    for x,y in [(13,12),(17,12),(21,12),(15,14),(19,14)]:r(2,x,y,x,y)
    p(5,10,19,24,19,28,40,10,43,7,31)
    p(7,10,19,14,20,13,36,9,39,7,30)
    p(6,21,20,24,19,27,37,23,40)
    p(4,6,30,10,37,11,42,8,41)
    p(0,12,22,22,22,25,42,12,43)
    for j in range(4):
        x=10+j//2;y=21+j*5
        r(1,x,y+1,x+13,y+3)
        r(3,x,y,x+13,y+2)
        r(4,x,y,x+12,y+1)
    p(7,8,40,13,36,24,36,30,41,31,51,28,57,24,60,15,60,10,56,8,51)
    p(8,8,40,13,36,24,36,28,39,14,38,9,44)
    p(5,10,45,14,40,25,40,29,45,29,52,25,57,15,57,10,51)
    p(0,12,44,15,41,24,41,27,45,27,52,24,55,15,55,12,51)
    p(1,13,44,15,41,24,41,26,44,24,47,15,47)
    r(4,16,42,22,43)
    p(6,10,54,15,57,25,57,30,52,28,58,24,60,15,60)
    r(8,15,59,23,60)
    im=im.rotate(10,expand=True)
    if right:im=ImageOps.mirror(im)
    im.save('public/'+('right' if right else 'left')+'.png')
    return im
l,r=sneaker(False),sneaker(True)
for n in (180,192,512):
    im=Image.new('RGB',(128,128),'#20104c')
    d=ImageDraw.Draw(im)
    for i in range(6):d.rectangle((5,49+8*i,122,53+8*i),['#fff662','#ffcd23','#ff9342','#ff4778','#e22299','#9723af'][i])
    im.paste(l,(17,27),l);im.paste(r,(60,27),r)
    im.resize((n,n),Image.Resampling.NEAREST).save(f'public/icon{n}.png')
