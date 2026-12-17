// Seed: MDEW project with Inbound and Outbound applications.
// All business content below is GENERIC DEMO SCAFFOLDING marked status=DEMO.
// It does not describe actual Maventic processes and must be replaced/verified
// by the functional team. No technical objects (APIs, FMs, tables) are seeded;
// create them in the app or import samples/demo-technical-import.json.
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const DEMO_NOTE = '[DEMO CONTENT — requires functional-team verification]';

async function upsertUser(email, name, role, passwordHash) {
  return prisma.user.upsert({
    where: { email },
    update: { name, role },
    create: { email, name, role, passwordHash },
  });
}

async function seedProcess(applicationId, name, data, steps) {
  const existing = await prisma.businessProcess.findFirst({ where: { applicationId, name } });
  if (existing) return existing;
  const process = await prisma.businessProcess.create({
    data: { applicationId, name, status: 'DEMO', ...data },
  });
  const created = [];
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    created.push(
      await prisma.processStep.create({
        data: {
          processId: process.id,
          order: i + 1,
          title: s.title,
          description: s.description,
          actor: s.actor,
          stepType: s.stepType || 'TASK',
          positionX: 250,
          positionY: i * 130,
        },
      })
    );
  }
  for (let i = 0; i < created.length - 1; i++) {
    await prisma.processStepConnection.create({
      data: { processId: process.id, sourceStepId: created[i].id, targetStepId: created[i + 1].id },
    });
  }
  return process;
}

async function main() {
  const password = process.env.SEED_DEFAULT_PASSWORD || 'Maventic@123';
  const hash = await bcrypt.hash(password, 10);

  const users = await Promise.all([
    upsertUser('admin@mdew.local', 'Platform Admin', 'ADMIN', hash),
    upsertUser('developer@mdew.local', 'Demo Developer', 'DEVELOPER', hash),
    upsertUser('functional@mdew.local', 'Demo Functional Consultant', 'FUNCTIONAL_CONSULTANT', hash),
    upsertUser('tester@mdew.local', 'Demo Tester', 'TESTER', hash),
    upsertUser('viewer@mdew.local', 'Demo Viewer', 'VIEWER', hash),
  ]);

  const project = await prisma.project.upsert({
    where: { key: 'MDEW' },
    update: {},
    create: {
      key: 'MDEW',
      name: 'MDEW',
      description: `MDEW project knowledge space. ${DEMO_NOTE}`,
    },
  });

  for (const u of users) {
    await prisma.projectMember.upsert({
      where: { userId_projectId: { userId: u.id, projectId: project.id } },
      update: {},
      create: { userId: u.id, projectId: project.id },
    });
  }

  const inbound = await prisma.application.upsert({
    where: { projectId_slug: { projectId: project.id, slug: 'inbound' } },
    update: {},
    create: {
      projectId: project.id,
      slug: 'inbound',
      name: 'Inbound',
      status: 'DEMO',
      description: `Inbound application of MDEW. ${DEMO_NOTE}`,
      purpose: `Placeholder: describe the purpose of the Inbound application. ${DEMO_NOTE}`,
      businessProblem: `Placeholder: describe the business problem Inbound solves. ${DEMO_NOTE}`,
      users: 'Placeholder: list business user groups (to be confirmed by the functional team).',
    },
  });

  const outbound = await prisma.application.upsert({
    where: { projectId_slug: { projectId: project.id, slug: 'outbound' } },
    update: {},
    create: {
      projectId: project.id,
      slug: 'outbound',
      name: 'Outbound',
      status: 'DEMO',
      description: `Outbound application of MDEW. ${DEMO_NOTE}`,
      purpose: `Placeholder: describe the purpose of the Outbound application. ${DEMO_NOTE}`,
      businessProblem: `Placeholder: describe the business problem Outbound solves. ${DEMO_NOTE}`,
      users: 'Placeholder: list business user groups (to be confirmed by the functional team).',
    },
  });

  const genericProcess = (label) => ({
    purpose: `${DEMO_NOTE} Generic ${label} flow skeleton used to demonstrate the process explorer.`,
    overview: `${DEMO_NOTE} Replace these steps with the verified ${label} business process.`,
    businessUsers: 'To be confirmed by the functional team.',
    inputs: 'To be confirmed.',
    outputs: 'To be confirmed.',
    businessRules: 'To be confirmed.',
    validations: 'To be confirmed.',
    exceptionScenarios: 'To be confirmed.',
  });

  await seedProcess(inbound.id, 'Inbound process (demo skeleton)', genericProcess('Inbound'), [
    { title: 'Start', stepType: 'START', description: 'Demo start event.' },
    { title: 'Receive request', description: 'Demo step — replace with the verified first business step.', actor: 'TBD' },
    { title: 'Validate data', stepType: 'DECISION', description: 'Demo decision — replace with the verified validation.', actor: 'TBD' },
    { title: 'Process in SAP', description: 'Demo step — replace with the verified SAP processing step.', actor: 'TBD' },
    { title: 'Confirm result', description: 'Demo step — replace with the verified confirmation step.', actor: 'TBD' },
    { title: 'End', stepType: 'END', description: 'Demo end event.' },
  ]);

  await seedProcess(outbound.id, 'Outbound process (demo skeleton)', genericProcess('Outbound'), [
    { title: 'Start', stepType: 'START', description: 'Demo start event.' },
    { title: 'Create request', description: 'Demo step — replace with the verified first business step.', actor: 'TBD' },
    { title: 'Check availability', stepType: 'DECISION', description: 'Demo decision — replace with the verified check.', actor: 'TBD' },
    { title: 'Execute in SAP', description: 'Demo step — replace with the verified SAP processing step.', actor: 'TBD' },
    { title: 'Send output', description: 'Demo step — replace with the verified output step.', actor: 'TBD' },
    { title: 'End', stepType: 'END', description: 'Demo end event.' },
  ]);

  for (const app of [inbound, outbound]) {
    const fs = await prisma.functionalSpecification.findFirst({ where: { applicationId: app.id } });
    if (!fs) {
      await prisma.functionalSpecification.create({
        data: {
          applicationId: app.id,
          title: `${app.name} functional specification (placeholder)`,
          summary: `${DEMO_NOTE} Upload or write the verified functional specification for ${app.name}.`,
          status: 'DEMO',
        },
      });
    }
    const ts = await prisma.technicalSpecification.findFirst({ where: { applicationId: app.id } });
    if (!ts) {
      await prisma.technicalSpecification.create({
        data: {
          applicationId: app.id,
          title: `${app.name} technical specification (placeholder)`,
          summary: `${DEMO_NOTE} Upload or write the verified technical specification for ${app.name}.`,
          status: 'DEMO',
        },
      });
    }
  }

  await prisma.activityLog.create({
    data: { action: 'SEED', entityType: 'Project', entityId: project.id, summary: 'Seeded MDEW with Inbound and Outbound (demo scaffolding)' },
  });

  console.log('Seed complete. Users (password from SEED_DEFAULT_PASSWORD):');
  users.forEach((u) => console.log(`  ${u.role.padEnd(22)} ${u.email}`));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
