// 由 API 的 sync:tag-analysis 生成
import { z } from 'zod/v4';
import { buildB30TagAnalysis, getB30AnalysisRecords, getStrengthAnalysisRecords, MIN_CHART_TAG_VOTERS } from './b30TagAnalysis.js';
import { buildAllScoreAnalysis, getAllAnalysisRecords } from './b30TagAnalysisV2.js';
import { buildAllScoreAnalysisV3 } from './b30TagAnalysisV3.js';
const maxSnapshotBytes = 8 * 1024 * 1024;
export const manifestSchema = z.strictObject({
    format: z.literal(1), version: z.uuid(), generatedAt: z.iso.datetime(),
    bytes: z.int().positive().max(maxSnapshotBytes), sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
const name = z.string().trim().min(1).max(256);
const node = z.lazy(() => z.strictObject({ name, sortOrder: z.number().optional(), children: z.array(node) }));
export function compactTagTree(nodes) {
    return nodes.map(({ name, children, sortOrder }) => ({
        name, ...(children.length ? { sortOrder } : {}), children: compactTagTree(children),
    }));
}
const vote = z.tuple([name, z.number().positive(), z.int().positive()], z.int().nonnegative());
export const snapshotSchema = z.strictObject({
    analysisVersion: z.enum(['v1', 'v2']),
    tree: z.array(node).min(1),
    charts: z.array(z.tuple([name.regex(/\.0$/), z.enum(['EZ', 'HD', 'IN', 'AT']),
        z.int().min(MIN_CHART_TAG_VOTERS), z.array(vote).min(1)])),
}).refine(snapshot => {
    const keys = new Set();
    for (const [id, rank, ballots, votes] of snapshot.charts) {
        const key = id + rank;
        if (keys.has(key))
            return false;
        keys.add(key);
        const tags = new Set();
        let total = 0;
        for (const [tag, mass, support, ...primary] of votes) {
            if (tags.has(tag) || mass > support || support > ballots ||
                primary.length !== (snapshot.analysisVersion === 'v2' ? 1 : 0) || primary[0] > support)
                return false;
            tags.add(tag);
            total += mass;
        }
        if (Math.abs(total - ballots) > ballots * 1e-8)
            return false;
    }
    return true;
}, '谱面投票统计不一致');
export function createTagAnalyzer(snapshot, algorithm) {
    if (algorithm === 'v3' && snapshot.analysisVersion !== 'v2') {
        throw new Error('V3 分析需要包含主选票的 V2 标签快照');
    }
    const charts = new Map(snapshot.charts.map(row => [row[0] + row[1], row]));
    return (scores, rks) => {
        const normalized = Object.create(null);
        const support = Object.create(null);
        const ballotCounts = Object.create(null);
        const tree = Object.create(null);
        const summaries = Object.create(null);
        const selected = snapshot.analysisVersion === 'v1' ? getStrengthAnalysisRecords(scores, rks) : null;
        const all = selected ? [] : getAllAnalysisRecords(scores, score => score.difficulty);
        for (const { id, rank } of selected?.records ?? all) {
            const row = charts.get(id + rank);
            const ballotCount = row ? row[2] : 0;
            const votes = row ? row[3] : [];
            const supporters = Object.fromEntries(votes.map(([tag, , count]) => [tag, count]));
            const primary = selected ? {} : Object.fromEntries(votes.map(([tag, , , count]) => [tag, count]));
            (normalized[id] ??= {})[rank] = Object.fromEntries(votes.map(([tag, mass]) => [tag, mass]));
            (support[id] ??= {})[rank] = supporters;
            (ballotCounts[id] ??= {})[rank] = ballotCount;
            (tree[id] ??= {})[rank] = snapshot.tree;
            (summaries[id] ??= {})[rank] = { ballotCount, primary, support: supporters };
        }
        const response = { normalized, support, ballotCounts, tree, summaries };
        if (selected)
            return { ...buildB30TagAnalysis(selected.records, response), threshold: selected.threshold };
        if (algorithm === 'v3')
            return buildAllScoreAnalysisV3(all, response, rks, getB30AnalysisRecords(scores));
        return buildAllScoreAnalysis(all, response, rks);
    };
}
