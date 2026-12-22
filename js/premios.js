// Motor de cálculo de premios. Sin dependencias: funciona en el navegador y en Node.
// Importes por DÉCIMO (20 €) del Sorteo Extraordinario de Navidad.
(function (root) {
  const NAVIDAD = {
    id: 'navidad',
    nombre: 'Lotería de Navidad',
    precioDecimo: 20,
    importes: {
      primero: 400000,
      segundo: 125000,
      tercero: 50000,
      cuarto: 20000,
      quinto: 6000,
      pedrea: 100,
      aproxPrimero: 2000,
      aproxSegundo: 1250,
      aproxTercero: 960,
      centena: 100,
      terminacion: 100,
      reintegro: 20,
    },
  };

  // Hacienda: exentos los primeros 40.000 € por décimo (proporcional si se juega una parte).
  const EXENTO_POR_DECIMO = 40000;
  const RETENCION = 0.2;

  const pad = (n) => String(n).padStart(5, '0');
  const valido = (n) => typeof n === 'string' && /^\d{5}$/.test(n);
  const norm = (n) => {
    if (n === null || n === undefined || n === '' || Number(n) < 0) return null;
    const s = pad(String(n).replace(/\D/g, ''));
    return valido(s) ? s : null;
  };

  function vecinos(n) {
    const v = Number(n);
    return [pad((v + 99999) % 100000), pad((v + 1) % 100000)];
  }
  const mismaCentena = (a, b) => a.slice(0, 3) === b.slice(0, 3) && a !== b;
  const mismaTerminacion = (a, b) => a.slice(3) === b.slice(3) && a !== b;

  // resultados: { primero, segundo, tercero, cuartos:[], quintos:[], pedrea:[] }
  // Devuelve { total, conceptos:[{concepto, importe}] } por décimo entero.
  function premioPorDecimo(numero, resultados, sorteo = NAVIDAD) {
    const n = norm(numero);
    const I = sorteo.importes;
    const conceptos = [];
    if (!n || !resultados) return { total: 0, conceptos };
    const r = {
      primero: norm(resultados.primero),
      segundo: norm(resultados.segundo),
      tercero: norm(resultados.tercero),
      cuartos: (resultados.cuartos || []).map(norm).filter(Boolean),
      quintos: (resultados.quintos || []).map(norm).filter(Boolean),
      pedrea: new Set((resultados.pedrea || []).map(norm).filter(Boolean)),
    };
    const add = (concepto, importe) => conceptos.push({ concepto, importe });

    if (n === r.primero) add('1er premio (El Gordo)', I.primero);
    if (n === r.segundo) add('2º premio', I.segundo);
    if (n === r.tercero) add('3er premio', I.tercero);
    if (r.cuartos.includes(n)) add('4º premio', I.cuarto);
    if (r.quintos.includes(n)) add('5º premio', I.quinto);
    if (r.pedrea.has(n)) add('Pedrea', I.pedrea);

    if (r.primero && vecinos(r.primero).includes(n)) add('Aproximación al 1er premio', I.aproxPrimero);
    if (r.segundo && vecinos(r.segundo).includes(n)) add('Aproximación al 2º premio', I.aproxSegundo);
    if (r.tercero && vecinos(r.tercero).includes(n)) add('Aproximación al 3er premio', I.aproxTercero);

    if (r.primero && mismaCentena(n, r.primero)) add('Centena del 1er premio', I.centena);
    if (r.segundo && mismaCentena(n, r.segundo)) add('Centena del 2º premio', I.centena);
    if (r.tercero && mismaCentena(n, r.tercero)) add('Centena del 3er premio', I.centena);
    r.cuartos.forEach((c) => { if (mismaCentena(n, c)) add('Centena de un 4º premio', I.centena); });

    if (r.primero && mismaTerminacion(n, r.primero)) add('Dos últimas cifras del 1er premio', I.terminacion);
    if (r.segundo && mismaTerminacion(n, r.segundo)) add('Dos últimas cifras del 2º premio', I.terminacion);
    if (r.tercero && mismaTerminacion(n, r.tercero)) add('Dos últimas cifras del 3er premio', I.terminacion);

    if (r.primero && n !== r.primero && n.slice(4) === r.primero.slice(4)) add('Reintegro', I.reintegro);

    return { total: conceptos.reduce((s, c) => s + c.importe, 0), conceptos };
  }

  // Parte de un décimo que juega una entrada (1 = décimo entero).
  function fraccion(entrada, sorteo = NAVIDAD) {
    if (entrada.modo === 'participacion') return (Number(entrada.juega) || 0) / sorteo.precioDecimo;
    return Number(entrada.cantidad) || 0;
  }

  function neto(bruto, fr) {
    const exento = EXENTO_POR_DECIMO * fr;
    return bruto - Math.max(0, bruto - exento) * RETENCION;
  }

  root.Premios = { NAVIDAD, premioPorDecimo, fraccion, neto, norm, vecinos };
  if (typeof module !== 'undefined') module.exports = root.Premios;
})(typeof window !== 'undefined' ? window : globalThis);
