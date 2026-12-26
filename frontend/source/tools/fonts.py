# 字体子集：python3 tools/fonts.py 放原字体的目录（NotoSansSC.ttf、NotoSerifSC.ttf，可变字重）
import subprocess,sys,os,re,glob,tempfile
S=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/';RAW=sys.argv[1].rstrip('/')+'/'
t=''.join(open(f,encoding='utf8').read() for f in glob.glob(S+'src/*.js')+glob.glob(S+'web/*.js')+glob.glob(S+'web/*.html')+glob.glob(S+'web/*.json'))
c=''.join(sorted(set(x for x in t if ord(x)>0x7f)|set(map(chr,range(32,127)))));D=tempfile.mkdtemp()+'/'
for src,out,ax in (('NotoSansSC.ttf','ui','wght=400:900'),('NotoSerifSC.ttf','serif','wght=900')):
    sm=D+out+'-s.ttf';tm=D+out+'-v.ttf';F='--name-IDs=0,1,2,13,14'
    subprocess.check_call([sys.executable,'-m','fontTools.subset',RAW+src,'--text='+c,'--layout-features=','--no-hinting',F,'--output-file='+sm])
    subprocess.check_call([sys.executable,'-m','fontTools.varLib.instancer',sm,ax,'-o',tm],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    subprocess.check_call([sys.executable,'-m','fontTools.subset',tm,'--text='+c,'--flavor=woff2','--layout-features=',F,'--output-file='+S+f'public/fonts/{out}.woff2'])
    print(out,os.path.getsize(S+f'public/fonts/{out}.woff2')//1024,'KB',len(c),'字')
