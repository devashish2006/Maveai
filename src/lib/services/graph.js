import 'server-only';
import { prisma } from '@/lib/prisma';
import { accessibleProjectIds } from '@/lib/access';

const OBJ_SELECT = { id: true, name: true, type: true, description: true, status: true, projectId: true };

// Builds a relationship graph.
//  - applicationId: all objects of the application + their direct neighbours
//  - objectId: BFS around the object up to `depth` hops (both directions)
//  - neither: every object in the accessible projects
export async function buildGraph(user, { applicationId, objectId, projectId, depth = 2, includeDocuments = true } = {}) {
  const projectIds = await accessibleProjectIds(user);
  const scope = { projectId: { in: projectId ? projectIds.filter((p) => p === projectId) : projectIds } };

  let objectIds = new Set();
  if (objectId) {
    objectIds.add(objectId);
    let frontier = [objectId];
    for (let d = 0; d < Math.min(Math.max(depth, 1), 6) && frontier.length; d++) {
      const rels = await prisma.objectRelationship.findMany({
        where: { OR: [{ sourceId: { in: frontier } }, { targetId: { in: frontier } }] },
        select: { sourceId: true, targetId: true },
      });
      const next = [];
      for (const r of rels) {
        for (const id of [r.sourceId, r.targetId]) {
          if (!objectIds.has(id)) {
            objectIds.add(id);
            next.push(id);
          }
        }
      }
      frontier = next;
    }
  } else if (applicationId) {
    const own = await prisma.technicalObject.findMany({
      where: { ...scope, applications: { some: { id: applicationId } } },
      select: { id: true },
    });
    own.forEach((o) => objectIds.add(o.id));
    const ownIds = [...objectIds];
    if (ownIds.length) {
      const rels = await prisma.objectRelationship.findMany({
        where: { OR: [{ sourceId: { in: ownIds } }, { targetId: { in: ownIds } }] },
        select: { sourceId: true, targetId: true },
      });
      rels.forEach((r) => {
        objectIds.add(r.sourceId);
        objectIds.add(r.targetId);
      });
    }
  }

  const objects = await prisma.technicalObject.findMany({
    where: objectId || applicationId ? { ...scope, id: { in: [...objectIds] } } : scope,
    select: { ...OBJ_SELECT, applications: { select: { id: true, name: true } } },
    take: 800,
  });
  const ids = objects.map((o) => o.id);
  const relationships = await prisma.objectRelationship.findMany({
    where: { sourceId: { in: ids }, targetId: { in: ids } },
    select: { id: true, sourceId: true, targetId: true, type: true, status: true, origin: true, description: true },
  });

  let documents = [];
  if (includeDocuments && ids.length) {
    const where = { technicalObjects: { some: { id: { in: ids } } }, projectId: { in: projectIds } };
    if (user.role !== 'ADMIN') where.OR = [{ confidentiality: 'INTERNAL' }, { uploadedById: user.id }];
    documents = await prisma.document.findMany({
      where,
      select: { id: true, title: true, category: true, technicalObjects: { where: { id: { in: ids } }, select: { id: true } } },
      take: 200,
    });
  }

  return { objects, relationships, documents };
}

// Ordered data-flow trace starting at an object, following outgoing edges.
export async function traceFlow(user, objectId, maxDepth = 8) {
  const projectIds = await accessibleProjectIds(user);
  const visited = new Set([objectId]);
  const levels = [[objectId]];
  const edges = [];
  let frontier = [objectId];
  for (let d = 0; d < maxDepth && frontier.length; d++) {
    const rels = await prisma.objectRelationship.findMany({
      where: { sourceId: { in: frontier }, type: { not: 'DESCRIBES' } },
      include: { target: { select: { projectId: true } } },
    });
    const next = [];
    for (const r of rels) {
      if (!projectIds.includes(r.target.projectId)) continue;
      edges.push({ id: r.id, sourceId: r.sourceId, targetId: r.targetId, type: r.type, status: r.status });
      if (!visited.has(r.targetId)) {
        visited.add(r.targetId);
        next.push(r.targetId);
      }
    }
    if (next.length) levels.push(next);
    frontier = next;
  }
  const objects = await prisma.technicalObject.findMany({ where: { id: { in: [...visited] } }, select: OBJ_SELECT });
  return { levels, edges, objects };
}

// Objects that lead to `objectId` (reverse traversal over incoming edges).
export async function traceUpstream(user, objectId, maxDepth = 6) {
  const projectIds = await accessibleProjectIds(user);
  const visited = new Set([objectId]);
  let frontier = [objectId];
  const edges = [];
  for (let d = 0; d < maxDepth && frontier.length; d++) {
    const rels = await prisma.objectRelationship.findMany({
      where: { targetId: { in: frontier }, type: { not: 'DESCRIBES' } },
      include: { source: { select: { projectId: true } } },
    });
    const next = [];
    for (const r of rels) {
      if (!projectIds.includes(r.source.projectId)) continue;
      edges.push({ id: r.id, sourceId: r.sourceId, targetId: r.targetId, type: r.type, status: r.status });
      if (!visited.has(r.sourceId)) {
        visited.add(r.sourceId);
        next.push(r.sourceId);
      }
    }
    frontier = next;
  }
  visited.delete(objectId);
  const objects = await prisma.technicalObject.findMany({
    where: { id: { in: [...visited] } },
    select: { ...OBJ_SELECT, applications: { select: { id: true, name: true } } },
  });
  return { objects, edges };
}
