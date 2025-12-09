import { GeneticAlgorithm, DEFAULT_GA_CONFIG, GeneticAlgorithmConfig, GenerationStats } from "./GeneticAlgorithm";
import { NeuralNetworkAI } from "./TronAI";
import { TronAIController } from "./types";

export interface TrainingConfig {
    generations: number;
    populationSize: number;
    mutationRate: number;
    eliteCount: number;
    saveInterval: number; // Save best AI every N generations
}

export const DEFAULT_TRAINING_CONFIG: TrainingConfig = {
    generations: 100,
    populationSize: 50,
    mutationRate: 0.1,
    eliteCount: 5,
    saveInterval: 10
};

export interface TrainingCallbacks {
    onGenerationComplete?: (generation: number, stats: GenerationStats) => void;
    onTrainingComplete?: (finalStats: GenerationStats) => void;
    onProgress?: (generation: number, totalGenerations: number) => void;
    onSave?: (generation: number, aiData: string) => void;
}

/**
 * Headless training mode - runs as fast as possible without rendering
 */
export class TrainingMode {
    private ga: GeneticAlgorithm;
    private config: TrainingConfig;
    private isRunning: boolean = false;
    private shouldStop: boolean = false;

    constructor(
        config: Partial<TrainingConfig> = {},
        gaConfig: Partial<GeneticAlgorithmConfig> = {}
    ) {
        this.config = { ...DEFAULT_TRAINING_CONFIG, ...config };

        // Initialize population with random neural networks
        const initialPopulation: TronAIController[] = [];
        for (let i = 0; i < this.config.populationSize; i++) {
            initialPopulation.push(new NeuralNetworkAI());
        }

        this.ga = new GeneticAlgorithm(initialPopulation, {
            ...DEFAULT_GA_CONFIG,
            ...gaConfig,
            populationSize: this.config.populationSize,
            mutationRate: this.config.mutationRate,
            eliteCount: this.config.eliteCount
        });
    }

    /**
     * Run training synchronously (blocking)
     */
    public async train(callbacks: TrainingCallbacks = {}): Promise<void> {
        this.isRunning = true;
        this.shouldStop = false;

        console.log(`Starting training for ${this.config.generations} generations...`);
        console.log(`Population size: ${this.config.populationSize}`);
        console.log(`Mutation rate: ${this.config.mutationRate}`);

        for (let gen = 0; gen < this.config.generations; gen++) {
            if (this.shouldStop) {
                console.log('Training stopped by user');
                break;
            }

            const startTime = Date.now();

            // Evaluate fitness
            await this.ga.evaluateFitness();

            // Get stats
            const stats = this.ga.getStats();
            const elapsed = Date.now() - startTime;

            console.log(
                `Gen ${gen + 1}/${this.config.generations} | ` +
                `Best: ${stats.bestFitness.toFixed(2)} | ` +
                `Avg: ${stats.averageFitness.toFixed(2)} | ` +
                `Time: ${elapsed}ms`
            );

            // Callbacks
            if (callbacks.onGenerationComplete) {
                callbacks.onGenerationComplete(gen + 1, stats);
            }

            if (callbacks.onProgress) {
                callbacks.onProgress(gen + 1, this.config.generations);
            }

            // Save best AI periodically
            if ((gen + 1) % this.config.saveInterval === 0 && callbacks.onSave) {
                const aiData = this.ga.saveBest();
                callbacks.onSave(gen + 1, aiData);
            }

            // Evolve to next generation (except on last generation)
            if (gen < this.config.generations - 1) {
                this.ga.evolve();
            }
        }

        // Final stats
        const finalStats = this.ga.getStats();
        console.log('Training complete!');
        console.log(`Final best fitness: ${finalStats.bestFitness.toFixed(2)}`);

        if (callbacks.onTrainingComplete) {
            callbacks.onTrainingComplete(finalStats);
        }

        this.isRunning = false;
    }

    /**
     * Stop training
     */
    public stop(): void {
        this.shouldStop = true;
    }

    /**
     * Check if training is running
     */
    public isTrainingRunning(): boolean {
        return this.isRunning;
    }

    /**
     * Get the genetic algorithm instance
     */
    public getGeneticAlgorithm(): GeneticAlgorithm {
        return this.ga;
    }

    /**
     * Get best AI from current population
     */
    public getBestAI(): TronAIController {
        return this.ga.getBest().ai;
    }

    /**
     * Export best AI as JSON
     */
    public exportBestAI(): string {
        return this.ga.saveBest();
    }

    /**
     * Export all stats as JSON
     */
    public exportStats(): string {
        return JSON.stringify(this.ga.getAllStats(), null, 2);
    }

    /**
     * Load AI from JSON
     */
    public static loadAI(jsonData: string): NeuralNetworkAI {
        const data = JSON.parse(jsonData);
        return NeuralNetworkAI.deserialize(data.ai);
    }
}

/**
 * Run training from command line (for Node.js)
 */
export async function runTrainingCLI(config: Partial<TrainingConfig> = {}): Promise<void> {
    const trainer = new TrainingMode(config);

    await trainer.train({
        onGenerationComplete: (gen, stats) => {
            // Log progress
        },
        onSave: (gen, aiData) => {
            console.log(`Saved best AI at generation ${gen}`);
        },
        onTrainingComplete: (stats) => {
            const bestAI = trainer.exportBestAI();
            console.log('Best AI:', bestAI);
        }
    });
}
