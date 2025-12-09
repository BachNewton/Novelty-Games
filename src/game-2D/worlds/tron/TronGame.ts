import {
    Direction,
    PlayerStatus,
    Position,
    TronGameConfig,
    TronGameState,
    TronPlayerState,
    DEFAULT_CONFIG
} from "./types";

/**
 * Core Tron game engine - headless and rendering-independent
 * Can be used for training AI or visual gameplay
 */
export class TronGame {
    private state: TronGameState;
    private config: TronGameConfig;

    constructor(config: Partial<TronGameConfig> = {}) {
        this.config = { ...DEFAULT_CONFIG, ...config };
        this.state = this.initializeGame();
    }

    private initializeGame(): TronGameState {
        const players: TronPlayerState[] = [];
        const colors = ['#00FFFF', '#FF00FF', '#FFFF00', '#00FF00']; // Cyan, Magenta, Yellow, Green

        // Spawn players at different corners
        const spawnPositions = this.getSpawnPositions();
        const spawnDirections = [Direction.RIGHT, Direction.LEFT, Direction.DOWN, Direction.UP];

        for (let i = 0; i < this.config.playerCount; i++) {
            players.push({
                id: i,
                position: spawnPositions[i],
                direction: spawnDirections[i],
                status: PlayerStatus.ALIVE,
                trail: [{ ...spawnPositions[i] }],
                color: colors[i % colors.length],
                score: 0
            });
        }

        return {
            players,
            width: this.config.width,
            height: this.config.height,
            isGameOver: false,
            frame: 0,
            winner: null
        };
    }

    private getSpawnPositions(): Position[] {
        const margin = 50;
        const w = this.config.width;
        const h = this.config.height;

        return [
            { x: margin, y: h / 2 },
            { x: w - margin, y: h / 2 },
            { x: w / 2, y: margin },
            { x: w / 2, y: h - margin }
        ];
    }

    /**
     * Update game state by one frame
     * @param playerInputs - direction for each player (indexed by player ID)
     */
    public update(playerInputs: Map<number, Direction> = new Map()): void {
        if (this.state.isGameOver) return;

        this.state.frame++;

        // Update player directions based on input
        for (const [playerId, newDirection] of playerInputs.entries()) {
            const player = this.state.players[playerId];
            if (player && player.status === PlayerStatus.ALIVE) {
                // Prevent 180-degree turns
                if (!this.isOppositeDirection(player.direction, newDirection)) {
                    player.direction = newDirection;
                }
            }
        }

        // Move all alive players
        for (const player of this.state.players) {
            if (player.status === PlayerStatus.ALIVE) {
                this.movePlayer(player);
                player.score++;
            }
        }

        // Check collisions for all alive players
        for (const player of this.state.players) {
            if (player.status === PlayerStatus.ALIVE) {
                if (this.checkCollision(player)) {
                    player.status = PlayerStatus.DEAD;
                }
            }
        }

        // Check if game is over
        const alivePlayers = this.state.players.filter(p => p.status === PlayerStatus.ALIVE);
        if (alivePlayers.length <= 1) {
            this.state.isGameOver = true;
            if (alivePlayers.length === 1) {
                this.state.winner = alivePlayers[0].id;
            }
        }
    }

    private movePlayer(player: TronPlayerState): void {
        const newPos = { ...player.position };
        const speed = this.config.speed;

        switch (player.direction) {
            case Direction.UP:
                newPos.y -= speed;
                break;
            case Direction.DOWN:
                newPos.y += speed;
                break;
            case Direction.LEFT:
                newPos.x -= speed;
                break;
            case Direction.RIGHT:
                newPos.x += speed;
                break;
        }

        player.position = newPos;
        player.trail.push({ ...newPos });
    }

    private checkCollision(player: TronPlayerState): boolean {
        const pos = player.position;
        const gridSize = this.config.gridSize;

        // Wall collision
        if (pos.x < 0 || pos.x >= this.state.width ||
            pos.y < 0 || pos.y >= this.state.height) {
            return true;
        }

        // Check collision with all trails (including own trail, excluding head)
        for (const otherPlayer of this.state.players) {
            const trailToCheck = otherPlayer.id === player.id
                ? otherPlayer.trail.slice(0, -10) // Don't collide with own recent trail
                : otherPlayer.trail;

            for (const segment of trailToCheck) {
                if (this.isPositionColliding(pos, segment, gridSize)) {
                    return true;
                }
            }
        }

        return false;
    }

    private isPositionColliding(pos1: Position, pos2: Position, threshold: number): boolean {
        return Math.abs(pos1.x - pos2.x) < threshold &&
               Math.abs(pos1.y - pos2.y) < threshold;
    }

    private isOppositeDirection(dir1: Direction, dir2: Direction): boolean {
        return (dir1 === Direction.UP && dir2 === Direction.DOWN) ||
               (dir1 === Direction.DOWN && dir2 === Direction.UP) ||
               (dir1 === Direction.LEFT && dir2 === Direction.RIGHT) ||
               (dir1 === Direction.RIGHT && dir2 === Direction.LEFT);
    }

    /**
     * Get current game state (read-only)
     */
    public getState(): Readonly<TronGameState> {
        return this.state;
    }

    /**
     * Reset game to initial state
     */
    public reset(): void {
        this.state = this.initializeGame();
    }

    /**
     * Check if game is over
     */
    public isOver(): boolean {
        return this.state.isGameOver;
    }

    /**
     * Get winner ID (null if draw or game not over)
     */
    public getWinner(): number | null {
        return this.state.winner;
    }

    /**
     * Get alive player count
     */
    public getAliveCount(): number {
        return this.state.players.filter(p => p.status === PlayerStatus.ALIVE).length;
    }

    /**
     * Update game dimensions (for window resize)
     */
    public updateDimensions(width: number, height: number): void {
        this.config.width = width;
        this.config.height = height;
        this.state.width = width;
        this.state.height = height;
    }
}
