// Script NPP CASA MODEL
// Lucas Nascimento da Silva

// =====================================================================================
// --- 1. PARÂMETROS INICIAIS ---
// =====================================================================================

// Defina o período de análise com datas de início e fim
var PERIODO_INICIO = '2014-01-01';
var PERIODO_FIM = '2015-12-31';

// Região de interesse
var roi = ee.FeatureCollection("projects/ee-my-lucas-nascimento/assets/Biome_Caatinga");
Map.centerObject(roi, 5);
Map.addLayer(roi, {color: 'yellow', fillColor: 'FFFFFF00'}, 'Biome Caatinga');

var SCALE = 500;

// =====================================================================================
// --- 2. CÁLCULO DOS PARÂMETROS VARIÁVEIS (LUEmax e Topt) ---
// =====================================================================================

var startDate = ee.Date(PERIODO_INICIO);
var endDate = ee.Date(PERIODO_FIM);
var ANO_DE_ANALISE = startDate.get('year');

// --- 2.1. Mapa de LUEmax baseado na Cobertura do Solo (MODIS) ---
var landCover = ee.ImageCollection('MODIS/061/MCD12Q1').filterDate(startDate, endDate).first().select('LC_Type1').clip(roi);
var igbp_classes = [ 1,    2,     3,     4,     5,     6,     7,     8,     9,    10,    11,    12,    13,    14,    15,    16,    17  ];
var luemax_values = [0.962, 1.268, 1.086, 1.165, 1.051, 1.281, 0.841, 1.239, 1.206, 0.860, 0, 1.044, 0, 1.044, 0, 0, 0];
var lueMaxMap = landCover.remap(igbp_classes, luemax_values, 0).rename('LUEmax');

var lcClasses = landCover.reduceRegion({reducer: ee.Reducer.frequencyHistogram(), geometry: roi, scale: SCALE, maxPixels: 1e9}).get('LC_Type1');
var classCodes = ee.Dictionary(lcClasses).keys().map(ee.Number.parse);

// --- 2.2. Mapa de Topt ---
var months_for_topt = ee.List.sequence(1, 12);
var createMonthlyNdviTemp = function(month) {
  var m_startDate = ee.Date.fromYMD(ANO_DE_ANALISE, month, 1);
  var m_endDate = m_startDate.advance(1, 'month');
  var ndvi = ee.ImageCollection('MODIS/061/MOD13A1').filterDate(m_startDate, m_endDate).select('NDVI').mean().multiply(0.0001);
  var temp = ee.ImageCollection("ECMWF/ERA5_LAND/DAILY_AGGR").filterDate(m_startDate, m_endDate).select('temperature_2m').mean().subtract(273.15);
  return ndvi.addBands(temp).rename(['NDVI', 'Temp']);
};
var monthlyNdviTemp = ee.ImageCollection.fromImages(months_for_topt.map(createMonthlyNdviTemp));
var maxNdviReducer = ee.Reducer.max(2);
var toptImage = monthlyNdviTemp.reduce(maxNdviReducer);
var t_opt_map = toptImage.select('max1').rename('Topt');


// =====================================================================================
// --- 3. CÁLCULO MENSAL DA NPP ---
// =====================================================================================
var months = ee.List.sequence(1, 12);

