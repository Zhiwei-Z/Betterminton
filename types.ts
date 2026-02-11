
export interface AnalysisFrame {
  timestamp: number;
  description: string;
  type: 'improvement' | 'good' | 'neutral';
  imageData?: string; // Base64 extracted from video
}

export interface ReferenceTechnique {
  id: string;
  title: string;
  description: string;
  videoUrl?: string;
  category: 'footwork' | 'stroke' | 'tactic';
}

export interface AnalysisResult {
  overallAssessment: string;
  footworkAnalysis: string;
  armMovementAnalysis: string;
  bodyRotationAnalysis: string;
  keyframes: AnalysisFrame[];
  recommendedReferenceIds: string[]; // IDs from the reference library
}

export enum AppState {
  IDLE = 'IDLE',
  UPLOADING = 'UPLOADING',
  ANALYZING = 'ANALYZING',
  RESULTS = 'RESULTS',
  ERROR = 'ERROR'
}

declare global {
  interface AIStudio {
    hasSelectedApiKey: () => Promise<boolean>;
    openSelectKey: () => Promise<void>;
  }

  interface Window {
    // Fix: Added readonly to match global environment declarations and satisfy identical modifier requirements
    readonly aistudio: AIStudio;
  }
}
