import { api, json, badRequest } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';
import { assertProjectAccess, documentWhere, getAccessibleApplication } from '@/lib/access';
import { validateFile, validateCategory, storeVersion } from '@/lib/services/documents';
import { processVersion } from '@/lib/ingest/pipeline';

export const maxDuration = 300;

// GET /api/documents?applicationId=&category=&status=&q=
export const GET = api(async (request) => {
  const user = await requireApiUser();
  const sp = request.nextUrl.searchParams;
  const extra = {};
  if (sp.get('applicationId')) extra.applicationId = sp.get('applicationId');
  if (sp.get('category')) extra.category = sp.get('category');
  if (sp.get('status')) extra.processingStatus = sp.get('status');
  if (sp.get('q')) extra.title = { contains: sp.get('q'), mode: 'insensitive' };
  const documents = await prisma.document.findMany({
    where: await documentWhere(user, extra),
    orderBy: { createdAt: 'desc' },
    take: 200,
    select: { id: true, title: true, category: true, processingStatus: true, applicationId: true, createdAt: true },
  });
  return json({ documents });
});

// Multipart upload of one or more files. Each file becomes a Document (v1) and is processed.
export const POST = api(async (request) => {
  const user = await requireApiUser('document.upload');
  let form;
  try {
    form = await request.formData();
  } catch {
    throw badRequest('Expected multipart/form-data');
  }
  const files = form.getAll('files').filter((f) => typeof f === 'object');
  if (!files.length) throw badRequest('Select at least one file');
  if (files.length > 20) throw badRequest('Upload at most 20 files at once');
  const projectId = String(form.get('projectId') || '');
  const applicationId = String(form.get('applicationId') || '') || null;
  const category = String(form.get('category') || 'OTHER');
  const description = String(form.get('description') || '').slice(0, 4000) || null;
  const confidentiality = form.get('confidentiality') === 'RESTRICTED' ? 'RESTRICTED' : 'INTERNAL';
  const singleTitle = String(form.get('title') || '').trim().slice(0, 300);
  const processIds = form.getAll('processIds').map(String).filter(Boolean);
  const objectIds = form.getAll('objectIds').map(String).filter(Boolean);

  await assertProjectAccess(user, projectId);
  if (applicationId) {
    const app = await getAccessibleApplication(user, applicationId);
    if (app.projectId !== projectId) throw badRequest('Application belongs to a different project');
  }
  validateCategory(user, category);
  files.forEach(validateFile);
  if (processIds.length && (await prisma.businessProcess.count({ where: { id: { in: processIds }, application: { projectId } } })) !== processIds.length)
    throw badRequest('Invalid process selection');
  if (objectIds.length && (await prisma.technicalObject.count({ where: { id: { in: objectIds }, projectId } })) !== objectIds.length)
    throw badRequest('Invalid technical object selection');

  const results = [];
  for (const file of files) {
    const doc = await prisma.document.create({
      data: {
        projectId,
        applicationId,
        title: files.length === 1 && singleTitle ? singleTitle : file.name.replace(/\.[^.]+$/, ''),
        description,
        category,
        confidentiality,
        reviewStatus: user.role === 'ADMIN' ? 'APPROVED' : 'IN_REVIEW',
        processingStatus: 'PENDING',
        currentVersion: 1,
        uploadedById: user.id,
        processes: processIds.length ? { connect: processIds.map((id) => ({ id })) } : undefined,
        technicalObjects: objectIds.length ? { connect: objectIds.map((id) => ({ id })) } : undefined,
      },
    });
    try {
      const version = await storeVersion({ user, document: doc, file, version: 1 });
      const r = await processVersion(version.id);
      results.push({ id: doc.id, title: doc.title, fileName: file.name, status: r.ok ? 'INDEXED' : 'FAILED', error: r.error });
    } catch (e) {
      await prisma.document.update({ where: { id: doc.id }, data: { processingStatus: 'FAILED', processingError: e.message } });
      results.push({ id: doc.id, title: doc.title, fileName: file.name, status: 'FAILED', error: e.message });
    }
    await logActivity(user, 'UPLOAD', 'Document', doc.id, `Uploaded "${doc.title}"`);
  }
  return json({ results }, { status: 201 });
});
