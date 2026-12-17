import { PrismaClient } from '@prisma/client';
import { loadQuestionBank } from './seed-files.js';
import { seedDatabase } from './seed.js';

try {
  const bank = loadQuestionBank(process.env.SEED_DIR);
  const prisma = new PrismaClient();
  try {
    const s = await seedDatabase(prisma, bank);
    console.log('Seed complete');
    console.log(`  categories:    ${JSON.stringify(s.categories)}`);
    console.log(`  questions:     ${JSON.stringify(s.questions)}`);
    console.log(`  by difficulty: ${JSON.stringify(s.questionsByDifficulty)}`);
  } finally {
    await prisma.$disconnect();
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
