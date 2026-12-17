import { z } from 'zod';
import { OBJECT_TYPE_KEYS, RELATIONSHIP_TYPE_KEYS, DOCUMENT_CATEGORIES, HTTP_METHODS } from '@/lib/constants';

const text = (max = 20000) =>
  z
    .string()
    .max(max, `Must be at most ${max} characters`)
    .transform((s) => s.trim())
    .nullish()
    .transform((s) => (s ? s : null));

const name = (max = 200) => z.string().trim().min(1, 'Required').max(max, `Must be at most ${max} characters`);
const id = z.string().trim().min(1).max(64);

export const verificationStatus = z.enum(['DEMO', 'UNVERIFIED', 'SUGGESTED', 'VERIFIED']);

export const projectSchema = z.object({
  key: z.string().trim().min(2).max(20).regex(/^[A-Za-z0-9_-]+$/, 'Letters, numbers, - and _ only').transform((s) => s.toUpperCase()),
  name: name(),
  description: text(2000),
});

export const applicationSchema = z.object({
  projectId: id,
  name: name(120),
  slug: z.string().trim().min(2).max(60).regex(/^[a-z0-9-]+$/, 'Lowercase letters, numbers and - only'),
  description: text(4000),
  purpose: text(),
  businessProblem: text(),
  users: text(4000),
  status: verificationStatus.optional(),
});
export const applicationUpdateSchema = applicationSchema.omit({ projectId: true, slug: true }).partial();

export const processSchema = z.object({
  applicationId: id,
  name: name(),
  purpose: text(),
  overview: text(),
  businessUsers: text(),
  inputs: text(),
  outputs: text(),
  businessRules: text(),
  validations: text(),
  exceptionScenarios: text(),
  status: verificationStatus.optional(),
});
export const processUpdateSchema = processSchema.omit({ applicationId: true }).partial();

export const processLinksSchema = z.object({
  objectIds: z.array(id).max(500).optional(),
  documentIds: z.array(id).max(500).optional(),
});

export const stepSchema = z.object({
  title: name(),
  description: text(),
  actor: text(200),
  inputs: text(),
  outputs: text(),
  stepType: z.enum(['START', 'TASK', 'DECISION', 'END']).default('TASK'),
  order: z.number().int().min(0).max(10000).optional(),
  positionX: z.number().finite().optional(),
  positionY: z.number().finite().optional(),
  objectIds: z.array(id).max(200).optional(),
});
export const stepUpdateSchema = stepSchema.partial();

export const layoutSchema = z.object({
  positions: z.array(z.object({ id, x: z.number().finite(), y: z.number().finite() })).max(1000),
});

export const connectionSchema = z.object({
  sourceStepId: id,
  targetStepId: id,
  label: text(100),
});

export const functionalSpecSchema = z.object({
  applicationId: id,
  processId: id.nullish(),
  title: name(),
  summary: text(),
  businessRules: text(),
  validations: text(),
  inputs: text(),
  outputs: text(),
  content: text(100000),
  version: z.string().trim().min(1).max(20).default('1.0'),
  status: verificationStatus.optional(),
  documentId: id.nullish(),
});
export const functionalSpecUpdateSchema = functionalSpecSchema.omit({ applicationId: true }).partial();

export const technicalSpecSchema = z.object({
  applicationId: id,
  title: name(),
  summary: text(),
  architecture: text(),
  implementation: text(),
  integrations: text(),
  errorHandling: text(),
  content: text(100000),
  version: z.string().trim().min(1).max(20).default('1.0'),
  status: verificationStatus.optional(),
  documentId: id.nullish(),
});
export const technicalSpecUpdateSchema = technicalSpecSchema.omit({ applicationId: true }).partial();

const fmParam = z.object({
  name: z.string().trim().min(1).max(60),
  type: z.string().trim().max(120).optional().default(''),
  optional: z.boolean().optional().default(false),
  description: z.string().trim().max(500).optional().default(''),
});

export const fmMetadataSchema = z
  .object({
    importing: z.array(fmParam).max(200).optional(),
    exporting: z.array(fmParam).max(200).optional(),
    changing: z.array(fmParam).max(200).optional(),
    tables: z.array(fmParam).max(200).optional(),
    exceptions: z.array(z.object({ name: z.string().trim().min(1).max(60), description: z.string().trim().max(500).optional().default('') })).max(200).optional(),
    functionGroup: z.string().trim().max(60).optional(),
    remoteEnabled: z.boolean().optional(),
  })
  .passthrough();

export const apiDetailSchema = z.object({
  endpoint: z.string().trim().min(1, 'Endpoint is required').max(500),
  httpMethod: z.enum(HTTP_METHODS).default('GET'),
  serviceName: text(200),
  entitySet: text(200),
  requestPayload: text(50000),
  responsePayload: text(50000),
  authentication: text(500),
});

