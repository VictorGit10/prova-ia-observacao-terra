// Respostas, resultados registrados e entrega. Tudo fica no navegador: nada é enviado para servidor nenhum.
'use strict';
const CHAVE = 'lugar-em-numeros'; // nome antigo mantido para não perder respostas já salvas
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

let dados = {};
try { dados = JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch (e) { dados = {}; }
dados.textos = dados.textos || {};
dados.resultados = dados.resultados || {};
// respostas da antiga Questão 4, que virou os itens 3d, 2c e 3e
[['4a', '3d'], ['4b', '2c'], ['4c', '3e']].forEach(([v, n]) => { if (dados.textos[v] && !dados.textos[n]) dados.textos[n] = dados.textos[v]; delete dados.textos[v]; });
if (!/^0\.\d{5}$/.test(dados.semente || '')) {
  dados.semente = '0.' + String(10000 + crypto.getRandomValues(new Uint32Array(1))[0] % 90000);
}
let avisou = false;
function salvar() {
  try { localStorage.setItem(CHAVE, JSON.stringify(dados)); }
  catch (e) { if (!avisou) { avisou = true; alert('O navegador não deixou salvar as respostas. Baixe uma cópia antes de fechar a página.'); } }
}

// Imagens ficam no IndexedDB (no localStorage não cabem)
const banco = new Promise((ok, erro) => {
  const p = indexedDB.open(CHAVE, 1);
  p.onupgradeneeded = () => p.result.createObjectStore('img');
  p.onsuccess = () => ok(p.result);
  p.onerror = () => erro(p.error);
});
banco.catch(() => {});
async function imgGravar(q, url) {
  const t = (await banco).transaction('img', 'readwrite');
  url ? t.objectStore('img').put(url, q) : t.objectStore('img').delete(q);
  return new Promise((ok, erro) => { t.oncomplete = ok; t.onerror = t.onabort = () => erro(t.error); });
}
async function imgLer(q) {
  const r = (await banco).transaction('img').objectStore('img').get(q);
  return new Promise((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
}
const imagens = {};

// ---------- resultado registrado (Questões 1 a 3) ----------
function mostrarResultado(q) {
  const caixa = $(`.q[data-q="${q}"] .resultado`);
  if (!caixa) return;
  const r = dados.resultados[q];
  caixa.innerHTML = '';
  caixa.classList.toggle('vazio', !r);
  if (!r) {
    const p = document.createElement('p');
    p.textContent = 'Ainda sem resultado registrado.';
    caixa.append(p);
    depoisDeMudar();
    return;
  }
  if (r.titulo) { const h = document.createElement('p'); h.className = 'r-titulo'; h.textContent = r.titulo; caixa.append(h); }
  if (imagens[q]) { const i = new Image(); i.src = imagens[q]; i.alt = 'Resultado registrado no item ' + q.slice(1); caixa.append(i); }
  if (r.linhas) {
    const ul = document.createElement('ul'); ul.className = 'r-linhas';
    r.linhas.forEach(l => { const li = document.createElement('li'); li.textContent = l; ul.append(li); });
    caixa.append(ul);
  }
  if (r.tabela) {
    const t = document.createElement('table'); t.className = 'r-tabela';
    r.tabela.forEach((linha, i) => {
      const tr = document.createElement('tr');
      linha.forEach(c => { const td = document.createElement(i === 0 ? 'th' : 'td'); td.textContent = c; tr.append(td); });
      if (r.destaque && r.destaque.includes(i)) tr.className = 'r-dest';
      t.append(tr);
    });
    caixa.append(t);
  }
  const tirar = document.createElement('button'); tirar.type = 'button'; tirar.className = 'link r-tirar'; tirar.textContent = 'Remover este resultado';
  tirar.onclick = () => { delete dados.resultados[q]; delete imagens[q]; salvar(); imgGravar(q, null).catch(() => {}); mostrarResultado(q); };
  caixa.append(tirar);
  depoisDeMudar();
}
function depoisDeMudar() { pendencias(); marcarTelas(); montarGaleria(); }
// usado pelas ferramentas: registrar(q, {titulo, linhas, tabela, destaque, img})
window.registrar = async (q, r) => {
  const { img, ...resto } = r;
  dados.resultados[q] = resto; salvar();
  if (img) { imagens[q] = img; try { await imgGravar(q, img); } catch (e) { alert('O resultado aparece na página, mas o navegador não deixou salvar a imagem. Baixe uma cópia das respostas antes de fechar.'); } }
  else { delete imagens[q]; imgGravar(q, null).catch(() => {}); }
  mostrarResultado(q);
};

// ---------- captura manual (só no Extra) ----------
async function reduzir(arquivo) {
  const bmp = await createImageBitmap(arquivo);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}
function mostrarCaptura(q, url) {
  const caixa = $(`.q[data-q="${q}"] .img`);
  $('img', caixa)?.remove();
  $('button', caixa).hidden = !url;
  if (url) { imagens[q] = url; const i = new Image(); i.src = url; i.alt = 'Captura do item'; caixa.prepend(i); }
  else delete imagens[q];
  marcarExtra(); pendencias();
}
async function receber(q, arquivo) {
  if (!arquivo || !arquivo.type.startsWith('image/')) return;
  let url;
  try { url = await reduzir(arquivo); } catch (e) { alert('Não consegui abrir essa imagem. Use PNG ou JPG.'); return; }
  mostrarCaptura(q, url);
  try { await imgGravar(q, url); } catch (e) { alert('A imagem aparece na página, mas o navegador não deixou salvar. Baixe uma cópia das respostas antes de fechar.'); }
}
function marcarExtra() {
  const x = $('#extra'); if (x) x.classList.toggle('respondido', ['xa', 'xb'].some(q => (dados.textos[q] || '').trim() || imagens[q]));
}

// ---------- monta cada item ----------
window.registradores = {}; // cada ferramenta põe aqui a função que registra o item: registradores['1'](q)
$$('.q').forEach(div => {
  const q = div.dataset.q;
  div.id = 'item-' + q;
  const cod = document.createElement('b'); cod.className = 'q-letra'; cod.textContent = q.slice(1) + ')'; cod.setAttribute('aria-label', 'Item ' + q.slice(1)); div.prepend(cod);
  const pergunta = $('.pergunta', div); pergunta.id = 'enun-' + q;
  if (div.dataset.res) {
    const faz = document.createElement('div'); faz.className = 'registro';
    const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'botao bt-registrar'; bt.textContent = 'Registrar resultado';
    const av = document.createElement('p'); av.className = 'r-aviso'; av.setAttribute('role', 'status');
    bt.onclick = async () => {
      const f = window.registradores[q[0]];
      if (!f) { av.textContent = 'A ferramenta ainda está carregando. Espere um instante.'; return; }
      av.textContent = await f(q) || '';
    };
    faz.append(bt, av);
    const r = document.createElement('div'); r.className = 'resultado vazio';
    pergunta.before(faz, r);
  }
  const ta = document.createElement('textarea');
  ta.dataset.campo = q; ta.setAttribute('aria-labelledby', pergunta.id);
  ta.placeholder = 'Sua resposta.';
  const copia = document.createElement('div'); copia.className = 'copia';
  pergunta.after(ta, copia);
  if (div.dataset.img) {
    const caixa = document.createElement('div'); caixa.className = 'img';
    const dica = document.createElement('p'); dica.textContent = 'Captura do Earth Engine: escolha o arquivo ou cole com Ctrl+V dentro do campo de resposta.';
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.setAttribute('aria-label', 'Captura do Earth Engine');
    inp.onchange = () => { receber(q, inp.files[0]); inp.value = ''; };
    const tirar = document.createElement('button'); tirar.type = 'button'; tirar.className = 'link'; tirar.textContent = 'Remover captura'; tirar.hidden = true;
    tirar.onclick = () => { mostrarCaptura(q, null); imgGravar(q, null).catch(() => {}); };
    caixa.append(dica, inp, tirar); pergunta.before(caixa);
    ta.addEventListener('paste', e => {
      const f = [...(e.clipboardData?.files || [])].find(a => a.type.startsWith('image/'));
      if (f) { e.preventDefault(); receber(q, f); }
    });
  }
});

// ---------- telas e roteiro ----------
const itemCompleto = d => !!((dados.textos[d.dataset.q] || '').trim()) && (!d.dataset.res || !!dados.resultados[d.dataset.q]);
$$('.roteiro').forEach(rot => {
  const itens = $$('.q', rot);
  if (itens.length < 2) { itens.forEach(d => d.classList.add('ativo')); return; }
  const abas = document.createElement('div'); abas.className = 'r-abas'; abas.setAttribute('role', 'tablist');
  itens.forEach(d => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.alvo = d.dataset.q; b.textContent = d.dataset.q.slice(1);
    b.setAttribute('role', 'tab'); b.title = 'Item ' + d.dataset.q.slice(1);
    b.onclick = () => ativarItem(d.dataset.q);
    abas.append(b);
  });
  const rot2 = document.createElement('p'); rot2.className = 'r-rotulo'; rot2.textContent = 'Itens';
  rot.prepend(rot2, abas);
  const nav = document.createElement('div'); nav.className = 'r-nav';
  const ant = document.createElement('button'); ant.type = 'button'; ant.className = 'link'; ant.textContent = '← item anterior';
  const prox = document.createElement('button'); prox.type = 'button'; prox.className = 'botao bt-prox';
  nav.append(ant, prox);
  const ex = $('.exemplo', rot); (ex || rot.lastChild).before ? (ex ? ex.before(nav) : rot.append(nav)) : rot.append(nav);
  ant.onclick = () => { const i = itens.findIndex(d => d.classList.contains('ativo')); if (i > 0) ativarItem(itens[i - 1].dataset.q); };
  prox.onclick = () => {
    const i = itens.findIndex(d => d.classList.contains('ativo'));
    if (i < itens.length - 1) ativarItem(itens[i + 1].dataset.q);
    else { const t = rot.closest('.tela').nextElementSibling; if (t) location.hash = '#' + t.id; }
  };
  rot.atualizarNav = () => {
    const i = itens.findIndex(d => d.classList.contains('ativo'));
    ant.hidden = i <= 0;
    const t = rot.closest('.tela').nextElementSibling;
    prox.textContent = i < itens.length - 1 ? `Próximo: item ${itens[i + 1].dataset.q.slice(1)} →` : (t ? `Ir para: ${$(`.telas a[data-tela="${t.id}"]`)?.textContent.trim()} →` : '');
    prox.hidden = !prox.textContent;
  };
});
function ativarItem(q) {
  const d = $(`.q[data-q="${q}"]`); if (!d) return;
  const rot = d.closest('.roteiro');
  $$('.q', rot).forEach(x => x.classList.toggle('ativo', x === d));
  $$('.r-abas button', rot).forEach(b => { b.classList.toggle('ativa', b.dataset.alvo === q); b.setAttribute('aria-selected', b.dataset.alvo === q); });
  rot.atualizarNav && rot.atualizarNav();
  document.dispatchEvent(new CustomEvent('item-ativo', { detail: q }));
}
function marcarTelas() {
  $$('.telas a').forEach(a => {
    const t = $('#' + a.dataset.tela);
    const itens = t ? $$('.q:not([data-opcional])', t) : [];
    a.classList.toggle('feita', itens.length > 0 && itens.every(itemCompleto));
  });
  $$('.r-abas button').forEach(b => { const d = $(`.q[data-q="${b.dataset.alvo}"]`); b.classList.toggle('feito', itemCompleto(d)); });
}
function mostrarTela() {
  const h = decodeURIComponent(location.hash.slice(1));
  const id = h.replace(/[^\w-]/g, '');
  let tela = id && !h.startsWith('item-') ? $('#' + id) : null, item = null;
  if (h.startsWith('item-')) { item = h.slice(5); tela = $(`.q[data-q="${item}"]`)?.closest('.tela'); }
  if (!tela || !tela.classList.contains('tela')) tela = $('#inicio');
  $$('.tela').forEach(t => t.classList.toggle('ativa', t === tela));
  $$('.telas a').forEach(a => a.classList.toggle('atual', a.dataset.tela === tela.id));
  const rot = $('.roteiro', tela);
  if (rot) {
    const alvo = item || ($$('.q.ativo', rot)[0]?.dataset.q) || ($$('.q', rot).find(d => !itemCompleto(d)) || $('.q', rot))?.dataset.q;
    if (alvo) ativarItem(alvo);
  }
  window.scrollTo(0, 0);
  document.dispatchEvent(new CustomEvent('tela-ativa', { detail: tela.id }));
}
window.addEventListener('hashchange', mostrarTela);

// Itens que comparam resultados (data-ver="1c,3a") mostram, no próprio item, o que foi registrado antes
function montarGaleria() {
  $$('.q[data-ver]').forEach(div => {
    let g = $('.lembrete', div);
    if (!g) { g = document.createElement('div'); g.className = 'lembrete'; $('.pergunta', div).before(g); }
    g.innerHTML = '';
    div.dataset.ver.split(',').forEach(q => {
      const r = dados.resultados[q], f = document.createElement('figure');
      const cap = document.createElement('figcaption'); cap.innerHTML = `<b>${q}</b> `; cap.append(r ? (r.titulo || '') : 'ainda não registrado');
      f.append(cap);
      if (r && imagens[q]) { const i = new Image(); i.src = imagens[q]; i.alt = 'Resultado ' + q; f.append(i); }
      if (r && r.linhas) { const p = document.createElement('p'); p.textContent = r.linhas.slice(0, 2).join(' '); f.append(p); }
      if (!r) f.classList.add('vazio');
      g.append(f);
    });
  });
}

function atualizar(el) {
  const div = el.closest('.q');
  if (!div) return;
  $('.copia', div).textContent = el.value || '(sem resposta)';
  if (/^x[ab]$/.test(el.dataset.campo)) marcarExtra();
}
function carregarTextos() {
  $$('[data-campo]').forEach(el => { el.value = dados.textos[el.dataset.campo] || ''; if (el.closest('.q')) atualizar(el); });
  $$('[data-espelho]').forEach(e => { e.textContent = dados.textos[e.dataset.espelho] || ''; });
  $$('.semente').forEach(e => { e.textContent = dados.semente.slice(2); });
}
document.addEventListener('input', e => {
  const el = e.target.closest('[data-campo]');
  if (!el) return;
  dados.textos[el.dataset.campo] = el.value;
  $$(`[data-espelho="${el.dataset.campo}"]`).forEach(x => { x.textContent = el.value; });
  salvar(); atualizar(el); pendencias(); marcarTelas();
});
function pendencias() {
  const caixa = $('#falta'); if (!caixa) return;
  const f = [];
  if (!(dados.textos.nome || '').trim()) f.push(['nome', '#inicio']);
  if (!(dados.textos.matricula || '').trim()) f.push(['matrícula', '#inicio']);
  $$('.q:not([data-opcional])').forEach(d => {
    const q = d.dataset.q, n = q[0] + q.slice(1);
    if (d.dataset.res && !dados.resultados[q]) f.push([`${n}: registrar o resultado`, '#item-' + q]);
    if (!(dados.textos[q] || '').trim()) f.push([`${n}: escrever a resposta`, '#item-' + q]);
  });
  caixa.innerHTML = '';
  caixa.classList.toggle('completo', !f.length);
  if (!f.length) { caixa.textContent = 'Tudo preenchido. Pode gerar o PDF.'; return; }
  const p = document.createElement('p'); p.textContent = f.length === 1 ? 'Falta 1 coisa:' : `Faltam ${f.length} coisas:`; caixa.append(p);
  const ul = document.createElement('ul');
  f.forEach(([t, h]) => { const li = document.createElement('li'); const a = document.createElement('a'); a.href = h; a.textContent = t; li.append(a); ul.append(li); });
  caixa.append(ul);
}

// ---------- Extra: script do Earth Engine preenchido ----------
const montarScript = async () => {
  const r = await fetch('gee.js'); if (!r.ok) throw new Error(r.status);
  let s = await r.text();
  const nome = ($('#gNome')?.value || '').trim().replace(/['\\]/g, '');
  const nums = ($('#gCoord')?.value || '').match(/-?\d+(?:[.,]\d+)?/g);
  if (nome) s = s.replace(/var NOME = '[^']*';/, `var NOME = '${nome}';`);
  if (nums && nums.length >= 2) {
    const lat = +nums[0].replace(',', '.'), lon = +nums[1].replace(',', '.');
    s = s.replace(/var LUGAR = \[[^\]]*\];/, `var LUGAR = [${lon}, ${lat}];`);
  }
  return s.replace(/var SORTEIO = \d+;/, `var SORTEIO = ${dados.semente.slice(2)};`);
};
if ($('#copiar')) $('#copiar').onclick = async () => {
  const aviso = $('#avisoCopia');
  try {
    await navigator.clipboard.writeText(await montarScript());
    aviso.textContent = 'Script copiado, já com o seu lugar e o seu número de sorteio. Cole num arquivo novo do Earth Engine e clique em Run.';
  } catch (e) {
    aviso.textContent = 'Não consegui copiar daqui. Clique em “Ver o script”, selecione tudo, copie e preencha as três linhas do topo.';
  }
};

// ---------- entrega ----------
$('#pdf').onclick = () => {
  const t = document.title;
  document.title = 'prova - ' + (dados.textos.nome || 'sem nome');
  window.print();
  document.title = t;
};
$('#baixar').onclick = () => {
  const b = new Blob([JSON.stringify({ ...dados, imagens })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b); a.download = 'prova-parecido-respostas.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
$('#abrir').onchange = async e => {
  const arq = e.target.files[0]; e.target.value = '';
  if (!arq) return;
  try {
    const d = JSON.parse(await arq.text());
    if (!d || typeof d.textos !== 'object' || !d.textos || !/^0\.\d{5}$/.test(d.semente || '')) throw new Error('formato');
    if (Object.keys(dados.textos).length && !confirm('Isso troca as respostas desta página pelas da cópia. Continuar?')) return;
    const textos = {};
    $$('[data-campo]').forEach(el => { const v = d.textos[el.dataset.campo]; if (typeof v === 'string') textos[el.dataset.campo] = v; });
    const resultados = {};
    for (const [q, r] of Object.entries(d.resultados || {})) if ($(`.q[data-q="${q}"][data-res]`) && r && typeof r === 'object') resultados[q] = r;
    dados = { textos, resultados, semente: d.semente };
    salvar();
    for (const q of new Set([...Object.keys(imagens), ...Object.keys(d.imagens || {})])) {
      const u = (d.imagens || {})[q];
      await imgGravar(q, typeof u === 'string' && u.startsWith('data:image/jpeg;base64,') ? u : null).catch(() => {});
    }
    location.reload(); // recarrega para abrir o recorte do sorteio da cópia
  } catch (err) {
    $('#avisoEntrega').textContent = 'Esse arquivo não é uma cópia das respostas desta prova.';
  }
};

// avisos das ferramentas: verde quando registrou, vermelho quando falta algo
new MutationObserver(ms => ms.forEach(m => {
  const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
  if (el && el.classList.contains('r-aviso')) el.classList.toggle('ok', el.textContent.startsWith('Registrado'));
})).observe(document.body, { subtree: true, childList: true, characterData: true });

carregarTextos(); salvar();
$$('.q[data-res]').forEach(d => mostrarResultado(d.dataset.q));
mostrarTela(); marcarTelas();
Promise.all($$('.q[data-res], .q[data-img]').map(d => imgLer(d.dataset.q).then(u => {
  if (!u) return;
  imagens[d.dataset.q] = u;
  if (d.dataset.img) mostrarCaptura(d.dataset.q, u); else mostrarResultado(d.dataset.q);
}).catch(() => {}))).then(depoisDeMudar);
pendencias();
