// Questão 1: uma rede neural pequena aprende a achar pasto nos pixels reais do recorte.
'use strict';
window.recorte.then(rc => {
  const raiz = document.getElementById('lab1');
  if (!raiz) return;
  const $ = s => raiz.querySelector(s);
  const { N, R, I, C, E } = rc, P = N * N;
  const EPOCAS = 200, POR_QUADRO = 4, MAX_NEU = 6;
  const AMBAR = [224, 165, 38], VERMELHO = [210, 74, 44], VIOLETA = [122, 91, 208];

  // sorteio
  function gerador(a) { return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gauss(r) { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }
  const r0 = gerador(rc.semente * 7919 + 3);
  const treino = new Uint8Array(P); for (let k = 0; k < P; k++) treino[k] = r0() < 0.5 ? 1 : 0;
  const alvo = new Uint8Array(P); for (let k = 0; k < P; k++) alvo[k] = C[k] === 2 ? 1 : 0;
  let nTeste = 0, pastoTeste = 0; for (let k = 0; k < P; k++) if (!treino[k]) { nTeste++; pastoTeste += alvo[k]; }
  // regra fixa: dar sempre a resposta mais comum entre os pixels de teste
  const fracPasto = pastoTeste / nTeste, chute = Math.max(fracPasto, 1 - fracPasto);
  const regra = fracPasto > 0.5 ? '“é pasto”' : '“não é pasto”';
  const tentativas = [];
  const amostra = []; for (let k = 0; k < P; k++) if (treino[k] && r0() < 0.07) amostra.push(k);

  // cores em reflectância (%) e padronização com os pixels de treino
  const ref = v => v / 100; // valor do Sentinel-2 / 10000, em %
  let mR = 0, mI = 0, sR = 0, sI = 0, nt = 0;
  for (let k = 0; k < P; k++) if (treino[k]) { mR += R[k]; mI += I[k]; nt++; }
  mR /= nt; mI /= nt;
  for (let k = 0; k < P; k++) if (treino[k]) { sR += (R[k] - mR) ** 2; sI += (I[k] - mI) ** 2; }
  sR = Math.sqrt(sR / nt); sI = Math.sqrt(sI / nt);
  const ordR = Array.from(R).sort((a, b) => a - b), ordI = Array.from(I).sort((a, b) => a - b);
  const eixoR = [ref(ordR[Math.floor(P * 0.005)]) * 0.9, ref(ordR[Math.floor(P * 0.995)]) * 1.05];
  const eixoI = [ref(ordI[Math.floor(P * 0.005)]) * 0.9, ref(ordI[Math.floor(P * 0.995)]) * 1.05];

  let tipo = 'cor', neu = 0, reinicios = 0, X = null, d = 2;
  let p, adam, epoca = 0, rodando = false, acerto = null, quadro = 0;
  const previsto = new Uint8Array(P);

  function montarX() {
    d = tipo === 'cor' ? 2 : 64;
    X = new Float32Array(P * d);
    for (let k = 0; k < P; k++) {
      if (tipo === 'cor') { X[k * 2] = (R[k] - mR) / sR; X[k * 2 + 1] = (I[k] - mI) / sI; }
      else for (let b = 0; b < 64; b++) X[k * 64 + b] = E[k * 64 + b] / 127 * 8;
    }
  }
  const tam = () => neu ? neu * d + neu + neu + 1 : d + 1;
  function reiniciar() {
    pararTreino();
    const r = gerador(rc.semente * 131 + neu * 7 + (tipo === 'cor' ? 1 : 2) * 1009 + reinicios * 100003);
    p = new Float64Array(tam());
    if (!neu) for (let i = 0; i < d; i++) p[i] = gauss(r) * 0.1;
    else {
      for (let k = 0; k < neu * d; k++) p[k] = gauss(r) * Math.sqrt(1 / d) * 1.2;
      for (let j = 0; j < neu; j++) { p[neu * d + j] = gauss(r) * 0.5; p[neu * d + neu + j] = gauss(r) * 0.8; }
    }
    adam = { m: new Float64Array(p.length), v: new Float64Array(p.length), t: 0 };
    epoca = 0; acerto = null; previsto.fill(0);
    desenhar();
  }
  const sig = z => 1 / (1 + Math.exp(-z));
  const oculto = new Float64Array(MAX_NEU);
  function prever(x, o) { // x: vetor (Float32Array), o: deslocamento
    if (!neu) { let z = p[d]; for (let i = 0; i < d; i++) z += p[i] * x[o + i]; return sig(z); }
    const o1 = neu * d, o2 = o1 + neu;
    let s = p[o2 + neu];
    for (let j = 0; j < neu; j++) {
      let z = p[o1 + j];
      for (let i = 0; i < d; i++) z += p[j * d + i] * x[o + i];
      oculto[j] = Math.tanh(z); s += p[o2 + j] * oculto[j];
    }
    return sig(s);
  }
  function epocaDeTreino() {
    const g = new Float64Array(p.length), o1 = neu * d, o2 = o1 + neu;
    let n = 0;
    for (let k = 0; k < P; k++) {
      if (!treino[k]) continue;
      n++;
      const o = k * d, erro = prever(X, o) - alvo[k];
      if (!neu) { for (let i = 0; i < d; i++) g[i] += erro * X[o + i]; g[d] += erro; continue; }
      g[o2 + neu] += erro;
      for (let j = 0; j < neu; j++) {
        g[o2 + j] += erro * oculto[j];
        const dz = erro * p[o2 + j] * (1 - oculto[j] * oculto[j]);
        g[o1 + j] += dz;
        for (let i = 0; i < d; i++) g[j * d + i] += dz * X[o + i];
      }
    }
    const lr = tipo === 'cor' ? 0.05 : 0.02, b1 = 0.9, b2 = 0.999;
    adam.t++;
    for (let k = 0; k < p.length; k++) {
      const gk = g[k] / n;
      adam.m[k] = b1 * adam.m[k] + (1 - b1) * gk;
      adam.v[k] = b2 * adam.v[k] + (1 - b2) * gk * gk;
      p[k] -= lr * (adam.m[k] / (1 - b1 ** adam.t)) / (Math.sqrt(adam.v[k] / (1 - b2 ** adam.t)) + 1e-8);
    }
    epoca++;
  }
  function medir() {
    let certo = 0;
    for (let k = 0; k < P; k++) {
      previsto[k] = prever(X, k * d) > 0.5 ? 1 : 0;
      if (!treino[k] && previsto[k] === alvo[k]) certo++;
    }
    acerto = certo / nTeste;
  }
  function passo() {
    if (!rodando) return;
    for (let k = 0; k < POR_QUADRO && epoca < EPOCAS; k++) epocaDeTreino();
    medir(); desenhar();
    if (epoca >= EPOCAS) { pararTreino(); tentativas.push({ tipo, neu, acerto }); mostrarTentativas(); desenhar(); return; }
    quadro = requestAnimationFrame(passo);
  }
  function pararTreino() { rodando = false; cancelAnimationFrame(quadro); }

  // ---------- desenho ----------
  const cImg = $('#l1Img'), cRef = $('#l1Ref'), cRede = $('#l1Rede'), cGraf = $('#l1Graf'), cDiag = $('#l1Diag');
  const DPR = Math.min(2, window.devicePixelRatio || 1);
  for (const c of [cGraf, cDiag]) { c.dataset.w = c.width; c.dataset.h = c.height; c.width = c.width * DPR; c.height = c.height * DPR; }
  const tela = c => { const x = c.getContext('2d'); x.setTransform(DPR, 0, 0, DPR, 0, 0); return { x, W: +c.dataset.w, H: +c.dataset.h }; };
  const camada = document.createElement('canvas'); camada.width = camada.height = N;
  function pintar(c, cor) { // cor(k) -> [r,g,b,a] ou null
    const cx = camada.getContext('2d'), im = cx.createImageData(N, N);
    for (let k = 0; k < P; k++) { const v = cor(k); if (v) im.data.set(v, k * 4); }
    cx.putImageData(im, 0, 0);
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(camada, 0, 0, c.width, c.height);
  }
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const corClasse = {}; for (const k in CLASSES) corClasse[k] = [...hex(CLASSES[k].cor), 255];
  function desenharFixos() {
    const x = cImg.getContext('2d'); x.drawImage(rc.img, 0, 0, cImg.width, cImg.height);
    pintar(cRef, k => corClasse[C[k]]);
  }
  const cinza = document.createElement('canvas'); let cinzaPronto = false;
  function desenharRede() {
    const x = cRede.getContext('2d');
    if (!cinzaPronto) {
      cinzaPronto = true;
      cinza.width = cRede.width; cinza.height = cRede.height;
      const g = cinza.getContext('2d'); g.drawImage(rc.img, 0, 0, cinza.width, cinza.height);
      const im = g.getImageData(0, 0, cinza.width, cinza.height), v = im.data;
      for (let i = 0; i < v.length; i += 4) { const l = (v[i] * 0.3 + v[i + 1] * 0.59 + v[i + 2] * 0.11) * 0.55; v[i] = v[i + 1] = v[i + 2] = l; }
      g.putImageData(im, 0, 0);
    }
    x.drawImage(cinza, 0, 0);
    if (acerto === null) return;
    pintar(cRede, k => previsto[k] && alvo[k] ? [...AMBAR, 255] : previsto[k] ? [...VERMELHO, 255] : alvo[k] ? [...VIOLETA, 255] : null);
  }
  const M = { e: 46, b: 34, t: 8, d: 8 };
  function eixos(c) {
    const w = +c.dataset.w - M.e - M.d, h = +c.dataset.h - M.b - M.t;
    return { w, h, x: v => M.e + (v - eixoR[0]) / (eixoR[1] - eixoR[0]) * w, y: v => M.t + h - (v - eixoI[0]) / (eixoI[1] - eixoI[0]) * h,
      vx: px => eixoR[0] + (px - M.e) / w * (eixoR[1] - eixoR[0]), vy: py => eixoI[0] + (M.t + h - py) / h * (eixoI[1] - eixoI[0]) };
  }
  const xb = new Float32Array(2), fundo = document.createElement('canvas');
  function desenharGrafico() {
    const c = cGraf, { x, W, H } = tela(c), a = eixos(c);
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    $('#l1GrafLeg').hidden = tipo !== 'cor';
    if (tipo === 'aef') {
      x.fillStyle = '#f1f4ee'; x.fillRect(0, 0, W, H);
      x.fillStyle = '#17251e'; x.textAlign = 'center'; x.font = '700 16px "Atkinson Hyperlegible", sans-serif';
      x.fillText('64 números não cabem num gráfico', W / 2, H / 2 - 22);
      x.font = '15px "Atkinson Hyperlegible", sans-serif'; x.fillStyle = '#55635a';
      x.fillText('O gráfico só tem dois eixos, um por banda.', W / 2, H / 2 + 6);
      x.fillText('Com o AlphaEarth, compare os mapas acima.', W / 2, H / 2 + 28);
      return;
    }
    if (tipo === 'cor') {
      const passo = 3, gw = Math.ceil(a.w / passo), gh = Math.ceil(a.h / passo);
      if (fundo.width !== gw) { fundo.width = gw; fundo.height = gh; }
      const fx = fundo.getContext('2d'), im = fx.createImageData(gw, gh);
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
        xb[0] = (a.vx(M.e + (i + 0.5) * passo) * 100 - mR) / sR; xb[1] = (a.vy(M.t + (j + 0.5) * passo) * 100 - mI) / sI;
        const pr = prever(xb, 0), f = Math.abs(pr - 0.5) * 2 * 0.45, cor = pr > 0.5 ? AMBAR : [120, 140, 128];
        const o = (j * gw + i) * 4;
        im.data[o] = 255 + (cor[0] - 255) * f; im.data[o + 1] = 255 + (cor[1] - 255) * f; im.data[o + 2] = 255 + (cor[2] - 255) * f; im.data[o + 3] = 255;
      }
      fx.putImageData(im, 0, 0);
      x.imageSmoothingEnabled = true; x.drawImage(fundo, M.e, M.t, a.w, a.h);
      // retas dos neurônios ocultos e fronteira da saída
      x.save(); x.beginPath(); x.rect(M.e, M.t, a.w, a.h); x.clip();
      if (neu) {
        x.setLineDash([5, 4]); x.lineWidth = 1.4; x.strokeStyle = '#17251e';
        for (let j = 0; j < neu; j++) {
          const w0 = p[j * 2] / sR, w1 = p[j * 2 + 1] / sI, b = p[neu * 2 + j] - p[j * 2] * mR / sR - p[j * 2 + 1] * mI / sI;
          // w0*R + w1*I + b = 0, com R e I em unidades do Sentinel-2
          const pts = [];
          if (Math.abs(w1) > 1e-12) for (const rv of [eixoR[0] * 100, eixoR[1] * 100]) pts.push([rv, -(w0 * rv + b) / w1]);
          if (pts.length < 2) continue;
          x.beginPath(); x.moveTo(a.x(pts[0][0] / 100), a.y(pts[0][1] / 100)); x.lineTo(a.x(pts[1][0] / 100), a.y(pts[1][1] / 100)); x.stroke();
        }
        x.setLineDash([]);
      }
      x.restore();
    }
    for (const k of amostra) {
      const cx = a.x(ref(R[k])), cy = a.y(ref(I[k]));
      if (cx < M.e || cx > M.e + a.w || cy < M.t || cy > M.t + a.h) continue;
      x.beginPath(); x.arc(cx, cy, 2.3, 0, 7); x.fillStyle = CLASSES[C[k]].cor; x.fill();
      x.lineWidth = 0.6; x.strokeStyle = 'rgba(255,255,255,.9)'; x.stroke();
    }
    x.strokeStyle = '#17251e'; x.lineWidth = 1; x.strokeRect(M.e + 0.5, M.t + 0.5, a.w, a.h);
    x.fillStyle = '#17251e'; x.font = '13px "Atkinson Hyperlegible", sans-serif';
    x.textAlign = 'center'; x.fillText('vermelho refletido (%)', M.e + a.w / 2, H - 6);
    x.textAlign = 'left'; x.fillText(eixoR[0].toFixed(0), M.e, H - 20); x.textAlign = 'right'; x.fillText(eixoR[1].toFixed(0), M.e + a.w, H - 20);
    x.textAlign = 'right'; x.fillText(eixoI[1].toFixed(0), M.e - 5, M.t + 12); x.fillText(eixoI[0].toFixed(0), M.e - 5, M.t + a.h);
    x.save(); x.translate(15, M.t + a.h / 2); x.rotate(-Math.PI / 2); x.textAlign = 'center'; x.fillText('infravermelho refletido (%)', 0, 0); x.restore();

  }
  function desenharDiagrama() {
    const c = cDiag, { x, W, H } = tela(c);
    x.clearRect(0, 0, W, H);
    x.font = '13px "Atkinson Hyperlegible", sans-serif';
    const xe = W * 0.3, xo = W * 0.58, xs = W * 0.85, raio = 10;
    const yv = (n, i) => H / 2 + (i - (n - 1) / 2) * Math.min(26, (H - 50) / Math.max(1, n - 1));
    const linha = (x1, y1, x2, y2, w, neutra) => {
      x.strokeStyle = neutra ? 'rgba(85,99,90,.55)' : w > 0 ? 'rgba(224,165,38,.9)' : 'rgba(43,108,163,.8)'; x.lineWidth = Math.min(5, 0.6 + Math.abs(w) * 1.2);
      x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); x.stroke();
    };
    const nomes = tipo === 'cor' ? ['vermelho', 'infravermelho'] : ['AlphaEarth'];
    const ne = nomes.length;
    const peso = (j, i) => tipo === 'cor' ? p[j * d + i] : (() => { let s = 0; for (let b = 0; b < 64; b++) s += p[j * d + b] ** 2; return Math.sqrt(s) * (p[j * d] >= 0 ? 1 : -1); })();
    const pesoSaida = i => tipo === 'cor' ? p[i] : (() => { let s = 0; for (let b = 0; b < 64; b++) s += p[b] ** 2; return Math.sqrt(s); })();
    for (let i = 0; i < ne; i++) {
      if (neu) for (let j = 0; j < neu; j++) linha(xe, yv(ne, i), xo, yv(neu, j), peso(j, i), tipo === 'aef');
      else linha(xe, yv(ne, i), xs, H / 2, pesoSaida(i), tipo === 'aef');
    }
    if (neu) for (let j = 0; j < neu; j++) linha(xo, yv(neu, j), xs, H / 2, p[neu * d + neu + j]);
    const no = (cx, cy, r, cheio) => { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = cheio || '#fff'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#17251e'; x.stroke(); };
    nomes.forEach((n, i) => {
      if (tipo === 'aef') { x.fillStyle = '#fff'; x.fillRect(xe - 7, yv(1, 0) - 30, 14, 60); x.strokeStyle = '#17251e'; x.lineWidth = 1.5; x.strokeRect(xe - 7, yv(1, 0) - 30, 14, 60); }
      else no(xe, yv(ne, i), raio);
      x.fillStyle = '#17251e'; x.textAlign = 'right'; x.fillText(n, xe - 14, yv(ne, i) + 4);
      if (tipo === 'aef') { x.fillStyle = '#55635a'; x.font = '12px "Atkinson Hyperlegible", sans-serif'; x.fillText('(linha cinza: resume', xe - 14, yv(ne, i) + 22); x.fillText('64 ligações)', xe - 14, yv(ne, i) + 37); x.font = '13px "Atkinson Hyperlegible", sans-serif'; }
    });
    if (neu) for (let j = 0; j < neu; j++) no(xo, yv(neu, j), raio - 1);
    no(xs, H / 2, raio + 3, '#e0a526');
    x.fillStyle = '#17251e'; x.textAlign = 'center';
    x.fillText('pasto?', xs, H / 2 + 30);
    x.font = '12px "Atkinson Hyperlegible", sans-serif'; x.fillStyle = '#55635a';
    x.fillText('entradas', xe - 20, 16);
    x.fillText(neu ? 'camada oculta' : '(sem camada oculta)', xo, 16);
    x.fillText('saída', xs + 8, 16);
  }
  const pct = v => Math.round(v * 100) + '%';
  function desenhar() {
    desenharRede(); desenharGrafico(); desenharDiagrama();
    $('#l1Neu').textContent = neu;
    $('#l1Menos').disabled = rodando || neu === 0;
    $('#l1Mais').disabled = rodando || neu === MAX_NEU;
    $('#l1Treinar').disabled = rodando;
    $('#l1Treinar').textContent = rodando ? 'Treinando...' : epoca ? 'Treinar de novo' : 'Treinar';
    $('#l1Sortear').disabled = rodando;
    raiz.querySelectorAll('input[name="l1Tipo"]').forEach(el => { el.checked = el.value === tipo; el.disabled = rodando; });
    $('#l1Epoca').textContent = epoca;
    $('#l1Progresso').style.width = epoca / EPOCAS * 100 + '%';
    $('#l1Acerto').textContent = acerto === null ? '—' : pct(acerto);
    $('#l1BarAcerto').style.width = acerto === null ? '0' : acerto * 100 + '%';
    $('#l1Chute').textContent = pct(chute);
    $('#l1Regra').textContent = regra;
    $('#l1BarChute').style.width = chute * 100 + '%';
  }

  // ---------- controles ----------
  $('#l1Treinar').onclick = () => {
    if (epoca >= EPOCAS) { reinicios++; reiniciar(); }
    rodando = true; desenhar(); quadro = requestAnimationFrame(passo);
  };
  $('#l1Sortear').onclick = () => { reinicios++; reiniciar(); };
  $('#l1Menos').onclick = () => { if (neu > 0) { neu--; reiniciar(); } };
  $('#l1Mais').onclick = () => { if (neu < MAX_NEU) { neu++; reiniciar(); } };
  raiz.querySelectorAll('input[name="l1Tipo"]').forEach(el => {
    el.onchange = () => { tipo = el.value; montarX(); reiniciar(); };
  });

  // ---------- tentativas e registro no item ----------
  const nomeTipo = t => t === 'cor' ? '2 bandas' : 'AlphaEarth';
  function mostrarTentativas() {
    const ol = $('#l1Tentativas'); ol.innerHTML = '';
    tentativas.slice(-8).forEach(t => {
      const li = document.createElement('li');
      li.innerHTML = `<span>${nomeTipo(t.tipo)}, ${t.neu} neur.</span><b>${pct(t.acerto)}</b>`;
      ol.append(li);
    });
    $('#l1SemTentativa').hidden = tentativas.length > 0;
  }
  function retrato() {
    const cor = tipo === 'cor', s = 300, g = 14, W = cor ? 4 * s + 5 * g : 3 * s + 4 * g, H = s + 2 * g + 22;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#17251e'; x.font = '15px "Atkinson Hyperlegible", sans-serif';
    [[cImg, 'Imagem'], [cRef, 'Gabarito (MapBiomas)'], [cRede, 'Resposta da rede']].forEach(([cv, t], i) => {
      x.drawImage(cv, g + i * (s + g), g, s, s); x.fillText(t, g + i * (s + g), s + g + 18);
    });
    if (cor) { x.drawImage(cGraf, g + 3 * (s + g), g, s, s * cGraf.height / cGraf.width); x.fillText('Bandas e fronteira', g + 3 * (s + g), s + g + 18); }
    return c.toDataURL('image/jpeg', 0.88);
  }
  const PEDE = {
    '1a': { ok: () => tipo === 'cor' && neu === 0, txt: '2 bandas e nenhum neurônio' },
    '1b': { ok: () => tipo === 'cor' && neu > 0, txt: '2 bandas e pelo menos 1 neurônio' },
    '1c': { ok: () => tipo === 'aef' && neu === 0, txt: 'AlphaEarth e nenhum neurônio' }
  };
  window.registradores['1'] = async q => {
    const letra = q.slice(1);
    if (rodando) return 'Espere o treino terminar.';
    if (epoca < EPOCAS) return 'Treine a rede até o fim antes de registrar.';
    if (!PEDE[q].ok()) return `O item ${letra} pede ${PEDE[q].txt}. Ajuste e treine de novo.`;
    const r = {
      titulo: `${tipo === 'cor' ? '2 bandas do Sentinel-2' : '64 números do AlphaEarth'}, ${neu} ${neu === 1 ? 'neurônio' : 'neurônios'} na camada oculta`,
      linhas: [`Acerto da rede nos pixels de teste: ${pct(acerto)}`, `Sem rede, respondendo ${regra} para todos os pixels: ${pct(chute)}`, `Recorte ${rc.info.id}, ${rc.info.municipio}; sorteio ${rc.semente}`],
      img: retrato()
    };
    if (q === '1b') {
      const melhor = {};
      tentativas.filter(t => t.tipo === 'cor').forEach(t => { melhor[t.neu] = t.acerto; });
      const ks = Object.keys(melhor).map(Number).sort((a, c) => a - c);
      if (ks.length) { r.tabela = [['Neurônios na camada oculta', 'Acerto (último treino)'], ...ks.map(k => [String(k), pct(melhor[k])])]; r.destaque = [ks.indexOf(neu) + 1]; }
    }
    await window.registrar(q, r);
    return `Registrado no item ${letra}.`;
  };

  // medição para o gabarito
  window.l1Medir = (t, n, tent = 0) => { tipo = t; neu = n; reinicios = tent; montarX(); reiniciar(); while (epoca < EPOCAS) epocaDeTreino(); medir(); tentativas.push({ tipo, neu, acerto }); mostrarTentativas(); desenhar(); return { acerto, chute }; };

  desenharFixos(); montarX(); reiniciar();
  raiz.classList.add('pronto');
});
