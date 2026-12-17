# 元の頁と新しい頁の、字の行の上端と罫の位置を並べて比べる
import pdfplumber, logging, collections, sys
logging.disable(logging.WARNING)
orig=pdfplumber.open('/home/claude/man/manual_31.pdf'); new=pdfplumber.open(sys.argv[1])
pairs=[int(x) for x in sys.argv[2].split(',')]
for i,pno in enumerate(pairs):
    for tag,pg in (('orig',orig.pages[pno-1]),('new ',new.pages[i])):
        lines=collections.OrderedDict()
        for ch in pg.chars: lines.setdefault(round(ch['top'],1),[]).append(ch)
        ls=[(k, ''.join(c['text'] for c in v)[:14], round(v[0]['size'],1), round(v[0]['x0'],1)) for k,v in lines.items()]
        print(pno, tag, ls[:26])
        ys=sorted(set(round(r['top'],1) for r in pg.rects if r['height']<1.2 and r['width']<500))
        print('     rules', ys[:14])
        print('     imgs', [(round(im['x0'],1),round(im['top'],1),round(im['width'],1),round(im['height'],1)) for im in pg.images][:8])
