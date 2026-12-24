// 由 API 的 sync:tag-analysis 生成
import { z } from 'zod/v4';
import { buildB30TagAnalysis, type ComputedB30Score } from './b30TagAnalysis.js';
import { buildAllScoreAnalysis } from './b30TagAnalysisV2.js';
import { buildAllScoreAnalysisV3 } from './b30TagAnalysisV3.js';
export interface TagManifest {
    format: 1;
    version: string;
    generatedAt: string;
    bytes: number;
    sha256: string;
}
export declare const manifestSchema: z.ZodType<TagManifest>;
interface TagNode {
    name: string;
    sortOrder?: number;
    children: TagNode[];
}
type Vote = [name: string, mass: number, support: number, ...primary: number[]];
type Rank = 'EZ' | 'HD' | 'IN' | 'AT';
export interface TagSnapshot {
    analysisVersion: 'v1' | 'v2';
    tree: TagNode[];
    charts: [id: string, rank: Rank, ballots: number, votes: Vote[]][];
}
export declare function compactTagTree(nodes: TagSnapshot['tree']): TagSnapshot['tree'];
export declare const snapshotSchema: z.ZodType<TagSnapshot>;
type Score = ComputedB30Score & {
    difficulty: number;
    acc: number;
};
type Analysis = ReturnType<typeof buildB30TagAnalysis | typeof buildAllScoreAnalysis | typeof buildAllScoreAnalysisV3>;
export declare function createTagAnalyzer(snapshot: TagSnapshot, algorithm?: 'v3'): (scores: Score[], rks: number) => Analysis;
export {};
