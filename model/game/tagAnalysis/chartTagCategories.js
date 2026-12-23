// 由 API 的 sync:tag-analysis 生成
const LEGACY_CATEGORY_ALIASES = {
    '底力': '硬抗',
    '协调': '定位',
    '初见杀': '读谱',
    '手法': '拆谱',
    '多指': '多指',
    '读谱': '读谱',
};
export function isChartTagCategoryVoteName(name, roots) {
    return name in LEGACY_CATEGORY_ALIASES
        || roots.has(name);
}
export function getChartTagCategoryVoteNames(categoryName) {
    return Array.from(new Set([
        categoryName,
        ...Object.entries(LEGACY_CATEGORY_ALIASES)
            .filter(([, target]) => target === categoryName)
            .map(([source]) => source),
    ]));
}
