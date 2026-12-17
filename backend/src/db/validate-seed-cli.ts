import { loadQuestionBank } from './seed-files.js';

try {
  const bank = loadQuestionBank(process.env.SEED_DIR);
  console.log(
    `Seed data valid: ${bank.categories.length} categories, ${bank.questions.length} questions`,
  );
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
