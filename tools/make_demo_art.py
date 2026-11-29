import random, math, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
out = sys.argv[1]
games = [("Neon Drift",(255,60,170),(40,10,90)),("Ashen Crown",(240,140,40),(50,15,10)),("Starfall Odyssey",(90,160,255),(5,10,40)),
("Pixel Knights",(120,220,90),(10,40,20)),("Deep Abyss",(40,200,220),(2,20,35)),("Frostbound",(200,230,255),(30,50,90)),
("Circuit Breaker",(255,220,60),(30,30,30)),("Wild Frontier",(230,170,90),(70,40,20)),("Mecha Tactics",(220,60,60),(20,20,40)),
("Lunar Garden",(190,140,255),(20,10,40)),("Shadow Protocol",(150,150,170),(10,10,15)),("Turbo Kart 64",(255,90,60),(20,60,140))]
F = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
def grad(w,h,c1,c2,seed):
    random.seed(seed)
    im = Image.new("RGB",(w,h),c2); d = ImageDraw.Draw(im)
    for y in range(h):
        t=y/h; d.line([(0,y),(w,y)],fill=tuple(int(c2[i]*(1-t)+c1[i]*t*0.6) for i in range(3)))
    for _ in range(18):
        r=random.randint(w//12,w//3); x=random.randint(0,w); y=random.randint(0,h)
        col=tuple(min(255,int(c1[i]*random.uniform(.5,1.1))) for i in range(3))
        ov=Image.new("RGBA",(w,h),(0,0,0,0)); od=ImageDraw.Draw(ov)
        if random.random()<.5: od.ellipse([x-r,y-r,x+r,y+r],fill=col+(random.randint(30,90),))
        else: od.polygon([(x,y-r),(x+r,y+r),(x-r,y+r)],fill=col+(random.randint(30,90),))
        im=Image.alpha_composite(im.convert("RGBA"),ov).convert("RGB")
    return im.filter(ImageFilter.GaussianBlur(2))
for i,(n,c1,c2) in enumerate(games):
    slug=n.lower().replace(" ","-")
    cov=grad(600,900,c1,c2,i); d=ImageDraw.Draw(cov)
    f=ImageFont.truetype(F,64); words=n.split(); y=640
    for wd in words:
        tw=d.textlength(wd,font=f); d.text(((600-tw)/2+3,y+3),wd,font=f,fill=(0,0,0)); d.text(((600-tw)/2,y),wd,font=f,fill=(255,255,255)); y+=74
    cov.save(f"{out}/{slug}-cover.jpg",quality=85)
    hero=grad(1920,620,c1,c2,i+100); hero.save(f"{out}/{slug}-hero.jpg",quality=80)
    wide=grad(920,430,c1,c2,i+200); dw=ImageDraw.Draw(wide); fw=ImageFont.truetype(F,60); tw=dw.textlength(n,font=fw); dw.text(((920-tw)/2,180),n,font=fw,fill=(255,255,255)); wide.save(f"{out}/{slug}-wide.jpg",quality=85)
    lf=ImageFont.truetype(F,120); tmp=Image.new("RGBA",(10,10)); tw=ImageDraw.Draw(tmp).textlength(n.upper(),font=lf)
    logo=Image.new("RGBA",(int(tw)+40,170),(0,0,0,0)); dl=ImageDraw.Draw(logo)
    dl.text((24,24),n.upper(),font=lf,fill=(0,0,0,160)); dl.text((20,20),n.upper(),font=lf,fill=c1+(255,)); dl.text((20,18),n.upper(),font=lf,fill=(255,255,255,90))
    logo.save(f"{out}/{slug}-logo.png")
    ic=grad(256,256,c1,c2,i+300); di=ImageDraw.Draw(ic); fi=ImageFont.truetype(F,120); t=n[0]; tw=di.textlength(t,font=fi); di.text(((256-tw)/2,50),t,font=fi,fill=(255,255,255)); ic.save(f"{out}/{slug}-icon.png")
# app icon
ic=Image.new("RGBA",(512,512),(0,0,0,0)); d=ImageDraw.Draw(ic)
d.rounded_rectangle([16,16,496,496],radius=110,fill=(14,18,32))
d.polygon([(256,90),(420,410),(330,410),(256,250),(182,410),(92,410)],fill=(59,130,246))
d.rectangle([200,330,312,370],fill=(14,18,32))
ic.save(sys.argv[2])
