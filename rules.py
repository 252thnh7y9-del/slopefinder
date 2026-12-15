# Build dist/rules.html from rules.md. pip install markdown; python3 rules.py
import markdown,re
body=markdown.markdown(open('rules.md').read())
body=re.sub(r'<a href="(https?:[^"]+)"',r'<a href="\1" target="_blank" rel="noopener"',body)
# Heading ids such as #carlsbad and #san-diego-county-government let the map popup link to a section.
slug=lambda t:re.sub(r'[^a-z0-9]+','-',re.sub(r'^\d+\.\s*','',t).lower()).strip('-')
body=re.sub(r'<(h[23])>([^<]*)</h[23]>',lambda m:'<%s id="%s">%s</%s>'%(m[1],slug(m[2]),m[2],m[1]),body)
page='''<!doctype html>
<html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>RC aircraft rules · Slope Finder</title>
<style>
body{margin:0;font:16px/1.6 system-ui;color:#172e2c;background:#fafaf5}
main{max-width:760px;margin:0 auto;padding:24px 20px 60px}
h1{letter-spacing:-1px;font-size:30px;line-height:1.2;margin:16px 0 8px}
h2{font-size:22px;margin:36px 0 8px;padding-top:16px;border-top:1px solid #ccd7cf}
h3{font-size:18px;margin:24px 0 6px}
a{color:#066555}li{margin:6px 0}
.back{display:inline-block;font-weight:bold;text-decoration:none}
</style>
<main><a class=back href="./">← Back to Slope Finder</a>
'''+body+'''
</main></html>
'''
open('dist/rules.html','w').write(page)
