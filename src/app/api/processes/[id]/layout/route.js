import { api, json, parseBody } from '@/lib/http';
import { requireApiUser } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { layoutSchema } from '@/lib/validators';
import { getAccessibleProcess } from '@/lib/access';

// Persist node positions after dragging in the process canvas.
export const PUT = api(async (request, { params }) => {
  const user = await requireApiUser('process.write');
  const { id } = await params;
  await getAccessibleProcess(user, id);
  const { positions } = await parseBody(request, layoutSchema);
  await prisma.$transaction(
    positions.map((p) => prisma.processStep.updateMany({ where: { id: p.id, processId: id }, data: { positionX: p.x, positionY: p.y } }))
  );
  return json({ ok: true });
});
