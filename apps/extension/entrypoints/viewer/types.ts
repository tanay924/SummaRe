import type {
  AnalysisProgressStage,
  AnalysisTelemetry,
  PaperAnalysis,
} from '@research-skimmer/schemas';
import type { AnalysisScope } from '@research-skimmer/shared';
import type { LocalOcrProgress } from './localOcr';

export type ClaimCategory = 'OVERVIEW' | 'METHOD' | 'RESULT' | 'LIMITATION' | 'CONTEXT';

export type EvidenceTarget = {
  ids: string[];
  category: ClaimCategory;
};

export type EvidenceSource = {
  id: string;
  text: string;
  pageIndex: number;
  pageLabel?: string;
};

export type AnalysisState =
  | { status: 'idle' }
  | {
      status: 'loading';
      stage: 'LOCAL_OCR';
      ocrProgress: LocalOcrProgress;
    }
  | {
      status: 'loading';
      stage: 'CHECKING_CACHE' | 'CONNECTING' | AnalysisProgressStage;
    }
  | {
      status: 'complete';
      analysis: PaperAnalysis;
      source: 'cache' | 'live';
      scope: AnalysisScope;
      telemetry?: AnalysisTelemetry;
    }
  | { status: 'error'; message: string };

export type AnalysisServiceState =
  | { status: 'checking' }
  | {
      status: 'ready';
      provider: string;
      analysisMode: 'live' | 'demo';
      analysisRevision: string;
    }
  | { status: 'unavailable' };
