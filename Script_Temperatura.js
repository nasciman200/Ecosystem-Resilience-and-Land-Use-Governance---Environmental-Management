// ===================================================================
// SCRIPT: TEMPERATURA - FONTE ERA5-Land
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
var colecaoTemperatura = ee.ImageCollection('ECMWF/ERA5_LAND/MONTHLY_AGGR').select('temperature_2m');

// --- 3. CÁLCULO DAS ESTATÍSTICAS ---
var redutores = ee.Reducer.mean().combine(ee.Reducer.median(), '', true).combine(ee.Reducer.stdDev(), '', true);

var estatisticasAnuaisTemp = ee.FeatureCollection(anos.map(function(ano) {
  var dataInicioAno = ee.Date.fromYMD(ano, 1, 1);
  var dataFimAno = ee.Date.fromYMD(ano, 12, 31);
  
  // A conversão de Kelvin para Celsius continua a mesma
  var tempAnual = colecaoTemperatura.filterDate(dataInicioAno, dataFimAno)
      .mean().subtract(273.15);
  
  var statsTemp = tempAnual.reduceRegion({
    reducer: redutores,
    geometry: caatinga.geometry(),
    scale: escala,
    maxPixels: 1e13
  });
  
  return ee.Feature(null, {
    'ano': ano,
    'system:time_start': dataInicioAno.millis(),
    // <<< Nomes das propriedades atualizados para a banda 'temperature_2m'
    'temp_media': statsTemp.get('temperature_2m_mean'),
    'temp_mediana': statsTemp.get('temperature_2m_median'),
    'temp_dp': statsTemp.get('temperature_2m_stdDev')
  });
}));

print('Tabela de Temperatura Anual (ERA5, 500m):', estatisticasAnuaisTemp);

// --- 4. GERAÇÃO DO GRÁFICO ---
var graficoTemp = ui.Chart.feature.byFeature({
  features: estatisticasAnuaisTemp,
  xProperty: 'system:time_start',
  yProperties: ['temp_media', 'temp_mediana', 'temp_dp']
}).setChartType('LineChart')
  .setSeriesNames(['Média', 'Mediana', 'Desvio Padrão'])
  .setOptions({
    title: 'Temperatura Anual do Ar (ERA5) na Caatinga (500m)',
    vAxis: {title: 'Temperatura (°C)'},
    hAxis: {title: 'Ano', format: 'yyyy'},
    colors: ['red', 'gray', 'purple']
  });
print(graficoTemp);

// --- 5. EXPORTAÇÃO DOS DADOS ---
Export.table.toDrive({
  collection: estatisticasAnuaisTemp,
  description: 'Estatisticas_Temperatura_ERA5_Caatinga_2004-2024_500m',
  folder: 'Exemplo',
  fileNamePrefix: 'dados_temperatura_era5_caatinga_500m',
  fileFormat: 'CSV'
});
