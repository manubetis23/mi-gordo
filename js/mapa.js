// Mapa de dónde se han vendido los premios grandes (Leaflet + OpenStreetMap).
(function (root) {
  let mapa, capa;
  const marcadores = new Map(); // clave premio -> [marker]
  const CACHE = 'geo.v1';
  const geoCache = JSON.parse(localStorage.getItem(CACHE) || '{}');
  let colaGeo = Promise.resolve();

  function iniciar(id) {
    if (!root.L) return;
    mapa = L.map(id, { scrollWheelZoom: false }).setView([39.6, -4.5], 5);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap &copy; CARTO', subdomains: 'abcd',
    }).addTo(mapa);
    capa = L.layerGroup().addTo(mapa);
  }

  // Nominatim pide como mucho una consulta por segundo: van en cola y se guardan en caché.
  function geocodificar(lugar) {
    const q = [lugar.localidad, lugar.provincia, 'España'].filter(Boolean).join(', ');
    if (geoCache[q]) return Promise.resolve(geoCache[q]);
    const p = colaGeo.then(async () => {
      if (geoCache[q]) return geoCache[q];
      const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=es&q=' + encodeURIComponent(q));
      const d = await r.json();
      await new Promise((ok) => setTimeout(ok, 1100));
      if (!d[0]) return null;
      geoCache[q] = [Number(d[0].lat), Number(d[0].lon)];
      localStorage.setItem(CACHE, JSON.stringify(geoCache));
      return geoCache[q];
    });
    colaGeo = p.catch(() => {});
    return p.catch(() => null);
  }

  const estilo = (activo) => ({
    radius: activo ? 11 : 7,
    color: activo ? '#8a6100' : '#b3261e',
    fillColor: activo ? '#f2b705' : '#b3261e',
    fillOpacity: activo ? 0.95 : 0.55,
    weight: activo ? 3 : 1,
  });

  // premios: [{ clave, nombre, numero, lugares:[{localidad, provincia, administracion, lat, lon}] }]
  let firma = '';
  let pintadas = 0;
  async function pintar(premios) {
    if (!mapa) return;
    const nueva = JSON.stringify(premios.map((p) => [p.clave, p.lugares]));
    if (nueva === firma) return;
    firma = nueva;
    const turno = ++pintadas;
    capa.clearLayers();
    marcadores.clear();
    for (const p of premios) {
      const lista = [];
      marcadores.set(p.clave, lista);
      for (const l of p.lugares || []) {
        const pos = l.lat && l.lon ? [l.lat, l.lon] : await geocodificar(l);
        if (turno !== pintadas) return; // ha llegado una versión más nueva mientras se buscaba
        if (!pos) continue;
        const m = L.circleMarker(pos, estilo(false)).addTo(capa);
        const div = document.createElement('div');
        const t = document.createElement('strong');
        t.textContent = `${p.nombre} · ${p.numero}`;
        const d = document.createElement('div');
        d.textContent = [l.administracion, l.localidad, l.provincia].filter(Boolean).join(' · ');
        div.append(t, d);
        m.bindPopup(div);
        lista.push(m);
      }
    }
    if (seleccion) resaltar(seleccion);
  }

  let seleccion = null;
  function resaltar(clave) {
    seleccion = clave;
    if (!mapa) return;
    marcadores.forEach((lista, k) => lista.forEach((m) => {
      m.setStyle(estilo(k === clave));
      if (k === clave) m.bringToFront();
    }));
    const lista = marcadores.get(clave) || [];
    if (lista.length) {
      mapa.flyToBounds(L.featureGroup(lista).getBounds().pad(0.6), { maxZoom: 8, duration: 0.8 });
      if (lista.length === 1) lista[0].openPopup();
    }
    return lista.length;
  }

  root.Mapa = { iniciar, pintar, resaltar };
})(window);
