// Questão 2: busca por sentido com um modelo de embeddings de texto que roda no próprio navegador.
'use strict';
(function () {
  const raiz = document.getElementById('frases');
  if (!raiz) return;
  const $ = s => raiz.querySelector(s);
  const MODELO = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
  const LIBRARIA = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3';
  const itens = [...raiz.querySelectorAll('.fr-lista li')];
  const textos = itens.map(li => li.textContent.trim());
  const VAZIAS = new Set('a o as os um uma uns umas de da do das dos em na no nas nos e ou com sem por para pra pelo pela pelos pelas que se ao aos à às é ser foi tem há mais muito muita bem já onde como quando não'.split(' '));
  const norm = t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const palavras = t => norm(t).match(/[a-z0-9]+/g) || [];
  const proibidas = new Set(textos.flatMap(palavras).filter(w => !VAZIAS.has(w)));
  const num = v => v.toFixed(2).replace('.', ',');

  let modelo = null, vetores = null, alvo = -1, ultimo = null;
  const estado = $('#frEstado');

  // escolher a descrição-alvo
  itens.forEach((li, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'fr-alvo';
    b.innerHTML = `<span class="fr-n">${i + 1}</span>`; b.append(textos[i]);
    b.onclick = () => { alvo = i; itens.forEach((l, j) => l.classList.toggle('escolhida', j === i)); atualizarAviso(); $('#frBusca').focus(); };
    li.textContent = ''; li.append(b);
  });

  async function vetor(lista) { return (await modelo(lista, { pooling: 'mean', normalize: true })).tolist(); }
  const produto = (a, b) => a.reduce((t, x, i) => t + x * b[i], 0);

  $('#frCarregar').onclick = async () => {
    const botao = $('#frCarregar');
    botao.disabled = true; estado.textContent = 'Carregando...';
    try {
      const { pipeline } = await import(LIBRARIA);
      let visto = '';
      modelo = await pipeline('feature-extraction', MODELO, {
        dtype: 'q8',
        progress_callback: p => {
          if (p.status === 'progress' && p.file.endsWith('.onnx')) {
            const s = 'Baixando o modelo: ' + Math.round(p.progress) + '%';
            if (s !== visto) { visto = s; estado.textContent = s; }
          }
        }
      });
      estado.textContent = 'Transformando as oito descrições em números...';
      vetores = await vetor(textos);
      estado.textContent = 'Modelo pronto.';
      botao.hidden = true; raiz.classList.add('pronto');
      $('#frBusca').disabled = false; $('#frBuscar').disabled = false;
      atualizarAviso();
    } catch (e) {
      botao.disabled = false;
      estado.textContent = 'Não consegui carregar o modelo. Confira a internet e tente de novo (Chrome, Edge ou Firefox atualizados).';
    }
  };

  function repetidas() { return [...new Set(palavras($('#frBusca').value).filter(w => proibidas.has(w)))]; }
  function atualizarAviso() {
    const rep = repetidas(), av = $('#frRepetidas');
    if (rep.length) av.textContent = 'Estas palavras já aparecem nas descrições: ' + rep.join(', ') + '. Troque por outras.';
    else if (modelo && alvo < 0) av.textContent = 'Primeiro clique na descrição que você quer encontrar.';
    else av.textContent = '';
  }
  $('#frBusca').addEventListener('input', atualizarAviso);

  async function buscar() {
    const busca = $('#frBusca').value.trim();
    if (!modelo || !busca) return;
    if (alvo < 0 || repetidas().length) { atualizarAviso(); return; }
    $('#frBuscar').disabled = true;
    const [v] = await vetor([busca]);
    const ranking = textos.map((t, i) => ({ i, t, s: produto(v, vetores[i]) })).sort((a, b) => b.s - a.s);
    const pos = ranking.findIndex(r => r.i === alvo) + 1;
    ultimo = { busca, ranking, alvo, pos };
    const ol = $('#frRanking'); ol.innerHTML = '';
    for (const r of ranking) {
      const li = document.createElement('li');
      if (r.i === alvo) li.className = 'e-alvo';
      const barra = document.createElement('span'); barra.className = 'fr-barra'; barra.style.width = Math.max(0, r.s) * 100 + '%';
      const valor = document.createElement('b'); valor.textContent = num(r.s);
      const texto = document.createElement('span'); texto.textContent = `${r.i + 1}. ${r.t}`;
      li.append(valor, texto, barra);
      if (r.i === alvo) { const m = document.createElement('em'); m.textContent = 'a que você queria'; li.append(m); }
      ol.append(li);
    }
    const veredito = $('#frVeredito');
    veredito.className = pos === 1 ? 'acertou' : 'enganou';
    veredito.textContent = pos === 1
      ? `Acertou: a descrição ${alvo + 1}, que você queria, ficou em 1º lugar.`
      : `Enganou: a descrição ${alvo + 1}, que você queria, ficou em ${pos}º lugar. Em 1º ficou a descrição ${ranking[0].i + 1}.`;
    $('#frBuscaFeita').textContent = `“${busca}”`;
    $('#frResultado').hidden = false;
    $('#frBuscar').disabled = false;
  }
  $('#frBuscar').onclick = buscar;
  $('#frBusca').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); buscar(); } });

  window.registradores['2'] = async q => {
    if (!modelo) return 'Carregue o modelo e faça uma busca antes de registrar.';
    if (!ultimo) return 'Faça uma busca antes de registrar.';
    const acertou = ultimo.pos === 1;
    if (q === '2a' && !acertou) return 'O item a pede uma busca que acertou. Esta enganou: registre no item b.';
    if (q === '2b' && acertou) return 'O item b pede uma busca que enganou. Esta acertou: registre no item a.';
    const linhas = [`Descrição que eu queria: ${ultimo.alvo + 1}. ${textos[ultimo.alvo]}`,
      acertou ? 'Ela ficou em 1º lugar.' : `Ela ficou em ${ultimo.pos}º lugar; em 1º ficou a descrição ${ultimo.ranking[0].i + 1}.`];
    const tabela = [['Lugar', 'Similaridade', 'Descrição'], ...ultimo.ranking.map((r, i) => [`${i + 1}º`, num(r.s), `${r.i + 1}. ${r.t}`])];
    await window.registrar(q, { titulo: `Busca: “${ultimo.busca}”`, linhas, tabela, destaque: [ultimo.pos] });
    return `Registrado no item ${q.slice(1)}.`;
  };

  // teste automático (usado para montar o gabarito)
  window.frTestar = async buscas => {
    const r = {};
    for (const b of buscas) {
      const [v] = await vetor([b]);
      r[b] = textos.map((t, i) => [+produto(v, vetores[i]).toFixed(2), t]).sort((a, c) => c[0] - a[0]).slice(0, 3);
    }
    return r;
  };
  window.frVetor = async t => (await vetor([t]))[0];
})();
