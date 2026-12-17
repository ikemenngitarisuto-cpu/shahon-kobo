# 3.1 の説明書に、差し替えた頁と 19 章を組み込む
import pypdf, sys
orig=pypdf.PdfReader('/home/claude/man/manual_31.pdf'); new=pypdf.PdfReader('/home/claude/man/m32/new.pdf')
N={1:0,2:1,5:2,11:3,22:4}
w=pypdf.PdfWriter()
for i in range(1,23):
    w.add_page(new.pages[N[i]] if i in N else orig.pages[i-1])
for j in range(5,len(new.pages)): w.add_page(new.pages[j])
w.add_metadata({'/Title':'写本工房 取扱説明書','/Subject':'写本工房 3.2'})
w.compress_identical_objects(remove_identicals=True, remove_orphans=True)
out='/home/claude/man/m32/写本工房_取扱説明書.pdf'
with open(out,'wb') as f: w.write(f)
print('pages', len(pypdf.PdfReader(out).pages))
