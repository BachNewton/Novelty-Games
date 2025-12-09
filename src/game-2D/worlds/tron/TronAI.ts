import { Direction, TronGameState, TronAIController, PlayerStatus } from "./types";

/**
 * Simple neural network for Tron AI
 * Uses sensor inputs to decide which direction to turn
 */
export class NeuralNetworkAI implements TronAIController {
    private weights: number[][][];
    private biases: number[][];
    private readonly inputSize: number = 8; // 8 directional sensors
    private readonly hiddenSize: number = 12;
    private readonly outputSize: number = 4; // 4 directions

    constructor(weights?: number[][][], biases?: number[][]) {
        if (weights && biases) {
            this.weights = weights;
            this.biases = biases;
        } else {
            this.weights = [
                this.randomMatrix(this.inputSize, this.hiddenSize),
                this.randomMatrix(this.hiddenSize, this.outputSize)
            ];
            this.biases = [
                this.randomArray(this.hiddenSize),
                this.randomArray(this.outputSize)
            ];
        }
    }

    private randomMatrix(rows: number, cols: number): number[][] {
        const matrix: number[][] = [];
        for (let i = 0; i < rows; i++) {
            matrix[i] = [];
            for (let j = 0; j < cols; j++) {
                matrix[i][j] = Math.random() * 2 - 1; // [-1, 1]
            }
        }
        return matrix;
    }

    private randomArray(size: number): number[] {
        const arr: number[] = [];
        for (let i = 0; i < size; i++) {
            arr[i] = Math.random() * 2 - 1;
        }
        return arr;
    }

    /**
     * Get sensor inputs for the player
     * Returns distances to obstacles in 8 directions (normalized 0-1)
     */
    private getSensorInputs(gameState: TronGameState, playerId: number): number[] {
        const player = gameState.players.find(p => p.id === playerId);
        if (!player) return new Array(8).fill(0);

        const sensors: number[] = [];
        const angles = [0, 45, 90, 135, 180, 225, 270, 315]; // 8 directions
        const maxDistance = Math.max(gameState.width, gameState.height);

        for (const angle of angles) {
            const distance = this.raycast(gameState, player.position, angle, maxDistance);
            sensors.push(distance / maxDistance); // Normalize to 0-1
        }

        return sensors;
    }

    /**
     * Raycast from position at given angle to find nearest obstacle
     */
    private raycast(
        gameState: TronGameState,
        start: { x: number; y: number },
        angleDegrees: number,
        maxDistance: number
    ): number {
        const angleRad = (angleDegrees * Math.PI) / 180;
        const dx = Math.cos(angleRad);
        const dy = Math.sin(angleRad);
        const step = 5; // Check every 5 pixels

        for (let dist = step; dist < maxDistance; dist += step) {
            const x = start.x + dx * dist;
            const y = start.y + dy * dist;

            // Check wall collision
            if (x < 0 || x >= gameState.width || y < 0 || y >= gameState.height) {
                return dist;
            }

            // Check trail collision
            for (const player of gameState.players) {
                for (const segment of player.trail) {
                    if (Math.abs(segment.x - x) < 5 && Math.abs(segment.y - y) < 5) {
                        return dist;
                    }
                }
            }
        }

        return maxDistance;
    }

    /**
     * Forward pass through neural network
     */
    private forward(inputs: number[]): number[] {
        // Input -> Hidden
        let layer = inputs;
        for (let l = 0; l < this.weights.length; l++) {
            const nextLayer: number[] = [];
            for (let j = 0; j < this.weights[l][0].length; j++) {
                let sum = this.biases[l][j];
                for (let i = 0; i < layer.length; i++) {
                    sum += layer[i] * this.weights[l][i][j];
                }
                nextLayer[j] = this.activate(sum);
            }
            layer = nextLayer;
        }
        return layer;
    }

    /**
     * Activation function (tanh)
     */
    private activate(x: number): number {
        return Math.tanh(x);
    }

    /**
     * Decide which direction to move
     */
    public decide(gameState: TronGameState, playerId: number): Direction {
        const player = gameState.players.find(p => p.id === playerId);
        if (!player || player.status !== PlayerStatus.ALIVE) {
            return player?.direction || Direction.RIGHT;
        }

        const inputs = this.getSensorInputs(gameState, playerId);
        const outputs = this.forward(inputs);

        // Find highest output (but prevent 180-degree turns)
        const validDirections = this.getValidDirections(player.direction);
        let bestDirection = player.direction;
        let bestValue = -Infinity;

        for (const dir of validDirections) {
            if (outputs[dir] > bestValue) {
                bestValue = outputs[dir];
                bestDirection = dir;
            }
        }

        return bestDirection;
    }

    private getValidDirections(currentDirection: Direction): Direction[] {
        // Can't turn 180 degrees
        switch (currentDirection) {
            case Direction.UP:
                return [Direction.UP, Direction.LEFT, Direction.RIGHT];
            case Direction.DOWN:
                return [Direction.DOWN, Direction.LEFT, Direction.RIGHT];
            case Direction.LEFT:
                return [Direction.LEFT, Direction.UP, Direction.DOWN];
            case Direction.RIGHT:
                return [Direction.RIGHT, Direction.UP, Direction.DOWN];
            default:
                return [Direction.UP, Direction.DOWN, Direction.LEFT, Direction.RIGHT];
        }
    }

    /**
     * Clone this AI
     */
    public clone(): TronAIController {
        const weightsCopy = this.weights.map(layer =>
            layer.map(row => [...row])
        );
        const biasesCopy = this.biases.map(layer => [...layer]);
        return new NeuralNetworkAI(weightsCopy, biasesCopy);
    }

    /**
     * Mutate weights and biases
     */
    public mutate(rate: number): void {
        for (let l = 0; l < this.weights.length; l++) {
            for (let i = 0; i < this.weights[l].length; i++) {
                for (let j = 0; j < this.weights[l][i].length; j++) {
                    if (Math.random() < rate) {
                        this.weights[l][i][j] += (Math.random() * 2 - 1) * 0.5;
                        this.weights[l][i][j] = Math.max(-2, Math.min(2, this.weights[l][i][j]));
                    }
                }
            }
            for (let i = 0; i < this.biases[l].length; i++) {
                if (Math.random() < rate) {
                    this.biases[l][i] += (Math.random() * 2 - 1) * 0.5;
                    this.biases[l][i] = Math.max(-2, Math.min(2, this.biases[l][i]));
                }
            }
        }
    }

    /**
     * Crossover with another AI (creates child)
     */
    public crossover(other: TronAIController): TronAIController {
        if (!(other instanceof NeuralNetworkAI)) {
            return this.clone();
        }

        const childWeights = this.weights.map((layer, l) =>
            layer.map((row, i) =>
                row.map((weight, j) =>
                    Math.random() < 0.5 ? weight : other.weights[l][i][j]
                )
            )
        );

        const childBiases = this.biases.map((layer, l) =>
            layer.map((bias, i) =>
                Math.random() < 0.5 ? bias : other.biases[l][i]
            )
        );

        return new NeuralNetworkAI(childWeights, childBiases);
    }

    /**
     * Serialize to JSON
     */
    public serialize(): any {
        return {
            weights: this.weights,
            biases: this.biases
        };
    }

    /**
     * Deserialize from JSON
     */
    public static deserialize(data: any): NeuralNetworkAI {
        return new NeuralNetworkAI(data.weights, data.biases);
    }
}
