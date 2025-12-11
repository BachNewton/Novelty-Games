// Main thread coordinator for parallel Snake AI training

import { NeuralNetwork, NeuralNetworkWeights, serializeWeights } from '../NeuralNetwork';
import { Direction, Position } from '../types';
import {
    MainToWorkerMessage,
    WorkerToMainMessage,
    SerializedExperience,
    TrainingConfig,
    ParallelTrainingStats,
    WorkerStats
} from '../workers/WorkerMessages';
import { spawnTrainingWorker, cleanupWorker } from '../workers/SnakeTrainingWorker';
import { DEFAULT_TRAINING_CONFIG, COORDINATOR_CONFIG, NETWORK_CONFIG } from './ParallelTrainingConfig';

// Experience with priority for replay buffer
interface Experience {
    state: number[];
    action: number;
    reward: number;
    nextState: number[] | null;
    done: boolean;
    priority: number;
}

// Ring buffer for O(1) insertions
class RingBuffer<T> {
    private buffer: (T | undefined)[];
    private head: number = 0;
    private _size: number = 0;
    private capacity: number;

    constructor(capacity: number) {
        this.capacity = capacity;
        this.buffer = new Array(capacity);
    }

    push(item: T): void {
        this.buffer[this.head] = item;
        this.head = (this.head + 1) % this.capacity;
        if (this._size < this.capacity) {
            this._size++;
        }
    }

    get(index: number): T {
        if (index >= this._size) {
            throw new Error(`Index ${index} out of bounds (size: ${this._size})`);
        }
        const start = this._size < this.capacity ? 0 : this.head;
        const actualIndex = (start + index) % this.capacity;
        return this.buffer[actualIndex] as T;
    }

    set(index: number, item: T): void {
        if (index >= this._size) {
            throw new Error(`Index ${index} out of bounds (size: ${this._size})`);
        }
        const start = this._size < this.capacity ? 0 : this.head;
        const actualIndex = (start + index) % this.capacity;
        this.buffer[actualIndex] = item;
    }

    get size(): number {
        return this._size;
    }

    clear(): void {
        this.buffer = new Array(this.capacity);
        this.head = 0;
        this._size = 0;
    }

    *[Symbol.iterator](): Iterator<T> {
        const start = this._size < this.capacity ? 0 : this.head;
        for (let i = 0; i < this._size; i++) {
            yield this.buffer[(start + i) % this.capacity] as T;
        }
    }
}

export interface SnakeTrainingCoordinator {
    start(): void;
    stop(): void;
    pause(): void;
    resume(): void;
    getStats(): ParallelTrainingStats;
    getWeights(): { network: NeuralNetworkWeights; target: NeuralNetworkWeights };
    setWeights(weights: { network: NeuralNetworkWeights; target: NeuralNetworkWeights }): void;
    getExplorationRate(): number;
    setExplorationRate(rate: number): void;
    isRunning(): boolean;
    isPaused(): boolean;
    onPreviewReady: ((moveHistory: Direction[], foodHistory: Position[], score: number) => void) | null;
}

