export enum Direction {
    UP = 0,
    RIGHT = 1,
    DOWN = 2,
    LEFT = 3
}

export interface Position {
    x: number;
    y: number;
}

export interface TrailSegment {
    x: number;
    y: number;
}

export enum PlayerStatus {
    ALIVE,
    DEAD
}

export interface TronPlayerState {
    id: number;
    position: Position;
    direction: Direction;
    status: PlayerStatus;
    trail: TrailSegment[];
    color: string;
    score: number; // survival time in frames
}

export interface TronGameState {
    players: TronPlayerState[];
    width: number;
    height: number;
    isGameOver: boolean;
    frame: number;
    winner: number | null;
}

export interface TronAIController {
    decide(gameState: TronGameState, playerId: number): Direction;
    clone(): TronAIController;
    mutate(rate: number): void;
    crossover(other: TronAIController): TronAIController;
    serialize(): any;
}

export interface TronGameConfig {
    width: number;
    height: number;
    playerCount: number;
    speed: number; // pixels per frame
    gridSize: number; // size of each grid cell
}

export const DEFAULT_CONFIG: TronGameConfig = {
    width: 800,
    height: 600,
    playerCount: 2,
    speed: 2,
    gridSize: 2
};
