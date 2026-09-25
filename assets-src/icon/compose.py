# App icon: face.png = f1 rendered in the studio (lipstick #c2185b, blush #ff8fa3, eyeshadow #ec407a, mascara, bow accR, smile) via ?test=1 + __studio, canvas .face-stage__face exported.
from PIL import Image, ImageDraw
N=1024
def bg():
    im=Image.new('RGBA',(N,N))
    top=(255,224,236); bot=(255,150,190)
    d=ImageDraw.Draw(im)
    # banded (pixel-style) vertical gradient, 16 bands
    bands=16
    for i in range(bands):
        t=i/(bands-1); c=tuple(int(top[k]+(bot[k]-top[k])*t) for k in range(3))+(255,)
        d.rectangle([0,i*N//bands,N,(i+1)*N//bands],fill=c)
    return im
def sparkle(im,cx,cy,s,col=(255,255,255,255)):
    d=ImageDraw.Draw(im)
    # 4-point pixel star, arm length 2 cells, cell size s
    for dx,dy in [(0,0),(1,0),(-1,0),(0,1),(0,-1),(2,0),(-2,0),(0,2),(0,-2)]:
        x=cx+dx*s; y=cy+dy*s
        d.rectangle([x-s//2,y-s//2,x+s//2-1,y+s//2-1],fill=col if (abs(dx)+abs(dy))<2 else col[:3]+(200,))
face=Image.open('face.png').resize((1024,1024),Image.NEAREST)
lip=Image.open('/Users/zurdanford/makeup-studio/src/assets/icons/ic_lipstick.png').convert('RGBA')
def make(with_lip, name):
    im=bg()
    for (x,y,s) in [(150,170,16),(880,560,12),(110,470,10),(900,880,10),(760,70,10)]:
        sparkle(im,x,y,s)
    im.alpha_composite(face,(-24,34))
    if with_lip:
        l=lip.resize((lip.width*4,lip.height*4),Image.NEAREST)
        im.alpha_composite(l,(40,N-l.height-40))
    im.convert('RGB').save(name)
make(False,'icon_a.png'); make(True,'icon_b.png')
# preview with iOS-like rounded mask at 180
from PIL import ImageOps
def masked(p):
    im=Image.open(p).resize((180,180),Image.LANCZOS)
    m=Image.new('L',(180,180),0); ImageDraw.Draw(m).rounded_rectangle([0,0,179,179],radius=40,fill=255)
    out=Image.new('RGB',(180,180),(30,30,30)); out.paste(im,(0,0),m); return out
sheet=Image.new('RGB',(2*180+60,240),(30,30,30))
for i,p in enumerate(['icon_a.png','icon_b.png']):
    sheet.paste(masked(p),(20+i*200,30))
sheet.save('preview.png')
