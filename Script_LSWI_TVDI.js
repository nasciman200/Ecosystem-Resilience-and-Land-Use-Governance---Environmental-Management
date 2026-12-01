// Script TVDI & LSWI 

// =====================================================================================
// --- 1. PARÂMETROS INICIAIS ---
// =====================================================================================

// Defina o período de análise 
var PERIODO_INICIO = '2024-01-01';
var PERIODO_FIM = '2024-12-31';

// Região de interesse (ROI)
var roi = ee.FeatureCollection("projects/ee-my-lucas-nascimento/assets/Biome_Caatinga");
Map.centerObject(roi, 5);
// Map.addLayer(roi, {color: 'yellow', fillColor: 'FFFFFF00'}, 'Biome Caatinga');

var SCALE = 500; 

var startDate = ee.Date(PERIODO_INICIO);
var endDate = ee.Date(PERIODO_FIM);
var ANO_DE_ANALISE = startDate.get('year');

// =====================================================================================
// --- 2. FUNÇÕES AUXILIARES (LSWI e TVDI) ---
// =====================================================================================

// --- Função para mascarar nuvens no MOD09A1 ---
var maskCloudsMOD09 = function(image) {
  var qa = image.select('StateQA');
  // Bits 0-1: Cloud state (0=clear, 1=cloudy, 2=mixed, 3=not set)
  var cloudMask = qa.bitwiseAnd(3).eq(0); 
  return image.updateMask(cloudMask).multiply(0.0001).copyProperties(image, ['system:time_start']);
};

// --- Função para calcular LSWI ---
// LSWI = (NIR - SWIR) / (NIR + SWIR)
// MOD09A1: Band 2 = NIR, Band 6 = SWIR
var calculateLSWI = function(image) {
  var nir = image.select('sur_refl_b02');
  var swir = image.select('sur_refl_b06');
  var lswi = nir.subtract(swir).divide(nir.add(swir)).rename('LSWI');
  return lswi.copyProperties(image, ['system:time_start']);
};

// --- Função para calcular TVDI (Baseado na cena) ---
// TVDI = (LST - LSTmin) / (LSTmax - LSTmin)
var calculateTVDI = function(imageLST, imageNDVI) {
  // Combina LST e NDVI
  var combined = imageLST.addBands(imageNDVI);
  
  var stats = combined.select('LST').reduceRegion({
    reducer: ee.Reducer.minMax(),
    geometry: roi,
    scale: 1000, // LST é nativo 1km
    bestEffort: true,
    maxPixels: 1e10
  });
  
  var lstMin = ee.Number(stats.get('LST_min')); // Borda Úmida (Wet Edge)
  var lstMax = ee.Number(stats.get('LST_max')); // Borda Seca (Dry Edge)
  
  // Cálculo do TVDI
  var tvdi = combined.expression(
    '(LST - min) / (max - min)', {
      'LST': combined.select('LST'),
      'min': lstMin,
      'max': lstMax
    }).rename('TVDI');
    
  // Limita valores entre 0 e 1 (remove ruídos)
  return tvdi.clamp(0, 1);
};


// =====================================================================================
// --- 3. CÁLCULO MENSAL (Loop idêntico ao NPP) ---
// =====================================================================================
var months = ee.List.sequence(1, 12);

var calculateMonthlyIndices = function(month) {
  month = ee.Number(month);
  var m_startDate = ee.Date.fromYMD(ANO_DE_ANALISE, month, 1);
  var m_endDate = m_startDate.advance(1, 'month');

  // --- 3.1 COLEÇÃO LSWI (MOD09A1) ---
  var colRefl = ee.ImageCollection('MODIS/061/MOD09A1')
    .filterDate(m_startDate, m_endDate)
    .filterBounds(roi)
    .map(maskCloudsMOD09);
    
  var lswi_mensal = colRefl.map(calculateLSWI).mean().clip(roi).rename('LSWI');

  // --- 3.2 COLEÇÃO TVDI (MOD11A2 + MOD09A1) ---
  // LST (Temperatura)
  var colLST = ee.ImageCollection('MODIS/061/MOD11A2')
    .filterDate(m_startDate, m_endDate)
    .filterBounds(roi)
    .map(function(img) {
      return img.select('LST_Day_1km').multiply(0.02).subtract(273.15).rename('LST');
    })
    .mean() 
    .clip(roi);

  // NDVI (Vegetação) 
  var ndvi_mensal = colRefl.map(function(img){
    return img.normalizedDifference(['sur_refl_b02', 'sur_refl_b01']).rename('NDVI');
  }).mean().clip(roi); // Média mensal do NDVI

  // Calcula TVDI para o mês agregado
  var tvdi_mensal = calculateTVDI(colLST, ndvi_mensal);

  return lswi_mensal.addBands(tvdi_mensal)
    .set('system:time_start', m_startDate.millis())
    .set('month', month);
};

var monthlyIndices_collection = ee.ImageCollection.fromImages(months.map(calculateMonthlyIndices));


// =====================================================================================
// --- 4. AGREGAÇÃO ANUAL E VISUALIZAÇÃO ---
// =====================================================================================

// Média Anual
var annualMeans = monthlyIndices_collection.mean();
var annualLSWI = annualMeans.select('LSWI');
var annualTVDI = annualMeans.select('TVDI');

var ano_label = ANO_DE_ANALISE.getInfo();

// --- Visualização LSWI ---
// Valores altos (azul) = Alta umidade na folha. Valores baixos (marrom) = Seca.
var lswiVis = {min: -0.2, max: 0.6, palette: ['654321', 'ff0000', 'ffffff', '00ff00', '0000ff']};
Map.addLayer(annualLSWI, lswiVis, 'LSWI Médio Anual ' + ano_label);

// --- Visualização TVDI ---
// Valores altos (vermelho/1.0) = Seca severa no solo. Valores baixos (azul/0.0) = Umidade.
var tvdiVis = {min: 0, max: 1, palette: ['0000ff', '00ff00', 'ffff00', 'ff0000']}; 
Map.addLayer(annualTVDI, tvdiVis, 'TVDI Médio Anual ' + ano_label);

// Estatísticas simples para conferência
var statsLSWI = annualLSWI.reduceRegion({
  reducer: ee.Reducer.mean(), geometry: roi, scale: SCALE, maxPixels: 1e10
});
print('Média LSWI Caatinga:', statsLSWI);


// =====================================================================================
// --- 5. EXPORTAÇÃO ---
// =====================================================================================

var anoStr = ee.String(ANO_DE_ANALISE.toInt());

// Exportar LSWI
Export.image.toDrive({
  image: annualLSWI.toFloat(),
  description: ee.String('Export_LSWI_Caatinga_').cat(anoStr).getInfo(),
  folder: 'Exemplo', 
  fileNamePrefix: ee.String('LSWI_Anual_Caatinga_').cat(anoStr).getInfo(),
  region: roi.geometry(),
  scale: SCALE,
  crs: 'EPSG:4326',
  maxPixels: 1e13
});

// Exportar TVDI
Export.image.toDrive({
  image: annualTVDI.toFloat(),
  description: ee.String('Export_TVDI_Caatinga_').cat(anoStr).getInfo(),
  folder: 'Exemplo', 
  fileNamePrefix: ee.String('TVDI_Anual_Caatinga_').cat(anoStr).getInfo(),
  region: roi.geometry(),
  scale: SCALE, 
  crs: 'EPSG:4326',
  maxPixels: 1e13
});
