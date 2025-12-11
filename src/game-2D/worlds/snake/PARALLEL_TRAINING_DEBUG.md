# Parallel Snake AI Training - Debug Summary

## Goal
Parallelize Snake AI training using Web Workers to maximize games per second. Workers generate experiences in parallel while the main thread handles training and weight distribution.

## What Was Implemented

### New files created:
- `workers/WorkerMessages.ts` - Message type definitions
- `training/ParallelTrainingConfig.ts` - Configuration constants
- `workers/SnakeTrainingWorker.ts` - Worker code as blob URL
- `training/SnakeTrainingCoordinator.ts` - Main thread coordinator

### Modified files:
- `types.ts` - Re-export parallel training types
- `SnakeWorld.ts` - Added parallel training mode
- `SnakeRenderer.ts` - Updated canvas UI to show parallel stats
- `ui/AIVisualization.tsx` - Added parallel stats panel (React overlay)
- `../../ui/Game2D.tsx` - Added `gameWorld.cleanup?.()` call
- `../../worlds/GameWorld.ts` - Added optional `cleanup()` method to interface

## The Core Problem

**React Strict Mode creates two SnakeWorld instances.** When you press 'H' to start training:
- Instance #1 was created first, then cleaned up by Strict Mode
- Instance #2 is the "active" one that receives keyboard input and starts the coordinator
- BUT the canvas `draw()` method might be called on the wrong instance, or `parallelTrainingStats` isn't being set correctly

The workers ARE running and games ARE completing (confirmed via console logs showing 70+ games completed, 1400+ experiences in buffer). However, **the stats displayed on the canvas remain at 0**.

## What We've Confirmed

1. ✅ Workers spawn correctly (16 workers)
2. ✅ Workers receive START_TRAINING and begin running games
3. ✅ Games complete and GAME_COMPLETED messages are sent
4. ✅ Coordinator receives messages and increments `totalGamesPlayed`
5. ✅ `updateStats()` is called and shows correct values in logs (e.g., `readyWorkers=16, totalGames=73, buffer=1402`)
6. ✅ The stats callback in SnakeWorld IS being called with updated stats
7. ❓ But `this.parallelTrainingStats` appears to be `null` or not updating on the instance that's being rendered

## What We've Tried

1. Added unique keys to React components to force re-creation
2. Added `gameWorld.cleanup()` to useEffect cleanup to properly clean up instance #1
3. Verified the coordinator's `onStatsUpdate` callback is being invoked
4. Traced through which SnakeWorld instance is being polled (it was instance #1, the stale one, for the React overlay)
5. Updated `RenderContext` to include `parallelStats` and pass it to the renderer

## Suspected Root Cause

The Strict Mode double-instantiation means:
- Instance #1: Created → `overlay` getter called → cleaned up (but its overlay might still be rendered?)
- Instance #2: Created → `overlay` getter called → this is the "real" instance

The canvas rendering (`draw()`) should be on the correct instance since Game2D calls `gameWorld.draw()` and `gameWorld` is instance #2 after cleanup. But somehow `this.parallelTrainingStats` is not being set on the instance that's being drawn.

**Key suspicion:** The `initCanvas` function in Game2D.tsx creates an animation loop that captures `gameWorld` in its closure. If this closure captures instance #1 before cleanup runs, then `draw()` would be called on the stale instance even after instance #2 is created.

## Possible Next Steps to Investigate

1. **Add logging in `draw()`** to confirm which instance is being rendered and what `this.parallelTrainingStats` contains
2. **Check animation loop closure** - The `initCanvas` function returns a cleanup but creates an animation loop. Verify if the animation loop is being properly stopped and restarted with the new instance.
3. **Verify stats callback closure** - Ensure the coordinator's stats callback captures the correct `this`
4. **Consider refactoring** - Maybe move parallel training state to a singleton or use a ref pattern to avoid closure issues

## Key Files to Review

- `src/game-2D/ui/Game2D.tsx:41-50` - Where gameWorld is created and cleanup happens
- `src/game-2D/ui/Game2D.tsx:125-148` - The `initCanvas` function and animation loop
- `src/game-2D/worlds/snake/SnakeWorld.ts:327-332` - Where the stats callback is set up
- `src/game-2D/worlds/snake/SnakeWorld.ts:425-436` - Where draw() passes parallelStats to renderer

## Other Issues Noted

1. **Worker postMessage errors** - After some time, errors appear: `[Coordinator] Error sending weights to worker X`. This might be workers being terminated but messages still trying to be sent.

2. **Preview replays** - Previews were showing initially but stopped after 1-2 games. The preview trigger logic might have issues.

## Architecture Overview

```
Main Thread (Coordinator)          Workers (N = navigator.hardwareConcurrency)
+-------------------------+        +------------------+
| - Training (backprop)   |        | - Headless games |
| - Replay buffer (10K)   | <----> | - Forward pass   |
| - Weight management     |        | - Experience gen |
| - Stats aggregation     |        | - Batch sending  |
| - UI updates            |        | - Move recording |
| - Preview replay        |        +------------------+
+-------------------------+
```

## Conclusion

The parallel training infrastructure is in place and workers are functioning correctly. The remaining issue is a React/closure problem where the stats aren't reaching the instance that's being rendered. The most likely culprit is the animation loop in `initCanvas` capturing a stale reference to instance #1.
