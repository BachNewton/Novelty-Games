// Configuration constants for parallel Snake AI training

import { TrainingConfig } from '../workers/WorkerMessages';

// Default training configuration
export const DEFAULT_TRAINING_CONFIG: TrainingConfig = {
    experienceBatchSize: 100,     // Send experiences to main thread every N experiences
    weightSyncInterval: 10,       // Request fresh weights every N games
    explorationRate: 0.3,         // Initial exploration rate (epsilon)
    explorationDecay: 0.997,      // Multiply exploration rate by this after each game
    minExplorationRate: 0.05,     // Minimum exploration rate
    discountFactor: 0.95          // Discount factor for future rewards (gamma)
};

// Coordinator configuration
export const COORDINATOR_CONFIG = {
    replayBufferSize: 10000,      // Maximum experiences in replay buffer
    trainingBatchSize: 64,        // Number of experiences per training batch
    trainingsPerBatch: 10,        // Number of training iterations per received batch
    targetUpdateFrequency: 100,   // Update target network every N total games
    statsUpdateInterval: 1000,    // Update stats display every N milliseconds
    learningRate: 0.001           // Neural network learning rate
};

// Neural network architecture (must match SnakeAI.ts)
export const NETWORK_CONFIG = {
    inputSize: 31,                // 8 directions * 3 features + 2 tail + 4 direction + 1 length
    hiddenSize: 96,               // First hidden layer size
    hidden2Size: 48,              // Second hidden layer size
    outputSize: 4                 // UP, DOWN, LEFT, RIGHT
};

// Game configuration (must match types.ts)
export const GAME_CONFIG = {
    gridSize: 20,
    initialSnakeLength: 3,
    pointsPerFood: 1
};
