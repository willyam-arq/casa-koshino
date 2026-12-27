// Visor 360 (WebGL, sin librerías) y giro de la casa por cuadros. La página (index.html) decide qué mostrar y cuándo.
const mk = (t, p = {}, ...h) => { const e = Object.assign(document.createElement(t), p); e.append(...h); return e; };
const cargar = (src, i = new Image()) => new Promise((ok, no) => { let v = 0; i.onload = () => ok(i); i.onerror = () => { if (++v > 3) no(new Error(src)); else setTimeout(() => { i.src = src; }, 900 * v); }; i.src = src; });   // si el servidor falla, la vuelve a pedir hasta tres veces
const pintable = i => Promise.race([i.decode?.().catch(() => {}), new Promise(r => setTimeout(r, 700))]).then(() => i);   // lista para dibujar; el límite es porque decode() se queda esperando si la ventana está tapada
let urgentes = 0; const urgente = (src, i) => { let ya = false; const f = () => { if (!ya) { ya = true; urgentes--; } }; urgentes++; setTimeout(f, 15000); return cargar(src, i).finally(f); };   // lo que el visitante acaba de abrir (un nivel, un render, una 360): mientras baja, las fotos del giro esperan
const RAD = Math.PI / 180, QUIETO = matchMedia('(prefers-reduced-motion:reduce)').matches, tope = (a, x, b) => Math.max(a, Math.min(b, x));

