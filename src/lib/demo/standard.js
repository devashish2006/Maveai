import { f, MANDT, p, table, structure, fm } from './helpers';

// Standard SAP objects used by the DEMO applications. Their names and fields are
// general SAP knowledge (simplified excerpts), not Maventic-specific facts.
export const STANDARD_OBJECTS = [
  table('LIKP', 'SD document: delivery header data (inbound and outbound deliveries).', [
    MANDT,
    f('VBELN', 'VBELN_VL', 'CHAR', 10, 'Delivery number', { key: true }),
    f('ERDAT', 'ERDAT', 'DATS', 8, 'Created on'),
    f('LFART', 'LFART', 'CHAR', 4, 'Delivery type', { checkTable: 'TVLK' }),
    f('VSTEL', 'VSTEL', 'CHAR', 4, 'Shipping point / receiving point', { checkTable: 'TVST' }),
    f('LIFNR', 'LIFNR', 'CHAR', 10, 'Vendor (inbound)', { checkTable: 'LFA1' }),
    f('KUNNR', 'KUNWE', 'CHAR', 10, 'Ship-to party (outbound)', { checkTable: 'KNA1' }),
    f('LFDAT', 'LFDAT_V', 'DATS', 8, 'Delivery date'),
    f('WADAT_IST', 'WADAT_IST', 'DATS', 8, 'Actual goods movement date'),
    f('WBSTK', 'WBSTK', 'CHAR', 1, 'Total goods movement status'),
    f('BTGEW', 'GSGEW', 'QUAN', 15, 'Total weight', { decimals: 3 }),
  ]),
  table('LIPS', 'SD document: delivery item data.', [
    MANDT,
    f('VBELN', 'VBELN_VL', 'CHAR', 10, 'Delivery number', { key: true, checkTable: 'LIKP' }),
    f('POSNR', 'POSNR_VL', 'NUMC', 6, 'Delivery item', { key: true }),
    f('MATNR', 'MATNR', 'CHAR', 40, 'Material number', { checkTable: 'MARA' }),
    f('WERKS', 'WERKS_D', 'CHAR', 4, 'Plant', { checkTable: 'T001W' }),
    f('LGORT', 'LGORT_D', 'CHAR', 4, 'Storage location', { checkTable: 'T001L' }),
    f('CHARG', 'CHARG_D', 'CHAR', 10, 'Batch'),
    f('LFIMG', 'LFIMG', 'QUAN', 13, 'Actual quantity delivered', { decimals: 3 }),
    f('VRKME', 'VRKME', 'UNIT', 3, 'Sales unit'),
    f('VGBEL', 'VGBEL', 'CHAR', 10, 'Reference document (PO / sales order)'),
    f('VGPOS', 'VGPOS', 'NUMC', 6, 'Reference item'),
  ]),
  table('LFA1', 'Vendor master (general section).', [
    MANDT,
    f('LIFNR', 'LIFNR', 'CHAR', 10, 'Vendor account number', { key: true }),
    f('NAME1', 'NAME1_GP', 'CHAR', 35, 'Name'),
    f('LAND1', 'LAND1_GP', 'CHAR', 3, 'Country', { checkTable: 'T005' }),
    f('ORT01', 'ORT01_GP', 'CHAR', 35, 'City'),
    f('SPERR', 'SPERB_X', 'CHAR', 1, 'Central posting block'),
  ]),
  fm(
    'BAPI_TRANSACTION_COMMIT',
    'Standard BAPI to commit the database changes of previously called BAPIs (COMMIT WORK).',
    {
      functionGroup: 'BAPT',
      remoteEnabled: true,
      importing: [p('WAIT', 'BAPITA-WAIT', 'Wait for the update task to finish', { optional: true })],
      exporting: [p('RETURN', 'BAPIRET2', 'Return messages')],
    },
    { type: 'BAPI' }
  ),
];

export const STANDARD_BY_NAME = Object.fromEntries(STANDARD_OBJECTS.map((o) => [o.name, o]));

// Standard objects that belong to only one application are defined in that app's module.
export const standardStructure = structure;
