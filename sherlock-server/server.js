import { createServer } from './createServer.js';
import { Server as SocketServer } from 'socket.io';
import Player from './player.js';
import SherlockGame from './sherlockGame.js';

const port = process.env.PORT || 8081;

let server = createServer();
let listOfSherlockRooms = [];
let io = new SocketServer(server, {
    cors: {
        origin: ['https://bachnewton.github.io', 'http://localhost:3000', 'http://127.0.0.1:3000']
    }
});

// Initialize socket event handlers
function initializeSocketHandlers() {
    io.on('connection', (sock) => {
        console.log("Someone connected to Sherlock server, socket ID: " + sock.id);

        sock.on('test', (text) => {
            try {
                console.log(text);
            } catch (error) {
                console.error("Error in test handler:", error);
            }
        });

        sock.on('createSherlockRoom', ({ username, roomName, password }) => {
            try {
                console.log(username + " is attempting to create room: " + roomName);
                let roomExists = false;

                for (let i = 0; i < listOfSherlockRooms.length; i++) {
                    if (listOfSherlockRooms[i].getGameID() === roomName) {
                        roomExists = true;
                        io.to(sock.id).emit('badCreate', "Room with name: " + roomName + " already exists.");
                        break;
                    }
                }

                if (!roomExists) {
                    const game = new SherlockGame(roomName);
                    game.setPassword(password || '');
                    const player = new Player(sock.id, username);
                    game.playerJoin(player);
                    listOfSherlockRooms.push(game);
                    io.to(sock.id).emit('goodCreate');
                    console.log("Room created: " + roomName);
                }
            } catch (error) {
                console.error("Error in createSherlockRoom handler:", error);
                io.to(sock.id).emit('badCreate', "Error creating room: " + error.message);
            }
        });

        sock.on('joinSherlockAttempt', ({ username, roomName, password }) => {
            try {
                console.log(username + " is attempting to join room: " + roomName);
                let gameFound = false;

                for (let i = 0; i < listOfSherlockRooms.length; i++) {
                    if (listOfSherlockRooms[i].getGameID() === roomName) {
                        gameFound = true;
                        const game = listOfSherlockRooms[i];

                        if (game.checkIfNameIsInGame(username)) {
                            io.to(sock.id).emit('badJoin', "Someone already is using this name");
                        } else if (game.getPassword() !== (password || '')) {
                            io.to(sock.id).emit('badJoin', "Incorrect password for the room: " + roomName);
                        } else if (game.getTotalPlayers() >= 2) {
                            io.to(sock.id).emit('badJoin', "Room is full (maximum 2 players)");
                        } else {
                            io.to(sock.id).emit('goodJoin');
                        }
                        break;
                    }
                }

                if (!gameFound) {
                    console.log(username + " attempted to join room: " + roomName + ", but room was not found.");
                    io.to(sock.id).emit('badJoin', "Room with name: " + roomName + " not found.");
                }
            } catch (error) {
                console.error("Error in joinSherlockAttempt handler:", error);
                io.to(sock.id).emit('badJoin', "Error joining room: " + error.message);
            }
        });

        sock.on('joinSherlockRoom', ({ roomName, username }) => {
            try {
                console.log(username + " is joining room: " + roomName);
                let gameFound = false;

                for (let i = 0; i < listOfSherlockRooms.length; i++) {
                    if (listOfSherlockRooms[i].getGameID() === roomName) {
                        gameFound = true;
                        const game = listOfSherlockRooms[i];
                        const player = new Player(sock.id, username);
                        game.playerJoin(player);
                        sock.join(roomName);

                        // Notify all players in the room
                        io.to(roomName).emit('roomPlayers', {
                            players: game.getPlayers().map(p => ({ id: p.getSock(), name: p.getName(), role: p.getRole() }))
                        });

                        // If we have 2 players, assign roles
                        if (game.getTotalPlayers() === 2) {
                            game.assignRoles();
                            io.to(roomName).emit('rolesAssigned', {
                                players: game.getPlayers().map(p => ({ id: p.getSock(), name: p.getName(), role: p.getRole() }))
                            });
                        }

                        break;
                    }
                }

                if (!gameFound) {
                    io.to(sock.id).emit('badJoin', "Room not found");
                }
            } catch (error) {
                console.error("Error in joinSherlockRoom handler:", error);
                io.to(sock.id).emit('badJoin', "Error joining room: " + error.message);
            }
        });

        sock.on('startSherlockGame', ({ roomName }) => {
            try {
                const game = listOfSherlockRooms.find(g => g.getGameID() === roomName);
                if (game && game.getTotalPlayers() === 2) {
                    game.startGame();
                    io.to(roomName).emit('gameStarted', {
                        mystery: game.getMystery(),
                        clues: game.getClues(),
                        locations: game.getLocations()
                    });
                }
            } catch (error) {
                console.error("Error in startSherlockGame handler:", error);
                io.to(sock.id).emit('error', "Error starting game: " + error.message);
            }
        });

        sock.on('investigateLocation', ({ roomName, locationId, playerId }) => {
            try {
                const game = listOfSherlockRooms.find(g => g.getGameID() === roomName);
                if (game) {
                    const result = game.investigateLocation(locationId, playerId);
                    if (result) {
                        io.to(roomName).emit('locationInvestigated', {
                            locationId,
                            playerId,
                            clue: result.clue,
                            foundClues: game.getFoundClues()
                        });
                    }
                }
            } catch (error) {
                console.error("Error in investigateLocation handler:", error);
                io.to(sock.id).emit('error', "Error investigating location: " + error.message);
            }
        });

        sock.on('submitSolution', ({ roomName, playerId, solution }) => {
            try {
                const game = listOfSherlockRooms.find(g => g.getGameID() === roomName);
                if (game) {
                    const result = game.checkSolution(solution);
                    io.to(roomName).emit('solutionResult', {
                        correct: result.correct,
                        message: result.message
                    });
                }
            } catch (error) {
                console.error("Error in submitSolution handler:", error);
                io.to(sock.id).emit('error', "Error submitting solution: " + error.message);
            }
        });

        sock.on('disconnect', () => {
            try {
                console.log("Socket disconnected: " + sock.id);

                // Remove player from all games
                for (let i = 0; i < listOfSherlockRooms.length; i++) {
                    const game = listOfSherlockRooms[i];
                    const player = game.playerLeave(sock.id);

                    if (player) {
                        console.log("Player " + player.getName() + " left room: " + game.getGameID());
                        io.to(game.getGameID()).emit('playerLeft', {
                            playerId: sock.id,
                            players: game.getPlayers().map(p => ({ id: p.getSock(), name: p.getName(), role: p.getRole() }))
                        });

                        // Clean up empty rooms
                        if (game.getTotalPlayers() === 0) {
                            console.log("Removing empty room: " + game.getGameID());
                            listOfSherlockRooms.splice(i, 1);
                            i--;
                        }
                    }
                }
            } catch (error) {
                console.error("Error in disconnect handler:", error);
            }
        });
    });
}

initializeSocketHandlers();

server.listen(port, () => {
    console.log(`Sherlock Holmes game server listening on port ${port}`);
});

