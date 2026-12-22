# Mi gordo

Guarda todos tus décimos de la Lotería de Navidad una vez y mira en directo cuáles tienen premio y cuánto cobras.

- Web: https://manubetis23.github.io/mi-gordo/
- Los décimos se guardan solo en el navegador de cada persona.
- Durante el sorteo, `tools/actualizar_mac.py` lee la lista provisional oficial una vez por minuto desde un ordenador de casa y la sube a `data/resultados.json`.
- `tools/empaquetar.py` genera `mis-decimos.html`, la versión en un solo archivo.
