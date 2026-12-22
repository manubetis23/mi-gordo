// Fuente oficial: Loterías y Apuestas del Estado (SELAE).
// El listado provisional en directo está en premioDecimoProvisionalWeb. Ese servidor no deja que
// otras webs (ni un archivo abierto en local) lo lean directamente, así que se intenta y, si falla,
// la persona abre el enlace, copia el texto y lo pega en la web.
(function (root) {
  const ID_NAVIDAD_2026 = '1332409102';
  const urlOficial = (id = ID_NAVIDAD_2026) =>
    `https://www.loteriasyapuestas.es/servicios/premioDecimoProvisionalWeb?idsorteo=${id}`;

  // Importes en céntimos por décimo que da la fuente oficial -> tipo de premio
  const TIPOS = { 40000000: 'primero', 12500000: 'segundo', 5000000: 'tercero', 2000000: 'cuarto', 600000: 'quinto', 10000: 'pedrea' };

  const n5 = (v) => {
    const s = String(v == null ? '' : v).replace(/\D/g, '');
    return s ? s.slice(-5).padStart(5, '0') : null;
  };

  // Convierte el JSON oficial (objeto o texto pegado) en { primero, segundo, tercero, cuartos, quintos, pedrea }
  function parseOficial(entrada) {
    let d = entrada;
    if (typeof d === 'string') {
      const t = d.trim();
      const i = t.indexOf('{');
      const j = t.lastIndexOf('}');
      if (i < 0 || j < i) throw new Error('No encuentro datos en el texto pegado');
      d = JSON.parse(t.slice(i, j + 1));
    }
    const lista = Array.isArray(d.compruebe) ? d.compruebe : [];
    if (!lista.length && !d.drawIdSorteo) throw new Error('El texto no parece la lista oficial');
    const r = { primero: null, segundo: null, tercero: null, cuartos: [], quintos: [], pedrea: [], total: lista.length };
    for (const c of lista) {
      const num = n5(c.decimo);
      const tipo = TIPOS[Number(c.prize)];
      if (!num || !tipo) continue;
      if (tipo === 'cuarto') r.cuartos.push(num);
      else if (tipo === 'quinto') r.quintos.push(num);
      else if (tipo === 'pedrea') r.pedrea.push(num);
      else r[tipo] = num;
    }
    r.cuartos = [...new Set(r.cuartos)];
    r.quintos = [...new Set(r.quintos)];
    r.pedrea = [...new Set(r.pedrea)];
    return r;
  }

  // Datos que sube el programa del Mac al repositorio de GitHub.
  const REPO = 'manubetis23/mi-gordo';
  const conTiempo = async (url, opciones = {}) => {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 8000);
    try { return await fetch(url, { cache: 'no-store', ...opciones, signal: ctl.signal }); }
    finally { clearTimeout(t); }
  };
  const valido = (d) => d && Array.isArray(d.pedrea) && typeof d.total === 'number';
  // El archivo puede tener nuestro formato o el texto oficial pegado tal cual desde la web de Loterías.
  const leerTexto = (t) => {
    const i = t.indexOf('{');
    const d = JSON.parse(t.slice(i, t.lastIndexOf('}') + 1));
    return d.compruebe ? parseOficial(d) : d;
  };

  let pausaApi = 0;
  async function intentarDirecto() {
    // 1) API de GitHub: al día al momento. Permite 60 consultas por hora por conexión (una casa entera
    //    comparte conexión), así que si se agota se usa el archivo de la web durante 10 minutos.
    if (Date.now() > pausaApi) {
      try {
        const r = await conTiempo(`https://api.github.com/repos/${REPO}/contents/data/resultados.json?ref=main&_=${Date.now()}`, { headers: { Accept: 'application/vnd.github.raw+json' } });
        if (r.ok) { const d = leerTexto(await r.text()); if (valido(d)) return d; }
        else if (r.status === 403 || r.status === 429) pausaApi = Date.now() + 10 * 60000;
      } catch {}
    }
    // 2) El archivo publicado junto a la web (GitHub Pages puede tardar unos minutos más)
    if (location.protocol.startsWith('http')) {
      try {
        const r = await conTiempo('data/resultados.json?_=' + Date.now());
        if (r.ok) { const d = leerTexto(await r.text()); if (valido(d)) return d; }
      } catch {}
    }
    // 3) La lista oficial directamente (solo si el navegador lo permite)
    try {
      const r = await conTiempo(urlOficial() + '&_=' + Date.now());
      if (r.ok) return parseOficial(await r.json());
    } catch {}
    return null;
  }

  // Dónde se ha vendido cada premio grande: data/lugares.json  { "46081": ["Madrid", "Manises (Valencia)"] }
  async function lugaresCompartidos() {
    const urls = [`https://api.github.com/repos/${REPO}/contents/data/lugares.json?ref=main&_=${Date.now()}`];
    if (location.protocol.startsWith('http')) urls.unshift('data/lugares.json?_=' + Date.now());
    for (const u of urls) {
      try {
        const r = await conTiempo(u, u.includes('api.github') ? { headers: { Accept: 'application/vnd.github.raw+json' } } : {});
        if (!r.ok) continue;
        const d = JSON.parse(await r.text());
        const out = {};
        for (const [num, lista] of Object.entries(d)) {
          out[String(num).padStart(5, '0')] = (lista || []).map((s) => {
            if (typeof s !== 'string') return s;
            const m = s.match(/^(.*?)\s*\((.*)\)\s*$/);
            return m ? { localidad: m[1], provincia: m[2] } : { localidad: s, provincia: s };
          });
        }
        return out;
      } catch {}
    }
    return null;
  }

  root.Fuente = { urlOficial, parseOficial, intentarDirecto, lugaresCompartidos };
})(window);
