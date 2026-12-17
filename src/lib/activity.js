import 'server-only';
import { prisma } from '@/lib/prisma';

export async function logActivity(user, action, entityType, entityId, summary, metadata) {
  try {
    await prisma.activityLog.create({
      data: { userId: user?.id ?? null, action, entityType, entityId: entityId ?? null, summary, metadata },
    });
  } catch (err) {
    console.warn('[activity] failed to log', err.message);
  }
}
