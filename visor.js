// Visor 360 (WebGL, sin librerías) y giro de la casa por cuadros.
const mk = (t, p = {}, ...h) => { const e = Object.assign(document.createElement(t), p); e.append(...h); return e; };
const cargar = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src; });
const NOMBRES = {dia: 'Día', tarde: 'Atardecer', noche: 'Noche'};
let momento = 'dia';     // se conserva al pasar de un ambiente a otro
const Visor = (() => {
  let v = null; const R = Math.PI / 180;
  const VS = 'attribute vec2 p;varying vec2 q;void main(){q=p;gl_Position=vec4(p,0.,1.);}';
  const FS = `precision highp float;varying vec2 q;uniform sampler2D a,b;uniform float m,g,t,k,r;
  void main(){vec3 d=normalize(vec3(q.x*k*r,q.y*k,-1.));d=vec3(d.x,d.y*cos(t)-d.z*sin(t),d.y*sin(t)+d.z*cos(t));
  float u=atan(d.x,-d.z)+g;vec2 c=vec2(fract(u/6.2831853+.5),.5-asin(clamp(d.y,-1.,1.))/3.14159265);
  gl_FragColor=mix(texture2D(a,c),texture2D(b,c),m);}`;
  function abrir(caja, m, enlaces, ir) {
    const cv = mk('canvas', {tabIndex: 0}), gl = cv.getContext('webgl', {antialias: false}); caja.append(cv);
    cv.setAttribute('aria-label', 'Vista 360: arrastra para mirar alrededor');
    if (!gl) { caja.append(mk('img', {src: m.dia, alt: 'Panorámica'})); return; }
    const pr = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); gl.attachShader(pr, o); }
    gl.linkProgram(pr); gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0);
    const U = Object.fromEntries('a b m g t k r'.split(' ').map(n => [n, gl.getUniformLocation(pr, n)])), max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const e = v = {giro: 0, alto: -2, cono: 75, mezcla: momento === 'noche' ? 1 : 0, meta: momento === 'noche' ? 1 : 0, vivo: true, sola: !matchMedia('(prefers-reduced-motion:reduce)').matches, lista: 0, vg: 0, va: 0, gl};
    const tex = (n, src) => cargar(src).then(i => {
      if (!e.vivo) return; let f = i; if (i.width > max) { f = mk('canvas', {width: max, height: max / 2}); f.getContext('2d').drawImage(i, 0, 0, max, max / 2); }
      gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, f);
      for (const [k, w] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, w);
      e.lista |= 1 << n;
    }).catch(() => { if (e.vivo && !caja.querySelector('#nada')) caja.append(mk('div', {id: 'nada'}, 'No se pudo cargar esta vista 360.')); });
    const orden = momento === 'noche' ? [[1, m.noche], [0, m.dia]] : [[0, m.dia], [1, m.noche]]; tex(...orden[0]).then(() => e.vivo && tex(...orden[1]));
    const B = mk('div', {className: 'barra'}); for (const k of ['dia', 'noche']) { const b = mk('button', {textContent: NOMBRES[k], onclick: () => { momento = k; e.meta = k === 'noche' ? 1 : 0; for (const x of B.children) x.setAttribute('aria-pressed', x === b); }}); b.setAttribute('aria-pressed', (e.meta === 1) === (k === 'noche')); B.append(b); }
    caja.append(B);
    const S = enlaces.map(l => { const b = mk('button', {className: 'salto', textContent: l.nombre, onclick: () => ir(l.a)}); caja.append(b); return [b, l]; });
    const dedos = new Map(); let sep = 0;
    cv.onpointerdown = p => { cv.setPointerCapture(p.pointerId); dedos.set(p.pointerId, [p.clientX, p.clientY]); e.sola = false; e.vg = e.va = 0; sep = 0; };
    cv.onpointermove = p => { const a = dedos.get(p.pointerId); if (!a) return; dedos.set(p.pointerId, [p.clientX, p.clientY]);
      if (dedos.size === 2) { const [x, y] = [...dedos.values()], d = Math.hypot(x[0] - y[0], x[1] - y[1]); if (sep) e.cono = Math.max(35, Math.min(95, e.cono * sep / d)); sep = d; return; }
      const f = e.cono / cv.clientHeight; e.vg = -(p.clientX - a[0]) * f; e.va = (p.clientY - a[1]) * f; e.giro += e.vg; e.alto += e.va; };
    cv.onpointerup = cv.onpointercancel = p => { dedos.delete(p.pointerId); sep = 0; };
    cv.onwheel = p => { p.preventDefault(); e.sola = false; e.cono = Math.max(35, Math.min(95, e.cono + p.deltaY * .04)); };
    let antes = performance.now(); (function pinta(t) {
      if (!e.vivo) return; const dt = Math.min(50, t - antes) || 16; antes = t; const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, devicePixelRatio);
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
      if (!dedos.size) { e.giro += e.vg; e.alto += e.va; e.vg *= .92; e.va *= .92; if (e.sola && e.lista) e.giro += dt * .004; }
      e.alto = Math.max(-85, Math.min(85, e.alto)); const obj = e.lista === 3 ? e.meta : e.lista === 2 ? 1 : 0; e.mezcla += e.lista === 3 ? Math.max(-dt / 900, Math.min(dt / 900, obj - e.mezcla)) : obj - e.mezcla;
      const k = Math.tan(e.cono * R / 2), r = w / h; gl.viewport(0, 0, cv.width, cv.height);
      if (e.lista) { const s = e.mezcla * e.mezcla * (3 - 2 * e.mezcla); gl.uniform1i(U.a, 0); gl.uniform1i(U.b, 1); gl.uniform1f(U.m, s); gl.uniform1f(U.g, e.giro * R); gl.uniform1f(U.t, e.alto * R); gl.uniform1f(U.k, k); gl.uniform1f(U.r, r); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      for (const [b, l] of S) { const g = (l.giro - e.giro) * R, a = l.alto * R, x = Math.sin(g) * Math.cos(a), y = Math.sin(a), z = Math.cos(g) * Math.cos(a), T = e.alto * R, Y = y * Math.cos(T) - z * Math.sin(T), Z = y * Math.sin(T) + z * Math.cos(T), sx = x / Z / k / r, sy = Y / Z / k, ok = e.lista && Z > .05 && Math.abs(sx) < 1 && Math.abs(sy) < 1;
        b.style.visibility = ok ? 'visible' : 'hidden'; if (ok) b.style.transform = `translate(${(sx + 1) * w / 2}px,${(1 - sy) * h / 2}px) translate(-50%,-50%)`; }
      requestAnimationFrame(pinta);
    })(antes);
  }
  return {abrir, cerrar() { if (v) { v.vivo = false; v.gl.getExtension('WEBGL_lose_context')?.loseContext(); v = null; } }, estado: () => v && {giro: v.giro, alto: v.alto, cono: v.cono, mezcla: v.mezcla, lista: v.lista}};
})();
const Giro = (() => {
  let g = null; const c = () => document.getElementById('giro');
  function abrir(d) {
    const C = c(); C.hidden = false; C.replaceChildren(); const cv = mk('canvas', {tabIndex: 0}), x = cv.getContext('2d'), av = mk('p', {className: 'aviso', textContent: 'Cargando…'}); cv.setAttribute('aria-label', 'Arrastra para girar la casa');
    const e = g = {d, pos: 0, sola: !matchMedia('(prefers-reduced-motion:reduce)').matches, vel: 0, vivo: true, k: d.momentos.includes(momento) ? momento : d.momentos[0], otro: null, f: 1, im: {}, video: null};
    const pedir = k => { if (!e.im[k]) { e.im[k] = Array(d.pasos).fill(null); e.im[k].pend = Promise.all(e.im[k].map((_, i) => cargar(`giro/${k}_${String(i).padStart(2, '0')}.jpg`).then(q => q.decode().then(() => { if (e.vivo) e.im[k][i] = q; })))); } return e.im[k].pend; };
    pedir(e.k).then(async () => { if (e.vivo) av.textContent = 'Arrastra para girar la casa'; for (const k of d.momentos) if (e.vivo) await pedir(k); }).catch(() => { av.textContent = 'No se pudieron cargar las imágenes del giro.'; });
    const B = mk('div', {className: 'barra'}), marca = b => { for (const q of B.children) q.setAttribute('aria-pressed', q === b); }, fuera = () => { e.video?.remove(); e.video = null; av.hidden = false; };
    for (const k of d.momentos) { const b = mk('button', {textContent: NOMBRES[k], onclick: () => { fuera(); marca(b); if (k !== 'tarde') momento = k; pedir(k).then(() => { if (e.vivo && e.k !== k) { e.otro = e.k; e.k = k; e.f = 0; } }); }}); b.setAttribute('aria-pressed', k === e.k); B.append(b); }
    if (d.video) { const b = mk('button', {textContent: 'Animación', onclick: () => { fuera(); marca(b); av.hidden = true; e.video = mk('video', {src: d.video.src, controls: true, autoplay: true, loop: true, muted: true, playsInline: true}); cv.after(e.video); e.video.play?.().catch(() => {}); B.style.bottom = '84px'; }}); b.setAttribute('aria-pressed', false); B.append(b); }
    B.addEventListener('click', () => { B.style.bottom = e.video ? '84px' : ''; });
    C.append(cv, av, B, mk('button', {className: 'paso volver', textContent: 'Volver a la maqueta', onclick: cerrar}));
    let px = null; cv.onpointerdown = p => { cv.setPointerCapture(p.pointerId); px = p.clientX; e.sola = false; e.vel = 0; };
    cv.onpointermove = p => { if (px === null) return; e.vel = -(p.clientX - px) / cv.clientWidth * d.pasos * .9; e.pos += e.vel; px = p.clientX; }; cv.onpointerup = cv.onpointercancel = () => { px = null; };
    const cuadro = (k, p, al) => { const L = e.im[k]; if (!L) return; const n = d.pasos, i = L[((Math.round(p) % n) + n) % n]; if (!i) return; const w = cv.width, h = cv.height, s = Math.min(Math.max(w / i.width, h / i.height), Math.min(w / i.width, h / i.height) * 1.5); x.globalAlpha = al; x.drawImage(i, (w - i.width * s) / 2, (h - i.height * s) / 2, i.width * s, i.height * s); };
    let antes = performance.now(); (function pinta(t) {
      if (!e.vivo) return; const dt = Math.min(50, t - antes) || 16; antes = t; const q = Math.min(2, devicePixelRatio), w = Math.round(cv.clientWidth * q), h = Math.round(cv.clientHeight * q); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      if (px === null) { e.pos += e.vel; e.vel *= .93; if (e.sola && e.im[e.k]?.every(Boolean)) e.pos += dt * .004; }
      e.f = Math.min(1, e.f + dt / 1100); if (e.f < 1 && e.otro) cuadro(e.otro, e.pos, 1); cuadro(e.k, e.pos, e.f); requestAnimationFrame(pinta);
    })(antes); cv.focus({preventScroll: true});
  }
  function cerrar() { if (g) g.vivo = false; g = null; c().replaceChildren(); c().hidden = true; document.querySelector('.girar')?.focus({preventScroll: true}); }
  return {abrir, cerrar, tecla(e) { if (e.key === 'Escape') cerrar(); else if (g && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !g.video) { g.sola = false; g.pos += e.key === 'ArrowRight' ? 1 : -1; } }, estado: () => g && {pos: g.pos, k: g.k, listas: Object.fromEntries(Object.entries(g.im).map(([k, l]) => [k, l.filter(Boolean).length]))}};
})();
