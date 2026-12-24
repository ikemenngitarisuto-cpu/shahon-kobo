# v5 の描き方で描いた材料（node tools/icon/parts.js → tools/icon/out）から、アイコンを組む： python3 tools/icon/compose.py（Pillow が要る）
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageChops
import math
HERE=Path(__file__).resolve().parent; D=str(HERE/'out')+'/'; N=1024
def rr(n,r):
    m=Image.new('L',(n*4,n*4),0); ImageDraw.Draw(m).rounded_rectangle((0,0,n*4-1,n*4-1),r*4,fill=255); return m.resize((n,n),Image.LANCZOS)
def shadow(im,blur,dx,dy,op,size):
    a=im.getchannel('A'); s=Image.new('L',size,0); return a
bg=Image.open(D+'leather.png').convert('RGB'); w=bg.width; bg=bg.crop((60,40,60+900,40+900)).resize((N,N),Image.LANCZOS)
# ふちを暗く、上を明るく
g=Image.new('L',(256,256)); px=g.load()
for y in range(256):
    for x in range(256):
        d=math.hypot((x-128)/128,(y-112)/128); px[x,y]=int(max(0,min(255,255*(1.18-.62*d*d))))
g=g.resize((N,N),Image.BICUBIC); bg=ImageChops.multiply(bg,Image.merge('RGB',(g,g,g))); bg=Image.eval(bg,lambda v:min(255,int(v*1.35)))
C=bg.convert('RGBA')
# 金の線（型押し）
def line(inset,wd,col,off=0):
    L=Image.new('RGBA',(N*2,N*2),(0,0,0,0)); ImageDraw.Draw(L).rounded_rectangle((inset*2+off*2,inset*2+off*2,(N-inset)*2+off*2,(N-inset)*2+off*2),(212-inset)*2,outline=col,width=wd*2); return L.resize((N,N),Image.LANCZOS)
C.alpha_composite(line(44,16,(20,6,4,190),3)); C.alpha_composite(line(44,14,(214,166,78,255))); C.alpha_composite(line(46,4,(255,232,170,210)))
def put(C,im,cx,cy,rot,sh=(22,16,22,.62)):
    im=im.rotate(rot,Image.BICUBIC,expand=True); x,y=int(cx-im.width/2),int(cy-im.height/2); b,dx,dy,op=sh
    s=Image.new('L',(N,N),0); s.paste(im.getchannel('A'),(x+dx,y+dy)); s=s.filter(ImageFilter.GaussianBlur(b)).point(lambda v:int(v*op)); k=Image.new('RGBA',(N,N),(10,3,2,0)); k.putalpha(s); C.alpha_composite(k)
    t=Image.new('RGBA',(N,N),(0,0,0,0)); t.paste(im,(x,y),im); C.alpha_composite(t)
sheet=Image.open(D+'sheet.png').convert('RGBA'); sheet=sheet.crop((0,0,sheet.width,int(sheet.height*.93))); h=760; sheet=sheet.resize((int(sheet.width*h/sheet.height),h),Image.LANCZOS)
put(C,sheet,500,500,5)
wax=Image.open(D+'wax.png').convert('RGBA'); wax=wax.crop(wax.getbbox()); h=470; wax=wax.resize((int(wax.width*h/wax.height),h),Image.LANCZOS); put(C,wax,742,742,-6,(14,10,14,.5))
C.putalpha(ImageChops.multiply(C.getchannel('A'),rr(N,212))); C.save(D+'big.png')
# 小さい大きさ：形だけを大きく描く
def small(n):
    k=16; M=n*k; im=Image.new('RGBA',(M,M),(0,0,0,0)); d=ImageDraw.Draw(im); u=M/32
    d.rounded_rectangle((0,0,M-1,M-1),6.5*u,fill=(98,28,22,255)); d.rounded_rectangle((1.3*u,1.3*u,M-1.3*u,M-1.3*u),5.4*u,outline=(214,166,78,255),width=int((1.3 if n>16 else 1.7)*u))
    p=(6.2*u,4.6*u,24*u,27*u); d.rectangle((p[0]+.8*u,p[1]+.9*u,p[2]+.8*u,p[3]+.9*u),fill=(38,10,8,150)); d.rectangle(p,fill=(240,224,184,255))
    d.rectangle((8.4*u,7*u,15*u,13.6*u),fill=(214,166,78,255)); d.rectangle((9.3*u,7.9*u,14.1*u,12.7*u),fill=(40,72,152,255)); d.polygon([(10.2*u,12.2*u),(11.7*u,8.4*u),(13.2*u,12.2*u),(12.3*u,12.2*u),(11.7*u,10.4*u),(11.1*u,12.2*u)],fill=(255,226,150,255))
    ink=(92,66,40,255); lw=(1.5 if n>=24 else 2)*u
    for y,x0,x1 in ([(8.2,16.8,21.8),(12,16.8,21.8),(16.6,8.4,21.8),(20.4,8.4,14.5)] if n>=24 else [(9,17,22),(17.5,8.4,16)]): d.rectangle((x0*u,y*u,x1*u,y*u+lw),fill=ink)
    d.ellipse((15.6*u,15.8*u,29.4*u,29.6*u),fill=(60,8,8,160)); d.ellipse((15.2*u,15.2*u,29*u,29*u),fill=(196,32,36,255)); d.ellipse((18.4*u,18.4*u,25.8*u,25.8*u),fill=(148,18,24,255)); d.arc((16.4*u,16.4*u,27.8*u,27.8*u),190,280,fill=(255,170,160,255),width=int(1.2*u))
    return im.resize((n,n),Image.LANCZOS)
sizes=[256,128,64,48,32,24,16]; im={}
for s in sizes: im[s]=C.resize((s,s),Image.LANCZOS) if s>48 else small(s)
im[64]=C.resize((64,64),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1,60,0))
O=str(HERE.parents[1]/'server')+'/'
C.resize((512,512),Image.LANCZOS).save(O+'写本工房_icon.png'); im[256].save(O+'写本工房.ico',sizes=[(s,s) for s in sizes],append_images=[im[s] for s in sizes[1:]]); im[64].save(D+'fav64.png')
