// 由 API 的 sync:tag-analysis 生成
import { buildTagRadar, buildTagCategoryGroups, MIN_TAG_ANALYSIS_SAMPLES, buildB30TagAnalysis, } from './b30TagAnalysis.js';
export function getAllAnalysisRecords(scores, difficultyOf) {
    return scores.map(score => {
        const difficulty = difficultyOf(score);
        if (difficulty === undefined || !Number.isFinite(difficulty) || difficulty <= 0) {
            throw new Error('谱面定数无效');
        }
        return { id: score.id, rank: score.level, slot: score.id, kind: 'pool',
            rks: score.rks, difficulty, acc: score.acc };
    });
}
const minimumDifference = 0.05;
export function buildAllScoreAnalysis(records, response, playerRks) {
    const base = buildB30TagAnalysis(records, response);
    const leaves = new Set(base.tags.map(tag => tag.name));
    const tagItems = new Map();
    for (const record of records) {
        const votes = response.summaries[record.id][record.rank];
        const voterCount = votes.ballotCount;
        if (voterCount < 3)
            continue;
        const selections = Object.entries(votes.support)
            .filter(([name]) => leaves.has(name))
            .map(([name, supporters]) => ({
            name, primary: votes.primary[name], secondary: supporters - votes.primary[name],
            voteWeight: votes.primary[name] * 2 + supporters,
        }));
        const maximumVoteWeight = Math.max(0, ...selections.map(selection => selection.voteWeight));
        if (maximumVoteWeight === 0)
            continue;
        function add(items, name, primary, secondary) {
            const supporters = primary + secondary;
            if (supporters < 3)
                return;
            const support = (primary * 3 + secondary) / maximumVoteWeight;
            const estimatedDifficulty = record.difficulty * support;
            const confidence = Math.min(1, supporters / 10);
            const weight = confidence;
            const list = items.get(name) ?? [];
            list.push({ songId: record.id, rank: record.rank, slot: record.slot, acc: record.acc,
                isPrimaryChart: primary * 3 + secondary === maximumVoteWeight,
                difficulty: record.difficulty, estimatedDifficulty, primary, secondary, votes: supporters, voterCount,
                rks: record.rks * support, weight, confidence, share: 0 });
            items.set(name, list);
        }
        for (const selection of selections) {
            add(tagItems, selection.name, selection.primary, selection.secondary);
        }
    }
    function summarize(name, items) {
        const actualMaximum = Math.max(...items.map(item => item.rks));
        const primaryChartCount = items.filter(item => item.isPrimaryChart).length;
        const ceiling = Math.max(...items.map(item => item.estimatedDifficulty));
        const bestCount = items.filter(item => item.rks === actualMaximum).length;
        const contributions = [...items].sort((a, b) => b.rks - a.rks).map(item => ({
            ...item, share: item.rks === actualMaximum ? 1 / bestCount : 0,
        }));
        return { name, rks: actualMaximum, rawRks: actualMaximum, actualMaximum,
            ceiling, primaryChartCount,
            dimensionWeight: items.length * (primaryChartCount < MIN_TAG_ANALYSIS_SAMPLES ? 0.5 : 1),
            sampleCount: items.length, effectiveSampleSize: items.length, contributions,
            actualBestCharts: contributions.filter(item => item.rks === actualMaximum),
            theoreticalBestCharts: contributions.filter(item => item.estimatedDifficulty === ceiling),
            votes: items.reduce((sum, item) => sum + item.votes, 0),
            confidence: items.reduce((sum, item) => sum + item.confidence, 0) / items.length };
    }
    const eligible = (item) => item.sampleCount >= MIN_TAG_ANALYSIS_SAMPLES && item.ceiling >= playerRks - 0.5;
    const tags = [...tagItems].map(([name, items]) => summarize(name, items)).sort((a, b) => b.rks - a.rks);
    const dimensionTags = tags.filter(eligible);
    const ranked = dimensionTags.filter(tag => tag.primaryChartCount >= MIN_TAG_ANALYSIS_SAMPLES);
    const middle = Math.floor(ranked.length / 2);
    const median = ranked.length ? (ranked[middle].rks + ranked[Math.floor((ranked.length - 1) / 2)].rks) / 2 : null;
    const center = median ?? base.averageRks;
    const strong = ranked.length < 3 ? [] : ranked.filter(tag => tag.rks - center >= minimumDifference).slice(0, 3);
    const weak = ranked.length < 3 ? [] : ranked.filter(tag => center - tag.rks >= minimumDifference).reverse().slice(0, 3);
    const tagGroups = buildTagCategoryGroups(tags, response);
    const eligibleNames = new Set(dimensionTags.map(tag => tag.name));
    const valuesByName = new Map(tags.map(tag => [tag.name, tag]));
    const groupsByName = new Map(tagGroups.map(group => [group.name, group.tags]));
    const categories = base.categories.map(({ name }) => {
        const children = (groupsByName.get(name) ?? []).filter(tag => eligibleNames.has(tag.name));
        const sampleCount = children.reduce((sum, tag) => sum + valuesByName.get(tag.name).dimensionWeight, 0);
        const actualTotal = children.reduce((sum, tag) => sum + valuesByName.get(tag.name).actualMaximum * valuesByName.get(tag.name).dimensionWeight, 0);
        const maximumTotal = children.reduce((sum, tag) => sum + valuesByName.get(tag.name).ceiling * valuesByName.get(tag.name).dimensionWeight, 0);
        return { name, rks: sampleCount ? actualTotal / sampleCount : 0,
            actualMaximum: sampleCount ? actualTotal / sampleCount : 0,
            ceiling: sampleCount ? maximumTotal / sampleCount : 0,
            votes: children.reduce((sum, tag) => sum + tag.votes, 0), hasVotes: sampleCount > 0 };
    });
    return { ...base, valueUnit: 'rks', tags, tagGroups, strong, weak, categories,
        radar: buildTagRadar(categories, center),
        insufficient: base.totalVotes < base.minimumVotes || (!ranked.length && !categories.some(item => item.hasVotes)) };
}
