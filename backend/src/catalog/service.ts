import type { Difficulty, PrismaClient } from '@prisma/client';
import { notFound } from '../errors.js';

export const DIFFICULTIES: readonly Difficulty[] = ['EASY', 'MEDIUM', 'HARD'];

type Db = Pick<PrismaClient, 'category' | 'question'>;

interface CategoryNode {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
  createdAt: Date;
}

type DifficultyCounts = Record<Difficulty, number>;

const emptyCounts = (): DifficultyCounts => ({ EASY: 0, MEDIUM: 0, HARD: 0 });
const sum = (c: DifficultyCounts) => c.EASY + c.MEDIUM + c.HARD;

/**
 * Active categories whose whole ancestor chain is active (BR-CAT-01/02),
 * sorted by name, plus the child ids of each.
 */
async function loadActiveCategories(db: Db) {
  const all = await db.category.findMany({
    select: { id: true, name: true, description: true, parentId: true, isActive: true, createdAt: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  });
  const byId = new Map(all.map((c) => [c.id, c]));
  const reachable = (id: string): boolean => {
    const seen = new Set<string>();
    for (let c = byId.get(id); c; c = c.parentId ? byId.get(c.parentId) : undefined) {
      if (!c.isActive || seen.has(c.id)) return false;
      seen.add(c.id);
    }
    return true;
  };
  const nodes = new Map<string, CategoryNode>();
  const childIds = new Map<string, string[]>();
  for (const c of all) {
    if (!reachable(c.id)) continue;
    nodes.set(c.id, {
      id: c.id,
      name: c.name,
      description: c.description,
      parentId: c.parentId,
      createdAt: c.createdAt,
    });
    if (c.parentId) childIds.set(c.parentId, [...(childIds.get(c.parentId) ?? []), c.id]);
  }
  return { nodes, childIds };
}

type ActiveCategories = Awaited<ReturnType<typeof loadActiveCategories>>;

/** The category and all its active descendants. Empty when the category is not active. */
function subtreeIds({ nodes, childIds }: ActiveCategories, rootId: string): string[] {
  if (!nodes.has(rootId)) return [];
  const ids = [rootId];
  for (let i = 0; i < ids.length; i++) ids.push(...(childIds.get(ids[i]!) ?? []));
  return ids;
}

/**
 * Category ids a question may be drawn from: the requested category subtree, or every
 * active category. Shared by counts and quiz creation so both agree (BR-CNT-04).
 */
export async function resolveEligibleCategoryIds(db: Db, categoryId?: string): Promise<string[]> {
  const active = await loadActiveCategories(db);
  if (!categoryId) return [...active.nodes.keys()];
  const ids = subtreeIds(active, categoryId);
  if (ids.length === 0) throw notFound('Category not found.');
  return ids;
}

/**
 * Eligible questions are active questions in active categories; the database guarantees
 * exactly four answers with exactly one correct one.
 */
async function countByCategory(db: Db, categoryIds: string[], difficulty: Difficulty[] = []) {
  const rows = await db.question.groupBy({
    by: ['categoryId', 'difficulty'],
    where: {
      isActive: true,
      categoryId: { in: categoryIds },
      ...(difficulty.length > 0 && { difficulty: { in: difficulty } }),
    },
    _count: { _all: true },
  });
  const own = new Map<string, DifficultyCounts>();
  for (const r of rows) {
    const counts = own.get(r.categoryId) ?? emptyCounts();
    counts[r.difficulty] += r._count._all;
    own.set(r.categoryId, counts);
  }
  return own;
}

function subtreeCounts(active: ActiveCategories, own: Map<string, DifficultyCounts>, rootId: string) {
  const counts = emptyCounts();
  for (const id of subtreeIds(active, rootId)) {
    const c = own.get(id);
    if (c) for (const d of DIFFICULTIES) counts[d] += c[d];
  }
  return counts;
}

interface CategoryView {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
  questionCount: number;
  children: CategoryView[];
}

function buildView(active: ActiveCategories, own: Map<string, DifficultyCounts>, id: string): CategoryView {
  const n = active.nodes.get(id)!;
  return {
    id: n.id,
    name: n.name,
    description: n.description,
    parentId: n.parentId,
    questionCount: sum(subtreeCounts(active, own, id)),
    children: (active.childIds.get(id) ?? []).map((c) => buildView(active, own, c)),
  };
}

export async function listCategories(db: Db) {
  const active = await loadActiveCategories(db);
  const own = await countByCategory(db, [...active.nodes.keys()]);
  const roots = [...active.nodes.values()].filter((n) => n.parentId === null);
  return { items: roots.map((r) => buildView(active, own, r.id)) };
}

export async function getCategory(db: Db, categoryId: string) {
  const active = await loadActiveCategories(db);
  const node = active.nodes.get(categoryId);
  if (!node) throw notFound('Category not found.');
  const own = await countByCategory(db, subtreeIds(active, categoryId));
  return { ...buildView(active, own, categoryId), createdAt: node.createdAt };
}

export async function getCategoryStats(db: Db, categoryId: string) {
  const active = await loadActiveCategories(db);
  if (!active.nodes.has(categoryId)) throw notFound('Category not found.');
  const own = await countByCategory(db, subtreeIds(active, categoryId));
  const byDifficulty = subtreeCounts(active, own, categoryId);
  return { categoryId, total: sum(byDifficulty), byDifficulty };
}

/** An unknown or inactive category is a filter that matches nothing, not an error. */
export async function countQuestions(db: Db, filters: { categoryId?: string; difficulty: Difficulty[] }) {
  const active = await loadActiveCategories(db);
  const ids = filters.categoryId ? subtreeIds(active, filters.categoryId) : [...active.nodes.keys()];
  if (ids.length === 0) return { count: 0 };
  const own = await countByCategory(db, ids, filters.difficulty);
  let count = 0;
  for (const c of own.values()) count += sum(c);
  return { count };
}
