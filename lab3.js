// Questão 3: escolha um pixel de referência e veja quais pixels o AlphaEarth acha parecidos com ele.
'use strict';
window.recorte.then(rc => {
  const raiz = document.getElementById('lab3');
  if (!raiz) return;
  const $ = s => raiz.querySelector(s);
  const { N, C } = rc, P = N * N, HA = (rc.info.passo ** 2) / 1e4;
  const cMapa = $('#l3Mapa'), cRef = $('#l3Ref');
  let ref = -1, insp = -1, sim = null, limiar = 0.94, modo = 'ref';
  const camada = document.createElement('canvas'); camada.width = camada.height = N;
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const num = (v, c = 2) => v.toFixed(c).replace('.', ',');
  const pct = f => { const v = f * 100; return (v > 0 && v < 1 ? v.toFixed(1).replace('.', ',') : Math.round(v)) + '%'; };
  const col = k => k % N + 1, lin = k => Math.floor(k / N) + 1;
  const nomeClasse = k => CLASSES[C[k]].nome;

  function marca(x, k, e, tipo) {
    const px = (k % N + 0.5) * e, py = (Math.floor(k / N) + 0.5) * e;
    if (tipo === 'ref') {
      x.lineWidth = 4; x.strokeStyle = '#17251e'; x.beginPath(); x.arc(px, py, 13, 0, 7); x.stroke();
      x.lineWidth = 2.5; x.strokeStyle = '#fff'; x.beginPath(); x.arc(px, py, 13, 0, 7); x.stroke();
    } else {
      const r = 11;
      x.lineWidth = 4; x.strokeStyle = '#17251e'; x.strokeRect(px - r, py - r, 2 * r, 2 * r);
      x.lineWidth = 2.5; x.strokeStyle = '#ff4fa3'; x.strokeRect(px - r, py - r, 2 * r, 2 * r);
    }
  }
  function marcas(x, W) { const e = W / N; if (ref >= 0) marca(x, ref, e, 'ref'); if (insp >= 0 && modo === 'insp') marca(x, insp, e, 'insp'); }
  function desenhar() {
    const x = cMapa.getContext('2d'), W = cMapa.width;
    x.imageSmoothingEnabled = true; x.drawImage(rc.img, 0, 0, W, W);
    if (sim) {
      const im = camada.getContext('2d').createImageData(N, N);
      for (let k = 0; k < P; k++) if (sim[k] >= limiar) im.data.set([240, 170, 20, 165], k * 4);
      camada.getContext('2d').putImageData(im, 0, 0);
      x.imageSmoothingEnabled = false; x.drawImage(camada, 0, 0, W, W);
    }
    marcas(x, W);
    const y = cRef.getContext('2d'), im2 = camada.getContext('2d').createImageData(N, N);
    for (let k = 0; k < P; k++) im2.data.set([...hex(CLASSES[C[k]].cor), 255], k * 4);
    camada.getContext('2d').putImageData(im2, 0, 0);
    y.imageSmoothingEnabled = false; y.drawImage(camada, 0, 0, cRef.width, cRef.height);
    marcas(y, cRef.width);
    $('#l3Limiar').value = limiar;
    $('#l3LimiarTxt').textContent = num(limiar);
    resumo();
  }
  function contar() {
    const cont = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }; let n = 0, daClasse = 0, acesaDaClasse = 0;
    for (let k = 0; k < P; k++) {
      if (C[k] === C[ref]) daClasse++;
      if (sim[k] >= limiar) { n++; cont[C[k]]++; if (C[k] === C[ref]) acesaDaClasse++; }
    }
    return { cont, n, cobertura: daClasse ? acesaDaClasse / daClasse : 0, pureza: n ? cont[C[ref]] / n : 0 };
  }
  function resumo() {
    const caixa = $('#l3Resumo'), barra = $('#l3Barra'), leg = $('#l3Legenda');
    barra.innerHTML = ''; leg.innerHTML = '';
    if (!sim) { caixa.innerHTML = '<p class="l3-vazio">Clique num pixel de um dos mapas para escolher a referência.</p>'; $('#l3Insp').textContent = ''; return; }
    const { cont, n, cobertura, pureza } = contar(), cl = nomeClasse(ref);
    caixa.innerHTML = '';
    [
      `Referência <span class="l3-r" aria-hidden="true"></span>: coluna ${col(ref)}, linha ${lin(ref)}, <b>${cl}</b> no MapBiomas.`,
      `Acenderam <b>${pct(n / P)}</b> do recorte (${Math.round(n * HA).toLocaleString('pt-BR')} ha).`,
      `Dos pixels que acenderam, <b>${pct(pureza)}</b> são ${cl}.`,
      `De toda a área de ${cl} do recorte, <b>${pct(cobertura)}</b> acendeu.`
    ].forEach(h => { const p = document.createElement('p'); p.innerHTML = h; caixa.append(p); });
    for (const c of [2, 1, 3, 4, 5]) {
      const f = n ? cont[c] / n : 0;
      const s = document.createElement('span'); s.style.width = f * 100 + '%'; s.style.background = CLASSES[c].cor; barra.append(s);
      const li = document.createElement('li'); li.innerHTML = `<i style="background:${CLASSES[c].cor}"></i>${CLASSES[c].nome}: <b>${pct(f)}</b>`; leg.append(li);
    }
    $('#l3Insp').innerHTML = insp >= 0 && modo === 'insp' ? `Ponto inspecionado <span class="l3-q" aria-hidden="true"></span>: coluna ${col(insp)}, linha ${lin(insp)}, <b>${nomeClasse(insp)}</b> no MapBiomas, similaridade ${num(sim[insp])} (${sim[insp] >= limiar ? 'acendeu' : 'não acendeu'}).` : '';
  }
  function pixelDe(c, ev) {
    const b = c.getBoundingClientRect();
    const px = Math.floor((ev.clientX - b.left) / b.width * N), py = Math.floor((ev.clientY - b.top) / b.height * N);
    return px >= 0 && py >= 0 && px < N && py < N ? py * N + px : -1;
  }
  [cMapa, cRef].forEach(c => {
    c.addEventListener('click', ev => {
      const k = pixelDe(c, ev); if (k < 0) return;
      if (modo === 'insp' && sim) insp = k;
      else { ref = k; insp = -1; sim = rc.similaridade(k); }
      desenhar();
    });
    c.addEventListener('mousemove', ev => {
      const k = pixelDe(c, ev), h = $('#l3Mouse');
      if (k < 0) { h.textContent = ''; return; }
      h.textContent = `Sob o mouse: coluna ${col(k)}, linha ${lin(k)}, ${nomeClasse(k)}` + (sim ? `, similaridade ${num(sim[k])}` : '');
    });
    c.addEventListener('mouseleave', () => { $('#l3Mouse').textContent = ''; });
  });
  $('#l3Limiar').addEventListener('input', e => { limiar = +e.target.value; desenhar(); });

  function retrato(comInsp) {
    const s = 420, g = 14, W = 2 * s + 3 * g, H = s + 2 * g + 22, c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
    x.drawImage(cMapa, g, g, s, s); x.drawImage(cRef, 2 * g + s, g, s, s);
    x.fillStyle = '#17251e'; x.font = '15px "Atkinson Hyperlegible", sans-serif';
    x.fillText('Imagem com os pixels que acenderam (amarelo)', g, s + g + 18);
    x.fillText('Gabarito (MapBiomas)', 2 * g + s, s + g + 18);
    return c.toDataURL('image/jpeg', 0.88);
  }
  window.registradores['3'] = async q => {
    const letra = q.slice(1);
    if (!sim) return 'Clique num pixel para escolher a referência antes de registrar.';
    if (q === '3a' && C[ref] !== 2) return `O item a pede uma referência de pasto. A sua é ${nomeClasse(ref)} no gabarito.`;
    if (q === '3b' && C[ref] === 2) return 'O item b pede uma referência de outro tipo, que não seja pasto.';
    if (q === '3c' && insp < 0) return 'Clique num ponto em que o amarelo e o gabarito discordam antes de registrar.';
    const { cont, n, cobertura, pureza } = contar(), cl = nomeClasse(ref);
    const linhas = [
      `Limiar: ${num(limiar)}. Acenderam ${pct(n / P)} do recorte (${Math.round(n * HA).toLocaleString('pt-BR')} ha).`,
      `Dos pixels que acenderam, ${pct(pureza)} são ${cl}; de toda a área de ${cl} do recorte, ${pct(cobertura)} acendeu.`,
      'Pelo MapBiomas, os que acenderam são: ' + [2, 1, 3, 4, 5].map(k => `${CLASSES[k].nome} ${pct(n ? cont[k] / n : 0)}`).join(', ') + '.'
    ];
    if (q === '3c') linhas.push(`Ponto inspecionado (quadrado): coluna ${col(insp)}, linha ${lin(insp)}; ${nomeClasse(insp)} no MapBiomas; similaridade ${num(sim[insp])}, ${sim[insp] >= limiar ? 'acendeu' : 'não acendeu'}.`);
    linhas.push(`Recorte ${rc.info.id}, ${rc.info.municipio}; sorteio ${rc.semente}`);
    await window.registrar(q, { titulo: `Referência (círculo): coluna ${col(ref)}, linha ${lin(ref)}, ${cl} no MapBiomas`, linhas, img: retrato(q === '3c') });
    return `Registrado no item ${letra}.`;
  };
  // o item ativo do roteiro decide o que o clique faz
  function aplicarItem(q) {
    modo = q === '3c' ? 'insp' : 'ref';
    if (modo === 'ref') insp = -1;
    $('#l3Clique').innerHTML = modo === 'insp'
      ? '<b>Clique</b> marca um ponto para inspecionar <span class="l3-q" aria-hidden="true"></span>. A referência <span class="l3-r" aria-hidden="true"></span> fica onde está.'
      : '<b>Clique</b> num pixel para escolher a referência <span class="l3-r" aria-hidden="true"></span>.';
    desenhar();
  }
  document.addEventListener('item-ativo', e => { if (String(e.detail).startsWith('3')) aplicarItem(e.detail); });

  window.l3Escolher = k => { ref = k; insp = -1; sim = rc.similaridade(k); desenhar(); };
  window.l3Inspecionar = k => { modo = 'insp'; insp = k; desenhar(); };
  desenhar();
});
