// PROVA FINAL - Extra: lugares parecidos com o seu, dentro do município (por exemplo, Goiânia)
// Mude só as três linhas abaixo. Depois clique em Run.

var NOME = 'Parque Flamboyant';      // nome ou apelido do lugar
var LUGAR = [-49.2383, -16.7101];    // [longitude, latitude] do lugar
var SORTEIO = 0;                     // seu número de sorteio, que está na página da prova

// Segunda rodada (área em vez de ponto): desenhe um polígono em volta do lugar com a ferramenta de
// polígono, no canto superior esquerdo do mapa, e clique em Run de novo. Para voltar ao ponto, apague
// o desenho (passe o mouse em "geometry", no topo do script, e clique na lixeira).

// ======================= daqui para baixo não precisa mexer =======================

var ANO = 2024;      // o mesmo ano dos recortes da prova
var LIMIAR = 0.90;   // a partir daqui um pixel conta como parecido (camada amarela e pontos)
var LIMIARES = [0.95, 0.90, 0.85, 0.80];
var PALETA = ['440154', '3b528b', '21918c', '5ec962', 'fde725'];
var aef = ee.ImageCollection('GOOGLE/SATELLITE_EMBEDDING/V1/ANNUAL');

function num(v, casas) { return Number(v).toFixed(casas).replace('.', ','); }
function coord(c) { return '[' + c[0].toFixed(5) + ', ' + c[1].toFixed(5) + ']'; }

var painel = ui.Panel({style: {position: 'bottom-left', width: '340px', maxHeight: '85%'}});
Map.add(painel);
function escreve(texto, estilo) { var r = ui.Label(texto, estilo || {}); painel.add(r); return r; }
function titulo(texto) { return escreve(texto, {fontWeight: 'bold', margin: '10px 8px 2px 8px'}); }

// Referência: o desenho, se houver; senão, o ponto
var desenho = (typeof geometry !== 'undefined') ? ee.Geometry(geometry) : null;
var ponto = ee.Geometry.Point(LUGAR);
var ref = desenho || ponto;
var municipio = ee.FeatureCollection('FAO/GAUL/2025/level2').filterBounds(desenho ? desenho.centroid(1) : ponto).first();
var area = ee.Feature(municipio).geometry();
var emb = aef.filterDate(ANO + '-01-01', (ANO + 1) + '-01-01').filterBounds(area).mosaic();

function comeca() {
  var espera = escreve('Lendo os 64 números do seu lugar...');
  ee.Dictionary({
    vetor: emb.reduceRegion({reducer: ee.Reducer.mean(), geometry: ref, scale: 10, maxPixels: 1e8}),
    hectares: ref.area(1).divide(1e4),
    municipio: ee.Feature(municipio).get('GAUL2_NAME')
  }).evaluate(function(r, erro) {
    painel.remove(espera);
    if (erro || !r || !r.vetor || r.vetor.A00 === null || r.vetor.A00 === undefined) {
      escreve('Não há dado do AlphaEarth nesse lugar em ' + ANO + '. Escolha um lugar próximo e rode de novo. ' + (erro || ''), {color: 'red'});
      return;
    }
    var bandas = Object.keys(r.vetor).sort();
    var valores = bandas.map(function(b) { return r.vetor[b]; });
    // Numa área, a referência é a média dos vetores; ela é ajustada para comprimento 1, como cada pixel
    var n = Math.sqrt(valores.reduce(function(s, v) { return s + v * v; }, 0));
    valores = valores.map(function(v) { return v / n; });
    var usaArea = r.hectares > 0.05;
    escreve(usaArea ? 'Lugares parecidos com a área desenhada em ' + NOME : 'Lugares parecidos com ' + NOME,
      {fontWeight: 'bold', fontSize: '16px'});
    escreve('Município: ' + r.municipio + '. Referência: ' + (usaArea ?
      'a média dos ' + Math.round(r.hectares * 100).toLocaleString('pt-BR') + ' pixels da área desenhada (' + num(r.hectares, 1) + ' ha).' :
      'um único pixel de 10 m, em ' + coord(LUGAR) + '.'));
    analisa(bandas, valores, r.municipio, usaArea);
  });
}

