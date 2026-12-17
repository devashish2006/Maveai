import { f, MANDT, p, table, structure, fm, api, obj, json, DEMO_NOTE } from './helpers';

// DEMO dataset — Outbound (dispatch). Standard SAP concepts + ZDEMO_* custom objects.

const PKG = 'ZDEMO_OB';
const SRV = 'ZDEMO_OB_DISPATCH_SRV';
const SRV_URL = `/sap/opu/odata/sap/${SRV}`;

export const outbound = {
  slug: 'outbound',
  app: {
    description:
      'DEMO — Outbound Dispatch Cockpit: shipping clerks process outbound deliveries created from sales orders — pick confirmation, post goods issue, shipment creation and carrier label request.',
    purpose: 'One UI5 cockpit for the dispatch team: see deliveries due today, confirm picking, post goods issue, group deliveries into shipments and print carrier labels.',
    businessProblem: 'Dispatch is spread across VL06O, VL02N, VT01N and the carrier website; goods issue is posted late and shipments miss carrier cut-off times (DEMO scenario).',
    users: 'Shipping clerk, dispatch supervisor, transport planner, customer service (status enquiries).',
  },
  uses: ['LIKP', 'LIPS', 'BAPI_TRANSACTION_COMMIT'],
  objects: [
    obj('UI5_APPLICATION', 'zdemo.ob.dispatch', 'Outbound Dispatch Cockpit (SAPUI5 freestyle app).', { packageName: PKG }),
    obj('UI5_VIEW', 'DeliveryWorklist.view.xml', 'Deliveries due for dispatch, grouped by route and carrier cut-off.', { packageName: PKG }),
    obj('UI5_VIEW', 'PickConfirm.view.xml', 'Pick confirmation per delivery item with scan support.', { packageName: PKG }),
    obj('UI5_VIEW', 'ShipmentPlanning.view.xml', 'Groups picked deliveries into shipments and requests carrier labels.', { packageName: PKG }),
    obj('UI5_CONTROLLER', 'DeliveryWorklist.controller.js', 'Loads due deliveries and navigates to picking.', { packageName: PKG }),
    obj('UI5_CONTROLLER', 'PickConfirm.controller.js', 'Confirms picked quantities and triggers goods issue.', { packageName: PKG }),
    obj('UI5_CONTROLLER', 'ShipmentPlanning.controller.js', 'Creates shipments and requests carrier labels.', { packageName: PKG }),
    obj('UI5_MODEL', 'DispatchViewModel', 'JSONModel: busy flags, selected deliveries, shipment draft, cut-off warnings.', {
      packageName: PKG,
      metadata: { modelType: 'sap.ui.model.json.JSONModel', properties: ['busy', 'selectedDeliveries', 'shipmentDraft', 'cutoffWarnings'] },
    }),
    obj('DATA_PROVIDER', 'OutboundDataProvider.js', 'Encapsulates all OData calls of the dispatch cockpit.', { packageName: PKG }),
    api(SRV, 'OData V2 service of the Dispatch Cockpit. Implemented by ZCL_DEMO_OB_DISPATCH_DPC_EXT.', { endpoint: SRV_URL, httpMethod: 'GET', serviceName: SRV, authentication: 'SAP logon (SSO), role ZDEMO_OB_DISPATCHER' }, { type: 'ODATA_SERVICE', packageName: PKG }),
    api('DeliverySet', 'Reads outbound deliveries due for dispatch.', {
      endpoint: `${SRV_URL}/DeliverySet?$filter=ShippingPoint eq '1000' and PlannedGiDate le datetime'2026-12-16T00:00:00'`,
      httpMethod: 'GET',
      serviceName: SRV,
      entitySet: 'DeliverySet',
      authentication: 'SAP logon (SSO)',
      responsePayload: json({ d: { results: [{ Delivery: '80001234', SalesOrder: '12000456', ShipTo: '200300', ShipToName: 'Demo Retail AG', PlannedGiDate: '/Date(1765843200000)/', PickStatus: 'A', GiStatus: 'A', Weight: '12.500' }] } }),
    }),
    api('PickConfirmSet', 'Confirms picked quantities for a delivery (deep insert).', {
      endpoint: `${SRV_URL}/PickConfirmSet`,
      httpMethod: 'POST',
      serviceName: SRV,
      entitySet: 'PickConfirmSet',
      authentication: 'SAP logon (SSO) + CSRF token',
      requestPayload: json({ Delivery: '80001234', PostGoodsIssue: true, Items: [{ Item: '000010', PickedQuantity: '12.000', Unit: 'EA', Batch: '' }] }),
      responsePayload: json({ d: { Delivery: '80001234', PickStatus: 'C', GiStatus: 'C', Messages: [] } }),
    }),
    api('ShipmentSet', 'Creates a shipment for a group of deliveries.', {
      endpoint: `${SRV_URL}/ShipmentSet`,
      httpMethod: 'POST',
      serviceName: SRV,
      entitySet: 'ShipmentSet',
      authentication: 'SAP logon (SSO) + CSRF token',
      requestPayload: json({ ShipmentType: '0001', TransportPlanningPoint: '1000', Carrier: '300100', Deliveries: [{ Delivery: '80001234' }, { Delivery: '80001235' }] }),
      responsePayload: json({ d: { Shipment: '0000004711', Status: 'PLANNED', LabelRequested: true } }),
    }),
    api('CarrierLabelService', 'Outbound REST call from SAP to the (demo) carrier API to request shipping labels and tracking numbers.', {
      endpoint: 'https://carrier.example.com/api/v2/labels',
      httpMethod: 'POST',
      serviceName: 'Demo carrier label API',
      authentication: 'OAuth2 client credentials (stored in SM59 destination ZDEMO_CARRIER)',
      requestPayload: json({ shipmentId: '0000004711', parcels: [{ weightKg: 12.5, reference: '80001234' }], service: 'EXPRESS' }),
      responsePayload: json({ trackingNumbers: ['DEMO1Z999AA10123456784'], labelFormat: 'ZPL', labels: ['^XA…^XZ'] }),
    }),
    obj('ABAP_CLASS', 'ZCL_DEMO_OB_DISPATCH_DPC_EXT', 'OData DPC_EXT of ZDEMO_OB_DISPATCH_SRV; delegates to ZDEMO_OB_* function modules.', {
      packageName: PKG,
      metadata: { methods: ['DELIVERYSET_GET_ENTITYSET', 'PICKCONFIRMSET_CREATE_ENTITY', 'SHIPMENTSET_CREATE_ENTITY'], superclass: 'ZCL_DEMO_OB_DISPATCH_DPC' },
    }),
    obj('ABAP_PROGRAM', 'ZDEMO_OB_DISPATCH_MONITOR', 'Monitoring report for deliveries with GI or label errors (reads ZDEMO_OB_DISPATCH_LOG).', { packageName: PKG }),
    fm('ZDEMO_OB_GET_DELIVERIES', 'Returns outbound deliveries due for dispatch with ship-to names, sales order reference and status.', {
      functionGroup: 'ZDEMO_OB_DLV',
      importing: [p('IV_VSTEL', 'VSTEL', 'Shipping point'), p('IV_WADAT', 'WADAK', 'Planned GI date up to', { optional: true })],
      tables: [p('ET_DELIVERIES', 'ZDEMO_S_DELIVERY', 'Deliveries')],
      exceptions: [{ name: 'NO_DATA' }],
    }, { packageName: PKG }),
    fm('ZDEMO_OB_CONFIRM_PICKING', 'Confirms picked quantities (and optionally posts goods issue) via WS_DELIVERY_UPDATE.', {
      functionGroup: 'ZDEMO_OB_DLV',
      importing: [p('IV_VBELN', 'VBELN_VL', 'Delivery'), p('IV_POST_GI', 'ABAP_BOOL', 'Post goods issue after picking', { optional: true })],
      tables: [p('IT_PICK', 'ZDEMO_S_PICK_CONFIRM', 'Picked quantities'), p('ET_RETURN', 'BAPIRET2', 'Messages')],
      exceptions: [{ name: 'PICK_QTY_EXCEEDS_DELIVERY' }, { name: 'UPDATE_FAILED' }],
    }, { packageName: PKG }),
    fm('ZDEMO_OB_POST_GOODS_ISSUE', 'Posts goods issue (movement type 601) for a picked delivery via WS_DELIVERY_UPDATE.', {
      functionGroup: 'ZDEMO_OB_DLV',
      importing: [p('IV_VBELN', 'VBELN_VL', 'Delivery')],
      tables: [p('ET_RETURN', 'BAPIRET2', 'Messages')],
      exceptions: [{ name: 'NOT_PICKED' }, { name: 'GI_FAILED' }],
    }, { packageName: PKG }),
    fm('ZDEMO_OB_CREATE_SHIPMENT', 'Creates a shipment (VTTK/VTTP) for deliveries via BAPI_SHIPMENT_CREATE and requests carrier labels.', {
      functionGroup: 'ZDEMO_OB_SHP',
      importing: [p('IV_SHTYP', 'SHTYP', 'Shipment type'), p('IV_TPLST', 'TPLST', 'Transportation planning point'), p('IV_TDLNR', 'TDLNR', 'Carrier')],
      tables: [p('IT_DELIVERIES', 'ZDEMO_S_DELIVERY', 'Deliveries'), p('ET_RETURN', 'BAPIRET2', 'Messages')],
      exporting: [p('EV_TKNUM', 'TKNUM', 'Shipment number')],
      exceptions: [{ name: 'DELIVERY_NOT_GI_POSTED' }],
    }, { packageName: PKG }),
    fm('ZDEMO_OB_REQUEST_CARRIER_LABEL', 'Calls the carrier label API (destination ZDEMO_CARRIER) and stores tracking numbers in ZDEMO_OB_DISPATCH_LOG.', {
      functionGroup: 'ZDEMO_OB_SHP',
      importing: [p('IV_TKNUM', 'TKNUM', 'Shipment')],
      exporting: [p('EV_TRACKING', 'STRING', 'Tracking numbers (comma separated)')],
      exceptions: [{ name: 'CARRIER_UNAVAILABLE' }],
    }, { packageName: PKG }),
    fm('WS_DELIVERY_UPDATE', 'Standard function module to change deliveries: pick quantities (VBPOK) and post goods issue (VBKOK-WABUC).', {
      functionGroup: 'V50I',
      importing: [p('VBKOK_WA', 'VBKOK', 'Delivery header control (incl. WABUC = goods issue)'), p('COMMIT', 'RVSEL-XFELD', 'Commit work', { optional: true }), p('DELIVERY', 'LIKP-VBELN', 'Delivery')],
      tables: [p('VBPOK_TAB', 'VBPOK', 'Pick quantities per item'), p('PROT', 'PROTT', 'Protocol')],
      exceptions: [{ name: 'ERROR_MESSAGE' }],
    }),
    fm('BAPI_SHIPMENT_CREATE', 'Standard BAPI to create a shipment document (VTTK/VTTP).', {
      functionGroup: 'V56B',
      remoteEnabled: true,
      importing: [p('HEADERDATA', 'BAPISHIPMENTHEADER', 'Shipment header')],
      exporting: [p('TRANSPORT', 'BAPISHIPMENTIDS-SHIPMENT_NUM', 'Created shipment')],
      tables: [p('ITEMDATA', 'BAPISHIPMENTITEM', 'Deliveries in shipment'), p('RETURN', 'BAPIRET2', 'Return messages')],
    }, { type: 'BAPI' }),
    table('VBAK', 'Sales document: header data.', [
      MANDT,
      f('VBELN', 'VBELN_VA', 'CHAR', 10, 'Sales document', { key: true }),
      f('AUART', 'AUART', 'CHAR', 4, 'Sales document type', { checkTable: 'TVAK' }),
      f('VKORG', 'VKORG', 'CHAR', 4, 'Sales organization'),
      f('KUNNR', 'KUNAG', 'CHAR', 10, 'Sold-to party', { checkTable: 'KNA1' }),
      f('ERDAT', 'ERDAT', 'DATS', 8, 'Created on'),
      f('NETWR', 'NETWR_AK', 'CURR', 15, 'Net value', { decimals: 2 }),
      f('WAERK', 'WAERK', 'CUKY', 5, 'Currency'),
    ]),
    table('VBAP', 'Sales document: item data.', [
      MANDT,
      f('VBELN', 'VBELN_VA', 'CHAR', 10, 'Sales document', { key: true, checkTable: 'VBAK' }),
      f('POSNR', 'POSNR_VA', 'NUMC', 6, 'Item', { key: true }),
      f('MATNR', 'MATNR', 'CHAR', 40, 'Material', { checkTable: 'MARA' }),
      f('KWMENG', 'KWMENG', 'QUAN', 15, 'Order quantity', { decimals: 3 }),
      f('VRKME', 'VRKME', 'UNIT', 3, 'Sales unit'),
      f('WERKS', 'WERKS_EXT', 'CHAR', 4, 'Delivering plant'),
    ]),
    table('VTTK', 'Shipment header.', [
      MANDT,
      f('TKNUM', 'TKNUM', 'CHAR', 10, 'Shipment number', { key: true }),
      f('SHTYP', 'SHTYP', 'CHAR', 4, 'Shipment type', { checkTable: 'TVTK' }),
      f('TPLST', 'TPLST', 'CHAR', 4, 'Transportation planning point'),
      f('TDLNR', 'TDLNR', 'CHAR', 10, 'Carrier (vendor)', { checkTable: 'LFA1' }),
      f('STTRG', 'STTRG', 'CHAR', 1, 'Overall transportation status'),
      f('DTDIS', 'DTDIS', 'DATS', 8, 'Planned dispatch date'),
    ]),
    table('VTTP', 'Shipment item (deliveries in a shipment).', [
      MANDT,
      f('TKNUM', 'TKNUM', 'CHAR', 10, 'Shipment', { key: true, checkTable: 'VTTK' }),
      f('TPNUM', 'TPNUM', 'NUMC', 4, 'Shipment item', { key: true }),
      f('VBELN', 'VBELN_VL', 'CHAR', 10, 'Delivery', { checkTable: 'LIKP' }),
    ]),
    table('VBFA', 'Sales document flow (order → delivery → goods issue → billing).', [
      MANDT,
      f('VBELV', 'VBELN_VON', 'CHAR', 10, 'Preceding document', { key: true }),
      f('POSNV', 'POSNR_VON', 'NUMC', 6, 'Preceding item', { key: true }),
      f('VBELN', 'VBELN_NACH', 'CHAR', 10, 'Subsequent document', { key: true }),
      f('POSNN', 'POSNR_NACH', 'NUMC', 6, 'Subsequent item', { key: true }),
      f('VBTYP_N', 'VBTYP_N', 'CHAR', 4, 'Subsequent document category', { key: true }),
      f('RFMNG', 'RFMNG', 'QUAN', 15, 'Referenced quantity', { decimals: 3 }),
    ]),
    table('KNA1', 'Customer master (general data).', [
      MANDT,
      f('KUNNR', 'KUNNR', 'CHAR', 10, 'Customer', { key: true }),
      f('NAME1', 'NAME1_GP', 'CHAR', 35, 'Name'),
      f('LAND1', 'LAND1_GP', 'CHAR', 3, 'Country'),
      f('ORT01', 'ORT01_GP', 'CHAR', 35, 'City'),
    ]),
    table('ZDEMO_OB_DISPATCH_LOG', 'DEMO custom table: dispatch log per delivery (pick/GI/shipment/label status, tracking numbers).', [
      MANDT,
      f('VBELN', 'VBELN_VL', 'CHAR', 10, 'Delivery', { key: true, checkTable: 'LIKP' }),
      f('LOG_SEQ', 'ZDEMO_DE_SEQ', 'NUMC', 4, 'Log sequence', { key: true }),
      f('STEP', 'ZDEMO_DE_DISPATCH_STEP', 'CHAR', 12, 'PICK / GI / SHIPMENT / LABEL'),
      f('STATUS', 'ZDEMO_DE_STATUS', 'CHAR', 10, 'OK / ERROR'),
      f('TKNUM', 'TKNUM', 'CHAR', 10, 'Shipment', { checkTable: 'VTTK' }),
      f('TRACKING', 'ZDEMO_DE_TRACKING', 'CHAR', 35, 'Carrier tracking number'),
      f('MESSAGE', 'BAPI_MSG', 'CHAR', 220, 'Message'),
      f('CREATED_AT', 'TIMESTAMP', 'DEC', 15, 'Timestamp'),
    ], { packageName: PKG }),
    structure('ZDEMO_S_DELIVERY', 'DEMO structure: delivery row for the dispatch worklist.', [
      f('VBELN', 'VBELN_VL', 'CHAR', 10, 'Delivery'),
      f('VGBEL', 'VGBEL', 'CHAR', 10, 'Sales order'),
      f('KUNNR', 'KUNWE', 'CHAR', 10, 'Ship-to'),
      f('NAME1', 'NAME1_GP', 'CHAR', 35, 'Ship-to name'),
      f('WADAT', 'WADAK', 'DATS', 8, 'Planned GI date'),
      f('KOSTK', 'KOSTK', 'CHAR', 1, 'Picking status'),
      f('WBSTK', 'WBSTK', 'CHAR', 1, 'Goods movement status'),
      f('BTGEW', 'GSGEW', 'QUAN', 15, 'Weight', { decimals: 3 }),
    ], { packageName: PKG }),
    structure('ZDEMO_S_PICK_CONFIRM', 'DEMO structure: picked quantity per delivery item.', [
      f('POSNR', 'POSNR_VL', 'NUMC', 6, 'Delivery item'),
      f('MATNR', 'MATNR', 'CHAR', 40, 'Material'),
      f('PIKMG', 'PIKMG', 'QUAN', 13, 'Picked quantity', { decimals: 3 }),
      f('VRKME', 'VRKME', 'UNIT', 3, 'Unit'),
      f('CHARG', 'CHARG_D', 'CHAR', 10, 'Batch'),
    ], { packageName: PKG }),
    structure('VBKOK', 'Standard structure: delivery header control data for WS_DELIVERY_UPDATE.', [
      f('VBELN_VL', 'VBELN_VL', 'CHAR', 10, 'Delivery'),
      f('WABUC', 'WABUC', 'CHAR', 1, 'Post goods issue automatically'),
      f('WADAT_IST', 'WADAT_IST', 'DATS', 8, 'Actual goods movement date'),
      f('KOMUE', 'KOMUE', 'CHAR', 1, 'Picked quantity = delivery quantity'),
    ]),
  ],

  process: {
    name: 'Outbound dispatch: delivery to carrier hand-over (DEMO)',
    purpose: 'Dispatch outbound deliveries on time: pick, post goods issue, build shipments and hand over to the carrier with labels.',
    overview:
      'Deliveries created from sales orders (VBAK/VBAP → LIKP/LIPS) appear in the Dispatch Cockpit worklist. Shipping clerks confirm picking (WS_DELIVERY_UPDATE), post goods issue (movement type 601), planners group deliveries into shipments (BAPI_SHIPMENT_CREATE) and the system requests carrier labels via CarrierLabelService before the cut-off.',
    businessUsers: 'Shipping clerk, dispatch supervisor, transport planner, customer service.',
    inputs: 'Outbound deliveries from sales orders, stock in warehouse, carrier contracts and cut-off times.',
    outputs: 'Goods issue (material document 601), shipment (VTTK/VTTP), carrier labels and tracking numbers, document flow (VBFA).',
    businessRules:
      '1. Picked quantity may not exceed delivery quantity.\n2. Goods issue only for fully picked deliveries (KOSTK = C).\n3. Only goods-issued deliveries may be added to a shipment.\n4. Carrier labels must be requested before the carrier cut-off (16:00 demo).\n5. Partial picks create a backorder; the remaining quantity stays in the delivery.',
    validations: 'Pick qty ≤ delivery qty; batch for batch-managed materials; delivery not blocked for billing/delivery; carrier exists (LFA1).',
    exceptionScenarios:
      'Stock shortage at picking → partial pick, supervisor decides on backorder.\nGI fails (e.g. period closed, missing batch) → ERROR in ZDEMO_OB_DISPATCH_LOG, reprocess via ZDEMO_OB_DISPATCH_MONITOR.\nCarrier API unavailable → CARRIER_UNAVAILABLE, label requested again by the monitor job.',
    objects: ['zdemo.ob.dispatch', 'ZDEMO_OB_DISPATCH_SRV', 'ZDEMO_OB_GET_DELIVERIES', 'ZDEMO_OB_CONFIRM_PICKING', 'ZDEMO_OB_POST_GOODS_ISSUE', 'ZDEMO_OB_CREATE_SHIPMENT', 'WS_DELIVERY_UPDATE', 'BAPI_SHIPMENT_CREATE', 'LIKP', 'LIPS', 'VTTK', 'ZDEMO_OB_DISPATCH_LOG'],
    steps: [
      { key: 's', type: 'START', title: 'Sales order released', actor: 'Customer service', x: 0, y: 120, objects: ['VBAK', 'VBAP'], description: 'Sales order is complete and released for delivery.' },
      { key: 'dlv', type: 'TASK', title: 'Delivery created', actor: 'System (VL10 batch)', x: 260, y: 120, objects: ['LIKP', 'LIPS', 'VBFA'], outputs: 'Outbound delivery', description: 'Delivery due list creates outbound deliveries; document flow written to VBFA.' },
      { key: 'wl', type: 'TASK', title: 'Review dispatch worklist', actor: 'Shipping clerk', x: 520, y: 120, objects: ['DeliveryWorklist.view.xml', 'DeliverySet', 'ZDEMO_OB_GET_DELIVERIES'], description: 'Deliveries due today sorted by carrier cut-off.' },
      { key: 'pick', type: 'TASK', title: 'Pick & confirm quantities', actor: 'Shipping clerk', x: 780, y: 120, objects: ['PickConfirm.view.xml', 'PickConfirmSet', 'ZDEMO_OB_CONFIRM_PICKING'], description: 'Picked quantities scanned and confirmed via WS_DELIVERY_UPDATE.' },
      { key: 'full', type: 'DECISION', title: 'Fully picked?', actor: 'System', x: 1040, y: 120, description: 'KOSTK = C?' },
      { key: 'back', type: 'TASK', title: 'Backorder decision', actor: 'Dispatch supervisor', x: 1040, y: 330, description: 'Ship partial and keep backorder, or wait for stock.' },
      { key: 'gi', type: 'TASK', title: 'Post goods issue (601)', actor: 'System', x: 1300, y: 120, objects: ['ZDEMO_OB_POST_GOODS_ISSUE', 'WS_DELIVERY_UPDATE'], outputs: 'Material document 601', description: 'Goods issue posted; delivery WBSTK = C.' },
      { key: 'shp', type: 'TASK', title: 'Create shipment', actor: 'Transport planner', x: 1560, y: 120, objects: ['ShipmentPlanning.view.xml', 'ShipmentSet', 'ZDEMO_OB_CREATE_SHIPMENT', 'BAPI_SHIPMENT_CREATE', 'VTTK', 'VTTP'], description: 'Deliveries grouped per carrier into a shipment.' },
      { key: 'lbl', type: 'TASK', title: 'Request carrier labels', actor: 'System', x: 1820, y: 120, objects: ['ZDEMO_OB_REQUEST_CARRIER_LABEL', 'CarrierLabelService'], description: 'Labels and tracking numbers requested from carrier API.' },
      { key: 'e', type: 'END', title: 'Handed over to carrier', actor: 'Shipping clerk', x: 2080, y: 120, objects: ['ZDEMO_OB_DISPATCH_LOG'], description: 'Parcels labelled and loaded; tracking number visible to customer service.' },
    ],
    connections: [
      ['s', 'dlv'],
      ['dlv', 'wl'],
      ['wl', 'pick'],
      ['pick', 'full'],
      ['full', 'gi', 'Yes'],
      ['full', 'back', 'No'],
      ['back', 'gi', 'Ship partial'],
      ['gi', 'shp'],
      ['shp', 'lbl'],
      ['lbl', 'e'],
    ],
  },

  functionalSpec: {
    title: 'Outbound Dispatch Cockpit — Functional Specification (DEMO)',
    version: '1.0',
    summary: 'Functional design of dispatch: worklist of due deliveries, pick confirmation, goods issue, shipment creation and carrier labels.',
    businessRules: 'Pick ≤ delivery qty; GI only when fully picked (or approved partial); shipment only for GI-posted deliveries; labels before carrier cut-off.',
    validations: 'Batch required for batch-managed materials; carrier must exist; delivery not blocked.',
    inputs: 'Outbound deliveries, stock, carrier data.',
    outputs: 'Goods issue, shipments, labels, tracking numbers.',
    content: `## Scope\nShipping point 1000 (demo), parcel carriers only.\n\n## Out of scope\nBilling (VF01), freight cost settlement, dangerous goods.\n\n> ${DEMO_NOTE}`,
  },
  technicalSpec: {
    title: 'Outbound Dispatch Cockpit — Technical Specification (DEMO)',
    version: '1.0',
    summary: 'SAPUI5 app on OData V2 ZDEMO_OB_DISPATCH_SRV; ABAP in function groups ZDEMO_OB_DLV and ZDEMO_OB_SHP; carrier REST integration.',
    architecture:
      'UI5 (zdemo.ob.dispatch) → OutboundDataProvider.js → ZDEMO_OB_DISPATCH_SRV → ZCL_DEMO_OB_DISPATCH_DPC_EXT → ZDEMO_OB_GET_DELIVERIES / ZDEMO_OB_CONFIRM_PICKING / ZDEMO_OB_POST_GOODS_ISSUE / ZDEMO_OB_CREATE_SHIPMENT → WS_DELIVERY_UPDATE / BAPI_SHIPMENT_CREATE → LIKP, LIPS, VTTK, VTTP, VBFA, ZDEMO_OB_DISPATCH_LOG.',
    implementation: 'WS_DELIVERY_UPDATE with VBPOK_TAB for picking and VBKOK-WABUC = X for goods issue; BAPI_SHIPMENT_CREATE + BAPI_TRANSACTION_COMMIT.',
    integrations: 'ZDEMO_OB_REQUEST_CARRIER_LABEL → HTTP destination ZDEMO_CARRIER → CarrierLabelService (REST, OAuth2).',
    errorHandling: 'Errors logged per step in ZDEMO_OB_DISPATCH_LOG; ZDEMO_OB_DISPATCH_MONITOR reprocesses GI and label requests.',
    content: `> ${DEMO_NOTE}`,
  },

  documents: [
    {
      title: 'Outbound Dispatch — Functional Specification',
      category: 'FUNCTIONAL_SPEC',
      fileName: 'Outbound_Dispatch_FS_v1.0.md',
      linkTo: ['zdemo.ob.dispatch', 'ZDEMO_OB_CONFIRM_PICKING'],
      specLink: 'functional',
      content: () => `# Outbound Dispatch Cockpit — Functional Specification v1.0

> ${DEMO_NOTE}

## 1. Purpose
Shipping clerks dispatch outbound deliveries created from sales orders (VBAK/VBAP). The cockpit replaces VL06O, VL02N and VT01N for daily dispatch work.

## 2. Business process
1. The delivery due list creates outbound deliveries (LIKP/LIPS) for released sales orders. The document flow is written to VBFA.
2. The shipping clerk opens the dispatch worklist (DeliveryWorklist.view.xml). The worklist is read through DeliverySet, which calls ZDEMO_OB_GET_DELIVERIES. Deliveries are sorted by carrier cut-off time.
3. The clerk picks the goods and confirms the quantities on PickConfirm.view.xml (PickConfirmSet). ZDEMO_OB_CONFIRM_PICKING updates the pick quantities with WS_DELIVERY_UPDATE.
4. When the delivery is fully picked, goods issue (movement type 601) is posted by ZDEMO_OB_POST_GOODS_ISSUE.
5. The transport planner groups goods-issued deliveries per carrier into a shipment on ShipmentPlanning.view.xml (ShipmentSet). ZDEMO_OB_CREATE_SHIPMENT creates the shipment with BAPI_SHIPMENT_CREATE (VTTK/VTTP).
6. ZDEMO_OB_REQUEST_CARRIER_LABEL calls CarrierLabelService to get labels and tracking numbers. The tracking numbers are stored in ZDEMO_OB_DISPATCH_LOG.

## 3. Business rules
| # | Rule |
|---|------|
| BR-01 | Picked quantity must not exceed the delivery quantity (exception PICK_QTY_EXCEEDS_DELIVERY) |
| BR-02 | Goods issue only for fully picked deliveries, unless the supervisor approves a partial shipment |
| BR-03 | Only goods-issued deliveries can be added to a shipment (DELIVERY_NOT_GI_POSTED) |
| BR-04 | Carrier labels must be requested before the carrier cut-off at 16:00 (demo) |
| BR-05 | Partial picks keep the remaining quantity as a backorder |

## 4. Exceptions
- **Stock shortage:** partial pick. The supervisor decides whether to ship partially or wait.
- **Goods issue error:** the error is logged in ZDEMO_OB_DISPATCH_LOG and reprocessed from ZDEMO_OB_DISPATCH_MONITOR.
- **Carrier API down:** CARRIER_UNAVAILABLE. The monitor job retries the label request.
`,
    },
    {
      title: 'Outbound Dispatch — Technical Specification',
      category: 'TECHNICAL_SPEC',
      fileName: 'Outbound_Dispatch_TS_v1.0.md',
      linkTo: ['ZDEMO_OB_DISPATCH_SRV', 'ZCL_DEMO_OB_DISPATCH_DPC_EXT'],
      specLink: 'technical',
      content: () => `# Outbound Dispatch Cockpit — Technical Specification v1.0

> ${DEMO_NOTE}

## 1. UI5 application
The SAPUI5 application zdemo.ob.dispatch contains three views:
- DeliveryWorklist.view.xml belongs to zdemo.ob.dispatch and uses DeliveryWorklist.controller.js.
- PickConfirm.view.xml belongs to zdemo.ob.dispatch and uses PickConfirm.controller.js.
- ShipmentPlanning.view.xml belongs to zdemo.ob.dispatch and uses ShipmentPlanning.controller.js.

The controllers use the JSON model DispatchViewModel. All OData calls go through OutboundDataProvider.js.

## 2. Frontend-to-backend flow
| Caller | Callee | Notes |
|--------|--------|-------|
| DeliveryWorklist.controller.js | OutboundDataProvider.js | readDueDeliveries |
| OutboundDataProvider.js | DeliverySet | GET |
| OutboundDataProvider.js | PickConfirmSet | POST deep insert |
| OutboundDataProvider.js | ShipmentSet | POST |
| DeliverySet, PickConfirmSet, ShipmentSet | ZDEMO_OB_DISPATCH_SRV | entity sets |
| ZDEMO_OB_DISPATCH_SRV | ZCL_DEMO_OB_DISPATCH_DPC_EXT | DPC_EXT |

ZCL_DEMO_OB_DISPATCH_DPC_EXT:
- DELIVERYSET_GET_ENTITYSET calls ZDEMO_OB_GET_DELIVERIES. ZDEMO_OB_GET_DELIVERIES reads LIKP, LIPS, KNA1 and VBFA, reads the sales order reference from VBAK and VBAP, and returns ZDEMO_S_DELIVERY.
- PICKCONFIRMSET_CREATE_ENTITY calls ZDEMO_OB_CONFIRM_PICKING. ZDEMO_OB_CONFIRM_PICKING calls WS_DELIVERY_UPDATE with VBPOK_TAB and the structure ZDEMO_S_PICK_CONFIRM. When IV_POST_GI = X it calls ZDEMO_OB_POST_GOODS_ISSUE.
- SHIPMENTSET_CREATE_ENTITY calls ZDEMO_OB_CREATE_SHIPMENT.

ZDEMO_OB_POST_GOODS_ISSUE calls WS_DELIVERY_UPDATE with the structure VBKOK (WABUC = X). This updates LIKP (WBSTK, WADAT_IST) and inserts a record into ZDEMO_OB_DISPATCH_LOG.

ZDEMO_OB_CREATE_SHIPMENT:
- reads LIKP to check the goods-movement status
- calls BAPI_SHIPMENT_CREATE, which writes VTTK and VTTP
- calls BAPI_TRANSACTION_COMMIT
- calls ZDEMO_OB_REQUEST_CARRIER_LABEL

ZDEMO_OB_REQUEST_CARRIER_LABEL calls CarrierLabelService (HTTP destination ZDEMO_CARRIER) and updates ZDEMO_OB_DISPATCH_LOG with the tracking numbers.

## 3. Monitoring
ZDEMO_OB_DISPATCH_MONITOR reads ZDEMO_OB_DISPATCH_LOG and reprocesses failed steps:
- GI errors: calls ZDEMO_OB_POST_GOODS_ISSUE again
- label errors: calls ZDEMO_OB_REQUEST_CARRIER_LABEL again
`,
    },
    {
      title: 'Outbound Dispatch — API & OData Documentation',
      category: 'API_DOCUMENTATION',
      fileName: 'Outbound_OData_API_Guide.md',
      linkTo: ['ZDEMO_OB_DISPATCH_SRV', 'DeliverySet', 'PickConfirmSet', 'ShipmentSet', 'CarrierLabelService'],
      content: () => `# ZDEMO_OB_DISPATCH_SRV — API Guide

> ${DEMO_NOTE}

Base URL \`${SRV_URL}\` (OData V2). CSRF token required for POST.

## DeliverySet (GET)
DeliverySet belongs to ZDEMO_OB_DISPATCH_SRV and invokes ZDEMO_OB_GET_DELIVERIES. Filters: ShippingPoint, PlannedGiDate, Carrier.

## PickConfirmSet (POST)
PickConfirmSet invokes ZDEMO_OB_CONFIRM_PICKING. Set \`PostGoodsIssue: true\` to post goods issue in the same call.

Error codes (message class ZDEMO_OB):
- 101 pick qty exceeds delivery qty
- 102 batch missing
- 110 goods issue failed

## ShipmentSet (POST)
ShipmentSet invokes ZDEMO_OB_CREATE_SHIPMENT. All deliveries must be goods-issued (WBSTK = C). Otherwise the response is HTTP 400 DELIVERY_NOT_GI_POSTED.

## CarrierLabelService (external REST, called by SAP)
\`POST https://carrier.example.com/api/v2/labels\`, OAuth2 client credentials, SM59 destination ZDEMO_CARRIER. It is called by ZDEMO_OB_REQUEST_CARRIER_LABEL. The response contains trackingNumbers and ZPL labels.
`,
    },
    {
      title: 'Outbound Dispatch — Test Cases',
      category: 'TEST_DOCUMENTATION',
      fileName: 'Outbound_Test_Cases.md',
      linkTo: ['ZDEMO_OB_CONFIRM_PICKING', 'ZDEMO_OB_CREATE_SHIPMENT'],
      content: () => `# Outbound Dispatch — Test Cases

> ${DEMO_NOTE}

| ID | Scenario | Expected result | Objects |
|----|----------|-----------------|---------|
| OB-TC-01 | Full pick + GI | KOSTK = C, WBSTK = C, log PICK/GI OK | ZDEMO_OB_CONFIRM_PICKING, WS_DELIVERY_UPDATE |
| OB-TC-02 | Pick more than delivery qty | Message ZDEMO_OB 101, nothing posted | ZDEMO_OB_CONFIRM_PICKING |
| OB-TC-03 | Partial pick | Backorder decision shown, GI only after supervisor approval | PickConfirmSet |
| OB-TC-04 | Shipment with non-GI delivery | HTTP 400 DELIVERY_NOT_GI_POSTED | ZDEMO_OB_CREATE_SHIPMENT |
| OB-TC-05 | Shipment happy path | VTTK/VTTP created, tracking numbers stored | BAPI_SHIPMENT_CREATE, ZDEMO_OB_REQUEST_CARRIER_LABEL |
| OB-TC-06 | Carrier API down | CARRIER_UNAVAILABLE logged, retried by ZDEMO_OB_DISPATCH_MONITOR | CarrierLabelService |
| OB-TC-07 | Document flow | VBFA shows order → delivery → GI | VBFA |
`,
    },
    {
      title: 'Outbound Dispatch — Troubleshooting Guide',
      category: 'TROUBLESHOOTING',
      fileName: 'Outbound_Troubleshooting.md',
      linkTo: ['ZDEMO_OB_DISPATCH_MONITOR', 'ZDEMO_OB_DISPATCH_LOG'],
      content: () => `# Outbound Dispatch — Troubleshooting

> ${DEMO_NOTE}

## Goods issue failed (ZDEMO_OB 110)
Open ZDEMO_OB_DISPATCH_MONITOR. It reads ZDEMO_OB_DISPATCH_LOG with STEP = GI and STATUS = ERROR. Typical causes:
- posting period closed
- batch not determined
- delivery locked by another user in VL02N

Fix the cause, then press *Reprocess*. The monitor calls ZDEMO_OB_POST_GOODS_ISSUE again.

## No tracking number
Check the LABEL log entry. If the MESSAGE says "CARRIER_UNAVAILABLE", the carrier API did not answer. Check the SM59 destination ZDEMO_CARRIER (connection test). The monitor retries every 15 minutes.

## Delivery missing in the worklist
ZDEMO_OB_GET_DELIVERIES only returns deliveries with WBSTK ≠ C and planned GI date ≤ today. Check LIKP-WADAT and the shipping point filter.
`,
    },
    {
      title: 'Outbound — Field Mapping (Carrier label API)',
      category: 'TECHNICAL_SPEC',
      fileName: 'Outbound_Carrier_Field_Mapping.xlsx',
      linkTo: ['CarrierLabelService', 'VTTK'],
      sheets: {
        'Carrier request': [
          ['Carrier API field', 'SAP source', 'Rule'],
          ['shipmentId', 'VTTK-TKNUM', 'Leading zeros kept'],
          ['parcels[].reference', 'VTTP-VBELN', 'One parcel per delivery (demo)'],
          ['parcels[].weightKg', 'LIKP-BTGEW', 'Converted to KG'],
          ['service', 'VTTK-SHTYP', '0001 → EXPRESS, 0002 → STANDARD'],
        ],
        'Carrier response': [
          ['Carrier API field', 'SAP target', 'Rule'],
          ['trackingNumbers[]', 'ZDEMO_OB_DISPATCH_LOG-TRACKING', 'One row per delivery'],
          ['labels[] (ZPL)', 'Spool (printer ZDEMO_LBL)', 'Printed immediately'],
        ],
      },
    },
    {
      title: 'Outbound — ABAP sources (function groups ZDEMO_OB_DLV / ZDEMO_OB_SHP)',
      category: 'CODE',
      fileName: 'zdemo_ob_abap_sources.zip',
      files: {
        'ZDEMO_OB_GET_DELIVERIES.abap': `FUNCTION ZDEMO_OB_GET_DELIVERIES.
*"  IMPORTING  IV_VSTEL TYPE VSTEL
*"             IV_WADAT TYPE WADAK OPTIONAL
*"  TABLES     ET_DELIVERIES STRUCTURE ZDEMO_S_DELIVERY
*"  EXCEPTIONS NO_DATA
* DEMO source code - illustrative only.
  SELECT vbeln, kunnr, wadat, btgew, wbstk FROM likp INTO TABLE @DATA(lt_likp)
    WHERE vstel = @iv_vstel AND wbstk <> 'C'.
  IF sy-subrc <> 0.
    RAISE no_data.
  ENDIF.
  SELECT vbeln, posnr, vgbel FROM lips INTO TABLE @DATA(lt_lips)
    FOR ALL ENTRIES IN @lt_likp WHERE vbeln = @lt_likp-vbeln.
  SELECT kunnr, name1 FROM kna1 INTO TABLE @DATA(lt_kna1)
    FOR ALL ENTRIES IN @lt_likp WHERE kunnr = @lt_likp-kunnr.
  SELECT vbelv, vbeln FROM vbfa INTO TABLE @DATA(lt_flow)
    FOR ALL ENTRIES IN @lt_likp WHERE vbeln = @lt_likp-vbeln AND vbtyp_n = 'J'.
  IF lt_flow IS NOT INITIAL.
*   Sales order reference (order type, requested quantities) for the worklist
    SELECT vbeln, auart, vkorg FROM vbak INTO TABLE @DATA(lt_vbak)
      FOR ALL ENTRIES IN @lt_flow WHERE vbeln = @lt_flow-vbelv.
    SELECT vbeln, posnr, kwmeng FROM vbap INTO TABLE @DATA(lt_vbap)
      FOR ALL ENTRIES IN @lt_flow WHERE vbeln = @lt_flow-vbelv.
  ENDIF.
  LOOP AT lt_likp INTO DATA(ls_likp).
    APPEND VALUE #( vbeln = ls_likp-vbeln kunnr = ls_likp-kunnr wadat = ls_likp-wadat btgew = ls_likp-btgew ) TO et_deliveries.
  ENDLOOP.
ENDFUNCTION.
`,
        'ZDEMO_OB_CONFIRM_PICKING.abap': `FUNCTION ZDEMO_OB_CONFIRM_PICKING.
*"  IMPORTING  IV_VBELN TYPE VBELN_VL
*"             IV_POST_GI TYPE ABAP_BOOL OPTIONAL
*"  TABLES     IT_PICK STRUCTURE ZDEMO_S_PICK_CONFIRM
*"             ET_RETURN STRUCTURE BAPIRET2
*"  EXCEPTIONS PICK_QTY_EXCEEDS_DELIVERY UPDATE_FAILED
* DEMO source code - illustrative only.
  DATA: ls_vbkok TYPE vbkok,
        lt_vbpok TYPE TABLE OF vbpok,
        lt_prot  TYPE TABLE OF prott.

  SELECT posnr, lfimg FROM lips INTO TABLE @DATA(lt_lips) WHERE vbeln = @iv_vbeln.
  LOOP AT it_pick INTO DATA(ls_pick).
    READ TABLE lt_lips INTO DATA(ls_lips) WITH KEY posnr = ls_pick-posnr.
    IF ls_pick-pikmg > ls_lips-lfimg.
      RAISE pick_qty_exceeds_delivery.
    ENDIF.
    APPEND VALUE #( vbeln_vl = iv_vbeln posnr_vl = ls_pick-posnr pikmg = ls_pick-pikmg charg = ls_pick-charg ) TO lt_vbpok.
  ENDLOOP.

  ls_vbkok-vbeln_vl = iv_vbeln.
  CALL FUNCTION 'WS_DELIVERY_UPDATE'
    EXPORTING vbkok_wa = ls_vbkok delivery = iv_vbeln commit = 'X'
    TABLES    vbpok_tab = lt_vbpok prot = lt_prot
    EXCEPTIONS error_message = 1.
  IF sy-subrc <> 0.
    RAISE update_failed.
  ENDIF.

  INSERT zdemo_ob_dispatch_log FROM @( VALUE #( vbeln = iv_vbeln step = 'PICK' status = 'OK' ) ).

  IF iv_post_gi = abap_true.
    CALL FUNCTION 'ZDEMO_OB_POST_GOODS_ISSUE'
      EXPORTING iv_vbeln = iv_vbeln
      TABLES    et_return = et_return.
  ENDIF.
ENDFUNCTION.
`,
        'ZDEMO_OB_POST_GOODS_ISSUE.abap': `FUNCTION ZDEMO_OB_POST_GOODS_ISSUE.
*"  IMPORTING  IV_VBELN TYPE VBELN_VL
*"  TABLES     ET_RETURN STRUCTURE BAPIRET2
*"  EXCEPTIONS NOT_PICKED GI_FAILED
* DEMO source code - illustrative only.
  DATA: ls_vbkok TYPE vbkok,
        lt_prot  TYPE TABLE OF prott.

  ls_vbkok-vbeln_vl = iv_vbeln.
  ls_vbkok-wabuc    = abap_true.
  ls_vbkok-wadat_ist = sy-datum.

  CALL FUNCTION 'WS_DELIVERY_UPDATE'
    EXPORTING vbkok_wa = ls_vbkok delivery = iv_vbeln commit = 'X'
    TABLES    prot = lt_prot
    EXCEPTIONS error_message = 1.

  IF sy-subrc <> 0.
    INSERT zdemo_ob_dispatch_log FROM @( VALUE #( vbeln = iv_vbeln step = 'GI' status = 'ERROR' ) ).
    RAISE gi_failed.
  ENDIF.
  INSERT zdemo_ob_dispatch_log FROM @( VALUE #( vbeln = iv_vbeln step = 'GI' status = 'OK' ) ).
ENDFUNCTION.
`,
        'ZDEMO_OB_CREATE_SHIPMENT.abap': `FUNCTION ZDEMO_OB_CREATE_SHIPMENT.
*"  IMPORTING  IV_SHTYP TYPE SHTYP
*"             IV_TPLST TYPE TPLST
*"             IV_TDLNR TYPE TDLNR
*"  EXPORTING  EV_TKNUM TYPE TKNUM
*"  TABLES     IT_DELIVERIES STRUCTURE ZDEMO_S_DELIVERY
*"             ET_RETURN STRUCTURE BAPIRET2
*"  EXCEPTIONS DELIVERY_NOT_GI_POSTED
* DEMO source code - illustrative only.
  DATA: ls_header TYPE bapishipmentheader,
        lt_items  TYPE TABLE OF bapishipmentitem.

  SELECT vbeln, wbstk FROM likp INTO TABLE @DATA(lt_likp)
    FOR ALL ENTRIES IN @it_deliveries WHERE vbeln = @it_deliveries-vbeln.
  LOOP AT lt_likp INTO DATA(ls_likp) WHERE wbstk <> 'C'.
    RAISE delivery_not_gi_posted.
  ENDLOOP.

  ls_header-shipment_type = iv_shtyp.
  ls_header-trans_plan_pt = iv_tplst.
  ls_header-service_agent_id = iv_tdlnr.
  LOOP AT it_deliveries INTO DATA(ls_dlv).
    APPEND VALUE #( delivery = ls_dlv-vbeln itenerary = sy-tabix ) TO lt_items.
  ENDLOOP.

  CALL FUNCTION 'BAPI_SHIPMENT_CREATE'
    EXPORTING headerdata = ls_header
    IMPORTING transport  = ev_tknum
    TABLES    itemdata   = lt_items
              return     = et_return.

  CALL FUNCTION 'BAPI_TRANSACTION_COMMIT'
    EXPORTING wait = abap_true.

  CALL FUNCTION 'ZDEMO_OB_REQUEST_CARRIER_LABEL'
    EXPORTING iv_tknum = ev_tknum
    EXCEPTIONS carrier_unavailable = 1.
ENDFUNCTION.
`,
        'ZDEMO_OB_REQUEST_CARRIER_LABEL.abap': `FUNCTION ZDEMO_OB_REQUEST_CARRIER_LABEL.
*"  IMPORTING  IV_TKNUM TYPE TKNUM
*"  EXPORTING  EV_TRACKING TYPE STRING
*"  EXCEPTIONS CARRIER_UNAVAILABLE
* DEMO source code - illustrative only. Calls CarrierLabelService via destination ZDEMO_CARRIER.
  SELECT tknum, tpnum, vbeln FROM vttp INTO TABLE @DATA(lt_vttp) WHERE tknum = @iv_tknum.
  SELECT SINGLE tknum, shtyp, tdlnr FROM vttk INTO @DATA(ls_vttk) WHERE tknum = @iv_tknum.

  cl_http_client=>create_by_destination( EXPORTING destination = 'ZDEMO_CARRIER' IMPORTING client = DATA(lo_http) ).
  lo_http->request->set_method( 'POST' ).
  lo_http->request->set_cdata( /ui2/cl_json=>serialize( data = lt_vttp ) ).
  lo_http->send( EXCEPTIONS OTHERS = 1 ).
  IF sy-subrc <> 0.
    RAISE carrier_unavailable.
  ENDIF.
  lo_http->receive( ).
  ev_tracking = lo_http->response->get_cdata( ).

  LOOP AT lt_vttp INTO DATA(ls_vttp).
    UPDATE zdemo_ob_dispatch_log SET tracking = ev_tracking tknum = iv_tknum WHERE vbeln = ls_vttp-vbeln.
  ENDLOOP.
ENDFUNCTION.
`,
        'ZCL_DEMO_OB_DISPATCH_DPC_EXT.abap': `CLASS zcl_demo_ob_dispatch_dpc_ext DEFINITION PUBLIC INHERITING FROM zcl_demo_ob_dispatch_dpc CREATE PUBLIC.
  PROTECTED SECTION.
    METHODS deliveryset_get_entityset REDEFINITION.
    METHODS pickconfirmset_create_entity REDEFINITION.
    METHODS shipmentset_create_entity REDEFINITION.
ENDCLASS.

CLASS zcl_demo_ob_dispatch_dpc_ext IMPLEMENTATION.
* DEMO source code - illustrative only.
  METHOD deliveryset_get_entityset.
    DATA lt_dlv TYPE TABLE OF zdemo_s_delivery.
    CALL FUNCTION 'ZDEMO_OB_GET_DELIVERIES'
      EXPORTING iv_vstel = '1000'
      TABLES    et_deliveries = lt_dlv
      EXCEPTIONS no_data = 1.
    et_entityset = CORRESPONDING #( lt_dlv ).
  ENDMETHOD.

  METHOD pickconfirmset_create_entity.
    CALL FUNCTION 'ZDEMO_OB_CONFIRM_PICKING'
      EXPORTING iv_vbeln = er_entity-delivery iv_post_gi = er_entity-postgoodsissue
      TABLES    it_pick = lt_pick et_return = lt_return.
  ENDMETHOD.

  METHOD shipmentset_create_entity.
    CALL FUNCTION 'ZDEMO_OB_CREATE_SHIPMENT'
      EXPORTING iv_shtyp = er_entity-shipmenttype iv_tplst = er_entity-transportplanningpoint iv_tdlnr = er_entity-carrier
      IMPORTING ev_tknum = er_entity-shipment
      TABLES    it_deliveries = lt_dlv et_return = lt_return.
  ENDMETHOD.
ENDCLASS.
`,
        'ZDEMO_OB_DISPATCH_MONITOR.abap': `REPORT zdemo_ob_dispatch_monitor.
* DEMO source code - illustrative only.
SELECT vbeln, step, status, message FROM zdemo_ob_dispatch_log INTO TABLE @DATA(lt_log)
  WHERE status = 'ERROR'.

LOOP AT lt_log INTO DATA(ls_log).
  CASE ls_log-step.
    WHEN 'GI'.
      CALL FUNCTION 'ZDEMO_OB_POST_GOODS_ISSUE' EXPORTING iv_vbeln = ls_log-vbeln EXCEPTIONS OTHERS = 1.
    WHEN 'LABEL'.
      CALL FUNCTION 'ZDEMO_OB_REQUEST_CARRIER_LABEL' EXPORTING iv_tknum = ls_log-vbeln EXCEPTIONS OTHERS = 1.
  ENDCASE.
ENDLOOP.
`,
      },
    },
    {
      title: 'Outbound — UI5 app zdemo.ob.dispatch (webapp export)',
      category: 'CODE',
      fileName: 'zdemo_ob_dispatch_ui5.zip',
      files: {
        'webapp/manifest.json': json({
          'sap.app': { id: 'zdemo.ob.dispatch', type: 'application', title: 'Outbound Dispatch Cockpit (DEMO)', dataSources: { mainService: { uri: `${SRV_URL}/`, type: 'OData', settings: { odataVersion: '2.0' } } } },
          'sap.ui5': {
            rootView: { viewName: 'zdemo.ob.dispatch.view.DeliveryWorklist', type: 'XML' },
            models: { '': { dataSource: 'mainService' }, dispatchView: { type: 'sap.ui.model.json.JSONModel' } },
          },
        }),
        'webapp/view/DeliveryWorklist.view.xml': `<mvc:View controllerName="zdemo.ob.dispatch.controller.DeliveryWorklist" xmlns:mvc="sap.ui.core.mvc" xmlns="sap.m">
  <!-- DEMO source code - illustrative only -->
  <Page title="Deliveries due"><Table items="{dispatchView>/deliveries}" mode="MultiSelect">
    <columns><Column><Text text="Delivery"/></Column><Column><Text text="Ship-to"/></Column><Column><Text text="GI date"/></Column><Column><Text text="Pick"/></Column></columns>
    <items><ColumnListItem type="Navigation" press=".onDeliveryPress"><cells><Text text="{dispatchView>Delivery}"/><Text text="{dispatchView>ShipToName}"/><Text text="{dispatchView>PlannedGiDate}"/><ObjectStatus text="{dispatchView>PickStatus}"/></cells></ColumnListItem></items>
  </Table></Page>
</mvc:View>
`,
        'webapp/view/PickConfirm.view.xml': `<mvc:View controllerName="zdemo.ob.dispatch.controller.PickConfirm" xmlns:mvc="sap.ui.core.mvc" xmlns="sap.m">
  <!-- DEMO source code - illustrative only -->
  <Page title="Pick {dispatchView>/current/Delivery}"><Table items="{dispatchView>/current/Items}">
    <columns><Column><Text text="Material"/></Column><Column><Text text="Delivery qty"/></Column><Column><Text text="Picked"/></Column></columns>
    <items><ColumnListItem><cells><Text text="{dispatchView>Material}"/><Text text="{dispatchView>Quantity}"/><StepInput value="{dispatchView>Picked}"/></cells></ColumnListItem></items>
  </Table>
  <footer><OverflowToolbar><ToolbarSpacer/><Button text="Confirm &amp; post GI" type="Emphasized" press=".onConfirm"/></OverflowToolbar></footer></Page>
</mvc:View>
`,
        'webapp/view/ShipmentPlanning.view.xml': `<mvc:View controllerName="zdemo.ob.dispatch.controller.ShipmentPlanning" xmlns:mvc="sap.ui.core.mvc" xmlns="sap.m">
  <!-- DEMO source code - illustrative only -->
  <Page title="Shipment planning"><List items="{dispatchView>/shipmentDraft/Deliveries}"><StandardListItem title="{dispatchView>Delivery}"/></List>
  <footer><OverflowToolbar><ToolbarSpacer/><Button text="Create shipment &amp; labels" type="Emphasized" press=".onCreateShipment"/></OverflowToolbar></footer></Page>
</mvc:View>
`,
        'webapp/controller/DeliveryWorklist.controller.js': `sap.ui.define(["sap/ui/core/mvc/Controller", "zdemo/ob/dispatch/model/OutboundDataProvider"], function (Controller, OutboundDataProvider) {
  "use strict";
  // DEMO source code - illustrative only. Uses DispatchViewModel ("dispatchView").
  return Controller.extend("zdemo.ob.dispatch.controller.DeliveryWorklist", {
    onInit: function () {
      this._provider = new OutboundDataProvider(this.getOwnerComponent().getModel());
      var oView = this.getView().getModel("dispatchView");
      this._provider.readDueDeliveries("1000").then(function (a) { oView.setProperty("/deliveries", a); });
    },
    onDeliveryPress: function (oEvent) {
      var oCtx = oEvent.getSource().getBindingContext("dispatchView");
      this.getView().getModel("dispatchView").setProperty("/current", oCtx.getObject());
      this.getOwnerComponent().getRouter().navTo("pick");
    }
  });
});
`,
        'webapp/controller/PickConfirm.controller.js': `sap.ui.define(["sap/ui/core/mvc/Controller", "sap/m/MessageBox", "zdemo/ob/dispatch/model/OutboundDataProvider"], function (Controller, MessageBox, OutboundDataProvider) {
  "use strict";
  // DEMO source code - illustrative only.
  return Controller.extend("zdemo.ob.dispatch.controller.PickConfirm", {
    onInit: function () { this._provider = new OutboundDataProvider(this.getOwnerComponent().getModel()); },
    onConfirm: function () {
      var oDlv = this.getView().getModel("dispatchView").getProperty("/current");
      this._provider.confirmPicking(oDlv, true).then(function () { MessageBox.success("Picked and goods issue posted"); })
        .catch(function (e) { MessageBox.error(e.message); });
    }
  });
});
`,
        'webapp/controller/ShipmentPlanning.controller.js': `sap.ui.define(["sap/ui/core/mvc/Controller", "zdemo/ob/dispatch/model/OutboundDataProvider"], function (Controller, OutboundDataProvider) {
  "use strict";
  // DEMO source code - illustrative only.
  return Controller.extend("zdemo.ob.dispatch.controller.ShipmentPlanning", {
    onInit: function () { this._provider = new OutboundDataProvider(this.getOwnerComponent().getModel()); },
    onCreateShipment: function () {
      var oDraft = this.getView().getModel("dispatchView").getProperty("/shipmentDraft");
      this._provider.createShipment(oDraft);
    }
  });
});
`,
        'webapp/model/OutboundDataProvider.js': `sap.ui.define(["sap/ui/base/Object"], function (BaseObject) {
  "use strict";
  // DEMO source code - illustrative only. All calls to ${SRV_URL}
  return BaseObject.extend("zdemo.ob.dispatch.model.OutboundDataProvider", {
    constructor: function (oModel) { this._m = oModel; },
    readDueDeliveries: function (sShippingPoint) { return this._read("/DeliverySet", sShippingPoint); },
    confirmPicking: function (oDlv, bPostGi) { return this._create("/PickConfirmSet", { Delivery: oDlv.Delivery, PostGoodsIssue: bPostGi, Items: oDlv.Items }); },
    createShipment: function (oDraft) { return this._create("/ShipmentSet", oDraft); },
    _read: function (sPath) { return new Promise(function (res, rej) { this._m.read(sPath, { success: function (d) { res(d.results); }, error: rej }); }.bind(this)); },
    _create: function (sPath, o) { return new Promise(function (res, rej) { this._m.create(sPath, o, { success: res, error: rej }); }.bind(this)); }
  });
});
`,
      },
    },
  ],
};
