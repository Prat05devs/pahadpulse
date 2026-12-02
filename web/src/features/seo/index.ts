export {
  dataCatalogNode,
  datasetNode,
  districtNodes,
  districtPlaceId,
  faqNodes,
  itemListNode,
  pageNodes,
  temporalRange,
  toJsonLd,
} from './structured-data';
export type {
  CatalogEntry,
  Crumb,
  DistrictPlace,
  JsonLdNode,
  MeasuredValue,
  PageSeo,
} from './structured-data';
export {
  connectivityFaq,
  districtFaq,
  districtListFaq,
  divisionName,
  fiscalYear,
  formatCount,
  formatDecimal,
  quarterSpan,
  stateFaq,
  yearOf,
} from './facts';
export type {
  DistrictFacts,
  DistrictRow,
  FaqEntry,
  FaqSource,
  RankedValue,
  SourcedValue,
  SpeedSpread,
  StateFacts,
} from './facts';
export { fetchDistrictRows, fetchRankings, fetchStateFacts } from './services';
export type { Rankings } from './services';
export { JsonLd } from './components/json-ld';
export { QuickAnswers } from './components/quick-answers';
