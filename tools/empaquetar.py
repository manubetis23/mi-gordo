# Junta index.html, CSS y JS en un único archivo: mis-decimos.html
import re, pathlib, sys
raiz = pathlib.Path(__file__).resolve().parent.parent
html = (raiz / 'index.html').read_text(encoding='utf-8')
def css(m):
    return '<style>\n' + (raiz / m.group(1).split('?')[0]).read_text(encoding='utf-8') + '\n</style>'
def js(m):
    codigo = (raiz / m.group(1).split('?')[0]).read_text(encoding='utf-8').replace('</script', '<\\/script')
    return '<script>\n' + codigo + '\n</script>'
html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', css, html)
html = re.sub(r'<script src="([^"]+)"></script>', js, html)
salida = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else raiz / 'mis-decimos.html'
salida.write_text(html, encoding='utf-8')
print(salida, len(html))
