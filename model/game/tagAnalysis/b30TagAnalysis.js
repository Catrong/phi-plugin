// 由 API 的 sync:tag-analysis 生成
import { getChartTagCategoryVoteNames, isChartTagCategoryVoteName } from './chartTagCategories.js';
export const MIN_B30_TAG_VOTES = 30;
export const MIN_CHART_TAG_VOTERS = 3;
export const FULL_CHART_TAG_CONFIDENCE_VOTERS = 10;
export const MIN_TAG_ANALYSIS_SAMPLES = 3;
export const TAG_RKS_SHRINKAGE_WEIGHT = 3;
export const PHIGROS_STRENGTH_THRESHOLD_CAP = 16;
export function getB30AnalysisRecords(scores) {
    const phi = scores
        .filter(score => score.phiN != null && score.phiN >= 1 && score.phiN <= 3)
        .sort((a, b) => Number(a.phiN) - Number(b.phiN) || b.rks - a.rks)
        .slice(0, 3)
        .map((score, index) => ({
        id: score.id,
        rank: score.level,
        rks: Number(score.rks),
        kind: 'phi',
        slot: `P${index + 1}`,
    }));
    const best = scores
        .filter(score => score.bestN != null && score.bestN >= 1 && score.bestN <= 27)
        .sort((a, b) => Number(a.bestN) - Number(b.bestN) || b.rks - a.rks)
        .slice(0, 27)
        .map((score, index) => ({
        id: score.id,
        rank: score.level,
        rks: Number(score.rks),
        kind: 'best',
        slot: `B${index + 1}`,
    }));
    return [...phi, ...best].filter(record => record.id
        && ['EZ', 'HD', 'IN', 'AT'].includes(record.rank)
        && Number.isFinite(record.rks));
}
export function resolveStrengthAnalysisThreshold(playerRks) {
    const safeRks = Number.isFinite(playerRks) ? playerRks : 0;
    return Math.min(Math.floor((safeRks - 0.2) * 10 + 1e-9) / 10, PHIGROS_STRENGTH_THRESHOLD_CAP);
}
export function getStrengthAnalysisRecords(scores, playerRks) {
    const threshold = resolveStrengthAnalysisThreshold(playerRks);
    const records = scores
        .filter(score => (score.id
        && ['EZ', 'HD', 'IN', 'AT'].includes(score.level)
        && Number.isFinite(score.rks)
        && score.rks >= threshold
        && (score.score == null || score.score >= 880_000)))
        .sort((left, right) => right.rks - left.rks || left.id.localeCompare(right.id) || left.level.localeCompare(right.level))
        .map((score, index) => ({
        id: score.id,
        rank: score.level,
        rks: Number(score.rks),
        kind: 'pool',
        slot: `R${index + 1}`,
    }));
    return { threshold, records };
}
export function buildChartTagBatchRequest(records) {
    const grouped = new Map();
    for (const record of records) {
        if (!['EZ', 'HD', 'IN', 'AT'].includes(record.rank))
            continue;
        if (!grouped.has(record.id))
            grouped.set(record.id, new Set());
        grouped.get(record.id).add(record.rank);
    }
    return [...grouped.entries()].map(([song_id, ranks]) => ({ song_id, rank: [...ranks] }));
}
export function buildB30TagAnalysis(records, response, minimumVotes = MIN_B30_TAG_VOTES) {
    const tagTotals = new Map();
    const evidenceByRecord = new Map();
    const roots = new Set();
    for (const ranks of Object.values(response?.tree ?? {})) {
        for (const nodes of Object.values(ranks)) {
            for (const node of nodes)
                if (node.children?.length)
                    roots.add(node.name);
        }
    }
    const countedCharts = new Set();
    let totalVotes = 0;
    for (const record of records) {
        const evidence = resolveChartTagEvidence(record, response);
        if (!evidence)
            continue;
        evidenceByRecord.set(record, evidence);
        const chartKey = `${record.id}\u0000${record.rank}`;
        if (!countedCharts.has(chartKey)) {
            totalVotes += evidence.totalVotes;
            countedCharts.add(chartKey);
        }
        for (const tag of evidence.tags) {
            const { name, votes, baseWeight, weight } = tag;
            if (isChartTagCategoryVoteName(name, roots))
                continue;
            const current = tagTotals.get(name) ?? {
                weightedRks: 0,
                weight: 0,
                baseWeight: 0,
                votes: 0,
                contributions: [],
            };
            current.weightedRks += record.rks * weight;
            current.weight += weight;
            current.baseWeight += baseWeight;
            current.votes += votes;
            current.contributions.push({
                songId: record.id,
                rank: record.rank,
                slot: record.slot,
                rks: record.rks,
                votes,
                voterCount: evidence.ballotCount,
                weight,
                confidence: evidence.confidence,
            });
            tagTotals.set(name, current);
        }
    }
    const averageRks = records.length
        ? records.reduce((sum, record) => sum + record.rks, 0) / records.length
        : 0;
    const tags = [...tagTotals.entries()]
        .map(([name, value]) => ({
        name,
        rks: (value.weightedRks + TAG_RKS_SHRINKAGE_WEIGHT * averageRks)
            / (value.weight + TAG_RKS_SHRINKAGE_WEIGHT),
        rawRks: value.weightedRks / value.weight,
        votes: value.votes,
        sampleCount: value.contributions.length,
        effectiveSampleSize: value.weight,
        confidence: value.baseWeight > 0 ? value.weight / value.baseWeight : 0,
        contributions: value.contributions
            .map(contribution => ({
            ...contribution,
            share: contribution.weight / value.weight,
        }))
            .sort((a, b) => b.share - a.share || b.rks - a.rks || a.songId.localeCompare(b.songId, 'zh-CN')),
    }))
        .sort((a, b) => b.rks - a.rks || b.votes - a.votes || a.name.localeCompare(b.name, 'zh-CN'));
    const eligibleTags = tags.filter(tag => tag.sampleCount >= MIN_TAG_ANALYSIS_SAMPLES);
    const strong = eligibleTags.slice(0, 3);
    const strongNames = new Set(strong.map(tag => tag.name));
    const weak = [...eligibleTags].reverse().filter(tag => !strongNames.has(tag.name)).slice(0, 3);
    const categories = buildCategoryTagSummary(records, response, averageRks, evidenceByRecord);
    const tagGroups = buildTagCategoryGroups(tags, response);
    return {
        analysisMode: 'threshold_pool',
        threshold: records.length ? Math.min(...records.map(record => record.rks)) : 0,
        minimumChartVoters: MIN_CHART_TAG_VOTERS,
        minimumTagSamples: MIN_TAG_ANALYSIS_SAMPLES,
        recordCount: records.length,
        totalVotes,
        minimumVotes,
        averageRks,
        tags,
        tagGroups,
        categories,
        radar: buildTagRadar(categories, averageRks),
        strong,
        weak,
        insufficient: totalVotes < minimumVotes || strong.length < 3 || weak.length < 3,
    };
}
export function resolveChartTagEvidence(record, response) {
    const normalizedTags = response?.normalized?.[record.id]?.[record.rank];
    const ballotCount = Number(response?.ballotCounts?.[record.id]?.[record.rank]);
    if (normalizedTags && Number.isFinite(ballotCount)) {
        if (ballotCount < MIN_CHART_TAG_VOTERS)
            return null;
        const confidence = Math.min(1, ballotCount / FULL_CHART_TAG_CONFIDENCE_VOTERS);
        const support = response?.support?.[record.id]?.[record.rank] ?? {};
        const effective = response?.data?.[record.id]?.[record.rank] ?? {};
        const tags = Object.entries(normalizedTags).flatMap(([name, rawMass]) => {
            const mass = Number(rawMass);
            if (!Number.isFinite(mass) || mass <= 0)
                return [];
            const baseWeight = mass / ballotCount;
            const supportVotes = Number(support[name] ?? effective[name] ?? 0);
            return [{
                    name,
                    votes: Number.isFinite(supportVotes) && supportVotes > 0 ? supportVotes : 0,
                    baseWeight,
                    weight: baseWeight * confidence,
                }];
        });
        return tags.length ? { ballotCount, confidence, totalVotes: ballotCount, tags } : null;
    }
    const chartTags = response?.data?.[record.id]?.[record.rank] ?? {};
    const validVotes = Object.entries(chartTags)
        .map(([name, rawVotes]) => ({ name, votes: Number(rawVotes) }))
        .filter(item => Number.isFinite(item.votes) && item.votes > 0);
    const maxVotes = Math.max(0, ...validVotes.map(item => item.votes));
    if (maxVotes <= 0)
        return null;
    return {
        ballotCount: maxVotes,
        confidence: 1,
        totalVotes: validVotes.reduce((sum, item) => sum + item.votes, 0),
        tags: validVotes.map(item => ({
            ...item,
            baseWeight: item.votes / maxVotes,
            weight: item.votes / maxVotes,
        })),
    };
}
export function buildTagCategoryGroups(tags, response) {
    const tagsByName = new Map(tags.map(tag => [tag.name, tag]));
    const groups = new Map();
    const collectLeaves = (node, names) => {
        if (node.children?.length) {
            node.children.forEach(child => collectLeaves(child, names));
        }
        else if (tagsByName.has(node.name)) {
            names.add(node.name);
        }
    };
    for (const songTree of Object.values(response?.tree ?? {})) {
        for (const categoryNodes of Object.values(songTree)) {
            categoryNodes.forEach((node, index) => {
                const group = groups.get(node.name) ?? {
                    order: Number(node.sortOrder ?? index),
                    names: new Set(),
                };
                collectLeaves(node, group.names);
                groups.set(node.name, group);
            });
        }
    }
    const groupedNames = new Set();
    const result = [...groups.entries()]
        .sort(([nameA, a], [nameB, b]) => a.order - b.order || nameA.localeCompare(nameB, 'zh-CN'))
        .flatMap(([name, group]) => {
        const groupTags = [...group.names]
            .map(tagName => tagsByName.get(tagName))
            .filter((tag) => tag !== undefined)
            .sort((a, b) => b.votes - a.votes || b.rks - a.rks || a.name.localeCompare(b.name, 'zh-CN'));
        groupTags.forEach(tag => groupedNames.add(tag.name));
        return groupTags.length ? [{ name, tags: groupTags }] : [];
    });
    const ungroupedTags = tags.filter(tag => !groupedNames.has(tag.name));
    if (ungroupedTags.length)
        result.push({
            name: '未分类',
            tags: [...ungroupedTags].sort((a, b) => b.votes - a.votes || b.rks - a.rks || a.name.localeCompare(b.name, 'zh-CN')),
        });
    return result;
}
function buildCategoryTagSummary(records, response, averageRks, evidenceByRecord) {
    const totals = new Map();
    for (const record of records) {
        const categoryNodes = response?.tree?.[record.id]?.[record.rank] ?? [];
        const evidence = evidenceByRecord.get(record);
        if (!evidence)
            continue;
        const tagWeights = new Map(evidence.tags.map(tag => [tag.name, tag.weight]));
        const chartCategories = categoryNodes.map((node, index) => ({
            node,
            order: Number(node.sortOrder ?? index),
            weight: getCategoryTagWeight(node, tagWeights),
        }));
        const chartTotal = chartCategories.reduce((sum, category) => sum + category.weight, 0);
        for (const category of chartCategories) {
            const { node } = category;
            const current = totals.get(node.name) ?? {
                name: node.name,
                weightedRks: 0,
                votes: 0,
                order: category.order,
            };
            if (chartTotal > 0 && category.weight > 0) {
                const weight = category.weight / chartTotal;
                current.weightedRks += record.rks * weight;
                current.votes += weight;
            }
            totals.set(node.name, current);
        }
    }
    return [...totals.values()]
        .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'zh-CN'))
        .map(category => ({
        name: category.name,
        rks: category.votes
            ? (category.weightedRks + TAG_RKS_SHRINKAGE_WEIGHT * averageRks)
                / (category.votes + TAG_RKS_SHRINKAGE_WEIGHT)
            : averageRks,
        votes: category.votes,
        hasVotes: category.votes > 0,
    }));
}
export function getCategoryTagWeight(category, tagWeights) {
    const seen = new Set();
    const collect = (node) => {
        const directWeight = getChartTagCategoryVoteNames(node.name)
            .reduce((sum, name) => sum + (tagWeights.get(name) ?? 0), 0);
        if (node.children?.length) {
            return directWeight + node.children.reduce((sum, child) => sum + collect(child), 0);
        }
        if (seen.has(node.name))
            return 0;
        seen.add(node.name);
        return tagWeights.get(node.name) ?? 0;
    };
    return collect(category);
}
export function buildTagRadar(categories, averageRks, percentage = false) {
    if (categories.length < 3)
        return { grids: [], axes: [], points: '', categories: [] };
    const centerX = 100;
    const centerY = 92;
    const radius = 55;
    const labelRadius = 78;
    const plotted = categories.filter(category => category.hasVotes).map(category => category.rks);
    for (const category of categories) {
        if (category.b30Peak != null)
            plotted.push(category.b30Peak);
        if (category.normalizedRks != null)
            plotted.push(category.normalizedRks);
    }
    const baseMin = percentage ? 0 : averageRks - 1;
    const baseMax = percentage ? 100 : averageRks + 1;
    const valueMin = Math.min(baseMin, ...plotted);
    const valueMax = Math.max(baseMax, ...plotted);
    const axisHeadroom = Math.max((valueMax - valueMin) * 0.1, 0.1);
    const axisMin = percentage ? 0 : valueMin - axisHeadroom;
    const axisMax = valueMax + axisHeadroom;
    const axisSpan = axisMax - axisMin;
    const pointAt = (index, scale, targetRadius = radius) => {
        const angle = -Math.PI / 2 + Math.PI * 2 * index / categories.length;
        return {
            x: centerX + Math.cos(angle) * targetRadius * scale,
            y: centerY + Math.sin(angle) * targetRadius * scale,
            cos: Math.cos(angle),
        };
    };
    const toPointString = (scale) => categories
        .map((_, index) => {
        const point = pointAt(index, scale);
        return `${point.x.toFixed(1)},${point.y.toFixed(1)}`;
    })
        .join(' ');
    const scorePoint = (index, value) => pointAt(index, value == null ? 0 : Math.min(1, Math.max(0, (value - axisMin) / axisSpan)));
    const outline = (key) => {
        if (!categories.some(category => category[key] != null))
            return '';
        return categories.map((category, index) => {
            const point = scorePoint(index, category[key]);
            return `${point.x.toFixed(1)},${point.y.toFixed(1)}`;
        }).join(' ');
    };
    const radarCategories = categories.map((category, index) => {
        const point = scorePoint(index, category.hasVotes ? category.rks : null);
        const label = pointAt(index, 1, labelRadius);
        return {
            ...category,
            pointX: point.x,
            pointY: point.y,
            labelX: label.x,
            labelY: label.y,
            anchor: label.cos > 0.25 ? 'start' : label.cos < -0.25 ? 'end' : 'middle',
            displayRks: category.hasVotes ? category.rks.toFixed(2) + (percentage ? '%' : '') : '--',
        };
    });
    return {
        grids: [0.25, 0.5, 0.75, 1].map(toPointString),
        axes: categories.map((_, index) => {
            const point = pointAt(index, 1);
            return { x: point.x, y: point.y };
        }),
        points: radarCategories.map(category => `${category.pointX.toFixed(1)},${category.pointY.toFixed(1)}`).join(' '),
        ...('normalizedRks' in categories[0] ? {
            b30Points: outline('b30Peak'), normalizedPoints: outline('normalizedRks'),
            missingPeak: categories.some(category => category.b30Peak == null),
        } : {}),
        categories: radarCategories,
    };
}
