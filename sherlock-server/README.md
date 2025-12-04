# Sherlock Holmes Mystery Game Server

This is the server-side code for the online co-op Sherlock Holmes mystery game.

## Setup

The server uses the same dependencies as the main project. Make sure you have Node.js installed and run:

```bash
npm install
```

## Running the Server

### Development Mode
```bash
NODE_ENV=development node sherlock-server/server.js
```

The server will run on port 8081 (HTTP).

### Production Mode
```bash
node sherlock-server/server.js
```

The server will run on port 8081 (HTTPS) with SSL certificates.

## Game Features

- Two-player co-op gameplay
- Players are randomly assigned roles (Sherlock Holmes or Dr. Watson)
- Multiple mysteries to solve
- Real-time clue discovery
- Collaborative investigation
- Solution submission and verification

## Server Events

### Client to Server
- `createSherlockRoom` - Create a new game room
- `joinSherlockAttempt` - Attempt to join a room
- `joinSherlockRoom` - Join a room after successful attempt
- `startSherlockGame` - Start the game (requires 2 players)
- `investigateLocation` - Investigate a location for clues
- `submitSolution` - Submit a solution to the mystery

### Server to Client
- `goodCreate` / `badCreate` - Room creation result
- `goodJoin` / `badJoin` - Room join result
- `roomPlayers` - List of players in the room
- `rolesAssigned` - Player roles have been assigned
- `gameStarted` - Game has started with mystery data
- `locationInvestigated` - Result of investigating a location
- `solutionResult` - Result of submitting a solution
- `playerLeft` - A player has left the room
- `error` - Error message

