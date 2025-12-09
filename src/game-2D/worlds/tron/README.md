# Tron Game with AI Training

A classic Tron light cycle game with genetic algorithm-based AI that learns to play through evolution.

## Features

### Core Game
- **Classic Tron gameplay**: Control a light cycle that leaves a trail behind it
- **Collision detection**: Hit walls, trails, or other players and you're out
- **Smooth controls**: Use WASD to control your direction
- **Visual effects**: Glowing trails with player-specific colors

### AI System
- **Neural Network AI**: 8-directional sensors feed into a neural network
- **Genetic Algorithm**: Population-based evolution with:
  - Tournament selection
  - Crossover (combining two parent AIs)
  - Mutation (random weight changes)
  - Elitism (keeping best performers)

### Training Mode
- **Headless training**: Runs as fast as possible without rendering
- **Real-time visualization**: Watch training progress with live graphs
- **Statistics tracking**: Best, average, and worst fitness per generation
- **Save/Load AI**: Export trained AIs as JSON files
- **Configurable**: Adjust population size, mutation rate, generations, etc.

### Game Modes
1. **Player vs AI**: Play against a trained AI opponent
2. **AI vs AI**: Watch two AIs compete (great for testing)
3. **Training Mode**: Train new AI generations and watch them improve

## How to Use

### Playing the Game
1. Navigate to the Tron game from the 2D Games menu
2. Use **WASD** to control your light cycle
3. Avoid walls and trails (including your own!)
4. Press **SPACE** to pause/restart

### Training AI
1. Click "Start Training" in the overlay panel
2. Watch the fitness graphs improve over generations
3. Training runs in the background - you can see the progress
4. Click "Save Best AI" to export the trained AI
5. Once training completes, the best AI will compete in AI vs AI mode

### Training Configuration
The default configuration is:
- **Population size**: 30 individuals per generation
- **Generations**: 50
- **Mutation rate**: 15%
- **Elite count**: 3 (top 3 AIs preserved each generation)
- **Games per evaluation**: 2 (each AI plays 2 games to get average fitness)

You can modify these in [TronWorld.ts:229-236](TronWorld.ts#L229-L236).

## Architecture

### File Structure
```
tron/
├── TronGame.ts           # Core game engine (headless)
├── TronAI.ts             # Neural network implementation
├── GeneticAlgorithm.ts   # Evolution system
├── TrainingMode.ts       # Headless training runner
├── TrainingUI.tsx        # Training visualization overlay
├── TronWorld.ts          # Visual game + integration
├── types.ts              # Shared TypeScript interfaces
└── README.md             # This file
```

### Neural Network Architecture
- **Input layer**: 8 sensors (distance to obstacles in 8 directions)
- **Hidden layer**: 12 neurons with tanh activation
- **Output layer**: 4 neurons (one per direction: UP, RIGHT, DOWN, LEFT)

### Fitness Function
```
fitness = survival_time + (1000 if won else 0)
```

The AI is rewarded for:
1. Surviving longer (each frame alive = +1 fitness)
2. Winning the game (+1000 bonus)

## Future Enhancements

### Multiplayer (Planned)
The architecture is designed for future multiplayer:
- Game logic is separated from rendering ([TronGame.ts](TronGame.ts))
- State synchronization ready (deterministic updates)
- Support for 2-4 players built-in

### Ideas for Improvement
- **Better AI training**:
  - Multiple opponent types during training
  - Reward for covering more area
  - Penalty for getting too close to walls

- **Game features**:
  - Power-ups (speed boost, temporary invincibility)
  - Different arena layouts
  - Spectator mode with replay system

- **Training improvements**:
  - Parallel training (multiple games simultaneously)
  - Training history visualization
  - Compare different AI generations
  - Import pre-trained AIs to compete

## Technical Details

### Headless Training
The game engine ([TronGame.ts](TronGame.ts)) is completely separate from rendering, allowing training to run as fast as possible without being tied to the 60 FPS rendering loop. A typical training session (50 generations × 30 individuals × 2 games) takes 2-5 minutes depending on your CPU.

### Genetic Algorithm Details
- **Selection**: Tournament selection (size 5)
- **Crossover**: Uniform crossover of neural network weights
- **Mutation**: Gaussian mutation with rate 0.15
- **Elitism**: Top 3 individuals preserved unchanged

### Performance
Training speed depends on:
- CPU performance (single-threaded)
- Population size
- Games per evaluation
- Average game length (AIs that die quickly = faster training)

## Controls
- **WASD**: Move (Up/Left/Down/Right)
- **SPACE**: Pause/Restart game
- **Training UI**: Click buttons to start/stop training, save/load AIs

## Example Training Session
```
Gen 1/50 | Best: 245.50 | Avg: 89.23 | Time: 1250ms
Gen 2/50 | Best: 312.00 | Avg: 124.67 | Time: 1180ms
Gen 3/50 | Best: 445.50 | Avg: 178.34 | Time: 1320ms
...
Gen 50/50 | Best: 2847.00 | Avg: 1234.56 | Time: 2140ms
Training complete!
Final best fitness: 2847.00
```

The fitness typically improves dramatically in the first 10-20 generations, then plateaus as the AI approaches optimal play.

## Credits
Built with:
- TypeScript
- React
- HTML5 Canvas
- Custom neural network implementation (no external ML libraries!)
