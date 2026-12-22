#!/usr/bin/env python3
"""Publica la lista oficial cada vez que la copias.

1. Deja esto abierto en la Terminal:  cd ~/Documents/mi-gordo && python3 tools/vigilar_portapapeles.py
2. Abre la lista oficial en el navegador, Cmd+A, Cmd+C.
3. El programa lo ve, lo convierte y lo sube a GitHub. La web se actualiza para todos en un minuto.

Ignora cualquier otra cosa que copies. Se para con Ctrl+C o a las 15:00.
"""
import json, subprocess, time
from datetime import datetime
from pathlib import Path

SALIDA = Path('data/resultados.json')
TIPOS = {40000000: 'primero', 12500000: 'segundo', 5000000: 'tercero', 2000000: 'cuarto', 600000: 'quinto', 10000: 'pedrea'}
LISTA = 'https://www.loteriasyapuestas.es/servicios/premioDecimoProvisionalWeb?idsorteo=1332409102'


def lista_oficial(texto):
    if '"compruebe"' not in texto or '"drawIdSorteo"' not in texto:
        return None
    try:
        return json.loads(texto[texto.index('{'):texto.rindex('}') + 1])
    except ValueError:
        return None


def convertir(d):
    out = {'primero': None, 'segundo': None, 'tercero': None, 'cuartos': [], 'quintos': [], 'pedrea': []}
    for c in d.get('compruebe') or []:
        tipo = TIPOS.get(int(c.get('prize') or 0))
        if not tipo:
            continue
        n = ''.join(ch for ch in str(c.get('decimo', '')) if ch.isdigit())[-5:].zfill(5)
        if tipo in ('cuarto', 'quinto'):
            if n not in out[tipo + 's']:
                out[tipo + 's'].append(n)
        elif tipo == 'pedrea':
            out['pedrea'].append(n)
        else:
            out[tipo] = n
    out['pedrea'] = sorted(set(out['pedrea']))
    out['total'] = len(d.get('compruebe') or [])
    out['hora'] = int(time.time() * 1000)
    return out


def git(*args):
    return subprocess.run(['git', *args], capture_output=True, text=True)


def sincronizar():
    """Deja la copia local igual que GitHub (esta carpeta solo se usa para publicar)."""
    git('rebase', '--abort')
    git('merge', '--abort')
    git('fetch', 'origin', 'main')
    git('checkout', '-f', 'main')
    git('reset', '--hard', 'origin/main')


def publicar(datos):
    ultimo = ''
    for _ in range(3):
        sincronizar()
        SALIDA.write_text(json.dumps(datos, ensure_ascii=False))
        git('add', str(SALIDA))
        if git('diff', '--cached', '--quiet').returncode == 0:
            return 'sin cambios'
        git('commit', '-m', f"Resultados: {datos['total']} premios")
        p = git('push', 'origin', 'HEAD:main')
        if p.returncode == 0:
            return 'subido'
        ultimo = p.stderr.strip()[:200]
        time.sleep(2)
    return 'ERROR al subir: ' + ultimo


def main():
    sincronizar()
    print('Listo. Copia la lista oficial (Cmd+A, Cmd+C) cuando quieras actualizar:')
    print(' ', LISTA)
    subprocess.run(['open', LISTA])
    visto = subprocess.run(['pbpaste'], capture_output=True, text=True).stdout
    while datetime.now().hour < 15:
        time.sleep(1)
        texto = subprocess.run(['pbpaste'], capture_output=True, text=True).stdout
        if texto == visto:
            continue
        visto = texto
        d = lista_oficial(texto)
        if not d:
            continue
        datos = convertir(d)
        res = publicar(datos)
        print(f"{datetime.now():%H:%M:%S}  {datos['total']} premios, {len(datos['pedrea'])} de pedrea -> {res}")
        if len(datos['pedrea']) >= 1794 and len(datos['quintos']) >= 8 and datos['primero']:
            print('Lista completa. ¡Ya está todo!')
            return
    print('Son las 15:00, paro.')


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        print('\nParado.')