/* Una vista 360. Rumbos en grados del plano (0 = este, 90 = norte): dos visores con el mismo rumbo miran hacia el mismo lado de la casa. */
const Visor = (() => {
  const VS = 'attribute vec2 p;varying vec2 q;void main(){q=p;gl_Position=vec4(p,0.,1.);}';
  const FS = `precision highp float;varying vec2 q;uniform sampler2D a,b;uniform float m,g,t,k,r;
  void main(){vec3 d=normalize(vec3(q.x*k*r,q.y*k,-1.));d=vec3(d.x,d.y*cos(t)-d.z*sin(t),d.y*sin(t)+d.z*cos(t));
  float u=atan(d.x,-d.z)+g;vec2 c=vec2(fract(u/6.2831853+.5),.5-asin(clamp(d.y,-1.,1.))/3.14159265);
  gl_FragColor=mix(texture2D(a,c),texture2D(b,c),m);}`;
  function crear(caja, m, {noche = false, rumbo = null, alto = -4, enlaces = [], ir, mueve, cuadro, ocioso = true} = {}) {
    const cv = mk('canvas', {tabIndex: 0}), gl = cv.getContext('webgl', {antialias: false}); cv.setAttribute('aria-label', 'Vista 360: arrastra, o usa las flechas, para mirar alrededor'); caja.append(cv);
    if (!gl) { cv.remove(); caja.append(mk('img', {src: noche ? m.noche : m.dia, alt: 'Panorámica'})); return {listo: Promise.resolve(), momento() {}, cerrar() {}, poner() {}, tecla() {}, zoom() {}, estado: () => ({rumbo: m.rumbo, alto: 0, cono: 75})}; }
    const pr = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); gl.attachShader(pr, o); }
    gl.linkProgram(pr); gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const P = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(P); gl.vertexAttribPointer(P, 2, gl.FLOAT, false, 0, 0);
    const U = Object.fromEntries('a b m g t k r'.split(' ').map(n => [n, gl.getUniformLocation(pr, n)])), max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const e = {giro: rumbo === null ? 0 : m.rumbo - rumbo, alto, cono: 78, meta: +noche, mezcla: +noche, vivo: true, sola: ocioso && !QUIETO, lista: 0, vg: 0, va: 0};
    const tex = (n, src) => urgente(src).then(i => {
      if (!e.vivo) return; let f = i; if (i.width > max) { f = mk('canvas', {width: max, height: max / 2}); f.getContext('2d').drawImage(i, 0, 0, max, max / 2); }
      gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, f);
      for (const [k, w] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, w);
      e.lista |= 1 << n;
    });
    const F = [m.dia, m.noche], uno = +noche, listo = tex(uno, F[uno]); listo.then(() => e.vivo && tex(1 - uno, F[1 - uno])).catch(() => {});
    const S = enlaces.map(l => { const b = mk('button', {className: 'paso360' + (l.puerta ? ' puerta' : ''), onclick: () => ir(l.a, m.rumbo - e.giro)}, mk('i'), mk('span', {textContent: l.nombre})); b.style.visibility = 'hidden'; caja.append(b); return [b, l]; }).sort((a, b) => a[1].dist - b[1].dist);
    const aviso = () => mueve?.(m.rumbo - e.giro, e.alto, e.cono), dedos = new Map(); let sep = 0;
    cv.onpointerdown = p => { cv.setPointerCapture(p.pointerId); dedos.set(p.pointerId, [p.clientX, p.clientY]); e.sola = false; e.vg = e.va = 0; sep = 0; };
    cv.onpointermove = p => { const a = dedos.get(p.pointerId); if (!a) return; dedos.set(p.pointerId, [p.clientX, p.clientY]);
      if (dedos.size === 2) { const [x, y] = [...dedos.values()], d = Math.hypot(x[0] - y[0], x[1] - y[1]); if (sep) e.cono = tope(35, e.cono * sep / d, 95); sep = d; aviso(); return; }
      const f = e.cono / cv.clientHeight; e.vg = -(p.clientX - a[0]) * f; e.va = (p.clientY - a[1]) * f; e.giro += e.vg; e.alto += e.va; aviso(); };
    cv.onpointerup = cv.onpointercancel = p => { dedos.delete(p.pointerId); sep = 0; };
    const zoom = d => { e.sola = false; e.cono = tope(35, e.cono + d, 95); aviso(); };
    cv.addEventListener('wheel', p => { p.preventDefault(); zoom(p.deltaY * .04); }, {passive: false});
    let antes = performance.now(); (function pinta(t) {
      if (!e.vivo) return; const dt = Math.min(50, t - antes) || 16; antes = t; const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, devicePixelRatio);
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
      if (!dedos.size) { if (Math.abs(e.vg) + Math.abs(e.va) > .01) { e.giro += e.vg; e.alto += e.va; e.vg *= .92; e.va *= .92; aviso(); } if (e.sola && e.lista) { e.giro += dt * .0016; aviso(); } }
      e.alto = tope(-85, e.alto, 85); const obj = e.lista === 3 ? e.meta : e.lista === 2 ? 1 : 0; e.mezcla += e.lista === 3 ? tope(-dt / 900, obj - e.mezcla, dt / 900) : obj - e.mezcla;
      const av = e.desde ? Math.min(1, (t - e.desde) / e.dura) : 1, k = Math.tan((e.cono + 24 * (1 - Math.max(0, av)) ** 3) * RAD / 2), r = w / h; gl.viewport(0, 0, cv.width, cv.height);
      if (e.lista && w && h) { gl.uniform1i(U.a, 0); gl.uniform1i(U.b, 1); gl.uniform1f(U.m, e.mezcla * e.mezcla * (3 - 2 * e.mezcla)); gl.uniform1f(U.g, e.giro * RAD); gl.uniform1f(U.t, e.alto * RAD); gl.uniform1f(U.k, k); gl.uniform1f(U.r, r); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      const puestos = []; for (const [b, l] of S) { const g = (l.giro - e.giro) * RAD, a = l.alto * RAD, x = Math.sin(g) * Math.cos(a), y = Math.sin(a), z = Math.cos(g) * Math.cos(a), T = e.alto * RAD, Y = y * Math.cos(T) - z * Math.sin(T), Z = y * Math.sin(T) + z * Math.cos(T), sx = x / Z / k / r, sy = Y / Z / k, ok = e.lista && Z > .05 && Math.abs(sx) < .97 && Math.abs(sy) < .9;
        b.style.visibility = ok ? 'visible' : 'hidden'; if (ok) b.style.transform = `translate(${(sx + 1) * w / 2}px,${(1 - sy) * h / 2}px) translate(-50%,-50%)`;
        if (ok) { const X = (sx + 1) * w / 2, Y2 = (1 - sy) * h / 2, a2 = (b.ancho ||= b.offsetWidth) / 2, tapa = puestos.some(c => Math.abs(X - c[0]) < a2 + c[2] && Math.abs(Y2 - c[1]) < 48); b.classList.toggle('muda', tapa); if (!tapa) puestos.push([X, Y2, a2]); } }   // si dos nombres chocan, solo se escribe el más cercano
      cuadro?.(m.rumbo - e.giro, Math.atan(k * r) / RAD * 2); requestAnimationFrame(pinta);
    })(antes);
    return {listo, zoom, llegar(ms) { e.desde = performance.now(); e.dura = ms * 1.25; }, momento(k) { e.meta = +(k === 'noche'); }, poner(r, a, c) { e.sola = false; e.vg = e.va = 0; e.giro = m.rumbo - r; e.alto = a; e.cono = c; },
      tecla(k) { e.sola = false; if (k === 'ArrowLeft') e.giro -= 6; if (k === 'ArrowRight') e.giro += 6; if (k === 'ArrowUp') e.alto += 4; if (k === 'ArrowDown') e.alto -= 4; aviso(); },
      cerrar() { e.vivo = false; gl.getExtension('WEBGL_lose_context')?.loseContext(); }, estado: () => ({rumbo: m.rumbo - e.giro, alto: e.alto, cono: e.cono, mezcla: e.mezcla, lista: e.lista})};
  }
  return {crear};
})();

