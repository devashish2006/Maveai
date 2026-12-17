// Small builders for the DEMO dataset. Everything produced with these helpers is
// demonstration content (status DEMO) and must not be read as real Maventic facts.

export const DEMO_TITLE_PREFIX = '[DEMO] ';
export const DEMO_NOTE = 'DEMO content for showcasing the platform. Not verified Maventic documentation; replace with approved content.';

// Table/structure field: f('VBELN', 'VBELN_VL', 'CHAR', 10, 'Delivery', { key: true, checkTable: 'LIKP' })
export const f = (name, dataElement, dataType, length, description, opts = {}) => ({
  name,
  dataElement,
  dataType,
  length,
  description,
  isKey: !!opts.key,
  checkTable: opts.checkTable || null,
  decimals: opts.decimals ?? null,
});

export const MANDT = f('MANDT', 'MANDT', 'CLNT', 3, 'Client', { key: true, checkTable: 'T000' });

// FM parameter: p('IV_WERKS', 'WERKS_D', 'Plant', { optional: true })
export const p = (name, type, description, opts = {}) => ({ name, type, description, optional: !!opts.optional });

export const table = (name, description, fields, opts = {}) => ({
  type: 'SAP_TABLE',
  name,
  description,
  packageName: opts.packageName,
  table: { tableClass: 'TRANSP', deliveryClass: opts.deliveryClass || 'A', isStandard: !/^[ZY]/.test(name) },
  fields,
});

export const structure = (name, description, fields, opts = {}) => ({
  type: 'SAP_STRUCTURE',
  name,
  description,
  packageName: opts.packageName,
  table: { tableClass: 'INTTAB', isStandard: !/^[ZY]/.test(name) },
  fields,
});

export const fm = (name, description, metadata, opts = {}) => ({
  type: opts.type || 'FUNCTION_MODULE',
  name,
  description,
  packageName: opts.packageName,
  metadata,
});

export const api = (name, description, apiDetail, opts = {}) => ({
  type: opts.type || 'API',
  name,
  description,
  packageName: opts.packageName,
  api: apiDetail,
});

export const obj = (type, name, description, opts = {}) => ({ type, name, description, packageName: opts.packageName, metadata: opts.metadata });

export const json = (o) => JSON.stringify(o, null, 2);