var calculateMonthlyNPP = function(month) {
  month = ee.Number(month);
  var m_startDate = ee.Date.fromYMD(ANO_DE_ANALISE, month, 1);
  var m_endDate = m_startDate.advance(1, 'month');

  // --- Obtenção do FPAR por classe de cobertura ---
  var NDVI_mensal = ee.ImageCollection('MODIS/061/MOD13A1').filterDate(m_startDate, m_endDate).select('NDVI').mean().multiply(0.0001).rename('NDVI');
  var SR_mensal = NDVI_mensal.expression('(1 + NDVI) / (1 - NDVI)', {'NDVI': NDVI_mensal}).rename('SR');
  var FPAR_max = 0.95;
  var FPAR_min = 0.001;

  var fparPieces = classCodes.map(function(code) {
    code = ee.Number(code);
    var mask = landCover.eq(code);
    var ndvi_masked = NDVI_mensal.updateMask(mask);
    var sr_masked = SR_mensal.updateMask(mask);
    var ndvi_stats = ndvi_masked.reduceRegion({reducer: ee.Reducer.percentile([5, 95]), geometry: roi, scale: SCALE, maxPixels: 1e9});
    var sr_stats = sr_masked.reduceRegion({reducer: ee.Reducer.percentile([5, 95]), geometry: roi, scale: SCALE, maxPixels: 1e9});
    var ndvi_min = ee.Number(ndvi_stats.get('NDVI_p5'));
    var ndvi_max = ee.Number(ndvi_stats.get('NDVI_p95'));
    var sr_min = ee.Number(sr_stats.get('SR_p5'));
    var sr_max = ee.Number(sr_stats.get('SR_p95'));
    var FPAR_NDVI = ndvi_masked.expression('((NDVI - min) * (fpar_max - fpar_min) / (max - min)) + fpar_min', {'NDVI': ndvi_masked, 'min': ndvi_min, 'max': ndvi_max, 'fpar_max': FPAR_max, 'fpar_min': FPAR_min});
    var FPAR_SR = sr_masked.expression('((SR - min) * (fpar_max - fpar_min) / (max - min)) + fpar_min', {'SR': sr_masked, 'min': sr_min, 'max': sr_max, 'fpar_max': FPAR_max, 'fpar_min': FPAR_min});
    var FPAR_NDVI_clamped = FPAR_NDVI.clamp(FPAR_min, FPAR_max);
    var FPAR_SR_clamped = FPAR_SR.clamp(FPAR_min, FPAR_max);

    return FPAR_NDVI_clamped.add(FPAR_SR_clamped).divide(2);
  });

  var FPAR_mensal = ee.ImageCollection.fromImages(fparPieces).mosaic().rename('FPAR');

  // --- Variáveis mensais ---
  var SOL_mensal = ee.ImageCollection("ECMWF/ERA5_LAND/DAILY_AGGR").filterDate(m_startDate, m_endDate).select('surface_solar_radiation_downwards_sum').sum().divide(1e6).rename("SOL");
  var TEMP_mensal = ee.ImageCollection("ECMWF/ERA5_LAND/DAILY_AGGR").filterDate(m_startDate, m_endDate).select('temperature_2m').mean().subtract(273.15).rename("TEMP");
  var mod16_mensal = ee.ImageCollection('MODIS/061/MOD16A2GF').filterDate(m_startDate, m_endDate);
  var ET_mensal = mod16_mensal.select('ET').sum().multiply(0.1);
  var PET_mensal = mod16_mensal.select('PET').sum().multiply(0.1);
  var We_calculado = ET_mensal.divide(PET_mensal.max(0.001)) // Evita divisão por zero
                           .multiply(0.5)
                           .add(0.5);
  // Aplica os limites (clamp) de 0.5 (estresse máx.) a 1.0 (sem estresse)
  var We_mensal = We_calculado.clamp(0.5, 1.0).rename('We');

  // --- Aplicação do Modelo CASA para o mês ---
  var monthlyInputs = SOL_mensal.addBands(TEMP_mensal).addBands(We_mensal).addBands(FPAR_mensal).addBands(lueMaxMap).addBands(t_opt_map);

  var imageT1 = monthlyInputs.expression('0.8 + 0.02*Topt - 0.0005*(Topt**2)', {'Topt': monthlyInputs.select('Topt')}).clamp(0, 1); // Clamp T1 opcional
  var imageT2 = monthlyInputs.expression('1/(1+exp(0.2*(Topt-10-T))) * 1/(1+exp(0.3*(-Topt-10+T)))', {'Topt': monthlyInputs.select('Topt'), 'T': monthlyInputs.select('TEMP')}).clamp(0, 1); // Clamp T2 opcional

  var imageLUE = ee.Image().expression('LUEmax * T1 * T2 * We', {'LUEmax': monthlyInputs.select('LUEmax'), 'T1': imageT1, 'T2': imageT2, 'We': monthlyInputs.select('We')});
  var npp_mensal_calculada = monthlyInputs.expression('SOL * 0.5 * FPAR * LUE', {'SOL': monthlyInputs.select('SOL'), 'FPAR': monthlyInputs.select('FPAR'), 'LUE': imageLUE});

  var npp_mensal = npp_mensal_calculada.max(0); // Força qualquer valor negativo a ser 0

  return npp_mensal.clip(roi).rename('NPP');
};

var monthlyNPP_collection = ee.ImageCollection.fromImages(months.map(calculateMonthlyNPP));

// Soma as imagens mensais para obter a NPP Anual total
var annualNPP = monthlyNPP_collection.sum().rename('NPP_Anual');

// =====================================================================================
// --- 4. VISUALIZAÇÃO E ANÁLISE ---
// =====================================================================================
var ano_label = ANO_DE_ANALISE.getInfo();
var nppPalette = ['#f7fcf5', '#e5f5e0', '#c7e9c0', '#a1d99b', '#74c476', '#41ab5d', '#238b45', '#006d2c', '#00441b'];
Map.addLayer(annualNPP, {min: 0, max: 1200, palette: nppPalette}, 'NPP Anual ' + ano_label);
var statsNPP = annualNPP.reduceRegion({ reducer: ee.Reducer.mean().combine({reducer2: ee.Reducer.median(), sharedInputs: true}).combine({reducer2: ee.Reducer.stdDev(), sharedInputs: true}).combine({reducer2: ee.Reducer.minMax(), sharedInputs: true}), geometry: roi, scale: SCALE, maxPixels: 1e13});
print('Estatísticas da NPP Anual para a Caatinga em ' + ano_label + ' (gC/m²/ano):', statsNPP);


// =====================================================================================
// --- 6. EXPORTAÇÃO ---
// =====================================================================================

var anoStr = ee.String(ANO_DE_ANALISE.toInt());

// Exportar NPP
Export.image.toDrive({
  image: annualNPP.clip(roi).toFloat(),
  description: ee.String('Export_Mapa_NPP_Final_Caatinga_').cat(anoStr).getInfo(),
  folder: 'Example',
  fileNamePrefix: ee.String('NPP_Anual_Final_Caatinga_').cat(anoStr).getInfo(),
  region: roi.geometry(),
  scale: SCALE,
  crs: 'EPSG:4326',
  maxPixels: 1e13
});
