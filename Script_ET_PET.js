// ===================================================================
// SCRIPT: EVAPOTRANSPIRAÇÃO (ET e PET)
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
var colecaoET = ee.ImageCollection('MODIS/061/MOD16A2GF').select(['ET', 'PET']);

// --- 3. CÁLCULO DAS ESTATÍSTICAS ---
var redutores = ee.Reducer.mean().combine(ee.Reducer.median(), '', true).combine(ee.Reducer.stdDev(), '', true);

var estatisticasAnuaisET = ee.FeatureCollection(anos.map(function(ano) {
  var dataInicioAno = ee.Date.fromYMD(ano, 1, 1);
  var dataFimAno = ee.Date.fromYMD(ano, 12, 31);
  
  var etAnual = colecaoET.filterDate(dataInicioAno, dataFimAno).sum().multiply(0.1);
  
  var statsET = etAnual.reduceRegion({
    reducer: redutores,
    geometry: caatinga.geometry(),
    scale: escala,
    maxPixels: 1e13
  });
  
  return ee.Feature(null, {
    'ano': ano,
    'system:time_start': dataInicioAno.millis(),
    'et_media': statsET.get('ET_mean'),
    'et_mediana': statsET.get('ET_median'),
    'et_dp': statsET.get('ET_stdDev'),
    'pet_media': statsET.get('PET_mean'),
    'pet_mediana': statsET.get('PET_median'),
    'pet_dp': statsET.get('PET_stdDev')
  });
}));

print('Tabela de ET/PET Anual (500m):', estatisticasAnuaisET);

// --- 4. GERAÇÃO DOS GRÁFICOS ---
var graficoET = ui.Chart.feature.byFeature({
  features: estatisticasAnuaisET,
  xProperty: 'system:time_start',
  yProperties: ['et_media', 'et_mediana', 'et_dp']
}).setChartType('LineChart')
  .setSeriesNames(['Média', 'Mediana', 'Desvio Padrão'])
  .setOptions({
    title: 'Evapotranspiração Real (ET) Anual na Caatinga (500m)',
    vAxis: {title: 'ET (mm/ano)'},
    hAxis: {title: 'Ano', format: 'yyyy'},
    colors: ['cyan', 'gray', 'purple']
  });
print(graficoET);

var graficoPET = ui.Chart.feature.byFeature({
  features: estatisticasAnuaisET,
  xProperty: 'system:time_start',
  yProperties: ['pet_media', 'pet_mediana', 'pet_dp']
}).setChartType('LineChart')
  .setSeriesNames(['Média', 'Mediana', 'Desvio Padrão'])
  .setOptions({
    title: 'Evapotranspiração Potencial (PET) Anual na Caatinga (500m)',
    vAxis: {title: 'PET (mm/ano)'},
    hAxis: {title: 'Ano', format: 'yyyy'},
    colors: ['navy', 'gray', 'purple']
  });
print(graficoPET);

// --- 5. EXPORTAÇÃO DOS DADOS ---
Export.table.toDrive({
  collection: estatisticasAnuaisET,
  description: 'Estatisticas_ET_PET_Caatinga_2004-2024_500m',
  folder: 'Exemplo',
  fileNamePrefix: 'dados_et_pet_caatinga_500m',
  fileFormat: 'CSV'
});