export function createSnakeTrainingCoordinator(
    onStatsUpdate: (stats: ParallelTrainingStats) => void,
    initialWeights?: { network: NeuralNetworkWeights; target: NeuralNetworkWeights }
): SnakeTrainingCoordinator {
    // Determine worker count
    const workerCount = navigator.hardwareConcurrency || 4;

    // Neural networks
    let network: NeuralNetwork;
    let targetNetwork: NeuralNetwork;

    if (initialWeights) {
        network = new NeuralNetwork(
            NETWORK_CONFIG.inputSize,
            NETWORK_CONFIG.hiddenSize,
            NETWORK_CONFIG.hidden2Size,
            NETWORK_CONFIG.outputSize,
            initialWeights.network
        );
        targetNetwork = new NeuralNetwork(
            NETWORK_CONFIG.inputSize,
            NETWORK_CONFIG.hiddenSize,
            NETWORK_CONFIG.hidden2Size,
            NETWORK_CONFIG.outputSize,
            initialWeights.target
        );
    } else {
        network = new NeuralNetwork(
            NETWORK_CONFIG.inputSize,
            NETWORK_CONFIG.hiddenSize,
            NETWORK_CONFIG.hidden2Size,
            NETWORK_CONFIG.outputSize
        );
        targetNetwork = new NeuralNetwork(
            NETWORK_CONFIG.inputSize,
            NETWORK_CONFIG.hiddenSize,
            NETWORK_CONFIG.hidden2Size,
            NETWORK_CONFIG.outputSize
        );
        targetNetwork.copyWeightsFrom(network);
    }

    // State
    const workers: Worker[] = [];
    const workerStats: Map<number, WorkerStats> = new Map();
    const replayBuffer = new RingBuffer<Experience>(COORDINATOR_CONFIG.replayBufferSize);
    let isTraining = false;
    let isPausedState = false;
    let totalGamesPlayed = 0;
    let bestScore = 0;
    let explorationRate = DEFAULT_TRAINING_CONFIG.explorationRate;
    let readyWorkers = 0;
    let statsInterval: number | null = null;

    // Preview replay state
    let onPreviewReady: ((moveHistory: Direction[], foodHistory: Position[], score: number) => void) | null = null;

    // Priority replay helpers
    const minPriority = 0.01;
    const priorityAlpha = 0.6;

    function getMaxPriority(): number {
        let max = 1.0;
        for (const exp of replayBuffer) {
            if (exp.priority > max) max = exp.priority;
        }
        return max;
    }

    // Handle incoming worker messages
    function handleWorkerMessage(workerId: number, msg: WorkerToMainMessage): void {
        switch (msg.type) {
            case 'READY':
                readyWorkers++;
                if (readyWorkers === workerCount && isTraining) {
                    startAllWorkers();
                }
                break;

            case 'EXPERIENCES':
                processExperiences(msg.experiences);
                break;

            case 'GAME_COMPLETED':
                totalGamesPlayed++;

                // Check for preview replay BEFORE updating bestScore
                // Only trigger if this is a new high score (not just tied), score > 0, and we have history
                const isNewHighScore = msg.score > bestScore && msg.score > 0;

                if (msg.score > bestScore) {
                    bestScore = msg.score;
                }

                // Trigger preview replay for new high scores with move history
                if (isNewHighScore && msg.moveHistory && msg.foodHistory && onPreviewReady) {
                    pauseAllWorkers();
                    onPreviewReady(msg.moveHistory, msg.foodHistory, msg.score);
                }

                // Update target network periodically
                if (totalGamesPlayed % COORDINATOR_CONFIG.targetUpdateFrequency === 0) {
                    targetNetwork.copyWeightsFrom(network);
                }
                break;

            case 'REQUEST_WEIGHTS':
                sendWeightsToWorker(workerId);
                break;

            case 'STATS_UPDATE':
                workerStats.set(workerId, msg.stats);
                break;

            case 'ERROR':
                console.error(`Worker ${workerId} error:`, msg.error);
                break;
        }
    }

    function processExperiences(experiences: SerializedExperience[]): void {
        const maxPriority = getMaxPriority();

        for (const exp of experiences) {
            replayBuffer.push({
                ...exp,
                priority: maxPriority
            });
        }

        // Train after receiving experiences
        if (replayBuffer.size >= COORDINATOR_CONFIG.trainingBatchSize) {
            for (let i = 0; i < COORDINATOR_CONFIG.trainingsPerBatch; i++) {
                trainExperienceReplay();
            }
        }
    }

    function trainExperienceReplay(): void {
        if (replayBuffer.size < COORDINATOR_CONFIG.trainingBatchSize) return;

        // Calculate sampling probabilities
        const priorities: number[] = [];
        let totalPriority = 0;
        for (const exp of replayBuffer) {
            const p = Math.pow(exp.priority, priorityAlpha);
            priorities.push(p);
            totalPriority += p;
        }
        const probabilities = priorities.map(p => p / totalPriority);

        const trainingBatch: { input: number[]; target: number[]; index: number; tdError: number }[] = [];

        // Sample batch using priorities
        for (let i = 0; i < COORDINATOR_CONFIG.trainingBatchSize; i++) {
            let rand = Math.random();
            let index = 0;
            let cumProb = probabilities[0];

            while (rand > cumProb && index < replayBuffer.size - 1) {
                index++;
                cumProb += probabilities[index];
            }

            const exp = replayBuffer.get(index);
            const currentQ = network.forward(exp.state);
            const targetQ = [...currentQ];

            let tdError = 0;
            if (exp.done) {
                tdError = Math.abs(exp.reward - currentQ[exp.action]);
                targetQ[exp.action] = exp.reward;
            } else if (exp.nextState) {
                const nextQ = targetNetwork.forward(exp.nextState);
                const maxNextQ = Math.max(...nextQ);
                const targetValue = exp.reward + DEFAULT_TRAINING_CONFIG.discountFactor * maxNextQ;
                tdError = Math.abs(targetValue - currentQ[exp.action]);
                targetQ[exp.action] = targetValue;
            }

            trainingBatch.push({ input: exp.state, target: targetQ, index, tdError });
        }

        // Update priorities
        for (const batch of trainingBatch) {
            const exp = replayBuffer.get(batch.index);
            exp.priority = Math.abs(batch.tdError) + minPriority;
            replayBuffer.set(batch.index, exp);
        }

        // Train network
        network.trainBatch(
            trainingBatch.map(b => ({ input: b.input, target: b.target })),
            COORDINATOR_CONFIG.learningRate
        );
    }

    function sendWeightsToWorker(workerId: number): void {
        const worker = workers[workerId];
        if (!worker) return;

        try {
            const msg: MainToWorkerMessage = {
                type: 'UPDATE_WEIGHTS',
                weights: serializeWeights(network.getWeights()),
                targetWeights: serializeWeights(targetNetwork.getWeights()),
                explorationRate
            };
            worker.postMessage(msg);
        } catch (err) {
            console.error(`[Coordinator] Error sending weights to worker ${workerId}:`, err);
        }
    }

    function broadcastToWorkers(msg: MainToWorkerMessage): void {
        for (const worker of workers) {
            worker.postMessage(msg);
        }
    }

    function startAllWorkers(): void {
        broadcastToWorkers({ type: 'START_TRAINING' });
    }

    function pauseAllWorkers(): void {
        isPausedState = true;
        broadcastToWorkers({ type: 'PAUSE_TRAINING' });
    }

    function resumeAllWorkers(): void {
        isPausedState = false;
        broadcastToWorkers({ type: 'RESUME_TRAINING' });
    }

    function stopAllWorkers(): void {
        broadcastToWorkers({ type: 'STOP_TRAINING' });
    }

    function updateStats(): void {
        const allWorkerStats: WorkerStats[] = [];
        let totalGps = 0;
        let avgScore = 0;
        let totalWorkerGames = 0;

        for (let i = 0; i < workerCount; i++) {
            const stats = workerStats.get(i) || {
                gamesPlayed: 0,
                totalScore: 0,
                bestScore: 0,
                gamesPerSecond: 0
            };
            allWorkerStats.push(stats);
            totalGps += stats.gamesPerSecond;
            totalWorkerGames += stats.gamesPlayed;
            avgScore += stats.totalScore;
        }

        if (totalWorkerGames > 0) {
            avgScore = avgScore / totalWorkerGames;
        }

        onStatsUpdate({
            workerCount,
            activeWorkers: readyWorkers,
            totalGamesPlayed,
            gamesPerSecond: totalGps,
            experiencesInBuffer: replayBuffer.size,
            bestScore,
            averageScore: avgScore,
            explorationRate,
            workerStats: allWorkerStats,
            isTraining,
            isPaused: isPausedState
        });
    }

    function spawnWorkers(): void {
        for (let i = 0; i < workerCount; i++) {
            try {
                const worker = spawnTrainingWorker();
                const workerId = i;

                worker.onmessage = (e: MessageEvent<WorkerToMainMessage>) => {
                    handleWorkerMessage(workerId, e.data);
                };

                worker.onerror = (e: ErrorEvent) => {
                    console.error(`[Coordinator] Worker ${workerId} error:`, e.message, e);
                };

                workers.push(worker);
            } catch (err) {
                console.error(`[Coordinator] Failed to spawn worker ${i}:`, err);
            }
        }
    }

    function initializeWorkers(): void {
        const config: TrainingConfig = {
            ...DEFAULT_TRAINING_CONFIG,
            explorationRate
        };

        const serializedWeights = serializeWeights(network.getWeights());
        const serializedTargetWeights = serializeWeights(targetNetwork.getWeights());

        for (let i = 0; i < workers.length; i++) {
            const msg: MainToWorkerMessage = {
                type: 'INIT',
                workerId: i,
                weights: serializedWeights,
                targetWeights: serializedTargetWeights,
                config
            };
            workers[i].postMessage(msg);
        }
    }

    function cleanupAllWorkers(): void {
        for (const worker of workers) {
            cleanupWorker(worker);
        }
        workers.length = 0;
        readyWorkers = 0;
    }

    // Public interface
    return {
        start(): void {
            if (isTraining) return;

            isTraining = true;
            isPausedState = false;
            readyWorkers = 0;

            spawnWorkers();
            initializeWorkers();

            // Start stats update interval
            statsInterval = window.setInterval(updateStats, COORDINATOR_CONFIG.statsUpdateInterval);
            updateStats();
        },

        stop(): void {
            if (!isTraining) return;

            isTraining = false;
            isPausedState = false;

            stopAllWorkers();
            cleanupAllWorkers();

            if (statsInterval !== null) {
                clearInterval(statsInterval);
                statsInterval = null;
            }

            workerStats.clear();
        },

        pause(): void {
            if (!isTraining || isPausedState) return;
            pauseAllWorkers();
        },

        resume(): void {
            if (!isTraining || !isPausedState) return;
            resumeAllWorkers();
        },

        getStats(): ParallelTrainingStats {
            const allWorkerStats: WorkerStats[] = [];
            let totalGps = 0;
            let avgScore = 0;
            let totalWorkerGames = 0;

            for (let i = 0; i < workerCount; i++) {
                const stats = workerStats.get(i) || {
                    gamesPlayed: 0,
                    totalScore: 0,
                    bestScore: 0,
                    gamesPerSecond: 0
                };
                allWorkerStats.push(stats);
                totalGps += stats.gamesPerSecond;
                totalWorkerGames += stats.gamesPlayed;
                avgScore += stats.totalScore;
            }

            if (totalWorkerGames > 0) {
                avgScore = avgScore / totalWorkerGames;
            }

            return {
                workerCount,
                activeWorkers: readyWorkers,
                totalGamesPlayed,
                gamesPerSecond: totalGps,
                experiencesInBuffer: replayBuffer.size,
                bestScore,
                averageScore: avgScore,
                explorationRate,
                workerStats: allWorkerStats,
                isTraining,
                isPaused: isPausedState
            };
        },

        getWeights(): { network: NeuralNetworkWeights; target: NeuralNetworkWeights } {
            return {
                network: network.getWeights(),
                target: targetNetwork.getWeights()
            };
        },

        setWeights(weights: { network: NeuralNetworkWeights; target: NeuralNetworkWeights }): void {
            network.setWeights(weights.network);
            targetNetwork.setWeights(weights.target);

            // Broadcast to all workers
            if (isTraining) {
                const serializedWeights = serializeWeights(weights.network);
                const serializedTargetWeights = serializeWeights(weights.target);

                for (let i = 0; i < workers.length; i++) {
                    const msg: MainToWorkerMessage = {
                        type: 'UPDATE_WEIGHTS',
                        weights: serializedWeights,
                        targetWeights: serializedTargetWeights,
                        explorationRate
                    };
                    workers[i].postMessage(msg);
                }
            }
        },

        getExplorationRate(): number {
            return explorationRate;
        },

        setExplorationRate(rate: number): void {
            explorationRate = rate;
        },

        isRunning(): boolean {
            return isTraining;
        },

        isPaused(): boolean {
            return isPausedState;
        },

        get onPreviewReady() {
            return onPreviewReady;
        },

        set onPreviewReady(callback: ((moveHistory: Direction[], foodHistory: Position[], score: number) => void) | null) {
            onPreviewReady = callback;
        }
    };
}