/* La casa girando sobre un lienzo 16:9 o, si vertical() lo dice, con la vuelta de fotos verticales (k_vNN.jpg) para celulares. alGirar(paso) avisa cada vez que cambia la foto dibujada, para mover las etiquetas. libre() dice si puede usar la conexión: mientras baja el video de entrada, espera. */
function Giro(cv, d, {momento, alGirar, avance, libre = () => true, vertical = () => false}) {
  const x = cv.getContext('2d'), n = d.pasos, im = {}, e = {pos: 0, vel: 0, k: momento, otro: null, f: 1, sola: false, visible: true, ult: -1}; let px = null;
  const T = k => k + (vertical() ? '_v' : '_'), pausa = ms => new Promise(r => setTimeout(r, ms)), paso = () => ((Math.round(e.pos) % n) + n) % n;
  // cada momento del día: primero la foto que se está viendo y después las demás de grueso a fino (cada 24, 12, 6...), así la casa ya gira mientras llegan.
  const tanda = (k, s = T(k)) => im[s] ||= (() => {
    const L = Array(n).fill(null), p = [], cola = new Set(); for (let j = n; j >= 1; j >>= 1) for (let i = 0; i < n; i += j) cola.add(i); let c = 0, todas;
    L.uno = (i, fondo) => { cola.delete(i); return p[i] ||= cargar(`giro/${s}${String(i).padStart(2, '0')}.jpg${d.marca?.[s] ? '?' + d.marca[s] : ''}`, Object.assign(new Image(), fondo ? {fetchPriority: 'low'} : {})).then(pintable).then(q => { L[i] = q; avance?.(k, ++c / n); }, () => {}); };
    L.todas = () => todas ||= Promise.race([L.uno(paso()), pausa(2500)]).then(() => Promise.all(Array.from({length: 3}, async () => { while (cola.size) { if (libre() && !urgentes) await L.uno(cola.values().next().value, true); else await pausa(200); } }))).then(() => { L.fin = true; });
    return L; })();
  const cerca = k => { const L = im[T(k)], s = paso(); if (L) for (let j = 0; j <= n >> 1; j++) { const a = (s + j) % n, b = (s - j + n) % n; if (L[a]) return a; if (L[b]) return b; } return -1; };   // la foto ya cargada más próxima al giro actual
  const pon = (k, al) => { const i = cerca(k); if (i < 0) return; x.globalAlpha = al; x.drawImage(im[T(k)][i], 0, 0, cv.width, cv.height); };
  cv.onpointerdown = p => { cv.setPointerCapture(p.pointerId); px = p.clientX; e.sola = false; e.vel = 0; };
  cv.onpointermove = p => { if (px === null) return; e.vel = -(p.clientX - px) / innerWidth * n * .8; e.pos += e.vel; px = p.clientX; }; cv.onpointerup = cv.onpointercancel = () => { px = null; };
  let antes = performance.now(); (function pinta(t) {
    const dt = Math.min(50, t - antes) || 16; antes = t; requestAnimationFrame(pinta); if (!e.visible) return;
    const q = Math.min(2, devicePixelRatio), v = vertical(), w = Math.min(v ? 1080 : 1920, Math.round(cv.clientWidth * q)), h = Math.round(v ? w / d.vertical.r : w * 9 / 16); if (w && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; }
    if (px === null) { e.pos += e.vel; e.vel *= .93; if (e.sola && im[T(e.k)]?.fin) e.pos += dt * .0022; }
    e.f = Math.min(1, e.f + dt / 1100); if (e.f < 1 && e.otro) pon(e.otro, 1); pon(e.k, e.f); const c = cerca(e.k), s = c < 0 ? paso() : c; if (s !== e.ult) { e.ult = s; alGirar(s); }
  })(antes);
  return {pedir: k => tanda(k).todas(), foto: () => tanda(e.k).uno(paso()), avisa: () => { e.ult = -1; }, momento: k => { const L = tanda(k); e.pide = k; L.todas(); return L.uno(paso()).then(() => { if (e.pide === k && e.k !== k) { e.otro = e.k; e.k = k; e.f = 0; } }); }, girar: v => { e.sola = false; e.pos = Math.round(e.pos) + v; }, sola: v => { e.sola = v && !QUIETO; }, visible: v => { e.visible = v; }, volverAlInicio: () => { e.pos = 0; e.vel = 0; }, alInicio(ms) { e.sola = false; e.vel = 0; const a = ((e.pos % n) + n) % n, d = a > n / 2 ? a - n : a; if (Math.abs(d) < .5) { e.pos = 0; return Promise.resolve(); } const t0 = performance.now(), T = ms * Math.max(.45, Math.abs(d) / (n / 2)); return new Promise(ok => { const p = setInterval(() => { const u = Math.min(1, (performance.now() - t0) / T); e.pos = d * (1 - u * u * (3 - 2 * u)); if (u === 1) { clearInterval(p); ok(); } }, 12); }); }, estado: () => ({pos: e.pos, k: e.k, vertical: vertical(), listas: Object.fromEntries(d.momentos.map(k => [k, (im[T(k)] || []).filter(Boolean).length]))})};
}
