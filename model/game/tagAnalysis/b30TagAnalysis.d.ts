// 由 API 的 sync:tag-analysis 生成
export declare const MIN_B30_TAG_VOTES = 30;
export declare const MIN_CHART_TAG_VOTERS = 3;
export declare const FULL_CHART_TAG_CONFIDENCE_VOTERS = 10;
export declare const MIN_TAG_ANALYSIS_SAMPLES = 3;
export declare const TAG_RKS_SHRINKAGE_WEIGHT = 3;
export declare const PHIGROS_STRENGTH_THRESHOLD_CAP = 16;
export interface ComputedB30Score {
    id: idString;
    level: levelKind;
    rks: number;
    score?: number;
    acc?: number;
    phiN?: number;
    bestN?: number;
}
export interface B30AnalysisRecord {
    id: idString;
    rank: allLevelKind;
    rks: number;
    kind: 'phi' | 'best' | 'pool';
    slot: string;
}
export interface ChartTagTreeNode {
    name: string;
    voteCount?: number;
    sortOrder?: number;
    children?: ChartTagTreeNode[];
}
export interface B30ChartTagResponse {
    data?: Record<string, Record<string, Record<string, number>>>;
    normalized?: Record<string, Record<string, Record<string, number>>>;
    support?: Record<string, Record<string, Record<string, number>>>;
    ballotCounts?: Record<string, Record<string, number>>;
    tree?: Record<string, Record<string, ChartTagTreeNode[]>>;
}
export interface B30TagSummary {
    name: string;
    rks: number;
    rawRks: number;
    votes: number;
    sampleCount: number;
    effectiveSampleSize: number;
    confidence: number;
    contributions: B30TagContribution[];
}
export interface B30TagContribution {
    songId: string;
    rank: allLevelKind;
    slot: string;
    rks: number;
    votes: number;
    voterCount: number;
    weight: number;
    confidence: number;
    share: number;
}
export interface B30TagCategoryGroup {
    name: string;
    tags: B30TagSummary[];
}
interface ChartTagEvidenceItem {
    name: string;
    votes: number;
    baseWeight: number;
    weight: number;
}
interface ChartTagEvidence {
    ballotCount: number;
    confidence: number;
    totalVotes: number;
    tags: ChartTagEvidenceItem[];
}
export declare function getB30AnalysisRecords(scores: ComputedB30Score[]): B30AnalysisRecord[];
export declare function resolveStrengthAnalysisThreshold(playerRks: number): number;
export declare function getStrengthAnalysisRecords(scores: ComputedB30Score[], playerRks: number): {
    threshold: number;
    records: B30AnalysisRecord[];
};
export declare function buildChartTagBatchRequest(records: B30AnalysisRecord[]): {
    song_id: idString;
    rank: levelKind[];
}[];
export declare function buildB30TagAnalysis(records: B30AnalysisRecord[], response: B30ChartTagResponse | null, minimumVotes?: number): {
    analysisMode: "threshold_pool";
    threshold: number;
    minimumChartVoters: number;
    minimumTagSamples: number;
    recordCount: number;
    totalVotes: number;
    minimumVotes: number;
    averageRks: number;
    tags: B30TagSummary[];
    tagGroups: B30TagCategoryGroup[];
    categories: {
        name: string;
        rks: number;
        votes: number;
        hasVotes: boolean;
    }[];
    radar: {
        categories: {
            pointX: number;
            pointY: number;
            labelX: number;
            labelY: number;
            anchor: string;
            displayRks: string;
            name: string;
            rks: number;
            votes: number;
            hasVotes: boolean;
            b30Peak?: number | null;
            normalizedRks?: number | null;
        }[];
        b30Points?: string | undefined;
        normalizedPoints?: string | undefined;
        missingPeak?: boolean | undefined;
        grids: string[];
        axes: {
            x: number;
            y: number;
        }[];
        points: string;
    };
    strong: B30TagSummary[];
    weak: B30TagSummary[];
    insufficient: boolean;
};
export declare function resolveChartTagEvidence(record: B30AnalysisRecord, response: B30ChartTagResponse | null): ChartTagEvidence | null;
export declare function buildTagCategoryGroups(tags: B30TagSummary[], response: B30ChartTagResponse | null): B30TagCategoryGroup[];
export declare function getCategoryTagWeight(category: ChartTagTreeNode, tagWeights: Map<string, number>): number;
export declare function buildTagRadar(categories: {
    name: string;
    rks: number;
    votes: number;
    hasVotes: boolean;
    b30Peak?: number | null;
    normalizedRks?: number | null;
}[], averageRks: number, percentage?: boolean): {
    categories: {
        pointX: number;
        pointY: number;
        labelX: number;
        labelY: number;
        anchor: string;
        displayRks: string;
        name: string;
        rks: number;
        votes: number;
        hasVotes: boolean;
        b30Peak?: number | null;
        normalizedRks?: number | null;
    }[];
    b30Points?: string | undefined;
    normalizedPoints?: string | undefined;
    missingPeak?: boolean | undefined;
    grids: string[];
    axes: {
        x: number;
        y: number;
    }[];
    points: string;
};
export {};