function analisa(bandas, valores, nomeMunicipio, usaArea) {
  // Similaridade = produto escalar (os vetores do AlphaEarth têm comprimento 1)
  var sim = emb.select(bandas).multiply(ee.Image.constant(valores).rename(bandas))
    .reduce(ee.Reducer.sum()).rename('sim').clip(area);

  Map.setOptions('SATELLITE');
  Map.centerObject(ref, usaArea ? 14 : 12);
  Map.addLayer(sim, {min: 0.5, max: 1, palette: PALETA}, 'Similaridade', false, 0.8);
  Map.addLayer(sim.gte(LIMIAR).selfMask(), {palette: ['f0aa14']}, 'Parecidos (limiar ' + num(LIMIAR, 2) + ')', true, 0.75);
  Map.addLayer(ee.Image().byte().paint(ee.FeatureCollection([ee.Feature(municipio)]), 1, 2), {palette: ['ffffff']}, 'Limite de ' + nomeMunicipio);
  if (usaArea) Map.addLayer(ee.Image().byte().paint(ee.FeatureCollection([ee.Feature(ref)]), 1, 3), {palette: ['ff2d6f']}, 'Área desenhada');
  else Map.addLayer(ponto, {color: 'ff2d6f'}, NOME);

  // 1) Área acima de cada limiar
  titulo('Quanto de ' + nomeMunicipio + ' é parecido com a referência');
  var rotuloArea = escreve('Calculando (pode levar um minuto)...', {whiteSpace: 'pre'});
  ee.Image.cat(LIMIARES.map(function(t, i) {
    return sim.gte(t).multiply(ee.Image.pixelArea()).divide(1e4).rename('t' + i);
  }).concat([ee.Image.pixelArea().divide(1e4).updateMask(sim.mask()).rename('total')]))
    .reduceRegion({reducer: ee.Reducer.sum(), geometry: area, scale: 10, maxPixels: 1e10, tileScale: 8})
    .evaluate(function(r, erro) {
      if (erro) { rotuloArea.setValue('Erro nas áreas: ' + erro); return; }
      rotuloArea.setValue(LIMIARES.map(function(t, i) {
        return 'limiar ' + num(t, 2) + ': ' + Math.round(r['t' + i]).toLocaleString('pt-BR') + ' ha (' +
          num(r['t' + i] / r.total * 100, 1) + '% do município)';
      }).join('\n'));
    });

  // 2) Cinco pontos sorteados para conferir
  titulo('Cinco pontos sorteados para você conferir');
  var rotuloPontos = escreve('Sorteando...', {whiteSpace: 'pre'});
  sim.gte(LIMIAR).rename('classe').toInt().addBands(sim).stratifiedSample({
    numPoints: 0, classBand: 'classe', region: area, scale: 10, seed: SORTEIO,
    classValues: [0, 1], classPoints: [2, 3], geometries: true, tileScale: 8
  }).randomColumn('ordem', SORTEIO).sort('ordem').evaluate(function(fc, erro) {
    if (erro || !fc || fc.features.length === 0) { rotuloPontos.setValue('Não consegui sortear os pontos. ' + (erro || '')); return; }
    var itens = [];
    rotuloPontos.setValue(fc.features.map(function(f, i) {
      var c = f.geometry.coordinates;
      itens.push({label: 'Ponto ' + (i + 1), value: i});
      Map.addLayer(ee.Geometry.Point(c), {color: '00e5ff'}, 'Ponto ' + (i + 1));
      return 'Ponto ' + (i + 1) + ': ' + coord(c) + '\n   o mapa diz ' +
        (f.properties.classe === 1 ? 'PARECIDO' : 'DIFERENTE') + ' (' + num(f.properties.sim, 2) + ')';
    }).join('\n'));
    painel.add(ui.Select({items: itens, placeholder: 'Ir até um ponto...', onChange: function(i) {
      Map.centerObject(ee.Geometry.Point(fc.features[i].geometry.coordinates), 18);
    }}));
    painel.add(ui.Button('Voltar ao meu lugar', function() { Map.centerObject(ref, usaArea ? 15 : 12); }));
    escreve('Dica: para ver a imagem por baixo, desligue a camada amarela em Layers.', {color: '555555', fontSize: '12px'});
  });
}

if (!desenho && !(LUGAR[0] > -75 && LUGAR[0] < -28 && LUGAR[1] > -35 && LUGAR[1] < 6)) {
  escreve('A coordenada caiu fora do Brasil. Confira se a longitude vem primeiro ' +
    '(o Google Maps mostra a latitude primeiro) e se os sinais de menos estão lá.', {color: 'red'});
} else if (!(SORTEIO >= 10000 && SORTEIO <= 99999)) {
  escreve('Preencha SORTEIO com o seu número de sorteio, que está na página da prova ' +
    '(cinco algarismos, sem aspas).', {color: 'red'});
} else {
  comeca();
}
