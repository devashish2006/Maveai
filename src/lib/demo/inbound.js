import { f, MANDT, p, table, structure, fm, api, obj, json, DEMO_NOTE } from './helpers';

// DEMO dataset — Inbound (goods receiving). Uses standard SAP concepts with
// ZDEMO_* custom objects. Clearly demonstration content; not real Maventic logic.

const PKG = 'ZDEMO_IB';
const SRV = 'ZDEMO_IB_RECEIVING_SRV';
const SRV_URL = `/sap/opu/odata/sap/${SRV}`;

export const inbound = {
  slug: 'inbound',
  app: {
    description:
      'DEMO — Inbound Receiving Cockpit: suppliers send advance shipping notifications (ASNs); the receiving team validates them against purchase orders, posts goods receipts in SAP and confirms putaway into storage locations.',
    purpose: 'Give warehouse receiving clerks one Fiori/UI5 screen to process ASNs end-to-end: validate, receive, post goods receipt and confirm putaway.',
    businessProblem:
      'Without the cockpit, clerks switch between VL31N, MIGO and spreadsheets; quantity mismatches are found late and goods-receipt postings are delayed (DEMO scenario).',
    users: 'Receiving clerk, warehouse supervisor, purchasing team (exceptions), IT support (monitoring).',
  },
  uses: ['LIKP', 'LIPS', 'LFA1', 'BAPI_TRANSACTION_COMMIT'],
  objects: [
    obj('UI5_APPLICATION', 'zdemo.ib.receiving', 'Inbound Receiving Cockpit (SAPUI5 freestyle app). Entry point for ASN processing.', { packageName: PKG }),
    obj('UI5_VIEW', 'ASNWorklist.view.xml', 'Worklist of open ASNs with filters for plant, vendor and expected date.', { packageName: PKG }),
    obj('UI5_VIEW', 'GoodsReceipt.view.xml', 'Goods-receipt screen: received quantities per ASN item, batch and storage location.', { packageName: PKG }),
    obj('UI5_VIEW', 'PutawayConfirm.view.xml', 'Putaway confirmation: bin suggestion and scan-to-confirm.', { packageName: PKG }),
    obj('UI5_CONTROLLER', 'ASNWorklist.controller.js', 'Loads the ASN worklist, applies filters, navigates to goods receipt.', { packageName: PKG }),
    obj('UI5_CONTROLLER', 'GoodsReceipt.controller.js', 'Validates entered quantities and posts the goods receipt via the data provider.', { packageName: PKG }),
    obj('UI5_CONTROLLER', 'PutawayConfirm.controller.js', 'Creates and confirms putaway tasks for posted receipts.', { packageName: PKG }),
    obj('UI5_MODEL', 'ReceivingViewModel', 'JSONModel holding UI state: busy flags, selected ASN, tolerance warnings.', {
      packageName: PKG,
      metadata: { modelType: 'sap.ui.model.json.JSONModel', properties: ['busy', 'selectedAsn', 'toleranceWarnings', 'editable'] },
    }),
    obj('DATA_PROVIDER', 'InboundDataProvider.js', 'Wraps all OData calls of the cockpit (read ASNs, post GR, create putaway) and maps errors to UI messages.', { packageName: PKG }),
    api(
      SRV,
      'OData V2 service of the Receiving Cockpit. Implemented by ZCL_DEMO_IB_RECEIVING_DPC_EXT.',
      { endpoint: SRV_URL, httpMethod: 'GET', serviceName: SRV, authentication: 'SAP logon (SSO), role ZDEMO_IB_RECEIVER' },
      { type: 'ODATA_SERVICE', packageName: PKG }
    ),
    api('ASNHeaderSet', 'Reads open ASNs (inbound deliveries) for the worklist.', {
      endpoint: `${SRV_URL}/ASNHeaderSet?$filter=Plant eq '1000' and Status eq 'OPEN'`,
      httpMethod: 'GET',
      serviceName: SRV,
      entitySet: 'ASNHeaderSet',
      authentication: 'SAP logon (SSO)',
      responsePayload: json({ d: { results: [{ AsnId: 'ASN-24-000871', Delivery: '180000123', Vendor: '100045', VendorName: 'Demo Supplier GmbH', Plant: '1000', ExpectedDate: '/Date(1765843200000)/', Status: 'OPEN', ItemCount: 3 }] } }),
    }),
    api('GoodsReceiptSet', 'Posts a goods receipt for an ASN (deep insert with items).', {
      endpoint: `${SRV_URL}/GoodsReceiptSet`,
      httpMethod: 'POST',
      serviceName: SRV,
      entitySet: 'GoodsReceiptSet',
      authentication: 'SAP logon (SSO) + CSRF token',
      requestPayload: json({ AsnId: 'ASN-24-000871', Delivery: '180000123', PostingDate: '2026-12-15', Items: [{ Item: '000010', Material: 'DEMO-MAT-01', Quantity: '40.000', Unit: 'EA', StorageLocation: '0001', Batch: 'B2412' }] }),
      responsePayload: json({ d: { MaterialDocument: '5000012345', DocumentYear: '2026', Status: 'POSTED', Messages: [] } }),
    }),
    api('PutawayTaskSet', 'Creates/confirms putaway tasks for a posted material document.', {
      endpoint: `${SRV_URL}/PutawayTaskSet`,
      httpMethod: 'POST',
      serviceName: SRV,
      entitySet: 'PutawayTaskSet',
      authentication: 'SAP logon (SSO) + CSRF token',
      requestPayload: json({ MaterialDocument: '5000012345', DocumentYear: '2026', Item: '0001', TargetBin: 'A-01-03', Confirmed: true }),
      responsePayload: json({ d: { TaskId: 'PT-000318', Status: 'CONFIRMED' } }),
    }),
    api('SupplierASNInbound', 'REST endpoint used by the supplier portal / EDI middleware to submit ASNs into SAP.', {
      endpoint: '/sap/bc/rest/zdemo_ib/asn',
      httpMethod: 'POST',
      serviceName: 'ZDEMO_IB_ASN_REST',
      authentication: 'Technical user via middleware (basic auth over TLS)',
      requestPayload: json({ asnId: 'ASN-24-000871', vendor: '100045', purchaseOrder: '4500001234', expectedDate: '2026-12-16', items: [{ poItem: '00010', material: 'DEMO-MAT-01', quantity: 40, unit: 'EA' }] }),
      responsePayload: json({ status: 'ACCEPTED', delivery: '180000123', messages: [] }),
    }),
    obj('ABAP_CLASS', 'ZCL_DEMO_IB_RECEIVING_DPC_EXT', 'OData data provider class (DPC_EXT) of ZDEMO_IB_RECEIVING_SRV. Delegates to the ZDEMO_IB_* function modules.', {
      packageName: PKG,
      metadata: { methods: ['ASNHEADERSET_GET_ENTITYSET', 'GOODSRECEIPTSET_CREATE_ENTITY', 'PUTAWAYTASKSET_CREATE_ENTITY'], superclass: 'ZCL_DEMO_IB_RECEIVING_DPC' },
    }),
    obj('ABAP_PROGRAM', 'ZDEMO_IB_ASN_MONITOR', 'Monitoring report: lists ASNs stuck in VALIDATION_FAILED or GR_ERROR from ZDEMO_IB_ASN_LOG; allows re-processing.', { packageName: PKG }),
    fm('ZDEMO_IB_SAVE_ASN', 'Creates the inbound delivery for an ASN received from the supplier portal and writes the ASN log.', {
      functionGroup: 'ZDEMO_IB_ASN',
      remoteEnabled: true,
      importing: [p('IS_ASN_HEADER', 'ZDEMO_S_ASN_HEADER', 'ASN header')],
      tables: [p('IT_ASN_ITEMS', 'ZDEMO_S_ASN_ITEM', 'ASN items'), p('ET_RETURN', 'BAPIRET2', 'Messages')],
      exporting: [p('EV_DELIVERY', 'VBELN_VL', 'Created inbound delivery')],
      exceptions: [{ name: 'PO_NOT_FOUND' }, { name: 'VENDOR_BLOCKED' }],
    }, { packageName: PKG }),
    fm('ZDEMO_IB_GET_ASN_LIST', 'Returns open ASNs (inbound deliveries) for a plant with vendor names and item counts.', {
      functionGroup: 'ZDEMO_IB_ASN',
      remoteEnabled: false,
      importing: [p('IV_WERKS', 'WERKS_D', 'Plant'), p('IV_STATUS', 'ZDEMO_DE_ASN_STATUS', 'ASN status filter', { optional: true }), p('IV_LIFNR', 'LIFNR', 'Vendor filter', { optional: true })],
      tables: [p('ET_ASN', 'ZDEMO_S_ASN_HEADER', 'ASN headers')],
      exceptions: [{ name: 'NO_DATA' }],
    }, { packageName: PKG }),
    fm('ZDEMO_IB_VALIDATE_ASN', 'Validates ASN quantities against the purchase order (over-delivery tolerance, delivery-completed flag, vendor block).', {
      functionGroup: 'ZDEMO_IB_ASN',
      importing: [p('IV_DELIVERY', 'VBELN_VL', 'Inbound delivery'), p('IV_TOLERANCE_PCT', 'ZDEMO_DE_TOL_PCT', 'Over-delivery tolerance in %', { optional: true })],
      tables: [p('ET_RETURN', 'BAPIRET2', 'Validation messages')],
      exporting: [p('EV_VALID', 'ABAP_BOOL', 'X = ASN valid')],
      exceptions: [{ name: 'DELIVERY_NOT_FOUND' }],
    }, { packageName: PKG }),
    fm('ZDEMO_IB_POST_GOODS_RECEIPT', 'Posts the goods receipt (movement type 101) for an ASN via BAPI_GOODSMVT_CREATE and updates the ASN log.', {
      functionGroup: 'ZDEMO_IB_GR',
      importing: [p('IV_DELIVERY', 'VBELN_VL', 'Inbound delivery'), p('IV_BUDAT', 'BUDAT', 'Posting date', { optional: true })],
      tables: [p('IT_ITEMS', 'ZDEMO_S_ASN_ITEM', 'Received quantities per item'), p('ET_RETURN', 'BAPIRET2', 'Messages')],
      exporting: [p('EV_MBLNR', 'MBLNR', 'Material document'), p('EV_MJAHR', 'MJAHR', 'Material document year')],
      exceptions: [{ name: 'VALIDATION_FAILED' }, { name: 'POSTING_FAILED' }],
    }, { packageName: PKG }),
    fm('ZDEMO_IB_CREATE_PUTAWAY', 'Creates putaway tasks for the items of a material document and proposes target bins.', {
      functionGroup: 'ZDEMO_IB_GR',
      importing: [p('IV_MBLNR', 'MBLNR', 'Material document'), p('IV_MJAHR', 'MJAHR', 'Year')],
      tables: [p('ET_TASKS', 'ZDEMO_S_ASN_ITEM', 'Putaway tasks'), p('ET_RETURN', 'BAPIRET2', 'Messages')],
    }, { packageName: PKG }),
    fm('BAPI_GOODSMVT_CREATE', 'Standard BAPI to post goods movements (here: GR for inbound delivery, movement type 101).', {
      functionGroup: 'MB_BUS2017',
      remoteEnabled: true,
      importing: [p('GOODSMVT_HEADER', 'BAPI2017_GM_HEAD_01', 'Material document header'), p('GOODSMVT_CODE', 'BAPI2017_GM_CODE', 'Transaction code assignment (01 = GR for PO)')],
      exporting: [p('MATERIALDOCUMENT', 'BAPI2017_GM_HEAD_RET-MAT_DOC', 'Material document'), p('MATDOCUMENTYEAR', 'BAPI2017_GM_HEAD_RET-DOC_YEAR', 'Year')],
      tables: [p('GOODSMVT_ITEM', 'BAPI2017_GM_ITEM_CREATE', 'Items'), p('RETURN', 'BAPIRET2', 'Return messages')],
    }, { type: 'BAPI' }),
    table('EKKO', 'Purchasing document header.', [
      MANDT,
      f('EBELN', 'EBELN', 'CHAR', 10, 'Purchasing document', { key: true }),
      f('BUKRS', 'BUKRS', 'CHAR', 4, 'Company code', { checkTable: 'T001' }),
      f('BSART', 'ESART', 'CHAR', 4, 'Purchasing document type'),
      f('LIFNR', 'ELIFN', 'CHAR', 10, 'Vendor', { checkTable: 'LFA1' }),
      f('EKORG', 'EKORG', 'CHAR', 4, 'Purchasing organization'),
      f('BEDAT', 'EBDAT', 'DATS', 8, 'Document date'),
      f('WAERS', 'WAERS', 'CUKY', 5, 'Currency'),
    ]),
    table('EKPO', 'Purchasing document item.', [
      MANDT,
      f('EBELN', 'EBELN', 'CHAR', 10, 'Purchasing document', { key: true, checkTable: 'EKKO' }),
      f('EBELP', 'EBELP', 'NUMC', 5, 'Item', { key: true }),
      f('MATNR', 'MATNR', 'CHAR', 40, 'Material', { checkTable: 'MARA' }),
      f('WERKS', 'EWERK', 'CHAR', 4, 'Plant', { checkTable: 'T001W' }),
      f('MENGE', 'BSTMG', 'QUAN', 13, 'PO quantity', { decimals: 3 }),
      f('MEINS', 'BSTME', 'UNIT', 3, 'Order unit'),
      f('UEBTO', 'UEBTO', 'DEC', 3, 'Over-delivery tolerance %', { decimals: 1 }),
      f('ELIKZ', 'ELIKZ', 'CHAR', 1, 'Delivery completed indicator'),
    ]),
    table('MKPF', 'Header: material document.', [
      MANDT,
      f('MBLNR', 'MBLNR', 'CHAR', 10, 'Material document', { key: true }),
      f('MJAHR', 'MJAHR', 'NUMC', 4, 'Material document year', { key: true }),
      f('BLDAT', 'BLDAT', 'DATS', 8, 'Document date'),
      f('BUDAT', 'BUDAT', 'DATS', 8, 'Posting date'),
      f('USNAM', 'USNAM', 'CHAR', 12, 'User name'),
      f('XBLNR', 'XBLNR1', 'CHAR', 16, 'Reference (ASN id)'),
    ]),
    table('MSEG', 'Document segment: material (goods movement items).', [
      MANDT,
      f('MBLNR', 'MBLNR', 'CHAR', 10, 'Material document', { key: true, checkTable: 'MKPF' }),
      f('MJAHR', 'MJAHR', 'NUMC', 4, 'Year', { key: true }),
      f('ZEILE', 'MBLPO', 'NUMC', 4, 'Item', { key: true }),
      f('BWART', 'BWART', 'CHAR', 3, 'Movement type (101 = GR)'),
      f('MATNR', 'MATNR', 'CHAR', 40, 'Material', { checkTable: 'MARA' }),
      f('WERKS', 'WERKS_D', 'CHAR', 4, 'Plant'),
      f('LGORT', 'LGORT_D', 'CHAR', 4, 'Storage location'),
      f('MENGE', 'MENGE_D', 'QUAN', 13, 'Quantity', { decimals: 3 }),
      f('EBELN', 'BSTNR', 'CHAR', 10, 'Purchase order', { checkTable: 'EKKO' }),
      f('VBELN_IM', 'VBELN_VL', 'CHAR', 10, 'Inbound delivery', { checkTable: 'LIKP' }),
    ]),
    table('ZDEMO_IB_ASN_LOG', 'DEMO custom table: processing log per ASN (status history, messages, GR document).', [
      MANDT,
      f('ASN_ID', 'ZDEMO_DE_ASN_ID', 'CHAR', 20, 'ASN identifier from supplier', { key: true }),
      f('LOG_SEQ', 'ZDEMO_DE_SEQ', 'NUMC', 4, 'Log sequence', { key: true }),
      f('VBELN', 'VBELN_VL', 'CHAR', 10, 'Inbound delivery', { checkTable: 'LIKP' }),
      f('STATUS', 'ZDEMO_DE_ASN_STATUS', 'CHAR', 20, 'OPEN / VALIDATED / VALIDATION_FAILED / GR_POSTED / GR_ERROR / PUTAWAY_DONE'),
      f('MBLNR', 'MBLNR', 'CHAR', 10, 'Material document', { checkTable: 'MKPF' }),
      f('MESSAGE', 'BAPI_MSG', 'CHAR', 220, 'Message text'),
      f('CREATED_BY', 'UNAME', 'CHAR', 12, 'User'),
      f('CREATED_AT', 'TIMESTAMP', 'DEC', 15, 'Timestamp'),
    ], { packageName: PKG }),
    structure('ZDEMO_S_ASN_HEADER', 'DEMO structure: ASN header as exchanged with UI5 and the supplier portal.', [
      f('ASN_ID', 'ZDEMO_DE_ASN_ID', 'CHAR', 20, 'ASN identifier'),
      f('VBELN', 'VBELN_VL', 'CHAR', 10, 'Inbound delivery'),
      f('LIFNR', 'LIFNR', 'CHAR', 10, 'Vendor', { checkTable: 'LFA1' }),
      f('NAME1', 'NAME1_GP', 'CHAR', 35, 'Vendor name'),
      f('EBELN', 'EBELN', 'CHAR', 10, 'Purchase order', { checkTable: 'EKKO' }),
      f('WERKS', 'WERKS_D', 'CHAR', 4, 'Plant'),
      f('LFDAT', 'LFDAT_V', 'DATS', 8, 'Expected date'),
      f('STATUS', 'ZDEMO_DE_ASN_STATUS', 'CHAR', 20, 'Status'),
    ], { packageName: PKG }),
    structure('ZDEMO_S_ASN_ITEM', 'DEMO structure: ASN item with received quantity and putaway target.', [
      f('POSNR', 'POSNR_VL', 'NUMC', 6, 'Delivery item'),
      f('EBELP', 'EBELP', 'NUMC', 5, 'PO item'),
      f('MATNR', 'MATNR', 'CHAR', 40, 'Material'),
      f('LFIMG', 'LFIMG', 'QUAN', 13, 'Announced quantity', { decimals: 3 }),
      f('RECEIVED', 'MENGE_D', 'QUAN', 13, 'Received quantity', { decimals: 3 }),
      f('MEINS', 'MEINS', 'UNIT', 3, 'Unit'),
      f('LGORT', 'LGORT_D', 'CHAR', 4, 'Storage location'),
      f('CHARG', 'CHARG_D', 'CHAR', 10, 'Batch'),
      f('TARGET_BIN', 'ZDEMO_DE_BIN', 'CHAR', 10, 'Proposed putaway bin'),
    ], { packageName: PKG }),
    structure('BAPI2017_GM_HEAD_01', 'Standard BAPI structure: material document header data for BAPI_GOODSMVT_CREATE.', [
      f('PSTNG_DATE', 'BUDAT', 'DATS', 8, 'Posting date'),
      f('DOC_DATE', 'BLDAT', 'DATS', 8, 'Document date'),
      f('REF_DOC_NO', 'XBLNR1', 'CHAR', 16, 'Reference document'),
      f('HEADER_TXT', 'BKTXT', 'CHAR', 25, 'Header text'),
    ]),
    structure('BAPI2017_GM_ITEM_CREATE', 'Standard BAPI structure: goods movement item for BAPI_GOODSMVT_CREATE.', [
      f('MATERIAL', 'MATNR18', 'CHAR', 18, 'Material'),
      f('PLANT', 'WERKS_D', 'CHAR', 4, 'Plant'),
      f('STGE_LOC', 'LGORT_D', 'CHAR', 4, 'Storage location'),
      f('MOVE_TYPE', 'BWART', 'CHAR', 3, 'Movement type'),
      f('ENTRY_QNT', 'ERFMG', 'QUAN', 13, 'Quantity', { decimals: 3 }),
      f('PO_NUMBER', 'BSTNR', 'CHAR', 10, 'Purchase order'),
      f('PO_ITEM', 'EBELP', 'NUMC', 5, 'PO item'),
      f('DELIV_NUMB', 'VBELN_VL', 'CHAR', 10, 'Inbound delivery'),
      f('MVT_IND', 'KZBEW', 'CHAR', 1, 'Movement indicator (B = PO)'),
    ]),
  ],

  process: {
    name: 'Inbound receiving: ASN to putaway (DEMO)',
    purpose: 'Receive supplier deliveries announced by ASN, post goods receipt against the purchase order and put stock away.',
    overview:
      'Suppliers submit ASNs through the supplier portal (SupplierASNInbound → ZDEMO_IB_SAVE_ASN creates the inbound delivery). Receiving clerks work the ASN worklist in the Receiving Cockpit, validate quantities against the PO, post the goods receipt (BAPI_GOODSMVT_CREATE, movement type 101) and confirm putaway. Exceptions go to the supervisor queue.',
    businessUsers: 'Receiving clerk (main user), warehouse supervisor (exceptions, over-delivery approval), purchasing (PO corrections).',
    inputs: 'ASN from supplier portal/EDI, purchase order (EKKO/EKPO), physical goods and delivery note.',
    outputs: 'Inbound delivery (LIKP/LIPS), material document (MKPF/MSEG), putaway tasks, ASN log entries (ZDEMO_IB_ASN_LOG).',
    businessRules:
      '1. Received quantity may exceed the PO quantity only within the PO over-delivery tolerance (EKPO-UEBTO, default 5 %).\n2. PO items flagged delivery-completed (EKPO-ELIKZ) cannot be received.\n3. Vendors with a central posting block (LFA1-SPERR) are rejected at ASN intake.\n4. Batch is mandatory for batch-managed materials.\n5. Goods receipt uses movement type 101 and references the inbound delivery.',
    validations: 'Quantity tolerance, delivery-completed flag, vendor block, storage location exists for plant, posting period open.',
    exceptionScenarios:
      'Over-delivery beyond tolerance → supervisor approval queue.\nPO not found / closed → ASN rejected, purchasing notified.\nGR posting error (e.g. period closed, missing batch) → status GR_ERROR in ZDEMO_IB_ASN_LOG, visible in ZDEMO_IB_ASN_MONITOR for re-processing.',
    objects: ['zdemo.ib.receiving', 'ZDEMO_IB_RECEIVING_SRV', 'ZDEMO_IB_GET_ASN_LIST', 'ZDEMO_IB_VALIDATE_ASN', 'ZDEMO_IB_POST_GOODS_RECEIPT', 'BAPI_GOODSMVT_CREATE', 'LIKP', 'LIPS', 'EKPO', 'MSEG', 'ZDEMO_IB_ASN_LOG'],
    steps: [
      { key: 's', type: 'START', title: 'ASN received from supplier', actor: 'Supplier portal / EDI', x: 0, y: 120, objects: ['SupplierASNInbound'], description: 'Supplier submits the ASN; middleware calls SupplierASNInbound.' },
      { key: 'create', type: 'TASK', title: 'Create inbound delivery', actor: 'System', x: 260, y: 120, objects: ['ZDEMO_IB_SAVE_ASN', 'LIKP', 'LIPS'], description: 'ZDEMO_IB_SAVE_ASN checks PO and vendor, creates the inbound delivery and logs status OPEN.', outputs: 'Inbound delivery (LIKP/LIPS)' },
      { key: 'worklist', type: 'TASK', title: 'Review ASN worklist', actor: 'Receiving clerk', x: 520, y: 120, objects: ['ASNWorklist.view.xml', 'ASNHeaderSet', 'ZDEMO_IB_GET_ASN_LIST'], description: 'Clerk opens the Receiving Cockpit and selects the arriving ASN.' },
      { key: 'count', type: 'TASK', title: 'Count goods & enter quantities', actor: 'Receiving clerk', x: 780, y: 120, objects: ['GoodsReceipt.view.xml'], inputs: 'Physical goods, delivery note', description: 'Received quantity, batch and storage location are captured per item.' },
      { key: 'tol', type: 'DECISION', title: 'Within tolerance?', actor: 'System', x: 1040, y: 120, objects: ['ZDEMO_IB_VALIDATE_ASN', 'EKPO'], description: 'ZDEMO_IB_VALIDATE_ASN compares quantities with EKPO-MENGE and EKPO-UEBTO.' },
      { key: 'approve', type: 'TASK', title: 'Supervisor approval', actor: 'Warehouse supervisor', x: 1040, y: 330, description: 'Over-delivery beyond tolerance is approved or the excess is rejected and returned.' },
      { key: 'gr', type: 'TASK', title: 'Post goods receipt (101)', actor: 'System', x: 1300, y: 120, objects: ['GoodsReceiptSet', 'ZDEMO_IB_POST_GOODS_RECEIPT', 'BAPI_GOODSMVT_CREATE', 'MKPF', 'MSEG'], outputs: 'Material document', description: 'ZDEMO_IB_POST_GOODS_RECEIPT calls BAPI_GOODSMVT_CREATE and BAPI_TRANSACTION_COMMIT.' },
      { key: 'put', type: 'TASK', title: 'Confirm putaway', actor: 'Receiving clerk', x: 1560, y: 120, objects: ['PutawayConfirm.view.xml', 'PutawayTaskSet', 'ZDEMO_IB_CREATE_PUTAWAY'], description: 'Putaway task is created with a bin proposal and confirmed by scan.' },
      { key: 'e', type: 'END', title: 'Stock available', actor: 'System', x: 1820, y: 120, objects: ['ZDEMO_IB_ASN_LOG'], description: 'ASN log status PUTAWAY_DONE; stock is unrestricted-use.' },
    ],
    connections: [
      ['s', 'create'],
      ['create', 'worklist'],
      ['worklist', 'count'],
      ['count', 'tol'],
      ['tol', 'gr', 'Yes'],
      ['tol', 'approve', 'No'],
      ['approve', 'gr', 'Approved'],
      ['gr', 'put'],
      ['put', 'e'],
    ],
  },

  functionalSpec: {
    title: 'Inbound Receiving Cockpit — Functional Specification (DEMO)',
    version: '1.2',
    summary: 'Functional design of ASN-based receiving: ASN intake, worklist, quantity capture, tolerance check, goods receipt and putaway confirmation.',
    businessRules:
      'Over-delivery allowed up to EKPO-UEBTO (default 5 %). Delivery-completed PO items cannot be received. Blocked vendors (LFA1-SPERR) rejected. Batch mandatory for batch-managed materials.',
    validations: 'Quantity > 0; storage location valid for plant; posting period open; ASN not already GR_POSTED.',
    inputs: 'ASN (portal/EDI), PO, physical count.',
    outputs: 'Inbound delivery, material document (101), putaway tasks, ASN log.',
    content:
      '## Scope\nASN-based receiving for plant 1000 (demo). Covers ASN intake, receiving cockpit and monitoring.\n\n## Actors\n- Receiving clerk\n- Warehouse supervisor\n- Purchasing\n\n## Out of scope\nQuality inspection lots, returns to vendor, cross-docking.\n\n> ' +
      DEMO_NOTE,
  },
  technicalSpec: {
    title: 'Inbound Receiving Cockpit — Technical Specification (DEMO)',
    version: '1.1',
    summary: 'SAPUI5 freestyle app on OData V2 service ZDEMO_IB_RECEIVING_SRV; ABAP logic in function groups ZDEMO_IB_ASN and ZDEMO_IB_GR.',
    architecture:
      'UI5 (zdemo.ib.receiving) → InboundDataProvider.js → OData ZDEMO_IB_RECEIVING_SRV → ZCL_DEMO_IB_RECEIVING_DPC_EXT → FMs ZDEMO_IB_GET_ASN_LIST / ZDEMO_IB_VALIDATE_ASN / ZDEMO_IB_POST_GOODS_RECEIPT / ZDEMO_IB_CREATE_PUTAWAY → BAPI_GOODSMVT_CREATE → LIKP, LIPS, EKKO, EKPO, MKPF, MSEG, ZDEMO_IB_ASN_LOG.',
    implementation: 'Deep insert on GoodsReceiptSet; CSRF-protected modifying requests; BAPI_TRANSACTION_COMMIT with WAIT = X after successful posting.',
    integrations: 'Supplier portal / EDI middleware → REST SupplierASNInbound (ZDEMO_IB_ASN_REST) → ZDEMO_IB_SAVE_ASN.',
    errorHandling: 'All BAPIRET2 messages are returned to UI5 as OData messages; posting errors set ASN status GR_ERROR in ZDEMO_IB_ASN_LOG and appear in ZDEMO_IB_ASN_MONITOR.',
    content: `> ${DEMO_NOTE}`,
  },

  documents: [
    {
      title: 'Inbound Receiving — Functional Specification',
      category: 'FUNCTIONAL_SPEC',
      fileName: 'Inbound_Receiving_FS_v1.2.md',
      linkTo: ['zdemo.ib.receiving', 'ZDEMO_IB_VALIDATE_ASN'],
      specLink: 'functional',
      content: () => `# Inbound Receiving Cockpit — Functional Specification v1.2

> ${DEMO_NOTE}

## 1. Purpose
Receiving clerks process supplier deliveries that were announced by an advance shipping notification (ASN). The cockpit replaces the manual combination of VL31N, MIGO and spreadsheets.

## 2. Business process
1. The supplier submits an ASN via the supplier portal. The portal calls the REST service SupplierASNInbound, which calls function module ZDEMO_IB_SAVE_ASN. ZDEMO_IB_SAVE_ASN validates the purchase order (EKKO/EKPO) and the vendor (LFA1), creates the inbound delivery (LIKP/LIPS) and writes status OPEN to ZDEMO_IB_ASN_LOG.
2. The receiving clerk opens the ASN worklist (ASNWorklist.view.xml). The list shows open ASNs per plant, read through the OData entity set ASNHeaderSet.
3. When the truck arrives, the clerk counts the goods and enters the received quantity, batch and storage location per item on the goods-receipt screen (GoodsReceipt.view.xml).
4. The system validates the quantities with ZDEMO_IB_VALIDATE_ASN:
   - received quantity ≤ PO quantity × (1 + over-delivery tolerance EKPO-UEBTO)
   - the PO item is not flagged delivery completed (EKPO-ELIKZ)
5. If the ASN is valid, the goods receipt is posted (movement type 101) through GoodsReceiptSet. The material document is stored in MKPF/MSEG.
6. The clerk confirms putaway on PutawayConfirm.view.xml (PutawayTaskSet). The ASN status becomes PUTAWAY_DONE.

## 3. Business rules
| # | Rule | Source |
|---|------|--------|
| BR-01 | Over-delivery allowed up to EKPO-UEBTO; default 5 % when empty | Purchasing policy (demo) |
| BR-02 | Delivery-completed PO items cannot be received | EKPO-ELIKZ |
| BR-03 | Vendors with posting block are rejected at ASN intake | LFA1-SPERR |
| BR-04 | Batch is mandatory for batch-managed materials | Material master |
| BR-05 | One ASN can be posted only once (status GR_POSTED blocks re-posting) | ZDEMO_IB_ASN_LOG |

## 4. Exceptions
- **Over-delivery beyond tolerance:** the ASN goes to the supervisor approval queue. The supervisor approves the excess or rejects it as a return.
- **PO not found or closed:** ZDEMO_IB_SAVE_ASN raises PO_NOT_FOUND. The ASN is rejected and purchasing is notified.
- **Goods receipt posting error:** status GR_ERROR is set in ZDEMO_IB_ASN_LOG. IT support reprocesses the ASN from the monitoring report ZDEMO_IB_ASN_MONITOR.

## 5. Roles
| Role | Activities |
|------|------------|
| Receiving clerk | Worklist, quantity capture, goods receipt, putaway |
| Warehouse supervisor | Approves over-deliveries, monitors the queue |
| IT support | ZDEMO_IB_ASN_MONITOR, reprocessing |
`,
    },
    {
      title: 'Inbound Receiving — Technical Specification',
      category: 'TECHNICAL_SPEC',
      fileName: 'Inbound_Receiving_TS_v1.1.md',
      linkTo: ['ZDEMO_IB_RECEIVING_SRV', 'ZCL_DEMO_IB_RECEIVING_DPC_EXT'],
      specLink: 'technical',
      content: () => `# Inbound Receiving Cockpit — Technical Specification v1.1

> ${DEMO_NOTE}

## 1. Architecture overview
The SAPUI5 application zdemo.ib.receiving contains three views:
- ASNWorklist.view.xml belongs to zdemo.ib.receiving and uses the controller ASNWorklist.controller.js.
- GoodsReceipt.view.xml belongs to zdemo.ib.receiving and uses the controller GoodsReceipt.controller.js.
- PutawayConfirm.view.xml belongs to zdemo.ib.receiving and uses the controller PutawayConfirm.controller.js.

All three controllers use the JSON model ReceivingViewModel for UI state. They never call OData directly. Every backend call goes through InboundDataProvider.js.

## 2. Frontend-to-backend flow
| Step | Caller | Callee | Notes |
|------|--------|--------|-------|
| 1 | ASNWorklist.controller.js | InboundDataProvider.js (readAsnList) | filters plant/status |
| 2 | InboundDataProvider.js | ASNHeaderSet (GET) | OData V2 |
| 3 | ASNHeaderSet | ZDEMO_IB_RECEIVING_SRV | entity set of the service |
| 4 | ZDEMO_IB_RECEIVING_SRV | ZCL_DEMO_IB_RECEIVING_DPC_EXT | DPC_EXT implementation |
| 5 | ZCL_DEMO_IB_RECEIVING_DPC_EXT | ZDEMO_IB_GET_ASN_LIST | method ASNHEADERSET_GET_ENTITYSET |
| 6 | ZDEMO_IB_GET_ASN_LIST | LIKP, LIPS, LFA1, ZDEMO_IB_ASN_LOG | SELECT, returns ZDEMO_S_ASN_HEADER |

GoodsReceipt.controller.js calls InboundDataProvider.js (postGoodsReceipt). The data provider calls GoodsReceiptSet (POST, deep insert). The DPC_EXT method GOODSRECEIPTSET_CREATE_ENTITY calls ZDEMO_IB_VALIDATE_ASN and then ZDEMO_IB_POST_GOODS_RECEIPT.

ZDEMO_IB_VALIDATE_ASN reads EKPO (MENGE, UEBTO, ELIKZ) and LIPS.

ZDEMO_IB_POST_GOODS_RECEIPT calls BAPI_GOODSMVT_CREATE with header structure BAPI2017_GM_HEAD_01 and item structure BAPI2017_GM_ITEM_CREATE (GOODSMVT_CODE 01, movement type 101). On success it calls BAPI_TRANSACTION_COMMIT and updates ZDEMO_IB_ASN_LOG with status GR_POSTED and the material document. BAPI_GOODSMVT_CREATE writes MKPF and MSEG.

PutawayConfirm.controller.js calls InboundDataProvider.js (confirmPutaway). The data provider calls PutawayTaskSet (POST). The DPC_EXT calls ZDEMO_IB_CREATE_PUTAWAY, which reads MSEG and updates ZDEMO_IB_ASN_LOG (status PUTAWAY_DONE).

## 3. Inbound interface
The supplier portal calls the REST endpoint SupplierASNInbound (/sap/bc/rest/zdemo_ib/asn). SupplierASNInbound invokes ZDEMO_IB_SAVE_ASN.

ZDEMO_IB_SAVE_ASN:
- reads EKKO, EKPO and LFA1
- uses the structures ZDEMO_S_ASN_HEADER and ZDEMO_S_ASN_ITEM
- creates the inbound delivery in LIKP/LIPS
- inserts the first log record into ZDEMO_IB_ASN_LOG

## 4. Monitoring
The report ZDEMO_IB_ASN_MONITOR reads ZDEMO_IB_ASN_LOG. It lists ASNs with status VALIDATION_FAILED or GR_ERROR and calls ZDEMO_IB_POST_GOODS_RECEIPT again for reprocessing.

## 5. Transport / packages
Package ZDEMO_IB; function groups ZDEMO_IB_ASN and ZDEMO_IB_GR; authorization role ZDEMO_IB_RECEIVER.
`,
    },
    {
      title: 'Inbound Receiving — API & OData Documentation',
      category: 'API_DOCUMENTATION',
      fileName: 'Inbound_OData_API_Guide.md',
      linkTo: ['ZDEMO_IB_RECEIVING_SRV', 'ASNHeaderSet', 'GoodsReceiptSet', 'PutawayTaskSet', 'SupplierASNInbound'],
      content: () => `# ZDEMO_IB_RECEIVING_SRV — API Guide

> ${DEMO_NOTE}

Base URL: \`${SRV_URL}\` (OData V2). Modifying requests need an \`X-CSRF-Token\`.

## ASNHeaderSet (GET)
Returns open ASNs. ASNHeaderSet belongs to ZDEMO_IB_RECEIVING_SRV. It invokes ZDEMO_IB_GET_ASN_LIST through ZCL_DEMO_IB_RECEIVING_DPC_EXT.

| Filter | Type | Example |
|---|---|---|
| Plant | Edm.String(4) | \`Plant eq '1000'\` |
| Status | Edm.String(20) | \`Status eq 'OPEN'\` |
| Vendor | Edm.String(10) | \`Vendor eq '100045'\` |

## GoodsReceiptSet (POST)
Deep insert of a goods receipt with items. GoodsReceiptSet invokes ZDEMO_IB_VALIDATE_ASN and ZDEMO_IB_POST_GOODS_RECEIPT.

Request:
\`\`\`json
{ "AsnId": "ASN-24-000871", "Delivery": "180000123", "PostingDate": "2026-12-15",
  "Items": [{ "Item": "000010", "Material": "DEMO-MAT-01", "Quantity": "40.000", "Unit": "EA", "StorageLocation": "0001", "Batch": "B2412" }] }
\`\`\`
Response: \`{ "MaterialDocument": "5000012345", "DocumentYear": "2026", "Status": "POSTED" }\`

Errors: HTTP 400 with SAP message class ZDEMO_IB:
- 010 (tolerance exceeded)
- 011 (PO item delivery completed)
- 020 (posting failed, BAPI message attached)

## PutawayTaskSet (POST)
Creates and confirms putaway tasks. PutawayTaskSet invokes ZDEMO_IB_CREATE_PUTAWAY.

## SupplierASNInbound (REST POST /sap/bc/rest/zdemo_ib/asn)
Used by the supplier portal. SupplierASNInbound invokes ZDEMO_IB_SAVE_ASN. HTTP 201 means accepted. HTTP 422 means PO_NOT_FOUND or VENDOR_BLOCKED.
`,
    },
    {
      title: 'Inbound Receiving — Test Cases',
      category: 'TEST_DOCUMENTATION',
      fileName: 'Inbound_Test_Cases.md',
      linkTo: ['ZDEMO_IB_VALIDATE_ASN', 'ZDEMO_IB_POST_GOODS_RECEIPT'],
      content: () => `# Inbound Receiving — Test Cases

> ${DEMO_NOTE}

| ID | Scenario | Steps | Expected result | Objects |
|----|----------|-------|-----------------|---------|
| IB-TC-01 | Happy path | Submit ASN via SupplierASNInbound, receive full quantity, post GR | Material document created (MKPF/MSEG), status GR_POSTED | ZDEMO_IB_SAVE_ASN, ZDEMO_IB_POST_GOODS_RECEIPT |
| IB-TC-02 | Over-delivery within tolerance | PO 100 EA, UEBTO 5 %, receive 104 EA | GR posted, warning shown | ZDEMO_IB_VALIDATE_ASN, EKPO |
| IB-TC-03 | Over-delivery beyond tolerance | PO 100 EA, receive 120 EA | Message ZDEMO_IB 010, ASN in supervisor queue | ZDEMO_IB_VALIDATE_ASN |
| IB-TC-04 | Delivery completed | PO item with ELIKZ = X | Message ZDEMO_IB 011, GR blocked | ZDEMO_IB_VALIDATE_ASN, EKPO |
| IB-TC-05 | Blocked vendor | Vendor with LFA1-SPERR = X | ASN rejected, HTTP 422 VENDOR_BLOCKED | SupplierASNInbound, ZDEMO_IB_SAVE_ASN, LFA1 |
| IB-TC-06 | Posting period closed | Post GR in a closed period | Status GR_ERROR in ZDEMO_IB_ASN_LOG, visible in ZDEMO_IB_ASN_MONITOR | BAPI_GOODSMVT_CREATE |
| IB-TC-07 | Double posting | Post the same ASN twice | Second post rejected (status GR_POSTED) | ZDEMO_IB_POST_GOODS_RECEIPT |
| IB-TC-08 | Putaway | Confirm putaway bin A-01-03 | Task CONFIRMED, status PUTAWAY_DONE | PutawayTaskSet, ZDEMO_IB_CREATE_PUTAWAY |
`,
    },
    {
      title: 'Inbound Receiving — Troubleshooting Guide',
      category: 'TROUBLESHOOTING',
      fileName: 'Inbound_Troubleshooting.md',
      linkTo: ['ZDEMO_IB_ASN_MONITOR', 'ZDEMO_IB_ASN_LOG'],
      content: () => `# Inbound Receiving — Troubleshooting Guide

> ${DEMO_NOTE}

## ASN stuck in GR_ERROR
1. Run the report ZDEMO_IB_ASN_MONITOR for the plant. It reads ZDEMO_IB_ASN_LOG.
2. Check the MESSAGE column. Typical causes:
   - **"Posting only possible in periods …"**: the MM posting period is closed (MMPV). Open the period, then reprocess.
   - **"Batch is mandatory"**: the batch is missing on the ASN item. Correct it in the cockpit, then repost.
3. Reprocess from the monitor. The report calls ZDEMO_IB_POST_GOODS_RECEIPT again.

## Worklist is empty
- Check that the user has role ZDEMO_IB_RECEIVER for the plant.
- ZDEMO_IB_GET_ASN_LIST raises NO_DATA when no OPEN ASN exists. The UI shows "No ASNs".
- Test ASNHeaderSet in the SAP Gateway Client (/IWFND/GW_CLIENT) with the filter \`Plant eq '1000'\`.

## HTTP 403 on GoodsReceiptSet
The CSRF token expired. InboundDataProvider.js refetches the token once. If the error repeats, clear the browser cache.

## Supplier ASN rejected with VENDOR_BLOCKED
LFA1-SPERR is set for the vendor. Purchasing must clear the block. ZDEMO_IB_SAVE_ASN does not create deliveries for blocked vendors.
`,
    },
    {
      title: 'Inbound — Field Mapping (ASN → SAP)',
      category: 'TECHNICAL_SPEC',
      fileName: 'Inbound_Field_Mapping.xlsx',
      linkTo: ['ZDEMO_S_ASN_HEADER', 'ZDEMO_S_ASN_ITEM'],
      sheets: {
        'ASN header': [
          ['Portal field', 'OData property', 'SAP structure field', 'SAP table field', 'Rule'],
          ['asnId', 'AsnId', 'ZDEMO_S_ASN_HEADER-ASN_ID', 'ZDEMO_IB_ASN_LOG-ASN_ID', 'Unique per supplier'],
          ['vendor', 'Vendor', 'ZDEMO_S_ASN_HEADER-LIFNR', 'LIKP-LIFNR', 'Must not be blocked (LFA1-SPERR)'],
          ['purchaseOrder', 'PurchaseOrder', 'ZDEMO_S_ASN_HEADER-EBELN', 'EKKO-EBELN', 'Must exist and be open'],
          ['expectedDate', 'ExpectedDate', 'ZDEMO_S_ASN_HEADER-LFDAT', 'LIKP-LFDAT', 'Not in the past'],
        ],
        'ASN items': [
          ['Portal field', 'OData property', 'SAP structure field', 'SAP table field', 'Rule'],
          ['poItem', 'PoItem', 'ZDEMO_S_ASN_ITEM-EBELP', 'EKPO-EBELP', 'Not delivery-completed (ELIKZ)'],
          ['material', 'Material', 'ZDEMO_S_ASN_ITEM-MATNR', 'LIPS-MATNR', 'Same as PO item'],
          ['quantity', 'Quantity', 'ZDEMO_S_ASN_ITEM-LFIMG', 'LIPS-LFIMG', '≤ PO qty × (1 + UEBTO)'],
          ['batch', 'Batch', 'ZDEMO_S_ASN_ITEM-CHARG', 'LIPS-CHARG', 'Mandatory if batch-managed'],
        ],
      },
    },
    {
      title: 'Inbound — ABAP sources (function groups ZDEMO_IB_ASN / ZDEMO_IB_GR)',
      category: 'CODE',
      fileName: 'zdemo_ib_abap_sources.zip',
      files: {
        'ZDEMO_IB_SAVE_ASN.abap': `FUNCTION ZDEMO_IB_SAVE_ASN.
*"  IMPORTING  IS_ASN_HEADER TYPE ZDEMO_S_ASN_HEADER
*"  EXPORTING  EV_DELIVERY TYPE VBELN_VL
*"  TABLES     IT_ASN_ITEMS STRUCTURE ZDEMO_S_ASN_ITEM
*"             ET_RETURN STRUCTURE BAPIRET2
*"  EXCEPTIONS PO_NOT_FOUND VENDOR_BLOCKED
* DEMO source code - illustrative only.
  DATA: ls_ekko TYPE ekko,
        lv_sperr TYPE sperb_x,
        ls_log  TYPE zdemo_ib_asn_log.

  SELECT SINGLE * FROM ekko INTO ls_ekko WHERE ebeln = is_asn_header-ebeln.
  IF sy-subrc <> 0.
    RAISE po_not_found.
  ENDIF.

  SELECT SINGLE sperr FROM lfa1 INTO lv_sperr WHERE lifnr = is_asn_header-lifnr.
  IF lv_sperr = abap_true.
    RAISE vendor_blocked.
  ENDIF.

  SELECT ebelp, menge, elikz FROM ekpo INTO TABLE @DATA(lt_ekpo)
    WHERE ebeln = @is_asn_header-ebeln.

* Inbound delivery creation (simplified for the demo)
  PERFORM create_inbound_delivery TABLES it_asn_items USING is_asn_header CHANGING ev_delivery.

  ls_log-asn_id = is_asn_header-asn_id.
  ls_log-log_seq = 1.
  ls_log-vbeln = ev_delivery.
  ls_log-status = 'OPEN'.
  INSERT zdemo_ib_asn_log FROM ls_log.
ENDFUNCTION.
`,
        'ZDEMO_IB_GET_ASN_LIST.abap': `FUNCTION ZDEMO_IB_GET_ASN_LIST.
*"  IMPORTING  IV_WERKS TYPE WERKS_D
*"             IV_STATUS TYPE ZDEMO_DE_ASN_STATUS OPTIONAL
*"             IV_LIFNR TYPE LIFNR OPTIONAL
*"  TABLES     ET_ASN STRUCTURE ZDEMO_S_ASN_HEADER
*"  EXCEPTIONS NO_DATA
* DEMO source code - illustrative only.
  SELECT k~vbeln, k~lifnr, k~lfdat, a~name1
    FROM likp AS k
    INNER JOIN lfa1 AS a ON a~lifnr = k~lifnr
    INTO TABLE @DATA(lt_hdr)
    WHERE k~vstel = @iv_werks.

  SELECT vbeln, posnr, matnr, lfimg FROM lips INTO TABLE @DATA(lt_items)
    FOR ALL ENTRIES IN @lt_hdr WHERE vbeln = @lt_hdr-vbeln.

  SELECT asn_id, vbeln, status FROM zdemo_ib_asn_log INTO TABLE @DATA(lt_log)
    FOR ALL ENTRIES IN @lt_hdr WHERE vbeln = @lt_hdr-vbeln.

  LOOP AT lt_hdr INTO DATA(ls_hdr).
    APPEND VALUE #( vbeln = ls_hdr-vbeln lifnr = ls_hdr-lifnr name1 = ls_hdr-name1 lfdat = ls_hdr-lfdat ) TO et_asn.
  ENDLOOP.
  IF et_asn[] IS INITIAL.
    RAISE no_data.
  ENDIF.
ENDFUNCTION.
`,
        'ZDEMO_IB_VALIDATE_ASN.abap': `FUNCTION ZDEMO_IB_VALIDATE_ASN.
*"  IMPORTING  IV_DELIVERY TYPE VBELN_VL
*"             IV_TOLERANCE_PCT TYPE ZDEMO_DE_TOL_PCT OPTIONAL
*"  EXPORTING  EV_VALID TYPE ABAP_BOOL
*"  TABLES     ET_RETURN STRUCTURE BAPIRET2
*"  EXCEPTIONS DELIVERY_NOT_FOUND
* DEMO source code - illustrative only.
  SELECT posnr, vgbel, vgpos, lfimg FROM lips INTO TABLE @DATA(lt_lips)
    WHERE vbeln = @iv_delivery.
  IF sy-subrc <> 0.
    RAISE delivery_not_found.
  ENDIF.

  ev_valid = abap_true.
  LOOP AT lt_lips INTO DATA(ls_lips).
    SELECT SINGLE menge, uebto, elikz FROM ekpo INTO @DATA(ls_ekpo)
      WHERE ebeln = @ls_lips-vgbel AND ebelp = @ls_lips-vgpos.
    DATA(lv_tol) = COND #( WHEN ls_ekpo-uebto IS INITIAL THEN 5 ELSE ls_ekpo-uebto ).
    IF ls_ekpo-elikz = abap_true.
      ev_valid = abap_false.
      APPEND VALUE #( type = 'E' id = 'ZDEMO_IB' number = '011' ) TO et_return.
    ELSEIF ls_lips-lfimg > ls_ekpo-menge * ( 1 + lv_tol / 100 ).
      ev_valid = abap_false.
      APPEND VALUE #( type = 'E' id = 'ZDEMO_IB' number = '010' ) TO et_return.
    ENDIF.
  ENDLOOP.
ENDFUNCTION.
`,
        'ZDEMO_IB_POST_GOODS_RECEIPT.abap': `FUNCTION ZDEMO_IB_POST_GOODS_RECEIPT.
*"  IMPORTING  IV_DELIVERY TYPE VBELN_VL
*"             IV_BUDAT TYPE BUDAT OPTIONAL
*"  EXPORTING  EV_MBLNR TYPE MBLNR
*"             EV_MJAHR TYPE MJAHR
*"  TABLES     IT_ITEMS STRUCTURE ZDEMO_S_ASN_ITEM
*"             ET_RETURN STRUCTURE BAPIRET2
*"  EXCEPTIONS VALIDATION_FAILED POSTING_FAILED
* DEMO source code - illustrative only.
  DATA: ls_head  TYPE bapi2017_gm_head_01,
        lt_item  TYPE TABLE OF bapi2017_gm_item_create,
        lv_valid TYPE abap_bool.

  CALL FUNCTION 'ZDEMO_IB_VALIDATE_ASN'
    EXPORTING iv_delivery = iv_delivery
    IMPORTING ev_valid    = lv_valid
    TABLES    et_return   = et_return.
  IF lv_valid = abap_false.
    RAISE validation_failed.
  ENDIF.

  ls_head-pstng_date = COND #( WHEN iv_budat IS INITIAL THEN sy-datum ELSE iv_budat ).
  LOOP AT it_items INTO DATA(ls_item).
    APPEND VALUE #( material = ls_item-matnr stge_loc = ls_item-lgort move_type = '101'
                    entry_qnt = ls_item-received deliv_numb = iv_delivery mvt_ind = 'B' ) TO lt_item.
  ENDLOOP.

  CALL FUNCTION 'BAPI_GOODSMVT_CREATE'
    EXPORTING goodsmvt_header = ls_head
              goodsmvt_code   = '01'
    IMPORTING materialdocument = ev_mblnr
              matdocumentyear  = ev_mjahr
    TABLES    goodsmvt_item   = lt_item
              return          = et_return.

  IF ev_mblnr IS INITIAL.
    UPDATE zdemo_ib_asn_log SET status = 'GR_ERROR' WHERE vbeln = iv_delivery.
    RAISE posting_failed.
  ENDIF.

  CALL FUNCTION 'BAPI_TRANSACTION_COMMIT'
    EXPORTING wait = abap_true.
  UPDATE zdemo_ib_asn_log SET status = 'GR_POSTED' mblnr = ev_mblnr WHERE vbeln = iv_delivery.
ENDFUNCTION.
`,
        'ZDEMO_IB_CREATE_PUTAWAY.abap': `FUNCTION ZDEMO_IB_CREATE_PUTAWAY.
*"  IMPORTING  IV_MBLNR TYPE MBLNR
*"             IV_MJAHR TYPE MJAHR
*"  TABLES     ET_TASKS STRUCTURE ZDEMO_S_ASN_ITEM
*"             ET_RETURN STRUCTURE BAPIRET2
* DEMO source code - illustrative only.
  SELECT zeile, matnr, werks, lgort, menge, vbeln_im FROM mseg INTO TABLE @DATA(lt_mseg)
    WHERE mblnr = @iv_mblnr AND mjahr = @iv_mjahr.

  LOOP AT lt_mseg INTO DATA(ls_mseg).
    APPEND VALUE #( matnr = ls_mseg-matnr lgort = ls_mseg-lgort received = ls_mseg-menge
                    target_bin = |A-{ ls_mseg-lgort }-{ sy-tabix }| ) TO et_tasks.
  ENDLOOP.

  UPDATE zdemo_ib_asn_log SET status = 'PUTAWAY_DONE' WHERE mblnr = iv_mblnr.
ENDFUNCTION.
`,
        'ZCL_DEMO_IB_RECEIVING_DPC_EXT.abap': `CLASS zcl_demo_ib_receiving_dpc_ext DEFINITION PUBLIC INHERITING FROM zcl_demo_ib_receiving_dpc CREATE PUBLIC.
  PROTECTED SECTION.
    METHODS asnheaderset_get_entityset REDEFINITION.
    METHODS goodsreceiptset_create_entity REDEFINITION.
    METHODS putawaytaskset_create_entity REDEFINITION.
ENDCLASS.

CLASS zcl_demo_ib_receiving_dpc_ext IMPLEMENTATION.
* DEMO source code - illustrative only.
  METHOD asnheaderset_get_entityset.
    DATA lt_asn TYPE TABLE OF zdemo_s_asn_header.
    CALL FUNCTION 'ZDEMO_IB_GET_ASN_LIST'
      EXPORTING iv_werks = '1000'
      TABLES    et_asn   = lt_asn
      EXCEPTIONS no_data = 1.
    et_entityset = CORRESPONDING #( lt_asn ).
  ENDMETHOD.

  METHOD goodsreceiptset_create_entity.
    DATA lt_return TYPE TABLE OF bapiret2.
    CALL FUNCTION 'ZDEMO_IB_POST_GOODS_RECEIPT'
      EXPORTING iv_delivery = er_entity-delivery
      TABLES    it_items = lt_items et_return = lt_return
      EXCEPTIONS validation_failed = 1 posting_failed = 2.
  ENDMETHOD.

  METHOD putawaytaskset_create_entity.
    CALL FUNCTION 'ZDEMO_IB_CREATE_PUTAWAY'
      EXPORTING iv_mblnr = er_entity-materialdocument iv_mjahr = er_entity-documentyear
      TABLES    et_tasks = lt_tasks et_return = lt_return.
  ENDMETHOD.
ENDCLASS.
`,
        'ZDEMO_IB_ASN_MONITOR.abap': `REPORT zdemo_ib_asn_monitor.
* DEMO source code - illustrative only.
PARAMETERS p_werks TYPE werks_d DEFAULT '1000'.

SELECT asn_id, vbeln, status, message, created_at FROM zdemo_ib_asn_log
  INTO TABLE @DATA(lt_log)
  WHERE status IN ('VALIDATION_FAILED', 'GR_ERROR').

LOOP AT lt_log INTO DATA(ls_log).
  WRITE: / ls_log-asn_id, ls_log-vbeln, ls_log-status, ls_log-message.
ENDLOOP.

AT LINE-SELECTION.
  CALL FUNCTION 'ZDEMO_IB_POST_GOODS_RECEIPT'
    EXPORTING iv_delivery = ls_log-vbeln
    EXCEPTIONS OTHERS = 1.
`,
      },
    },
    {
      title: 'Inbound — UI5 app zdemo.ib.receiving (webapp export)',
      category: 'CODE',
      fileName: 'zdemo_ib_receiving_ui5.zip',
      files: {
        'webapp/manifest.json': json({
          'sap.app': { id: 'zdemo.ib.receiving', type: 'application', title: 'Inbound Receiving Cockpit (DEMO)', dataSources: { mainService: { uri: `${SRV_URL}/`, type: 'OData', settings: { odataVersion: '2.0' } } } },
          'sap.ui5': {
            rootView: { viewName: 'zdemo.ib.receiving.view.ASNWorklist', type: 'XML' },
            models: { '': { dataSource: 'mainService' }, receivingView: { type: 'sap.ui.model.json.JSONModel' } },
            routing: { routes: [{ name: 'worklist', pattern: '' }, { name: 'goodsReceipt', pattern: 'asn/{asnId}' }, { name: 'putaway', pattern: 'putaway/{mblnr}' }] },
          },
        }),
        'webapp/view/ASNWorklist.view.xml': `<mvc:View controllerName="zdemo.ib.receiving.controller.ASNWorklist" xmlns:mvc="sap.ui.core.mvc" xmlns="sap.m">
  <!-- DEMO source code - illustrative only -->
  <Page title="{i18n>worklistTitle}">
    <Table id="asnTable" items="{receivingView>/asnList}" busy="{receivingView>/busy}">
      <columns><Column><Text text="ASN"/></Column><Column><Text text="Vendor"/></Column><Column><Text text="Expected"/></Column><Column><Text text="Status"/></Column></columns>
      <items><ColumnListItem type="Navigation" press=".onAsnPress"><cells>
        <ObjectIdentifier title="{receivingView>AsnId}" text="{receivingView>Delivery}"/>
        <Text text="{receivingView>VendorName}"/><Text text="{receivingView>ExpectedDate}"/><ObjectStatus text="{receivingView>Status}"/>
      </cells></ColumnListItem></items>
    </Table>
  </Page>
</mvc:View>
`,
        'webapp/view/GoodsReceipt.view.xml': `<mvc:View controllerName="zdemo.ib.receiving.controller.GoodsReceipt" xmlns:mvc="sap.ui.core.mvc" xmlns="sap.m">
  <!-- DEMO source code - illustrative only -->
  <Page title="Goods receipt {receivingView>/selectedAsn/AsnId}" showNavButton="true" navButtonPress=".onNavBack">
    <Table items="{receivingView>/selectedAsn/Items}">
      <columns><Column><Text text="Material"/></Column><Column><Text text="Announced"/></Column><Column><Text text="Received"/></Column><Column><Text text="Batch"/></Column></columns>
      <items><ColumnListItem><cells>
        <Text text="{receivingView>Material}"/><Text text="{receivingView>Quantity}"/>
        <StepInput value="{receivingView>Received}" change=".onQuantityChange"/><Input value="{receivingView>Batch}"/>
      </cells></ColumnListItem></items>
    </Table>
    <footer><OverflowToolbar><ToolbarSpacer/><Button type="Emphasized" text="Post goods receipt" press=".onPost"/></OverflowToolbar></footer>
  </Page>
</mvc:View>
`,
        'webapp/view/PutawayConfirm.view.xml': `<mvc:View controllerName="zdemo.ib.receiving.controller.PutawayConfirm" xmlns:mvc="sap.ui.core.mvc" xmlns="sap.m">
  <!-- DEMO source code - illustrative only -->
  <Page title="Putaway">
    <List items="{receivingView>/tasks}"><StandardListItem title="{receivingView>Material}" description="Bin {receivingView>TargetBin}"/></List>
    <footer><OverflowToolbar><ToolbarSpacer/><Button type="Accept" text="Confirm putaway" press=".onConfirm"/></OverflowToolbar></footer>
  </Page>
</mvc:View>
`,
        'webapp/controller/ASNWorklist.controller.js': `sap.ui.define(["sap/ui/core/mvc/Controller", "zdemo/ib/receiving/model/InboundDataProvider"], function (Controller, InboundDataProvider) {
  "use strict";
  // DEMO source code - illustrative only. Uses ReceivingViewModel (named model "receivingView").
  return Controller.extend("zdemo.ib.receiving.controller.ASNWorklist", {
    onInit: function () {
      this._provider = new InboundDataProvider(this.getOwnerComponent().getModel());
      this._load();
    },
    _load: function () {
      var oView = this.getView().getModel("receivingView");
      oView.setProperty("/busy", true);
      this._provider.readAsnList({ plant: "1000", status: "OPEN" }).then(function (aAsn) {
        oView.setProperty("/asnList", aAsn);
      }).finally(function () { oView.setProperty("/busy", false); });
    },
    onAsnPress: function (oEvent) {
      var sAsn = oEvent.getSource().getBindingContext("receivingView").getProperty("AsnId");
      this.getOwnerComponent().getRouter().navTo("goodsReceipt", { asnId: sAsn });
    }
  });
});
`,
        'webapp/controller/GoodsReceipt.controller.js': `sap.ui.define(["sap/ui/core/mvc/Controller", "sap/m/MessageBox", "zdemo/ib/receiving/model/InboundDataProvider"], function (Controller, MessageBox, InboundDataProvider) {
  "use strict";
  // DEMO source code - illustrative only.
  return Controller.extend("zdemo.ib.receiving.controller.GoodsReceipt", {
    onInit: function () { this._provider = new InboundDataProvider(this.getOwnerComponent().getModel()); },
    onQuantityChange: function () {
      // Client-side hint only; the authoritative check is ZDEMO_IB_VALIDATE_ASN in the backend.
      this.getView().getModel("receivingView").setProperty("/toleranceWarnings", []);
    },
    onPost: function () {
      var oAsn = this.getView().getModel("receivingView").getProperty("/selectedAsn");
      this._provider.postGoodsReceipt(oAsn).then(function (oResult) {
        MessageBox.success("Material document " + oResult.MaterialDocument + " posted");
        this.getOwnerComponent().getRouter().navTo("putaway", { mblnr: oResult.MaterialDocument });
      }.bind(this)).catch(function (oError) { MessageBox.error(oError.message); });
    }
  });
});
`,
        'webapp/controller/PutawayConfirm.controller.js': `sap.ui.define(["sap/ui/core/mvc/Controller", "zdemo/ib/receiving/model/InboundDataProvider"], function (Controller, InboundDataProvider) {
  "use strict";
  // DEMO source code - illustrative only.
  return Controller.extend("zdemo.ib.receiving.controller.PutawayConfirm", {
    onInit: function () { this._provider = new InboundDataProvider(this.getOwnerComponent().getModel()); },
    onConfirm: function () {
      var oView = this.getView().getModel("receivingView");
      this._provider.confirmPutaway(oView.getProperty("/tasks")).then(function () { oView.setProperty("/tasks", []); });
    }
  });
});
`,
        'webapp/model/InboundDataProvider.js': `sap.ui.define(["sap/ui/base/Object"], function (BaseObject) {
  "use strict";
  // DEMO source code - illustrative only. Single place for all calls to ${SRV_URL}
  return BaseObject.extend("zdemo.ib.receiving.model.InboundDataProvider", {
    constructor: function (oODataModel) { this._oModel = oODataModel; },
    readAsnList: function (mFilter) {
      return this._read("/ASNHeaderSet", { filters: mFilter });
    },
    postGoodsReceipt: function (oAsn) {
      return this._create("/GoodsReceiptSet", { AsnId: oAsn.AsnId, Delivery: oAsn.Delivery, Items: oAsn.Items });
    },
    confirmPutaway: function (aTasks) {
      return Promise.all(aTasks.map(function (t) { return this._create("/PutawayTaskSet", t); }.bind(this)));
    },
    _read: function (sPath, mParams) {
      return new Promise(function (resolve, reject) {
        this._oModel.read(sPath, Object.assign({}, mParams, { success: function (d) { resolve(d.results); }, error: reject }));
      }.bind(this));
    },
    _create: function (sPath, oData) {
      return new Promise(function (resolve, reject) {
        this._oModel.create(sPath, oData, { success: resolve, error: reject });
      }.bind(this));
    }
  });
});
`,
      },
    },
  ],
};
