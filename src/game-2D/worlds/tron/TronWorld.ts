import React from 'react';
import { GameWorld } from "../GameWorld";
import { KeyboardInput, Key } from "../../../util/input/Keyboard";
import { TronGame } from "./TronGame";
import { Direction, PlayerStatus, TronGameConfig } from "./types";
import { TrainingMode } from "./TrainingMode";
import { NeuralNetworkAI } from "./TronAI";
import { GenerationStats } from "./GeneticAlgorithm";
import { TrainingUI } from "./TrainingUI";
import { Route, updateRoute } from "../../../ui/Routing";

enum GameMode {
    PLAYER_VS_AI,
    AI_VS_AI,
    TRAINING
}

export function createTronWorld(
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D,
    keyboard: KeyboardInput
): GameWorld {
    updateRoute(Route.TRON);

    const config: TronGameConfig = {
        width: canvas.width,
        height: canvas.height,
        playerCount: 4,
        speed: 2,
        gridSize: 2
    };

    let game = new TronGame(config);
    let gameMode = GameMode.PLAYER_VS_AI;
    let isPaused = false;

    // Training mode
    let trainer: TrainingMode | null = null;
    let trainingStats: GenerationStats[] = [];
    let isTraining = false;
    let currentGeneration = 0;
    let totalGenerations = 100;

    // AI players
    let aiPlayers: NeuralNetworkAI[] = [
        new NeuralNetworkAI(),
        new NeuralNetworkAI(),
        new NeuralNetworkAI(),
        new NeuralNetworkAI()
    ];

    // In-memory storage for training data
    let savedAISnapshots: Map<number, string> = new Map(); // generation -> AI data
    let bestAIData: string | null = null;

    // Setup keyboard controls
    keyboard.addKeyListener((key: Key) => {
        if (key === Key.SPACE) {
            isPaused = !isPaused;
        }
    });

    const draw = () => {
        const state = game.getState();

        // Update game dimensions to match canvas (for window resize)
        if (state.width !== canvas.width || state.height !== canvas.height) {
            game.updateDimensions(canvas.width, canvas.height);
        }

        // Clear canvas
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Draw grid (optional, subtle)
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 1;
        const gridSize = 50;
        for (let x = 0; x < canvas.width; x += gridSize) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, canvas.height);
            ctx.stroke();
        }
        for (let y = 0; y < canvas.height; y += gridSize) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
        }

        // Draw trails
        for (const player of state.players) {
            ctx.strokeStyle = player.color;
            ctx.lineWidth = 4;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            if (player.trail.length > 1) {
                ctx.beginPath();
                ctx.moveTo(player.trail[0].x, player.trail[0].y);
                for (let i = 1; i < player.trail.length; i++) {
                    ctx.lineTo(player.trail[i].x, player.trail[i].y);
                }
                ctx.stroke();
            }

            // Draw player head
            if (player.status === PlayerStatus.ALIVE) {
                ctx.fillStyle = player.color;
                ctx.shadowColor = player.color;
                ctx.shadowBlur = 10;
                ctx.beginPath();
                ctx.arc(player.position.x, player.position.y, 6, 0, Math.PI * 2);
                ctx.fill();
                ctx.shadowBlur = 0;
            } else {
                // Draw X for dead players
                ctx.strokeStyle = '#FF0000';
                ctx.lineWidth = 3;
                const size = 10;
                ctx.beginPath();
                ctx.moveTo(player.position.x - size, player.position.y - size);
                ctx.lineTo(player.position.x + size, player.position.y + size);
                ctx.moveTo(player.position.x + size, player.position.y - size);
                ctx.lineTo(player.position.x - size, player.position.y + size);
                ctx.stroke();
            }
        }

        // Draw game over message
        if (state.isGameOver) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
            ctx.fillRect(0, canvas.height / 2 - 50, canvas.width, 100);

            ctx.fillStyle = '#00FFFF';
            ctx.font = 'bold 48px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            if (state.winner !== null) {
                const winner = state.players[state.winner];
                ctx.fillStyle = winner.color;
                ctx.fillText(`Player ${state.winner + 1} Wins!`, canvas.width / 2, canvas.height / 2 - 10);
            } else {
                ctx.fillText('Draw!', canvas.width / 2, canvas.height / 2 - 10);
            }

            ctx.font = '20px monospace';
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText('Press SPACE to restart', canvas.width / 2, canvas.height / 2 + 30);
        }

        // Draw HUD
        ctx.fillStyle = '#00FF00';
        ctx.font = '16px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`Mode: ${GameMode[gameMode]}`, 10, 25);
        ctx.fillText(`Frame: ${state.frame}`, 10, 45);
        if (isPaused) {
            ctx.fillText('PAUSED (SPACE)', 10, 65);
        }
    };

    const update = (deltaTime: number) => {
        if (isPaused && !isTraining) return;

        // Training mode
        if (gameMode === GameMode.TRAINING) {
            // Training is handled in the UI callbacks
            return;
        }

        // Regular gameplay
        if (!game.isOver()) {
            const inputs = new Map<number, Direction>();

            // Player input (WASD)
            if (gameMode === GameMode.PLAYER_VS_AI) {
                const axis = keyboard.movementAxis;
                const player = game.getState().players[0];

                if (axis.x < -0.5) {
                    inputs.set(0, Direction.LEFT);
                } else if (axis.x > 0.5) {
                    inputs.set(0, Direction.RIGHT);
                } else if (axis.y > 0.5) {
                    inputs.set(0, Direction.UP);
                } else if (axis.y < -0.5) {
                    inputs.set(0, Direction.DOWN);
                } else {
                    inputs.set(0, player.direction); // Keep current direction
                }

                // AI opponent
                const aiDecision = aiPlayers[1].decide(game.getState(), 1);
                inputs.set(1, aiDecision);
            } else if (gameMode === GameMode.AI_VS_AI) {
                // All AI
                for (let i = 0; i < config.playerCount; i++) {
                    const aiDecision = aiPlayers[i].decide(game.getState(), i);
                    inputs.set(i, aiDecision);
                }
            }

            game.update(inputs);
        } else {
            // Game over, press space to restart
            if (keyboard.held.Space) {
                game.reset();
            }
        }
    };

    // Training callbacks
    const startTraining = async () => {
        if (isTraining) return;

        gameMode = GameMode.TRAINING;
        isTraining = true;
        trainingStats = [];
        currentGeneration = 0;

        trainer = new TrainingMode(
            {
                generations: totalGenerations,
                populationSize: 30,
                mutationRate: 0.15,
                eliteCount: 3,
                saveInterval: 5
            },
            {
                gamesPerEvaluation: 2
            }
        );

        // Run training in background
        setTimeout(async () => {
            await trainer!.train({
                onGenerationComplete: (gen, stats) => {
                    currentGeneration = gen;
                    trainingStats.push(stats);
                },
                onProgress: (gen, total) => {
                    currentGeneration = gen;
                },
                onSave: (gen, aiData) => {
                    console.log(`Saved best AI at generation ${gen} (in memory)`);
                    savedAISnapshots.set(gen, aiData);
                    bestAIData = aiData; // Keep track of the latest best AI
                },
                onTrainingComplete: (finalStats) => {
                    isTraining = false;
                    const bestAI = trainer!.getBestAI() as NeuralNetworkAI;
                    // Replace all AIs with trained ones
                    for (let i = 0; i < aiPlayers.length; i++) {
                        aiPlayers[i] = bestAI.clone() as NeuralNetworkAI;
                    }
                    gameMode = GameMode.AI_VS_AI;
                    game.reset();
                    console.log('Training complete! Watch the trained AIs compete!');
                }
            });
        }, 100);
    };

    const stopTraining = () => {
        if (trainer) {
            trainer.stop();
            isTraining = false;
        }
    };

    const saveBestAI = () => {
        if (trainer) {
            const aiData = trainer.exportBestAI();
            bestAIData = aiData;
            console.log('Best AI saved to memory');
        }
    };

    const loadAI = () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json';
        input.onchange = (e) => {
            const file = (e.target as HTMLInputElement).files?.[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (event) => {
                    try {
                        const aiData = event.target?.result as string;
                        const loadedAI = TrainingMode.loadAI(aiData);
                        for (let i = 0; i < aiPlayers.length; i++) {
                            aiPlayers[i] = loadedAI.clone() as NeuralNetworkAI;
                        }
                        console.log('AI loaded successfully!');
                    } catch (error) {
                        alert('Error loading AI: ' + error);
                    }
                };
                reader.readAsText(file);
            }
        };
        input.click();
    };

    const exportStats = () => {
        if (trainer) {
            const statsData = trainer.exportStats();
            console.log('Training stats:', statsData);
        }
    };

    const setGenerationCount = (count: number) => {
        if (!isTraining) {
            totalGenerations = Math.max(1, Math.min(1000, count));
        }
    };

    const downloadJSON = (data: string, filename: string) => {
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
    };

    // Create training UI overlay
    const overlay = React.createElement(TrainingUI, {
        stats: trainingStats,
        currentGeneration,
        totalGenerations,
        isTraining,
        onStart: startTraining,
        onStop: stopTraining,
        onSave: saveBestAI,
        onLoad: loadAI,
        onExportStats: exportStats,
        onGenerationsChange: setGenerationCount
    });

    return {
        draw,
        update,
        overlay
    };
}
