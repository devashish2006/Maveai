// Client-safe constants shared by UI and server code.

export const OBJECT_TYPES = {
  UI5_APPLICATION: { label: 'UI5 Application', short: 'UI5 App', group: 'frontend', layer: 0, color: '#0ea5e9' },
  UI5_VIEW: { label: 'UI5 View', short: 'View', group: 'frontend', layer: 1, color: '#06b6d4' },
  UI5_CONTROLLER: { label: 'UI5 Controller', short: 'Controller', group: 'frontend', layer: 2, color: '#14b8a6' },
  UI5_MODEL: { label: 'UI5 Model', short: 'Model', group: 'frontend', layer: 3, color: '#10b981' },
  DATA_PROVIDER: { label: 'Data Provider', short: 'Data Provider', group: 'frontend', layer: 3, color: '#22c55e' },
  API: { label: 'API', short: 'API', group: 'api', layer: 4, color: '#6366f1' },
  ODATA_SERVICE: { label: 'OData Service', short: 'OData', group: 'api', layer: 4, color: '#8b5cf6' },
  FUNCTION_MODULE: { label: 'Function Module', short: 'FM', group: 'backend', layer: 5, color: '#2563eb' },
  ABAP_PROGRAM: { label: 'ABAP Program', short: 'Program', group: 'backend', layer: 5, color: '#1d4ed8' },
  ABAP_CLASS: { label: 'ABAP Class', short: 'Class', group: 'backend', layer: 5, color: '#3b82f6' },
  BAPI: { label: 'BAPI', short: 'BAPI', group: 'backend', layer: 6, color: '#f59e0b' },
  SAP_TABLE: { label: 'SAP Table', short: 'Table', group: 'data', layer: 7, color: '#ef4444' },
  SAP_STRUCTURE: { label: 'SAP Structure', short: 'Structure', group: 'data', layer: 7, color: '#f97316' },
};

export const OBJECT_TYPE_KEYS = Object.keys(OBJECT_TYPES);

export const OBJECT_GROUPS = {
  frontend: ['UI5_APPLICATION', 'UI5_VIEW', 'UI5_CONTROLLER', 'UI5_MODEL', 'DATA_PROVIDER'],
  backend: ['FUNCTION_MODULE', 'ABAP_PROGRAM', 'ABAP_CLASS', 'BAPI'],
  api: ['API', 'ODATA_SERVICE'],
  data: ['SAP_TABLE', 'SAP_STRUCTURE'],
};

export const RELATIONSHIP_TYPES = {
  CALLS: { label: 'Calls', description: 'Source calls the target (FM → FM/BAPI, controller → API)' },
  INVOKES: { label: 'Invokes', description: 'Source invokes the target service/endpoint' },
  READS: { label: 'Reads', description: 'Source reads data from the target table/structure' },
  UPDATES: { label: 'Updates', description: 'Source writes/updates the target table' },
  USES: { label: 'Uses', description: 'Source uses the target (model, structure, provider)' },
  BELONGS_TO: { label: 'Belongs to', description: 'Source is part of the target (view → UI5 app)' },
  DESCRIBES: { label: 'Describes', description: 'Source documents/describes the target' },
};
export const RELATIONSHIP_TYPE_KEYS = Object.keys(RELATIONSHIP_TYPES);

export const VERIFICATION = {
  VERIFIED: { label: 'Verified', tone: 'green' },
  UNVERIFIED: { label: 'Unverified', tone: 'gray' },
  SUGGESTED: { label: 'Suggested', tone: 'amber' },
  DEMO: { label: 'Demo — needs verification', tone: 'purple' },
};

export const RELATIONSHIP_ORIGINS = {
  MANUAL: 'Manual',
  IMPORTED: 'Imported',
  AUTO_SUGGESTED: 'AI-suggested',
};

export const DOCUMENT_CATEGORIES = {
  FUNCTIONAL_SPEC: 'Functional Specification',
  TECHNICAL_SPEC: 'Technical Specification',
  BUSINESS_PROCESS: 'Business Process Documentation',
  ARCHITECTURE: 'Architecture Documentation',
  API_DOCUMENTATION: 'API Documentation',
  CODE: 'Code',
  SOP_MANUAL: 'SOP / Manual',
  TROUBLESHOOTING: 'Troubleshooting',
  BUG_HISTORY: 'Bug History',
  TEST_DOCUMENTATION: 'Test Documentation',
  OTHER: 'Other',
};

export const REVIEW_STATUS = {
  DRAFT: { label: 'Draft', tone: 'gray' },
  IN_REVIEW: { label: 'In review', tone: 'amber' },
  APPROVED: { label: 'Approved', tone: 'green' },
  REJECTED: { label: 'Rejected', tone: 'red' },
};

export const PROCESSING_STATUS = {
  PENDING: { label: 'Pending', tone: 'gray' },
  PROCESSING: { label: 'Processing', tone: 'blue' },
  INDEXED: { label: 'Indexed', tone: 'green' },
  FAILED: { label: 'Failed', tone: 'red' },
};

export const STEP_TYPES = {
  START: 'Start',
  TASK: 'Task',
  DECISION: 'Decision',
  END: 'End',
};

export const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'MERGE'];

export const ACCEPTED_EXTENSIONS = [
  '.pdf', '.docx', '.xlsx', '.txt', '.md', '.markdown', '.json', '.xml',
  '.abap', '.js', '.mjs', '.ts', '.html', '.css', '.csv', '.properties', '.zip',
];

// Application sections (per spec §3)
export const APP_SECTIONS = [
  { key: 'overview', label: 'Overview' },
  { key: 'process', label: 'Business Process' },
  { key: 'functional', label: 'Functional Spec' },
  { key: 'technical', label: 'Technical Spec' },
  { key: 'frontend', label: 'Frontend' },
  { key: 'backend', label: 'Backend' },
  { key: 'apis', label: 'APIs' },
  { key: 'tables', label: 'Tables & Structures' },
  { key: 'relationships', label: 'Relationships' },
  { key: 'documents', label: 'Documentation' },
  { key: 'assistant', label: 'AI Assistant' },
];

// URL builders
export const href = {
  project: (key) => `/projects/${key}`,
  app: (projectKey, slug, section = 'overview') =>
    `/projects/${projectKey}/${slug}${section && section !== 'overview' ? `/${section}` : ''}`,
  process: (id) => `/processes/${id}`,
  object: (id) => `/technical/${id}`,
  document: (id, opts = {}) => {
    const q = new URLSearchParams();
    if (opts.page) q.set('page', opts.page);
    if (opts.chunk) q.set('chunk', opts.chunk);
    const s = q.toString();
    return `/library/${id}${s ? `?${s}` : ''}`;
  },
  codeFile: (id, lineStart, lineEnd) =>
    `/code/${id}${lineStart ? `#L${lineStart}${lineEnd && lineEnd !== lineStart ? `-L${lineEnd}` : ''}` : ''}`,
};
