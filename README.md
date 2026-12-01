# Ecosystem Resilience and Land-Use Governance: Remote Sensing Insights for Environmental Management in a Tropical Dry Forest

Este repositório reúne os algoritmos em nuvem (Google Earth Engine), rotinas em Python e modelos geoestatísticos desenvolvidos para investigar a resiliência eco-hidrológica e o papel dos regimes de governança ambiental territorial na Caatinga ao longo de duas décadas (2004–2024).

A disponibilização pública deste material tem como finalidade assegurar a transparência metodológica, a reprodutibilidade dos dados e o suporte a políticas públicas de gestão e conservação territorial em florestas tropicais secas.

---

## Visão Geral da Metodologia

O estudo avalia a estabilidade funcional da vegetação por meio da integração de Produtividade Primária Líquida (NPP) e Eficiência do Uso da Água ($\text{WUE} = \text{NPP} / \text{ET}$), investigando a influência de preditores biofísicos de umidade (LSWI) e temperatura/seca (TVDI).

As trajetórias ecossistêmicas foram espacialmente correlacionadas aos limites de regimes fundiários de conservação:

* **Unidades de Conservação (UCs)**
* **Terras Indígenas (TIs)**
* **Territórios Quilombolas (TQs)**
* **Áreas Privadas / Matriz Desprotegida**

O fluxo incluiu ainda a modelagem preditiva por Random Forest com intervalos de confiança via bootstrap e a quantificação de efeitos de borda em buffers de 0–2 km, 2–5 km e 5–10 km a partir dos limites das áreas protegidas.

---

## Descrição dos Arquivos no Repositório

### 1. Processamento Geoespacial em Nuvem (Google Earth Engine - `.js`)

* **`Script_NPP_CASA_MODEL.js`**  
  Processa o modelo ecológico CASA (*Carnegie-Ames-Stanford Approach*), integrando sensoriamento remoto orbital e dados meteorológicos para estimar a NPP anual ($\text{gC/m}^2\text{/ano}$) a 500 m de resolução espacial.
* **`Script_Precipitacao.js`**  
  Extrai e compila os dados históricos de precipitação pluviométrica a partir da base CHIRPS.
* **`Script_Temperatura.js`**  
  Extrai e harmoniza as séries temporais de temperatura média do ar a 2 metros derivadas da reanálise ERA5-Land.
* **`Script_ET_PET.js`**  
  Harmoniza e extrai a série histórica de Evapotranspiração Real (ET) e Evapotranspiração Potencial (PET) a partir do produto MODIS (MOD16A2GF), insumo base para a eficiência no uso da água.
* **`Script_LSWI_TVDI.js`**  
  Calcula as séries temporais dos índices biofísicos *Land Surface Water Index* (LSWI) e *Temperature Vegetation Dryness Index* (TVDI) para quantificar o estresse hídrico e a retenção de umidade no solo.
* **`Script_Transicao_MapBiomas.js`**  
  Processa e padroniza as transições de uso e cobertura do solo (2004–2024) da Coleção 10 do MapBiomas para o bioma Caatinga.

---

### 2. Arcabouço Geoestatístico e Modelagem (Python - `.py`)

* **`Framework_Main`**  
  Executa o alinhamento espacial dos rasters de NPP e ET, calcula a métrica de WUE ($\text{NPP}/\text{ET}$), realiza o teste não paramétrico de Mann-Kendall com Z-score pixel a pixel e classifica o território em quatro quadrantes funcionais: Degradação Inicial, Degradação Tardia, Restauração Inicial e Restauração Tardia.
* **`Analise_de_transicao`**  
  Realiza a análise zonal quantitativa (*zonal crosstab*) entre os estágios diagnósticos de resiliência e as trajetórias de transição do solo do MapBiomas, gerando tabelas de área (hectares e porcentagens) e gráficos de barras empilhadas.
* **`Artigo_5_Final`**  
  Calcula séries de anomalias climáticas padronizadas (Z-scores), executa a regressão Random Forest para estimativa da importância dos drivers ambientais (`%IncMSE`) com intervalos de confiança via bootstrap (*Forest Plot*), sobrepõe os limites fundiários e quantifica o gradiente de efeito de borda (distância borda-núcleo).

---

## Dependências Necessárias

Para reproduzir os scripts em Python no Google Colab ou ambiente local, instale os seguintes pacotes:

```bash
pip install rasterio geopandas pandas numpy matplotlib seaborn scipy pymannkendall scikit-learn tqdm
```
---

## 📄 Como Citar (How to Cite)

Caso utilize estes códigos ou os resultados derivados deste repositório em sua pesquisa, por favor cite o artigo original:

> Nascimento da Silva, L., & Israel de Souza, B. (2026). Ecosystem Resilience and Land-Use Governance: Remote Sensing Insights for Environmental Management in a Tropical Dry Forest. *Environmental Management*, 76, 328. [https://doi.org/10.1007/s00267-026-02629-4](https://doi.org/10.1007/s00267-026-02629-4)

### BibTeX
```bibtex
@article{NascimentoDaSilva2026_EnvMan,
  author  = {Nascimento da Silva, Lucas and Israel de Souza, Bartolomeu},
  title   = {Ecosystem Resilience and Land-Use Governance: Remote Sensing Insights for Environmental Management in a Tropical Dry Forest},
  journal = {Environmental Management},
  volume  = {76},
  pages   = {328},
  year    = {2026},
  doi     = {10.1007/s00267-026-02629-4},
  url     = {https://doi.org/10.1007/s00267-026-02629-4}
}
```
