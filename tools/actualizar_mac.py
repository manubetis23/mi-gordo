#!/usr/bin/env python3
"""Lee la lista provisional oficial de la Lotería de Navidad una vez por minuto
y la sube al repositorio, para que la web se actualice sola.

Uso (desde la carpeta del repositorio):  caffeinate -i python3 tools/actualizar_mac.py
Para pararlo: Ctrl+C. Se para solo cuando la lista está completa o a las 15:00.
"""
import json, subprocess, sys, time, urllib.request
from datetime import datetime
from pathlib import Path

ID = '1332409102'  # Navidad 2026. El Niño 2027: 1333909001
URL = f'https://www.loteriasyapuestas.es/servicios/premioDecimoProvisionalWeb?idsorteo={ID}'
SALIDA = Path('data/resultados.json')
TIPOS = {40000000: 'primero', 12500000: 'segundo', 5000000: 'tercero', 2000000: 'cuarto', 600000: 'quinto', 10000: 'pedrea'}
INTERVALO = 60
HORA_FIN = 15


def leer():
    req = urllib.request.Request(URL, headers={'User-Agent': 'mi-gordo/1.0 (web personal de decimos)', 'Accept': 'application/json'})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode('utf-8'))


def convertir(d):
    out = {'primero': None, 'segundo': None, 'tercero': None, 'cuartos': [], 'quintos': [], 'pedrea': []}
    for c in d.get('compruebe') or []:
        tipo = TIPOS.get(int(c.get('prize') or 0))
        if not tipo:
            continue
        n = ''.join(ch for ch in str(c.get('decimo', '')) if ch.isdigit())[-5:].zfill(5)
        if tipo in ('cuarto', 'quinto'):
            lista = out[tipo + 's']
            if n not in lista:
                lista.append(n)
        elif tipo == 'pedrea':
            out['pedrea'].append(n)
        else:
            out[tipo] = n
    out['pedrea'] = sorted(set(out['pedrea']))
    out['total'] = len(d.get('compruebe') or [])
    return out


def git(*args):
    return subprocess.run(['git', *args], capture_output=True, text=True)


def subir(datos):
    SALIDA.parent.mkdir(exist_ok=True)
    SALIDA.write_text(json.dumps(datos, ensure_ascii=False))
    git('add', str(SALIDA))
    if git('diff', '--cached', '--quiet').returncode == 0:
        return False
    git('commit', '-m', f"Resultados: {datos['total']} premios")
    p = git('push')
    if p.returncode != 0:
        git('pull', '--rebase')
        p = git('push')
    if p.returncode != 0:
        print('  No he podido subirlo:', p.stderr.strip()[:200])
    return p.returncode == 0


def main():
    previo = None
    fallos = 0
    while datetime.now().hour < HORA_FIN:
        ahora = datetime.now().strftime('%H:%M:%S')
        try:
            datos = convertir(leer())
            fallos = 0
            clave = json.dumps(datos, sort_keys=True)
            if clave != previo:
                datos['hora'] = int(time.time() * 1000)
                ok = subir(datos)
                previo = clave if ok else previo
                print(f'{ahora}  {datos["total"]} premios, {len(datos["pedrea"])} de pedrea' + ('  -> subido' if ok else ''))
            else:
                print(f'{ahora}  sin cambios ({datos["total"]} premios)')
            if len(datos['pedrea']) >= 1794 and len(datos['quintos']) >= 8 and datos['primero']:
                print('Lista completa. Fin.')
                return
        except Exception as e:  # red, bloqueo o respuesta rara: se reintenta
            fallos += 1
            print(f'{ahora}  error leyendo la lista oficial: {e}')
            if fallos >= 5:
                print('Cinco fallos seguidos: paro para no insistir.')
                sys.exit(1)
        time.sleep(INTERVALO)


if __name__ == '__main__':
    main()
