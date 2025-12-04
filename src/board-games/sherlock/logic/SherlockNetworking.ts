import io from 'socket.io-client';
import { isLocalhost } from '../../../util/Localhost';
import { GameData, Mystery, Clue, Location, Player } from '../data/GameData';

const PROD_SERVER = 'https://novelty-games.mooo.com:8081';
const DEV_SERVER = 'http://localhost:8081';

export interface SherlockNetworking {
    connect: (username: string) => void;
    createRoom: (roomName: string, password?: string) => void;
    joinRoom: (roomName: string, password?: string) => void;
    startGame: () => void;
    investigateLocation: (locationId: string) => void;
    submitSolution: (solution: { culprit: string; location: string; motive: string }) => void;
    onRoomPlayers: (callback: (players: Player[]) => void) => void;
    onRolesAssigned: (callback: (players: Player[]) => void) => void;
    onGameStarted: (callback: (data: { mystery: Mystery; clues: Clue[]; locations: Location[] }) => void) => void;
    onLocationInvestigated: (callback: (data: { locationId: string; playerId: string; clue: Clue | null; foundClues: Clue[] }) => void) => void;
    onSolutionResult: (callback: (result: { correct: boolean; message: string }) => void) => void;
    onError: (callback: (message: string) => void) => void;
    onBadJoin: (callback: (message: string) => void) => void;
    onBadCreate: (callback: (message: string) => void) => void;
}

let instance: SherlockNetworking | null = null;

export function createSherlockNetworking(): SherlockNetworking {
    if (instance !== null) return instance;

    const url = isLocalhost() ? DEV_SERVER : PROD_SERVER;
    const socket = io(url);

    let username = 'username';
    let roomName = '';
    let socketId = '';

    socket.on('connect', () => {
        socketId = socket.id || '';
        if (instance) {
            (instance as any).socketId = socketId;
        }
    });

    const callbacks: {
        roomPlayers: (players: Player[]) => void;
        rolesAssigned: (players: Player[]) => void;
        gameStarted: (data: { mystery: Mystery; clues: Clue[]; locations: Location[] }) => void;
        locationInvestigated: (data: { locationId: string; playerId: string; clue: Clue | null; foundClues: Clue[] }) => void;
        solutionResult: (result: { correct: boolean; message: string }) => void;
        error: (message: string) => void;
        badJoin: (message: string) => void;
        badCreate: (message: string) => void;
    } = {
        roomPlayers: () => { },
        rolesAssigned: () => { },
        gameStarted: () => { },
        locationInvestigated: () => { },
        solutionResult: () => { },
        error: () => { },
        badJoin: () => { },
        badCreate: () => { }
    };

    socket.onAny((eventName, args) => {
        if (eventName === 'goodJoin') return;
        if (eventName === 'badJoin') return;
        if (eventName === 'goodCreate') return;
        if (eventName === 'badCreate') return;
        if (eventName === 'roomPlayers') return;
        if (eventName === 'rolesAssigned') return;
        if (eventName === 'gameStarted') return;
        if (eventName === 'locationInvestigated') return;
        if (eventName === 'solutionResult') return;
        if (eventName === 'error') return;
        if (eventName === 'playerLeft') return;

        console.log(`Unhandled event: ${eventName}`, args);
    });

    socket.on('goodCreate', () => {
        socket.emit('joinSherlockRoom', { roomName, username });
    });

    socket.on('badCreate', (message: string) => {
        callbacks.badCreate(message);
    });

    socket.on('goodJoin', () => {
        socket.emit('joinSherlockRoom', { roomName, username });
    });

    socket.on('badJoin', (message: string) => {
        callbacks.badJoin(message);
    });

    socket.on('roomPlayers', (data: { players: Player[] }) => {
        callbacks.roomPlayers(data.players);
    });

    socket.on('rolesAssigned', (data: { players: Player[] }) => {
        callbacks.rolesAssigned(data.players);
    });

    socket.on('gameStarted', (data: { mystery: Mystery; clues: Clue[]; locations: Location[] }) => {
        callbacks.gameStarted(data);
    });

    socket.on('locationInvestigated', (data: { locationId: string; playerId: string; clue: Clue | null; foundClues: Clue[] }) => {
        callbacks.locationInvestigated(data);
    });

    socket.on('solutionResult', (result: { correct: boolean; message: string }) => {
        callbacks.solutionResult(result);
    });

    socket.on('error', (message: string) => {
        callbacks.error(message);
    });

    socket.on('playerLeft', (data: { playerId: string; players: Player[] }) => {
        callbacks.roomPlayers(data.players);
    });

    instance = {
        connect: (name: string) => {
            username = name;
        },
        createRoom: (room: string, password?: string) => {
            roomName = room;
            socket.emit('createSherlockRoom', { username, roomName: room, password: password || '' });
        },
        joinRoom: (room: string, password?: string) => {
            roomName = room;
            socket.emit('joinSherlockAttempt', { username, roomName: room, password: password || '' });
        },
        startGame: () => {
            socket.emit('startSherlockGame', { roomName });
        },
        investigateLocation: (locationId: string) => {
            socket.emit('investigateLocation', { roomName, locationId, playerId: socketId });
        },
        submitSolution: (solution: { culprit: string; location: string; motive: string }) => {
            socket.emit('submitSolution', { roomName, playerId: socketId, solution });
        },
        onRoomPlayers: (callback: (players: Player[]) => void) => {
            callbacks.roomPlayers = callback;
        },
        onRolesAssigned: (callback: (players: Player[]) => void) => {
            callbacks.rolesAssigned = callback;
        },
        onGameStarted: (callback: (data: { mystery: Mystery; clues: Clue[]; locations: Location[] }) => void) => {
            callbacks.gameStarted = callback;
        },
        onLocationInvestigated: (callback: (data: { locationId: string; playerId: string; clue: Clue | null; foundClues: Clue[] }) => void) => {
            callbacks.locationInvestigated = callback;
        },
        onSolutionResult: (callback: (result: { correct: boolean; message: string }) => void) => {
            callbacks.solutionResult = callback;
        },
        onError: (callback: (message: string) => void) => {
            callbacks.error = callback;
        },
        onBadJoin: (callback: (message: string) => void) => {
            callbacks.badJoin = callback;
        },
        onBadCreate: (callback: (message: string) => void) => {
            callbacks.badCreate = callback;
        }
    };

    // Expose socketId for Game component
    (instance as any).socketId = socketId || socket.id || '';

    return instance;
}