export const tableDetailSchema = z.object({
  tableName: z.string().trim().max(60).optional(),
  tableClass: text(40),
  deliveryClass: text(10),
  isStandard: z.boolean().optional().default(false),
});

export const tableFieldSchema = z.object({
  name: z.string().trim().min(1).max(60),
  position: z.number().int().min(0).optional(),
  dataElement: text(60),
  dataType: text(40),
  length: z.number().int().min(0).max(100000).nullish(),
  decimals: z.number().int().min(0).max(100).nullish(),
  isKey: z.boolean().optional().default(false),
  description: text(500),
  checkTable: text(60),
});

export const objectSchema = z.object({
  projectId: id,
  name: z.string().trim().min(1, 'Name is required').max(200),
  type: z.enum(OBJECT_TYPE_KEYS),
  description: text(20000),
  packageName: text(60),
  version: z.string().trim().min(1).max(20).default('1.0'),
  sourceCode: text(500000),
  metadata: z.record(z.string(), z.any()).nullish(),
  status: verificationStatus.optional(),
  applicationIds: z.array(id).max(50).optional(),
  processIds: z.array(id).max(100).optional(),
  documentIds: z.array(id).max(200).optional(),
  api: apiDetailSchema.nullish(),
  table: tableDetailSchema.nullish(),
  fields: z.array(tableFieldSchema).max(1000).optional(),
});
export const objectUpdateSchema = objectSchema.omit({ projectId: true }).partial();

export const relationshipSchema = z.object({
  sourceId: id,
  targetId: id,
  type: z.enum(RELATIONSHIP_TYPE_KEYS),
  description: text(1000),
  status: verificationStatus.optional(),
});
export const relationshipUpdateSchema = z.object({
  type: z.enum(RELATIONSHIP_TYPE_KEYS).optional(),
  description: text(1000),
  status: verificationStatus.optional(),
});

// Bulk import (JSON): objects are matched by (type, name) within the project.
export const importSchema = z.object({
  projectKey: z.string().trim().min(1).max(20),
  objects: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(200),
        type: z.enum(OBJECT_TYPE_KEYS),
        description: z.string().max(20000).optional(),
        applications: z.array(z.string()).optional(), // application slugs
        packageName: z.string().max(60).optional(),
        metadata: z.record(z.string(), z.any()).optional(),
        api: apiDetailSchema.partial({ httpMethod: true }).optional(),
        table: tableDetailSchema.optional(),
        fields: z.array(tableFieldSchema).optional(),
      })
    )
    .max(2000)
    .default([]),
  relationships: z
    .array(
      z.object({
        source: z.object({ type: z.enum(OBJECT_TYPE_KEYS), name: z.string() }),
        target: z.object({ type: z.enum(OBJECT_TYPE_KEYS), name: z.string() }),
        type: z.enum(RELATIONSHIP_TYPE_KEYS),
        description: z.string().max(1000).optional(),
      })
    )
    .max(5000)
    .default([]),
  markAs: z.enum(['UNVERIFIED', 'VERIFIED', 'DEMO']).default('UNVERIFIED'),
});

export const documentUpdateSchema = z.object({
  title: name(300).optional(),
  description: text(4000),
  category: z.enum(Object.keys(DOCUMENT_CATEGORIES)).optional(),
  applicationId: id.nullish(),
  reviewStatus: z.enum(['DRAFT', 'IN_REVIEW', 'APPROVED', 'REJECTED']).optional(),
  confidentiality: z.enum(['INTERNAL', 'RESTRICTED']).optional(),
  processIds: z.array(id).max(100).optional(),
  objectIds: z.array(id).max(500).optional(),
});

export const chatSchema = z.object({
  conversationId: id.nullish(),
  question: z.string().trim().min(2, 'Ask a question').max(4000),
  scope: z
    .object({
      level: z.enum(['PROJECT', 'APPLICATION', 'OBJECT']),
      projectId: id.nullish(),
      applicationId: id.nullish(),
      objectId: id.nullish(),
    })
    .optional(),
});

export const aiSettingsSchema = z.object({
  model: z.string().trim().max(120).nullish(),
  temperature: z.number().min(0).max(1.5).optional(),
  maxSources: z.number().int().min(3).max(30).optional(),
  allowSourceCode: z.boolean().optional(),
});

export const userCreateSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  name: name(120),
  role: z.enum(['ADMIN', 'DEVELOPER', 'FUNCTIONAL_CONSULTANT', 'TESTER', 'VIEWER']),
  password: z.string().min(8, 'At least 8 characters').max(200).optional(),
  projectIds: z.array(id).max(100).optional(),
});
export const userUpdateSchema = z.object({
  name: name(120).optional(),
  role: z.enum(['ADMIN', 'DEVELOPER', 'FUNCTIONAL_CONSULTANT', 'TESTER', 'VIEWER']).optional(),
  active: z.boolean().optional(),
  password: z.string().min(8, 'At least 8 characters').max(200).optional(),
  projectIds: z.array(id).max(100).optional(),
});
