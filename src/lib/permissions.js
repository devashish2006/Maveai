// Central role → permission matrix. Enforced server-side in every API route
// (see requireApiUser) and mirrored in the UI only to hide unavailable actions.

export const ROLES = ['ADMIN', 'DEVELOPER', 'FUNCTIONAL_CONSULTANT', 'TESTER', 'VIEWER'];

export const ROLE_LABELS = {
  ADMIN: 'Admin',
  DEVELOPER: 'Developer',
  FUNCTIONAL_CONSULTANT: 'Functional Consultant',
  TESTER: 'Tester',
  VIEWER: 'Viewer',
};

const MATRIX = {
  'project.manage': ['ADMIN'],
  'user.manage': ['ADMIN'],
  'settings.manage': ['ADMIN'],

  'process.write': ['ADMIN', 'FUNCTIONAL_CONSULTANT'],
  'process.delete': ['ADMIN', 'FUNCTIONAL_CONSULTANT'],
  'spec.functional.write': ['ADMIN', 'FUNCTIONAL_CONSULTANT'],
  'spec.technical.write': ['ADMIN', 'DEVELOPER'],

  // Developers may create/edit technical objects and relationships, but their
  // changes are stored as SUGGESTED until an admin verifies them.
  'object.write': ['ADMIN', 'DEVELOPER'],
  'object.delete': ['ADMIN'],
  'object.verify': ['ADMIN'],
  'relationship.write': ['ADMIN', 'DEVELOPER'],
  'relationship.delete': ['ADMIN'],
  'relationship.verify': ['ADMIN'],
  'relationship.import': ['ADMIN'],

  'document.upload': ['ADMIN', 'DEVELOPER', 'FUNCTIONAL_CONSULTANT', 'TESTER'],
  'document.edit': ['ADMIN', 'DEVELOPER', 'FUNCTIONAL_CONSULTANT', 'TESTER'], // + must be uploader unless admin
  'document.delete': ['ADMIN'],
  'document.review': ['ADMIN'],
  'document.reprocess': ['ADMIN', 'DEVELOPER', 'FUNCTIONAL_CONSULTANT', 'TESTER'],

  'ai.ask': ['ADMIN', 'DEVELOPER', 'FUNCTIONAL_CONSULTANT', 'TESTER'],
};

// Which document categories each role may upload.
export const UPLOAD_CATEGORIES = {
  ADMIN: null, // all
  DEVELOPER: ['CODE', 'TECHNICAL_SPEC', 'API_DOCUMENTATION', 'ARCHITECTURE', 'TROUBLESHOOTING', 'BUG_HISTORY', 'OTHER'],
  FUNCTIONAL_CONSULTANT: ['FUNCTIONAL_SPEC', 'BUSINESS_PROCESS', 'SOP_MANUAL', 'TEST_DOCUMENTATION', 'OTHER'],
  TESTER: ['TEST_DOCUMENTATION', 'BUG_HISTORY', 'TROUBLESHOOTING'],
  VIEWER: [],
};

export function can(user, permission) {
  if (!user || !user.active) return false;
  const allowed = MATRIX[permission];
  if (!allowed) throw new Error(`Unknown permission: ${permission}`);
  return allowed.includes(user.role);
}

export function canUploadCategory(user, category) {
  if (!can(user, 'document.upload')) return false;
  const list = UPLOAD_CATEGORIES[user.role];
  return list === null || list.includes(category);
}

export function permissionsFor(user) {
  const out = {};
  for (const key of Object.keys(MATRIX)) out[key] = can(user, key);
  return out;
}
