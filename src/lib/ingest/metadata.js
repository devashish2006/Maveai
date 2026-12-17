import path from 'node:path';

// Lightweight metadata extraction from ABAP / UI5 sources. This only *detects
// references* (names); it does not create relationships automatically.

const uniq = (arr) => [...new Set(arr.filter(Boolean).map((s) => s.toUpperCase()))];

function abap(content) {
  const defined = [];
  const m = (re, type) => {
    for (const x of content.matchAll(re)) defined.push({ name: x[1].toUpperCase(), type });
  };
  m(/^\s*FUNCTION\s+([\w/]+)\s*\./gim, 'FUNCTION_MODULE');
  m(/^\s*(?:REPORT|PROGRAM)\s+([\w/]+)/gim, 'ABAP_PROGRAM');
  m(/^\s*CLASS\s+([\w/]+)\s+DEFINITION/gim, 'ABAP_CLASS');
  const calls = uniq([...content.matchAll(/CALL\s+FUNCTION\s+'([\w/]+)'/gi)].map((x) => x[1]));
  const reads = uniq([...content.matchAll(/\bSELECT\b[\s\S]{0,400}?\bFROM\s+([\w/]+)/gi)].map((x) => x[1]).filter((t) => !/^(@|\()/.test(t)));
  const updates = uniq([...content.matchAll(/^\s*(?:UPDATE|INSERT\s+INTO|INSERT|MODIFY|DELETE\s+FROM)\s+([\w/]+)/gim)].map((x) => x[1]));
  return { defined, calls, reads, updates };
}

function ui5(content, filePath) {
  const base = path.basename(filePath);
  const defined = [];
  if (/\.controller\.js$/i.test(base)) defined.push({ name: base, type: 'UI5_CONTROLLER' });
  if (/\.view\.xml$/i.test(base)) defined.push({ name: base, type: 'UI5_VIEW' });
  const services = uniq([...content.matchAll(/\/sap\/opu\/odata\d?\/[\w/]*?\/?([\w]+_SRV)\b/gi)].map((x) => x[1]));
  const controllerRefs = [...content.matchAll(/controllerName="([\w.]+)"/g)].map((x) => x[1]);
  let appId;
  if (/manifest\.json$/i.test(base)) {
    try {
      const j = JSON.parse(content);
      appId = j?.['sap.app']?.id;
      if (appId) defined.push({ name: appId, type: 'UI5_APPLICATION' });
      const ds = j?.['sap.app']?.dataSources || {};
      for (const d of Object.values(ds)) {
        const svc = /([\w]+_SRV)/i.exec(d?.uri || '');
        if (svc) services.push(svc[1].toUpperCase());
      }
    } catch {
      /* not valid JSON */
    }
  }
  return { defined, services: uniq(services), controllerRefs };
}

export function extractCodeMetadata(codeFiles) {
  const files = [];
  for (const f of codeFiles) {
    if (f.language === 'abap') files.push({ path: f.path, language: f.language, ...abap(f.content) });
    else if (['javascript', 'xml', 'json', 'typescript'].includes(f.language)) files.push({ path: f.path, language: f.language, ...ui5(f.content, f.path) });
  }
  return { files };
}

// Candidate object names a code file may correspond to (for linking CodeFile → TechnicalObject).
export function candidateNames(filePath, fileMeta) {
  const base = path.basename(filePath);
  const stem = base.replace(/\.(abap|txt|js|mjs|ts|xml|json)$/i, '');
  const names = new Set([base.toUpperCase(), stem.toUpperCase(), stem.replace(/\.(view|controller|fragment)$/i, '').toUpperCase()]);
  for (const d of fileMeta?.defined || []) names.add(d.name.toUpperCase());
  return [...names];
}
