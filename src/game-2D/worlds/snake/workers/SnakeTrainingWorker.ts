// Snake AI Training Web Worker
// This file generates the worker code as a blob URL since Create React App
// doesn't easily support external worker files.
//
// Note: The imports below are not used directly in this file because
// the worker code is generated as a string. They exist for documentation
// purposes to show what types are used inside the worker.

// Generate the worker code as a string
// All dependencies must be inlined since workers can't import from the main bundle
function getWorkerCode(): string {
    return `
// ============================================
// INLINED TYPES
// ============================================

const Direction = {
    UP: 'UP',
    DOWN: 'DOWN',
    LEFT: 'LEFT',
    RIGHT: 'RIGHT'
};

// ============================================
// INLINED NEURAL NETWORK
// ============================================

class NeuralNetwork {
    constructor(inputSize, hiddenSize, hidden2Size, outputSize, weights) {
        this.inputSize = inputSize;
        this.hiddenSize = hiddenSize;
        this.hidden2Size = hidden2Size;
        this.outputSize = outputSize;

        if (weights) {
            this.weights = this.deserializeWeights(weights);
        } else {
            this.weights = this.initializeWeights();
        }
    }

    deserializeWeights(serialized) {
        return {
            inputToHidden: serialized.inputToHidden.map(row => new Float32Array(row)),
            hiddenBias: new Float32Array(serialized.hiddenBias),
            hiddenToHidden2: serialized.hiddenToHidden2.map(row => new Float32Array(row)),
            hidden2Bias: new Float32Array(serialized.hidden2Bias),
            hidden2ToOutput: serialized.hidden2ToOutput.map(row => new Float32Array(row)),
            outputBias: new Float32Array(serialized.outputBias)
        };
    }

    initializeWeights() {
        const inputToHidden = [];
        const scale1 = Math.sqrt(2 / this.inputSize);
        for (let i = 0; i < this.hiddenSize; i++) {
            inputToHidden[i] = new Float32Array(this.inputSize);
            for (let j = 0; j < this.inputSize; j++) {
                inputToHidden[i][j] = (Math.random() * 2 - 1) * scale1;
            }
        }

        const hiddenBias = new Float32Array(this.hiddenSize);

        const hiddenToHidden2 = [];
        const scale2 = Math.sqrt(2 / this.hiddenSize);
        for (let i = 0; i < this.hidden2Size; i++) {
            hiddenToHidden2[i] = new Float32Array(this.hiddenSize);
            for (let j = 0; j < this.hiddenSize; j++) {
                hiddenToHidden2[i][j] = (Math.random() * 2 - 1) * scale2;
            }
        }

        const hidden2Bias = new Float32Array(this.hidden2Size);

        const hidden2ToOutput = [];
        const scale3 = Math.sqrt(2 / this.hidden2Size);
        for (let i = 0; i < this.outputSize; i++) {
            hidden2ToOutput[i] = new Float32Array(this.hidden2Size);
            for (let j = 0; j < this.hidden2Size; j++) {
                hidden2ToOutput[i][j] = (Math.random() * 2 - 1) * scale3;
            }
        }

        const outputBias = new Float32Array(this.outputSize);

        return {
            inputToHidden,
            hiddenBias,
            hiddenToHidden2,
            hidden2Bias,
            hidden2ToOutput,
            outputBias
        };
    }

    forward(input) {
        const hidden = [];
        for (let i = 0; i < this.hiddenSize; i++) {
            let sum = this.weights.hiddenBias[i];
            for (let j = 0; j < this.inputSize; j++) {
                sum += input[j] * this.weights.inputToHidden[i][j];
            }
            hidden[i] = Math.max(0, sum); // ReLU
        }

        const hidden2 = [];
        for (let i = 0; i < this.hidden2Size; i++) {
            let sum = this.weights.hidden2Bias[i];
            for (let j = 0; j < this.hiddenSize; j++) {
                sum += hidden[j] * this.weights.hiddenToHidden2[i][j];
            }
            hidden2[i] = Math.max(0, sum); // ReLU
        }

        const output = [];
        for (let i = 0; i < this.outputSize; i++) {
            let sum = this.weights.outputBias[i];
            for (let j = 0; j < this.hidden2Size; j++) {
                sum += hidden2[j] * this.weights.hidden2ToOutput[i][j];
            }
            output[i] = sum; // Linear
        }

        return output;
    }

    setWeights(serialized) {
        this.weights = this.deserializeWeights(serialized);
    }
}

// ============================================
// INLINED SNAKE GAME
// ============================================

const GRID_SIZE = 20;
const INITIAL_SNAKE_LENGTH = 3;
const POINTS_PER_FOOD = 10;

class SnakeGame {
    constructor() {
        this.reset();
    }

    reset() {
        const startX = Math.floor(GRID_SIZE / 2);
        const startY = Math.floor(GRID_SIZE / 2);
        const snake = [];

        for (let i = 0; i < INITIAL_SNAKE_LENGTH; i++) {
            snake.push({ x: startX - i, y: startY });
        }

        this.state = {
            snake,
            food: this.generateFood(snake),
            direction: Direction.RIGHT,
            nextDirection: Direction.RIGHT,
            score: 0,
            gameOver: false,
            gridSize: GRID_SIZE
        };
    }

    generateFood(snake) {
        let food;
        let isOnSnake;
        do {
            food = {
                x: Math.floor(Math.random() * GRID_SIZE),
                y: Math.floor(Math.random() * GRID_SIZE)
            };
            isOnSnake = snake.some(s => s.x === food.x && s.y === food.y);
        } while (isOnSnake);
        return food;
    }

    getState() {
        return this.state;
    }

    setDirection(direction) {
        if (this.state.gameOver) return false;

        const currentDir = this.state.direction;
        const isValid =
            (direction === Direction.UP && currentDir !== Direction.DOWN) ||
            (direction === Direction.DOWN && currentDir !== Direction.UP) ||
            (direction === Direction.LEFT && currentDir !== Direction.RIGHT) ||
            (direction === Direction.RIGHT && currentDir !== Direction.LEFT);

        if (isValid) {
            this.state.nextDirection = direction;
            return true;
        }
        return false;
    }

    move() {
        if (this.state.gameOver) return false;

        this.state.direction = this.state.nextDirection;

        const head = this.state.snake[0];
        const newHead = { x: head.x, y: head.y };

        switch (this.state.direction) {
            case Direction.UP: newHead.y -= 1; break;
            case Direction.DOWN: newHead.y += 1; break;
            case Direction.LEFT: newHead.x -= 1; break;
            case Direction.RIGHT: newHead.x += 1; break;
        }

        // Check wall collision
        if (newHead.x < 0 || newHead.x >= GRID_SIZE || newHead.y < 0 || newHead.y >= GRID_SIZE) {
            this.state.gameOver = true;
            return false;
        }

        // Check self collision
        if (this.state.snake.some(s => s.x === newHead.x && s.y === newHead.y)) {
            this.state.gameOver = true;
            return false;
        }

        this.state.snake.unshift(newHead);

        // Check food collision
        if (newHead.x === this.state.food.x && newHead.y === this.state.food.y) {
            this.state.score += POINTS_PER_FOOD;
            this.state.food = this.generateFood(this.state.snake);
            return true;
        } else {
            this.state.snake.pop();
            return false;
        }
    }

    isGameOver() {
        return this.state.gameOver;
    }

    getScore() {
        return this.state.score;
    }
}

// ============================================
// WORKER STATE AND LOGIC
// ============================================

let workerId = -1;
let network = null;
let targetNetwork = null;
let config = null;
let game = null;
let isTraining = false;
let isPaused = false;

// Training stats
let gamesPlayed = 0;
let totalScore = 0;
let bestScore = 0;
let lastStatsTime = Date.now();
let gamesThisSecond = 0;
let gamesPerSecond = 0;

// Experience buffer
let localExperiences = [];

// Move recording for preview replay
let currentMoveHistory = [];
let currentFoodHistory = [];

// State tracking for reward calculation
let lastState = null;
let lastAction = null;
let lastHeadPosition = null;
let lastScore = 0;

const INPUT_SIZE = 31;
const HIDDEN_SIZE = 96;
const HIDDEN2_SIZE = 48;
const OUTPUT_SIZE = 4;

// Vision ray calculation
function lookInDirection(head, xStep, yStep, gameState) {
    let distanceToWall = 0;
    let distanceToBody = 0;
    let distanceToFood = 0;

    let currX = head.x;
    let currY = head.y;
    let distance = 0;
    let foundBody = false;
    let foundFood = false;

    while (true) {
        currX += xStep;
        currY += yStep;
        distance += 1;

        if (currX < 0 || currX >= gameState.gridSize || currY < 0 || currY >= gameState.gridSize) {
            distanceToWall = 1 / distance;
            break;
        }

        if (!foundFood && currX === gameState.food.x && currY === gameState.food.y) {
            distanceToFood = 1;
            foundFood = true;
        }

        if (!foundBody) {
            if (gameState.snake.some(s => s.x === currX && s.y === currY)) {
                distanceToBody = 1 / distance;
                foundBody = true;
            }
        }
    }

    return [distanceToWall, distanceToFood, distanceToBody];
}

function stateToFeatures(gameState) {
    const head = gameState.snake[0];
    const features = [];

    const directions = [
        [0, -1], [1, -1], [1, 0], [1, 1],
        [0, 1], [-1, 1], [-1, 0], [-1, -1]
    ];

    for (const [dx, dy] of directions) {
        features.push(...lookInDirection(head, dx, dy, gameState));
    }

    if (gameState.snake.length > 1) {
        const tail = gameState.snake[gameState.snake.length - 1];
        features.push((tail.x - head.x) / gameState.gridSize);
        features.push((tail.y - head.y) / gameState.gridSize);
    } else {
        features.push(0, 0);
    }

    features.push(
        gameState.direction === Direction.UP ? 1 : 0,
        gameState.direction === Direction.DOWN ? 1 : 0,
        gameState.direction === Direction.LEFT ? 1 : 0,
        gameState.direction === Direction.RIGHT ? 1 : 0
    );

    const maxLength = gameState.gridSize * gameState.gridSize;
    features.push(gameState.snake.length / maxLength);

    return features;
}

function indexToDirection(index) {
    switch (index) {
        case 0: return Direction.UP;
        case 1: return Direction.DOWN;
        case 2: return Direction.LEFT;
        case 3: return Direction.RIGHT;
        default: return Direction.RIGHT;
    }
}

function selectAction(features) {
    if (Math.random() < config.explorationRate) {
        return Math.floor(Math.random() * OUTPUT_SIZE);
    }

    const qValues = network.forward(features);
    let maxVal = -Infinity;
    let maxIdx = 0;
    for (let i = 0; i < qValues.length; i++) {
        if (qValues[i] > maxVal) {
            maxVal = qValues[i];
            maxIdx = i;
        }
    }
    return maxIdx;
}

function calculateReward(gameState, ateFood) {
    if (ateFood) {
        return 50.0;
    }

    if (gameState.gameOver) {
        return -5.0;
    }

    let reward = -0.05; // Time penalty

    if (lastHeadPosition) {
        const head = gameState.snake[0];
        const currentDist = Math.abs(head.x - gameState.food.x) + Math.abs(head.y - gameState.food.y);
        const prevDist = Math.abs(lastHeadPosition.x - gameState.food.x) + Math.abs(lastHeadPosition.y - gameState.food.y);
        const maxDist = gameState.gridSize * 2;
        reward += ((prevDist - currentDist) / maxDist) * 2.0;
    }

    return reward;
}

function processGameStep() {
    const gameState = game.getState();

    if (gameState.gameOver) {
        handleGameEnd();
        return;
    }

    // Get features and select action
    const features = stateToFeatures(gameState);
    const action = selectAction(features);
    const direction = indexToDirection(action);

    // Record state before move
    lastState = features;
    lastAction = action;
    lastHeadPosition = { x: gameState.snake[0].x, y: gameState.snake[0].y };
    lastScore = gameState.score;

    // Execute move
    game.setDirection(direction);
    const ateFood = game.move();

    // Record move for preview
    currentMoveHistory.push(direction);
    if (ateFood) {
        currentFoodHistory.push({ x: game.getState().food.x, y: game.getState().food.y });
    }

    // Calculate reward and store experience
    const newState = game.getState();
    const reward = calculateReward(newState, ateFood);
    const nextFeatures = newState.gameOver ? null : stateToFeatures(newState);

    localExperiences.push({
        state: lastState,
        action: lastAction,
        reward: reward,
        nextState: nextFeatures,
        done: newState.gameOver
    });

    // Send experiences in batches
    if (localExperiences.length >= config.experienceBatchSize) {
        self.postMessage({
            type: 'EXPERIENCES',
            workerId: workerId,
            experiences: localExperiences
        });
        localExperiences = [];
    }
}

function handleGameEnd() {
    gamesPlayed++;
    gamesThisSecond++;
    const finalScore = game.getScore();
    totalScore += finalScore;

    const isNewBest = finalScore > bestScore;
    if (isNewBest) {
        bestScore = finalScore;
    }

    // Send any remaining experiences
    if (localExperiences.length > 0) {
        self.postMessage({
            type: 'EXPERIENCES',
            workerId: workerId,
            experiences: localExperiences
        });
        localExperiences = [];
    }

    // Send game completed message (with move history if new best)
    self.postMessage({
        type: 'GAME_COMPLETED',
        workerId: workerId,
        score: finalScore,
        steps: currentMoveHistory.length,
        moveHistory: isNewBest ? currentMoveHistory : undefined,
        foodHistory: isNewBest ? currentFoodHistory : undefined
    });

    // Request weight update periodically
    if (gamesPlayed % config.weightSyncInterval === 0) {
        self.postMessage({
            type: 'REQUEST_WEIGHTS',
            workerId: workerId,
            gamesCompleted: gamesPlayed
        });
    }

    // Decay exploration rate
    config.explorationRate = Math.max(
        config.minExplorationRate,
        config.explorationRate * config.explorationDecay
    );

    // Update stats
    const now = Date.now();
    if (now - lastStatsTime >= 1000) {
        gamesPerSecond = gamesThisSecond;
        gamesThisSecond = 0;
        lastStatsTime = now;

        self.postMessage({
            type: 'STATS_UPDATE',
            workerId: workerId,
            stats: {
                gamesPlayed,
                totalScore,
                bestScore,
                gamesPerSecond
            }
        });
    }

    // Reset for next game
    game.reset();
    currentMoveHistory = [];
    currentFoodHistory = [];
    lastState = null;
    lastAction = null;
    lastHeadPosition = null;
    lastScore = 0;
}

function runTrainingLoop() {
    if (!isTraining || isPaused) {
        if (isTraining) {
            setTimeout(runTrainingLoop, 10);
        }
        return;
    }

    // Process multiple steps per iteration for speed
    for (let i = 0; i < 100; i++) {
        processGameStep();
    }

    // Use setTimeout to avoid blocking and allow message processing
    setTimeout(runTrainingLoop, 0);
}

// Message handler
self.onmessage = function(e) {
    const msg = e.data;

    switch (msg.type) {
        case 'INIT':
            workerId = msg.workerId;
            config = msg.config;
            network = new NeuralNetwork(INPUT_SIZE, HIDDEN_SIZE, HIDDEN2_SIZE, OUTPUT_SIZE, msg.weights);
            targetNetwork = new NeuralNetwork(INPUT_SIZE, HIDDEN_SIZE, HIDDEN2_SIZE, OUTPUT_SIZE, msg.targetWeights);
            game = new SnakeGame();
            self.postMessage({ type: 'READY', workerId: workerId });
            break;

        case 'UPDATE_WEIGHTS':
            if (network) network.setWeights(msg.weights);
            if (targetNetwork) targetNetwork.setWeights(msg.targetWeights);
            config.explorationRate = msg.explorationRate;
            break;

        case 'START_TRAINING':
            isTraining = true;
            isPaused = false;
            lastStatsTime = Date.now();
            gamesThisSecond = 0;
            runTrainingLoop();
            break;

        case 'PAUSE_TRAINING':
            isPaused = true;
            break;

        case 'RESUME_TRAINING':
            isPaused = false;
            break;

        case 'STOP_TRAINING':
            isTraining = false;
            isPaused = false;
            break;
    }
};
`;
}

// Create a blob URL for the worker
export function createWorkerBlobURL(): string {
    const code = getWorkerCode();
    const blob = new Blob([code], { type: 'application/javascript' });
    return URL.createObjectURL(blob);
}

// Helper to spawn a worker
export function spawnTrainingWorker(): Worker {
    const url = createWorkerBlobURL();
    const worker = new Worker(url);
    // Store the URL so we can revoke it later
    (worker as any).__blobUrl = url;
    return worker;
}

// Helper to clean up a worker
export function cleanupWorker(worker: Worker): void {
    const url = (worker as any).__blobUrl;
    if (url) {
        URL.revokeObjectURL(url);
    }
    worker.terminate();
}
