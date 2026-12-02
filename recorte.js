// Carrega o recorte de satélite sorteado para esta pessoa (usado na capa e nas Questões 1 e 3).
// Arquivo .bin: vermelho (uint16), infravermelho (uint16), classe do MapBiomas (uint8)
// e os 64 números do AlphaEarth (int8, multiplicados por 127), para cada pixel de 20 m.
'use strict';
window.CLASSES = {
  1: { nome: 'vegetação nativa', cor: '#2e6b3c' },
  2: { nome: 'pasto', cor: '#e0a526' },
  3: { nome: 'lavoura', cor: '#b5679b' },
  4: { nome: 'água', cor: '#2b6ca3' },
  5: { nome: 'outros', cor: '#8a8f87' }
};
window.recorte = (async () => {
  const sem = typeof dados === 'object' && /^0\.\d{5}$/.test(dados.semente || '') ? +dados.semente.slice(2) : 12345;
  const lista = await (await fetch('recortes/recortes.json')).json();
  const info = lista[sem % lista.length];
  const [buf, img] = await Promise.all([
    fetch(`recortes/${info.id}.bin`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }),
    new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = `recortes/${info.id}.jpg`; })
  ]);
  const N = info.n, P = N * N;
  const R = new Uint16Array(buf, 0, P), I = new Uint16Array(buf, 2 * P, P), C = new Uint8Array(buf, 4 * P, P), E = new Int8Array(buf, 5 * P, P * 64);
  const norma = new Float32Array(P);
  for (let k = 0; k < P; k++) { let s = 0; for (let b = 0; b < 64; b++) { const v = E[k * 64 + b]; s += v * v; } norma[k] = Math.sqrt(s) || 1; }
  // similaridade (produto escalar dos vetores normalizados) de todos os pixels com o pixel k
  function similaridade(k) {
    const out = new Float32Array(P), o = k * 64;
    for (let j = 0; j < P; j++) {
      let s = 0; const p = j * 64;
      for (let b = 0; b < 64; b++) s += E[o + b] * E[p + b];
      out[j] = s / (norma[k] * norma[j]);
    }
    return out;
  }
  document.querySelectorAll('.recorte-nome').forEach(e => { e.textContent = info.municipio; });
  document.querySelectorAll('.recorte-num').forEach(e => { e.textContent = info.id; });
  return { info, N, R, I, C, E, norma, img, similaridade, semente: sem };
})();
window.recorte.catch(() => {
  document.querySelectorAll('.sem-recorte').forEach(e => { e.hidden = false; });
});
