// Message types for Web Worker communication in parallel Snake AI training

import { Direction, Position } from '../types';

// Serialized experience for worker-to-main transfer
export interface SerializedExperience {
    state: number[];
    action: number;
    reward: number;
    nextState: number[] | null;
    done: boolean;
}

// Training configuration shared between main thread and workers
export interface TrainingConfig {
    experienceBatchSize: number;
    weightSyncInterval: number;
    explorationRate: number;
    explorationDecay: number;
    minExplorationRate: number;
    discountFactor: number;
}

// Serialized neural network weights for transfer
export interface SerializedWeights {
    inputToHidden: number[][];
    hiddenBias: number[];
    hiddenToHidden2: number[][];
    hidden2Bias: number[];
    hidden2ToOutput: number[][];
    outputBias: number[];
}

// Main thread -> Worker messages
export type MainToWorkerMessage =
    | { type: 'INIT'; workerId: number; weights: SerializedWeights; targetWeights: SerializedWeights; config: TrainingConfig }
    | { type: 'UPDATE_WEIGHTS'; weights: SerializedWeights; targetWeights: SerializedWeights; explorationRate: number }
    | { type: 'START_TRAINING' }
    | { type: 'PAUSE_TRAINING' }
    | { type: 'RESUME_TRAINING' }
    | { type: 'STOP_TRAINING' };

// Worker -> Main thread messages
export type WorkerToMainMessage =
    | { type: 'READY'; workerId: number }
    | { type: 'EXPERIENCES'; workerId: number; experiences: SerializedExperience[] }
    | { type: 'GAME_COMPLETED'; workerId: number; score: number; steps: number; moveHistory?: Direction[]; foodHistory?: Position[] }
    | { type: 'REQUEST_WEIGHTS'; workerId: number; gamesCompleted: number }
    | { type: 'STATS_UPDATE'; workerId: number; stats: WorkerStats }
    | { type: 'ERROR'; workerId: number; error: string };

// Per-worker statistics
export interface WorkerStats {
    gamesPlayed: number;
    totalScore: number;
    bestScore: number;
    gamesPerSecond: number;
}

// Aggregate statistics for parallel training
export interface ParallelTrainingStats {
    workerCount: number;
    activeWorkers: number;
    totalGamesPlayed: number;
    gamesPerSecond: number;
    experiencesInBuffer: number;
    bestScore: number;
    averageScore: number;
    explorationRate: number;
    workerStats: WorkerStats[];
    isTraining: boolean;
    isPaused: boolean;
}
