import { TronAIController } from "./types";
import { TronGame } from "./TronGame";
import { Direction } from "./types";

export interface Individual {
    ai: TronAIController;
    fitness: number;
    id: number;
}

export interface GenerationStats {
    generation: number;
    bestFitness: number;
    averageFitness: number;
    worstFitness: number;
    timestamp: number;
}

export interface GeneticAlgorithmConfig {
    populationSize: number;
    mutationRate: number;
    eliteCount: number; // Number of best individuals to keep unchanged
    tournamentSize: number; // For tournament selection
    gamesPerEvaluation: number; // Number of games to play for fitness evaluation
}

export const DEFAULT_GA_CONFIG: GeneticAlgorithmConfig = {
    populationSize: 50,
    mutationRate: 0.1,
    eliteCount: 5,
    tournamentSize: 5,
    gamesPerEvaluation: 3
};

/**
 * Genetic Algorithm for evolving Tron AI players
 */
export class GeneticAlgorithm {
    private population: Individual[];
    private generation: number = 0;
    private config: GeneticAlgorithmConfig;
    private nextId: number = 0;
    private stats: GenerationStats[] = [];

    constructor(
        initialPopulation: TronAIController[],
        config: Partial<GeneticAlgorithmConfig> = {}
    ) {
        this.config = { ...DEFAULT_GA_CONFIG, ...config };
        this.population = initialPopulation.map(ai => ({
            ai,
            fitness: 0,
            id: this.nextId++
        }));
    }

    /**
     * Evaluate fitness of all individuals in the population
     */
    public async evaluateFitness(
        onProgress?: (completed: number, total: number) => void
    ): Promise<void> {
        const total = this.population.length;

        for (let i = 0; i < this.population.length; i++) {
            const individual = this.population[i];
            individual.fitness = await this.evaluateIndividual(individual.ai);

            if (onProgress) {
                onProgress(i + 1, total);
            }
        }

        // Sort by fitness (descending)
        this.population.sort((a, b) => b.fitness - a.fitness);
    }

    /**
     * Evaluate a single AI by playing multiple games
     */
    private async evaluateIndividual(ai: TronAIController): Promise<number> {
        let totalFitness = 0;

        for (let gameNum = 0; gameNum < this.config.gamesPerEvaluation; gameNum++) {
            const fitness = this.playGame(ai);
            totalFitness += fitness;
        }

        return totalFitness / this.config.gamesPerEvaluation;
    }

    /**
     * Play a single game and return fitness score
     */
    private playGame(ai: TronAIController): number {
        const game = new TronGame({
            width: 400,
            height: 300,
            playerCount: 2,
            speed: 2
        });

        const aiPlayerId = 0;
        const opponentId = 1;

        // Simple opponent that goes straight or turns randomly
        const simpleOpponent = {
            decide: () => {
                return Math.random() < 0.95
                    ? game.getState().players[opponentId].direction
                    : Math.floor(Math.random() * 4) as Direction;
            }
        };

        let frame = 0;
        const maxFrames = 10000;

        while (!game.isOver() && frame < maxFrames) {
            const inputs = new Map<number, Direction>();

            // AI decision
            inputs.set(aiPlayerId, ai.decide(game.getState(), aiPlayerId));

            // Opponent decision
            inputs.set(opponentId, simpleOpponent.decide());

            game.update(inputs);
            frame++;
        }

        const state = game.getState();
        const aiPlayer = state.players[aiPlayerId];

        // Fitness = survival time + bonus for winning
        let fitness = aiPlayer.score;

        if (state.winner === aiPlayerId) {
            fitness += 1000; // Big bonus for winning
        }

        return fitness;
    }

    /**
     * Evolve to next generation
     */
    public evolve(): void {
        const newPopulation: Individual[] = [];

        // Elitism: Keep best individuals
        for (let i = 0; i < this.config.eliteCount && i < this.population.length; i++) {
            newPopulation.push({
                ai: this.population[i].ai.clone(),
                fitness: 0,
                id: this.nextId++
            });
        }

        // Create rest of population through selection, crossover, and mutation
        while (newPopulation.length < this.config.populationSize) {
            const parent1 = this.tournamentSelect();
            const parent2 = this.tournamentSelect();

            let child = parent1.ai.crossover(parent2.ai);
            child.mutate(this.config.mutationRate);

            newPopulation.push({
                ai: child,
                fitness: 0,
                id: this.nextId++
            });
        }

        this.population = newPopulation;
        this.generation++;
    }

    /**
     * Tournament selection
     */
    private tournamentSelect(): Individual {
        const tournament: Individual[] = [];

        for (let i = 0; i < this.config.tournamentSize; i++) {
            const randomIndex = Math.floor(Math.random() * this.population.length);
            tournament.push(this.population[randomIndex]);
        }

        // Return best from tournament
        return tournament.reduce((best, current) =>
            current.fitness > best.fitness ? current : best
        );
    }

    /**
     * Get current generation number
     */
    public getGeneration(): number {
        return this.generation;
    }

    /**
     * Get current population
     */
    public getPopulation(): Individual[] {
        return this.population;
    }

    /**
     * Get best individual
     */
    public getBest(): Individual {
        return this.population[0];
    }

    /**
     * Get statistics for current generation
     */
    public getStats(): GenerationStats {
        if (this.population.length === 0) {
            return {
                generation: this.generation,
                bestFitness: 0,
                averageFitness: 0,
                worstFitness: 0,
                timestamp: Date.now()
            };
        }

        const fitnesses = this.population.map(ind => ind.fitness);
        const stats: GenerationStats = {
            generation: this.generation,
            bestFitness: Math.max(...fitnesses),
            averageFitness: fitnesses.reduce((a, b) => a + b, 0) / fitnesses.length,
            worstFitness: Math.min(...fitnesses),
            timestamp: Date.now()
        };

        this.stats.push(stats);
        return stats;
    }

    /**
     * Get all historical stats
     */
    public getAllStats(): GenerationStats[] {
        return this.stats;
    }

    /**
     * Save best AI to JSON
     */
    public saveBest(): string {
        const best = this.getBest();
        return JSON.stringify({
            generation: this.generation,
            fitness: best.fitness,
            ai: best.ai.serialize()
        }, null, 2);
    }

    /**
     * Save entire population to JSON
     */
    public savePopulation(): string {
        return JSON.stringify({
            generation: this.generation,
            population: this.population.map(ind => ({
                id: ind.id,
                fitness: ind.fitness,
                ai: ind.ai.serialize()
            }))
        }, null, 2);
    }
}
