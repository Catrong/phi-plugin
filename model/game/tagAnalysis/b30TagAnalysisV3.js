// 由 API 的 sync:tag-analysis 生成
import { buildTagRadar } from './b30TagAnalysis.js';
import { buildAllScoreAnalysis } from './b30TagAnalysisV2.js';
const rankPercentages = [30, 25, 20, 15, 10];
const ceilingTolerance = 0.5;
export function buildAllScoreAnalysisV3(records, response, playerRks, b30 = []) {
    const analysis = buildAllScoreAnalysis(records, response, playerRks);
    const members = new Set(b30.map(chart => chart.id + ':' + chart.rank));
    const tags = analysis.tags.map(({ dimensionWeight, ...tag }) => ({
        ...tag,
        eligible: tag.sampleCount >= analysis.minimumTagSamples && tag.ceiling >= playerRks - ceilingTolerance,
    }));
    const byName = new Map(tags.map(tag => [tag.name, tag]));
    const tagGroups = analysis.tagGroups.map(group => ({
        name: group.name,
        tags: group.tags.map(tag => byName.get(tag.name))
            .sort((a, b) => b.rks - a.rks || a.name.localeCompare(b.name, 'zh-CN')),
    }));
    const categories = analysis.categories.map(({ name }) => {
        const group = tagGroups.find(group => group.name === name);
        const eligible = group?.tags.filter(tag => tag.eligible) ?? [];
        const selected = eligible.slice(0, rankPercentages.length).map((tag, index) => ({
            name: tag.name, rks: tag.rks, ceiling: tag.ceiling, weightPercent: rankPercentages[index],
        }));
        const weightedTotal = selected.reduce((sum, tag) => sum + tag.rks * tag.weightPercent, 0);
        const rks = weightedTotal / 100;
        const usedWeight = selected.reduce((sum, tag) => sum + tag.weightPercent, 0);
        const normalizedRks = usedWeight ? weightedTotal / usedWeight : null;
        let b30Peak = null;
        for (const tag of eligible) {
            const best = tag.contributions.find(chart => members.has(chart.songId + ':' + chart.rank));
            if (best && (b30Peak === null || best.rks > b30Peak))
                b30Peak = best.rks;
        }
        const ceiling = selected.reduce((sum, tag) => sum + tag.ceiling * tag.weightPercent, 0) / 100;
        return {
            name, rks, actualMaximum: rks, ceiling, selected, normalizedRks, b30Peak,
            coveredSlots: selected.length, totalSlots: rankPercentages.length, eligibleCount: eligible.length,
            votes: eligible.reduce((sum, tag) => sum + tag.votes, 0), hasVotes: selected.length > 0,
        };
    });
    const ranked = tags.filter(tag => tag.eligible && tag.primaryChartCount >= analysis.minimumTagSamples);
    const middle = Math.floor(ranked.length / 2);
    const center = ranked.length
        ? (ranked[middle].rks + ranked[Math.floor((ranked.length - 1) / 2)].rks) / 2
        : analysis.averageRks;
    return {
        ...analysis, analysisVersion: 'v3', analysisMode: 'top_five',
        tags, tagGroups, categories, radar: buildTagRadar(categories, center),
        strong: analysis.strong.map(tag => byName.get(tag.name)),
        weak: analysis.weak.map(tag => byName.get(tag.name)),
    };
}
