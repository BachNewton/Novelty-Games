export interface GameData {
    mystery: Mystery | null;
    clues: Clue[];
    locations: Location[];
    foundClues: Clue[];
    players: Player[];
    started: boolean;
}

export interface Mystery {
    id: string;
    title: string;
    description: string;
    culprit: string;
    location: string;
    motive: string;
    solution: Solution;
}

export interface Solution {
    culprit: string;
    location: string;
    motive: string;
    method: string;
}

export interface Clue {
    id: string;
    location: string;
    description: string;
    hint: string;
}

export interface Location {
    id: string;
    name: string;
    description: string;
}

export interface Player {
    id: string;
    name: string;
    role: 'holmes' | 'watson' | null;
}

