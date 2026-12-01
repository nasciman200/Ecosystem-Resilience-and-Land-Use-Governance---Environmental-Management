// ===================================================================
// SCRIPT : PRECIPITAÇÃO
// ===================================================================

// --- 1. CONFIGURAÇÃO INICIAL ---
var caatinga = ee.FeatureCollection("projects/ee-my-lucas-nascimento/assets/Biome_Caatinga");
Map.centerObject(caatinga, 6);
Map.addLayer(caatinga, {color: 'orange', fillColor: 'FFFFFF00'}, 'Caatinga');
var anoInicio = 2004;
var anoFim = 2024;
var anos = ee.List.sequence(anoInicio, anoFim);
var escala = 500;

// --- 2. CARREGAMENTO DA COLEÇÃO DE DADOS ---
var colecaoPrecipitacao = ee.ImageCollection("UCSB-CHG/CHIRPS/DAILY").select('precipitation');

// --- 3. CÁLCULO DAS ESTATÍSTICAS ---
var redutores = ee.Reducer.mean().combine(ee.Reducer.median(), '', true).combine(ee.Reducer.stdDev(), '', true);

var estatisticasAnuaisPrec = ee.FeatureCollection(anos.map(function(ano) {
  var dataInicioAno = ee.Date.fromYMD(ano, 1, 1);
  var dataFimAno = ee.Date.fromYMD(ano, 12, 31);
  
  var precAnual = colecaoPrecipitacao.filterDate(dataInicioAno, dataFimAno).sum();
  
  var statsPrec = precAnual.reduceRegion({
    reducer: redutores,
    geometry: caatinga.geometry(),
    scale: escala,
    maxPixels: 1e13
  });
  
  return ee.Feature(null, {
    'ano': ano,
    'system:time_start': dataInicioAno.millis(),
    'prec_media': statsPrec.get('precipitation_mean'),
    'prec_mediana': statsPrec.get('precipitation_median'),
    'prec_dp': statsPrec.get('precipitation_stdDev')
  });
}));

print('Tabela de Precipitação Anual (500m):', estatisticasAnuaisPrec);

// --- 4. GERAÇÃO DO GRÁFICO ---
var graficoPrec = ui.Chart.feature.byFeature({
  features: estatisticasAnuaisPrec,
  xProperty: 'system:time_start',
  yProperties: ['prec_media', 'prec_mediana', 'prec_dp']
}).setChartType('LineChart')
  .setSeriesNames(['Média', 'Mediana', 'Desvio Padrão'])
  .setOptions({
    title: 'Precipitação Anual na Caatinga (500m)',
    vAxis: {title: 'Precipitação (mm/ano)'},
    hAxis: {title: 'Ano', format: 'yyyy'},
    colors: ['blue', 'gray', 'purple']
  });
print(graficoPrec);

// --- 5. EXPORTAÇÃO DOS DADOS ---
Export.table.toDrive({
  collection: estatisticasAnuaisPrec,
  description: 'Estatisticas_Precipitacao_Caatinga_2004-2024_500m',
  folder: 'Exemplo',
  fileNamePrefix: 'dados_precipitacao_caatinga_500m',
  fileFormat: 'CSV'
});
