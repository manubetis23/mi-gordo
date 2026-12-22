// Mapa de dónde se han vendido los premios grandes.
// Dibuja España y sus provincias desde vendor/provincias.js (sin depender de servicios de mapas).
// Canarias se muestra desplazada junto a la península, como en los mapas de la tele.
(function (root) {
  let mapa, capaProv, capaPuntos;
  const marcadores = new Map(); // clave premio -> [{ marker, prov }]
  const CACHE = 'geo.v1';
  const geoCache = JSON.parse(localStorage.getItem(CACHE) || '{}');
  let colaGeo = Promise.resolve();

  const CANARIAS = ['Las Palmas', 'Santa Cruz de Tenerife'];
  const DESPLAZA = [5, 6]; // grados de longitud y latitud
  const esCanarias = (lat, lon) => lat < 30.5 && lon < -12;
  const aPantalla = (lat, lon) => (esCanarias(lat, lon) ? [lat + DESPLAZA[1], lon + DESPLAZA[0]] : [lat, lon]);

  const BASE = { color: '#c9c1b4', weight: 0.8, fillColor: '#fbf9f5', fillOpacity: 1 };
  const LUZ = { color: '#8a6100', weight: 1.5, fillColor: '#f6cf55', fillOpacity: 1 };

  function iniciar(id) {
    if (!root.L || !root.PROVINCIAS) return;
    mapa = L.map(id, { scrollWheelZoom: false, zoomSnap: 0.25, attributionControl: false }).setView([38.5, -4], 5);
    const datos = JSON.parse(JSON.stringify(root.PROVINCIAS));
    datos.features = datos.features.filter((f) => !/Gibraltar/.test(f.properties.n));
    for (const f of datos.features) {
      if (!CANARIAS.includes(f.properties.n)) continue;
      const mover = (c) => (typeof c[0] === 'number' ? [c[0] + DESPLAZA[0], c[1] + DESPLAZA[1]] : c.map(mover));
      f.geometry.coordinates = mover(f.geometry.coordinates);
    }
    capaProv = L.geoJSON(datos, { style: () => BASE, interactive: false }).addTo(mapa);
    // recuadro de Canarias
    L.rectangle([[27.4 + DESPLAZA[1], -18.4 + DESPLAZA[0]], [29.6 + DESPLAZA[1], -13.2 + DESPLAZA[0]]], { color: '#c9c1b4', weight: 1, fill: false, interactive: false }).addTo(mapa);
    capaPuntos = L.layerGroup().addTo(mapa);
    L.control.attribution({ prefix: false }).addAttribution('Provincias: es-atlas').addTo(mapa);
    encuadrar();
    window.addEventListener('resize', () => { if (!seleccion) encuadrar(); });
  }
  const encuadrar = () => mapa.fitBounds(capaProv.getBounds(), { padding: [6, 6] });

  // Provincia que contiene un punto (en coordenadas de pantalla).
  function dentro(pt, anillo) {
    let c = false;
    for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
      const [xi, yi] = anillo[i], [xj, yj] = anillo[j];
      if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function provinciaDe(lat, lon) {
    let encontrada = null;
    capaProv.eachLayer((capa) => {
      if (encontrada) return;
      const g = capa.feature.geometry;
      const polis = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
      if (polis.some((p) => dentro([lon, lat], p[0]) && !p.slice(1).some((h) => dentro([lon, lat], h)))) encontrada = capa;
    });
    return encontrada;
  }

  // Si un lugar no trae coordenadas se buscan en OpenStreetMap (una por segundo, con caché).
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
    radius: activo ? 8 : 5,
    color: activo ? '#5c3f00' : '#ffffff',
    fillColor: activo ? '#b3261e' : '#b3261e',
    fillOpacity: activo ? 1 : 0.75,
    weight: activo ? 2.5 : 1.5,
  });

  // premios: [{ clave, nombre, numero, lugares:[{localidad, provincia, administracion, lat, lon}] }]
  let firma = '';
  let pintadas = 0;
  async function pintar(premios) {
    if (!mapa) return;
    const nueva = JSON.stringify(premios.map((p) => [p.clave, p.numero, p.lugares]));
    if (nueva === firma) return;
    firma = nueva;
    const turno = ++pintadas;
    capaPuntos.clearLayers();
    marcadores.clear();
    for (const p of premios) {
      const lista = [];
      marcadores.set(p.clave, lista);
      for (const l of p.lugares || []) {
        const pos = l.lat && l.lon ? [l.lat, l.lon] : await geocodificar(l);
        if (turno !== pintadas) return; // ha llegado una versión más nueva mientras se buscaba
        if (!pos) continue;
        const enPantalla = aPantalla(pos[0], pos[1]);
        const m = L.circleMarker(enPantalla, estilo(false)).addTo(capaPuntos);
        const div = document.createElement('div');
        const t = document.createElement('strong');
        t.textContent = `${p.nombre} · ${p.numero}`;
        const d = document.createElement('div');
        d.textContent = [l.administracion, l.localidad, l.provincia].filter(Boolean).join(' · ');
        div.append(t, d);
        m.bindPopup(div);
        lista.push({ marker: m, prov: provinciaDe(enPantalla[0], enPantalla[1]) });
      }
    }
    if (seleccion) resaltar(seleccion, false);
  }

  let seleccion = null;
  function resaltar(clave, mover = true) {
    seleccion = clave;
    if (!mapa) return 0;
    capaProv.setStyle(BASE);
    marcadores.forEach((lista, k) => lista.forEach(({ marker }) => marker.setStyle(estilo(k === clave))));
    const lista = marcadores.get(clave) || [];
    lista.forEach(({ prov }) => prov && prov.setStyle(LUZ));
    lista.forEach(({ marker }) => marker.bringToFront());
    if (mover) {
      if (lista.length) mapa.flyToBounds(L.featureGroup(lista.map((x) => x.marker)).getBounds().pad(0.5), { maxZoom: 7, duration: 0.7 });
      else encuadrar();
    }
    return lista.length;
  }

  root.Mapa = { iniciar, pintar, resaltar };
})(window);
