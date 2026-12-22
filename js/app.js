(function () {
  const { premioPorDecimo, fraccion, neto, norm, NAVIDAD } = window.Premios;
  const $ = (s) => document.querySelector(s);
  const CLAVE = 'decimos.v1';
  const CLAVE_MANUAL = 'manual.v1';
  const euros = (n, dec = false) => n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always', minimumFractionDigits: dec ? 2 : 0, maximumFractionDigits: 2 });
  const num = (n) => n.toLocaleString('es-ES', { maximumFractionDigits: 2, useGrouping: 'always' });

  // ---------- Estado ----------
  let decimos = cargar(CLAVE, []);
  let manual = cargar(CLAVE_MANUAL, {});
  let filtro = 'todos';
  let editando = null;
  let resultados = null;     // números premiados combinados
  let oficial = {};          // numero -> premio por décimo según la fuente en directo
  let estado = { codigo: null, texto: 'Esperando resultados' };
  let lugares = {};          // clave premio -> [lugares]
  let yaPremiados = new Set();

  function cargar(k, def) { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } }
  function guardar() { localStorage.setItem(CLAVE, JSON.stringify(decimos)); }
  const uid = () => Math.random().toString(36).slice(2, 10);

  // ---------- Formulario ----------
  const form = $('#form');
  const modo = () => form.querySelector('input[name=modo]:checked').value;
  function mostrarModo() {
    const p = modo() === 'participacion';
    document.querySelectorAll('.solo-decimo').forEach((e) => (e.hidden = p));
    document.querySelectorAll('.solo-participacion').forEach((e) => (e.hidden = !p));
  }
  form.querySelectorAll('input[name=modo]').forEach((r) => r.addEventListener('change', mostrarModo));
  form.querySelectorAll('.contador button').forEach((b) => b.addEventListener('click', () => {
    const i = $('#f-cantidad');
    i.value = Math.max(0.5, Math.round(((Number(i.value) || 0) + Number(b.dataset.paso)) * 10) / 10);
  }));
  $('#f-numero').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 5); });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const numero = norm($('#f-numero').value);
    if (!numero) return $('#f-numero').focus();
    const entrada = {
      id: editando || uid(),
      numero,
      modo: modo(),
      cantidad: Math.max(0.1, Number($('#f-cantidad').value) || 1),
      juega: Math.max(0.1, Number($('#f-juega').value) || 0),
      pagado: Math.max(0, Number($('#f-pagado').value) || 0),
      etiqueta: $('#f-etiqueta').value.trim(),
    };
    if (editando) decimos = decimos.map((d) => (d.id === editando ? entrada : d));
    else decimos.unshift(entrada);
    editando = null;
    form.querySelector('[type=submit]').textContent = 'Añadir';
    $('#f-numero').value = ''; $('#f-etiqueta').value = '';
    guardar(); pintar(); consultarNumeros([numero]);
    $('#f-numero').focus();
  });

  $('#b-varios').addEventListener('click', () => {
    const nums = ($('#f-varios').value.match(/\d{1,5}/g) || []).map(norm).filter(Boolean);
    nums.forEach((numero) => decimos.unshift({ id: uid(), numero, modo: 'decimo', cantidad: 1, juega: 0, pagado: 0, etiqueta: '' }));
    $('#f-varios').value = '';
    guardar(); pintar(); consultarNumeros(nums);
  });

  function editar(d) {
    editando = d.id;
    $('#f-numero').value = d.numero;
    form.querySelector(`input[name=modo][value=${d.modo}]`).checked = true;
    $('#f-cantidad').value = d.cantidad; $('#f-juega').value = d.juega; $('#f-pagado').value = d.pagado;
    $('#f-etiqueta').value = d.etiqueta || '';
    mostrarModo();
    form.querySelector('[type=submit]').textContent = 'Guardar cambios';
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  document.querySelectorAll('.filtros button').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.filtros button').forEach((x) => x.classList.toggle('activo', x === b));
    filtro = b.dataset.filtro; pintarLista();
  }));

  // ---------- Cálculo ----------
  function calcular(d) {
    const calc = premioPorDecimo(d.numero, resultados);
    let porDecimo = calc.total;
    const conceptos = [...calc.conceptos];
    const of = oficial[d.numero];
    if (of !== undefined && of > porDecimo) {
      conceptos.push({ concepto: porDecimo ? 'Otros premios' : 'Pedrea / otros premios', importe: of - porDecimo });
      porDecimo = of;
    }
    const fr = fraccion(d);
    const bruto = porDecimo * fr;
    return { porDecimo, conceptos, fr, bruto, neto: neto(bruto, fr), coste: d.modo === 'participacion' ? d.pagado : fr * NAVIDAD.precioDecimo };
  }
  const hayResultados = () => resultados && (resultados.primero || resultados.segundo || resultados.tercero || (resultados.pedrea || []).length);

  // ---------- Pintar ----------
  function pintar() { pintarLista(); pintarResumen(); pintarPremios(); pintarPedrea(); }

  function textoModo(d, fr) {
    if (d.modo === 'participacion') return `Participación: juegas ${euros(d.juega, true)} (pagaste ${euros(d.pagado, true)})`;
    if (fr === 1) return '1 décimo';
    if (fr === 0.5) return 'Medio décimo';
    return `${num(fr)} décimos`;
  }

  function pintarLista() {
    const cont = $('#lista');
    cont.textContent = '';
    $('#vacio').hidden = decimos.length > 0;
    const tpl = $('#t-decimo');
    const fin = estado.codigo >= 2;
    for (const d of decimos) {
      const c = calcular(d);
      if (filtro === 'premiados' && !c.bruto) continue;
      if (filtro === 'sin' && c.bruto) continue;
      const el = tpl.content.firstElementChild.cloneNode(true);
      el.querySelector('.num').textContent = d.numero;
      el.querySelector('.modo').textContent = textoModo(d, c.fr) + (d.etiqueta ? ` · ${d.etiqueta}` : '');
      el.querySelector('.conceptos').textContent = c.conceptos.map((x) => `${x.concepto} (${euros(x.importe)})`).join(' + ');
      const fuerte = el.querySelector('.cobro strong');
      const peque = el.querySelector('.cobro small');
      if (c.bruto) {
        fuerte.textContent = euros(c.bruto, true);
        peque.textContent = `${euros(c.porDecimo)} por décimo` + (c.neto < c.bruto ? ` · neto ${euros(c.neto, true)}` : '');
        el.classList.add('premiado');
        if (c.porDecimo >= 6000) el.classList.add('gordo');
        if (!yaPremiados.has(d.id)) { el.classList.add('nuevo'); yaPremiados.add(d.id); }
      } else {
        fuerte.textContent = hayResultados() ? (fin ? 'Sin premio' : 'Nada por ahora') : 'Pendiente';
        peque.textContent = '';
      }
      el.querySelector('.editar').addEventListener('click', () => editar(d));
      el.querySelector('.borrar').addEventListener('click', () => {
        if (!confirm(`¿Borrar el ${d.numero}?`)) return;
        decimos = decimos.filter((x) => x.id !== d.id); guardar(); pintar();
      });
      cont.appendChild(el);
    }
  }

  function pintarResumen() {
    let bruto = 0, netoT = 0, jugado = 0, premiados = 0;
    decimos.forEach((d) => { const c = calcular(d); bruto += c.bruto; netoT += c.neto; jugado += c.coste; if (c.bruto) premiados++; });
    $('#r-bruto').textContent = euros(bruto, true);
    $('#r-neto').textContent = netoT < bruto ? `Neto tras Hacienda: ${euros(netoT, true)}` : '';
    $('#r-premiados').textContent = `${premiados} de ${decimos.length}`;
    $('#r-jugado').textContent = euros(jugado, true);
    const bal = netoT - jugado;
    $('#r-balance').textContent = (bal > 0 ? '+' : '') + euros(bal, true);
    $('#r-balance').style.color = bal > 0 ? 'var(--verde)' : bal < 0 ? 'var(--rojo)' : '';
  }

  function listaPremiosGrandes() {
    const r = resultados || {};
    const I = NAVIDAD.importes;
    const filas = [
      { clave: 'primero', nombre: '1er premio', numero: r.primero, importe: I.primero },
      { clave: 'segundo', nombre: '2º premio', numero: r.segundo, importe: I.segundo },
      { clave: 'tercero', nombre: '3er premio', numero: r.tercero, importe: I.tercero },
    ];
    for (let i = 0; i < 2; i++) filas.push({ clave: 'cuarto' + (i + 1), nombre: '4º premio', numero: (r.cuartos || [])[i], importe: I.cuarto });
    for (let i = 0; i < 8; i++) filas.push({ clave: 'quinto' + (i + 1), nombre: '5º premio', numero: (r.quintos || [])[i], importe: I.quinto });
    filas.forEach((f) => { f.lugares = (f.numero && (lugares[f.numero] || lugares[f.clave])) || []; });
    return filas;
  }

  let seleccionado = null;
  function pintarPremios() {
    const tbody = $('#tabla-premios tbody');
    tbody.textContent = '';
    const mios = new Set(decimos.map((d) => d.numero));
    const filas = listaPremiosGrandes();
    for (const f of filas) {
      const tr = document.createElement('tr');
      if (f.numero && mios.has(f.numero)) tr.classList.add('mio');
      if (f.clave === seleccionado) tr.classList.add('seleccionado');
      const celdas = [f.nombre, f.numero || '—', euros(f.importe), f.lugares.map((l) => l.localidad).filter(Boolean).join(', ') || (f.numero ? 'Pendiente' : '')];
      celdas.forEach((t, i) => {
        const td = document.createElement('td');
        td.textContent = t;
        if (i === 1) td.className = f.numero ? 'n' : 'n pendiente';
        if (i === 3) td.className = 'lugar lugar-col';
        tr.appendChild(td);
      });
      tr.addEventListener('click', () => {
        seleccionado = f.clave;
        tbody.querySelectorAll('tr').forEach((x) => x.classList.toggle('seleccionado', x === tr));
        window.Mapa.resaltar(f.clave);
      });
      tbody.appendChild(tr);
    }
    window.Mapa.pintar(filas.filter((f) => f.numero && f.lugares.length));
    if (seleccionado) window.Mapa.resaltar(seleccionado, false);
  }

  function pintarPedrea() {
    const lista = [...new Set((resultados && resultados.pedrea) || [])].sort();
    const filtroP = $('#pedrea-buscar').value.replace(/\D/g, '');
    const mios = new Set(decimos.map((d) => d.numero));
    const cont = $('#pedrea');
    cont.textContent = '';
    $('#pedrea-cuenta').textContent = lista.length ? `(${lista.length} de 1.794)` : '';
    const vis = lista.filter((n) => !filtroP || n.includes(filtroP));
    if (!vis.length) {
      const p = document.createElement('div');
      p.className = 'nada';
      p.textContent = lista.length ? 'Ningún número coincide.' : 'Aún no ha salido ningún número de la pedrea.';
      cont.appendChild(p);
    }
    for (const n of vis) {
      const s = document.createElement('span');
      s.textContent = n;
      if (mios.has(n)) s.className = 'mio';
      cont.appendChild(s);
    }
  }
  $('#pedrea-buscar').addEventListener('input', pintarPedrea);

  // ---------- Plan B manual ----------
  const fm = $('#manual');
  function rellenarManual() {
    fm.primero.value = manual.primero || ''; fm.segundo.value = manual.segundo || ''; fm.tercero.value = manual.tercero || '';
    fm.cuarto1.value = (manual.cuartos || [])[0] || ''; fm.cuarto2.value = (manual.cuartos || [])[1] || '';
    fm.quintos.value = (manual.quintos || []).join(', '); fm.pedrea.value = (manual.pedrea || []).join(', ');
  }
  const lista5 = (t) => (t.match(/\d{1,5}/g) || []).map(norm).filter(Boolean);
  fm.addEventListener('submit', (e) => {
    e.preventDefault();
    manual = {
      primero: norm(fm.primero.value), segundo: norm(fm.segundo.value), tercero: norm(fm.tercero.value),
      cuartos: [fm.cuarto1.value, fm.cuarto2.value].map(norm).filter(Boolean),
      quintos: lista5(fm.quintos.value), pedrea: lista5(fm.pedrea.value),
    };
    localStorage.setItem(CLAVE_MANUAL, JSON.stringify(manual));
    combinar(); pintar();
  });
  $('#manual-borrar').addEventListener('click', () => { manual = {}; localStorage.removeItem(CLAVE_MANUAL); rellenarManual(); combinar(); pintar(); });

  // ---------- Copia de seguridad ----------
  $('#b-exportar').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, decimos }, null, 2)], { type: 'application/json' }));
    a.download = 'mis-decimos.json'; a.click();
  });
  $('#b-importar').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      const nuevos = (d.decimos || []).filter((x) => norm(x.numero)).map((x) => ({ ...x, id: uid(), numero: norm(x.numero) }));
      decimos = [...nuevos, ...decimos]; guardar(); pintar(); consultarNumeros(nuevos.map((x) => x.numero));
      alert(`Añadidos ${nuevos.length} décimos.`);
    } catch { alert('El archivo no es una copia válida.'); }
    e.target.value = '';
  });

  // ---------- Datos oficiales ----------
  const CLAVE_OFICIAL = 'oficial.v1';
  const CLAVE_LUGARES = 'lugares.v1';
  let directo = cargar(CLAVE_OFICIAL, null); // { ...resultados, hora }
  const lugaresPropios = cargar(CLAVE_LUGARES, {});
  let lugaresWeb = {};
  const mezclarLugares = () => { lugares = { ...lugaresWeb, ...lugaresPropios }; };
  mezclarLugares();

  function combinar() {
    const base = { primero: null, segundo: null, tercero: null, cuartos: [], quintos: [], pedrea: [] };
    for (const c of [manual, directo].filter(Boolean)) { // lo oficial manda sobre lo manual
      ['primero', 'segundo', 'tercero'].forEach((k) => { if (c[k]) base[k] = norm(c[k]); });
      ['cuartos', 'quintos'].forEach((k) => { if (c[k] && c[k].length) base[k] = [...new Set([...base[k], ...c[k].map(norm).filter(Boolean)])]; });
      if (c.pedrea && c.pedrea.length) base.pedrea = [...new Set([...base.pedrea, ...c.pedrea.map(norm).filter(Boolean)])];
    }
    resultados = base;
  }
  function consultarNumeros() {} // los premios se calculan con la lista completa

  const hora = (t) => new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  function aplicarOficial(r, como) {
    const antes = directo ? directo.total || 0 : 0;
    directo = { ...r, hora: r.hora || Date.now() };
    localStorage.setItem(CLAVE_OFICIAL, JSON.stringify(directo));
    combinar(); pintar(); pintarEstado();
    const nuevos = (r.total || 0) - antes;
    $('#act-msg').textContent = `Lista oficial cargada ${como} a las ${hora(directo.hora)}: ${r.total} premios${nuevos > 0 && antes ? ` (${nuevos} nuevos)` : ''}.`;
  }

  function pintarEstado() {
    const e = $('#estado');
    const n = directo ? directo.total || 0 : 0;
    const terminado = directo && directo.pedrea.length >= 1794 && directo.quintos.length >= 8;
    e.classList.toggle('directo', !!directo && !terminado);
    e.classList.toggle('fin', !!terminado);
    estado = { codigo: terminado ? 4 : directo ? 1 : null };
    $('#estado-texto').textContent = directo
      ? (terminado ? 'Sorteo terminado' : `${n} premios a las ${hora(directo.hora)}`)
      : (manual.primero ? 'Usando tus datos manuales' : 'Sin resultados todavía');
  }

  $('#b-oficial').href = window.Fuente.urlOficial();
  async function cargarTexto(t, como) {
    try { aplicarOficial(window.Fuente.parseOficial(t), como); $('#f-pegar').value = ''; }
    catch (err) { $('#act-msg').textContent = 'No he podido leerlo: ' + err.message + '. Copia todo el texto de la pestaña oficial.'; }
  }
  $('#b-pegar').addEventListener('click', async () => {
    const t = $('#f-pegar').value.trim();
    if (t) return cargarTexto(t, 'pegando');
    try { await cargarTexto(await navigator.clipboard.readText(), 'pegando'); }
    catch { $('#act-msg').textContent = 'Tu navegador no deja leer el portapapeles: mantén pulsado el recuadro, pega y vuelve a tocar Pegar aquí.'; $('#f-pegar').focus(); }
  });
  $('#f-pegar').addEventListener('paste', () => setTimeout(() => cargarTexto($('#f-pegar').value, 'pegando'), 50));

  // "Vendido en": se escribe a mano y se guarda por número
  $('#tabla-premios tbody').addEventListener('click', (e) => {
    const td = e.target.closest('td.lugar');
    if (!td) return;
    const numero = td.parentElement.children[1].textContent;
    if (!/^\d{5}$/.test(numero)) return;
    e.stopPropagation();
    const actual = (lugares[numero] || []).map((l) => [l.localidad, l.provincia].filter(Boolean).join(' (') + (l.provincia ? ')' : '')).join('; ');
    const t = prompt(`¿Dónde se ha vendido el ${numero}?\nEscribe localidades separadas por punto y coma. Ej.: Madrid; Sabiñánigo (Huesca)`, actual);
    if (t === null) return;
    lugaresPropios[numero] = t.split(';').map((s) => s.trim()).filter(Boolean).map((s) => {
      const m = s.match(/^(.*?)\s*\((.*)\)\s*$/);
      return m ? { localidad: m[1], provincia: m[2] } : { localidad: s };
    });
    if (!lugaresPropios[numero].length) delete lugaresPropios[numero];
    localStorage.setItem(CLAVE_LUGARES, JSON.stringify(lugaresPropios));
    mezclarLugares(); pintarPremios();
  }, true);

  let ultimaComprobacion = 0, enCurso = false, ultimaLugares = 0;
  // Los lugares cambian poco: se miran cada 2 minutos para no gastar consultas.
  const cadaTanto = () => { if (Date.now() - ultimaLugares < 120000) return null; ultimaLugares = Date.now(); return window.Fuente.lugaresCompartidos(); };
  async function actualizar() {
    if (enCurso) return;
    enCurso = true;
    try {
      const [r, lw] = await Promise.all([window.Fuente.intentarDirecto(), cadaTanto()]);
      if (lw && JSON.stringify(lw) !== JSON.stringify(lugaresWeb)) { lugaresWeb = lw; mezclarLugares(); pintarPremios(); }
      if (r && (!directo || r.total !== directo.total || (r.hora && r.hora !== directo.hora))) {
        aplicarOficial(r, 'automáticamente');
        document.body.classList.remove('nuevo-dato'); void document.body.offsetWidth; document.body.classList.add('nuevo-dato');
      }
      $('#act-estado').textContent = r
        ? 'Se actualiza sola cada 30 segundos. No tienes que recargar.'
        : 'Ahora mismo no llegan datos automáticos. Puedes actualizar en 3 toques:';
      $('#actualizar').classList.toggle('auto', !!r);
      if (r) ultimaComprobacion = Date.now();
      pintarEstado();
    } finally {
      enCurso = false;
      clearTimeout(temporizador);
      temporizador = setTimeout(actualizar, 30000);
    }
  }
  let temporizador;
  // Al volver a la pestaña (móvil en segundo plano, ordenador que despierta, vuelve la conexión) se comprueba al momento.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) actualizar(); });
  window.addEventListener('focus', actualizar);
  window.addEventListener('online', actualizar);
  window.addEventListener('pageshow', (e) => { if (e.persisted) actualizar(); });
  setInterval(() => {
    if (!ultimaComprobacion) return;
    const s = Math.round((Date.now() - ultimaComprobacion) / 1000);
    $('#actualizado').textContent = 'Comprobado hace ' + (s < 60 ? s + ' s' : Math.round(s / 60) + ' min');
    if (Date.now() - ultimaComprobacion > 90000 && !document.hidden) actualizar(); // por si el navegador durmió el temporizador
  }, 5000);

  // ---------- Arranque ----------
  window.Mapa.iniciar('mapa');
  rellenarManual(); mostrarModo(); combinar(); pintar(); pintarEstado(); actualizar();
})();
