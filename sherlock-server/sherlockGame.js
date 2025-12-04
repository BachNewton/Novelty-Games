import Player from './player.js';

// Predefined mysteries
const MYSTERIES = [
    {
        id: 'the-stolen-jewel',
        title: 'The Stolen Jewel',
        description: 'A priceless diamond has been stolen from the museum. The security guard claims he saw nothing, but something doesn\'t add up.',
        culprit: 'Dr. Moriarty',
        location: 'Museum Storage Room',
        motive: 'To fund his criminal organization',
        solution: {
            culprit: 'Dr. Moriarty',
            location: 'Museum Storage Room',
            motive: 'To fund his criminal organization',
            method: 'Used a duplicate key and replaced the jewel with a fake'
        },
        clues: [
            { id: 'clue1', location: 'Museum Entrance', description: 'A muddy footprint near the entrance', hint: 'The footprint matches a size 10 boot' },
            { id: 'clue2', location: 'Security Office', description: 'Security footage shows a figure at 2 AM', hint: 'The figure was wearing a distinctive hat' },
            { id: 'clue3', location: 'Museum Storage Room', description: 'A broken lock mechanism', hint: 'The lock was picked, not forced' },
            { id: 'clue4', location: 'Curator\'s Office', description: 'A note with suspicious handwriting', hint: 'The handwriting matches known criminal documents' },
            { id: 'clue5', location: 'Museum Storage Room', description: 'A fake diamond left behind', hint: 'The fake is of exceptional quality' },
            { id: 'clue6', location: 'Museum Entrance', description: 'A receipt for expensive tools', hint: 'Purchased the day before the theft' }
        ],
        locations: [
            { id: 'museum-entrance', name: 'Museum Entrance', description: 'The grand entrance to the museum' },
            { id: 'security-office', name: 'Security Office', description: 'Where the security guard monitors the museum' },
            { id: 'storage-room', name: 'Museum Storage Room', description: 'Where valuable items are kept' },
            { id: 'curator-office', name: 'Curator\'s Office', description: 'The curator\'s private workspace' },
            { id: 'exhibition-hall', name: 'Exhibition Hall', description: 'The main public viewing area' }
        ]
    },
    {
        id: 'the-missing-heir',
        title: 'The Missing Heir',
        description: 'Lord Blackwood\'s son has disappeared. The family claims he ran away, but you suspect foul play.',
        culprit: 'Lady Blackwood',
        location: 'Family Estate Basement',
        motive: 'To inherit the family fortune',
        solution: {
            culprit: 'Lady Blackwood',
            location: 'Family Estate Basement',
            motive: 'To inherit the family fortune',
            method: 'Locked him in the basement and forged a runaway letter'
        },
        clues: [
            { id: 'clue1', location: 'Family Estate Basement', description: 'A torn piece of clothing', hint: 'Matches the missing heir\'s favorite shirt' },
            { id: 'clue2', location: 'Lord Blackwood\'s Study', description: 'A letter claiming the heir ran away', hint: 'The handwriting doesn\'t match the heir\'s' },
            { id: 'clue3', location: 'Family Estate Basement', description: 'Fresh food scraps', hint: 'Someone has been eating here recently' },
            { id: 'clue4', location: 'Lady Blackwood\'s Room', description: 'A duplicate key to the basement', hint: 'Why would she need this?' },
            { id: 'clue5', location: 'Lord Blackwood\'s Study', description: 'A will showing Lady Blackwood as next heir', hint: 'Dated just before the disappearance' },
            { id: 'clue6', location: 'Family Estate Basement', description: 'Scratches on the door', hint: 'Made from the inside' }
        ],
        locations: [
            { id: 'estate-entrance', name: 'Estate Entrance', description: 'The main entrance to the Blackwood estate' },
            { id: 'lord-study', name: 'Lord Blackwood\'s Study', description: 'Where Lord Blackwood conducts business' },
            { id: 'estate-basement', name: 'Family Estate Basement', description: 'A dark, rarely used basement' },
            { id: 'lady-room', name: 'Lady Blackwood\'s Room', description: 'Lady Blackwood\'s private quarters' },
            { id: 'dining-hall', name: 'Dining Hall', description: 'Where the family takes meals' }
        ]
    }
];

export default class SherlockGame {
    constructor(gameID) {
        this.gameHost = null;
        this.password = '';
        this.totalPlayers = 0;
        this.players = [];
        this.gameID = gameID;
        this.started = false;
        this.mystery = null;
        this.clues = [];
        this.locations = [];
        this.foundClues = [];
        this.currentMysteryIndex = 0;
    }

    getGameID() {
        return this.gameID;
    }

    setPassword(password) {
        this.password = password;
    }

    getPassword() {
        return this.password;
    }

    getHost() {
        return this.gameHost;
    }

    getTotalPlayers() {
        return this.totalPlayers;
    }

    getPlayers() {
        return this.players;
    }

    getMystery() {
        return this.mystery;
    }

    getClues() {
        return this.clues;
    }

    getLocations() {
        return this.locations;
    }

    getFoundClues() {
        return this.foundClues;
    }

    checkIfNameIsInGame(name) {
        for (let i = 0; i < this.players.length; i++) {
            if (this.players[i].getName() === name) {
                return true;
            }
        }
        return false;
    }

    playerJoin(player) {
        if (this.gameHost === null) {
            this.gameHost = player;
        }
        this.players.push(player);
        this.totalPlayers++;
    }

    playerLeave(sockID) {
        for (let i = 0; i < this.totalPlayers; i++) {
            if (this.players[i].getSock() === sockID) {
                const player = this.players[i];
                this.players.splice(i, 1);
                this.totalPlayers--;

                if (this.players.length > 0) {
                    this.gameHost = this.players[0];
                } else {
                    this.gameHost = null;
                }

                return player;
            }
        }
        return null;
    }

    assignRoles() {
        if (this.totalPlayers === 2) {
            // Randomly assign roles
            const roles = ['holmes', 'watson'];
            const shuffled = roles.sort(() => Math.random() - 0.5);

            this.players[0].setRole(shuffled[0]);
            this.players[1].setRole(shuffled[1]);
        }
    }

    startGame() {
        if (this.totalPlayers !== 2 || this.started) {
            return false;
        }

        // Select a random mystery
        this.currentMysteryIndex = Math.floor(Math.random() * MYSTERIES.length);
        this.mystery = MYSTERIES[this.currentMysteryIndex];
        this.clues = [...this.mystery.clues];
        this.locations = [...this.mystery.locations];
        this.foundClues = [];
        this.started = true;

        return true;
    }

    investigateLocation(locationId, playerId) {
        if (!this.started) {
            return null;
        }

        // Find clues at this location
        const cluesAtLocation = this.clues.filter(clue => clue.location === this.getLocationNameById(locationId));

        if (cluesAtLocation.length === 0) {
            return { clue: null, message: 'Nothing of interest found here.' };
        }

        // Return a random clue from this location that hasn't been found yet
        const availableClues = cluesAtLocation.filter(clue =>
            !this.foundClues.some(found => found.id === clue.id)
        );

        if (availableClues.length === 0) {
            return { clue: null, message: 'You\'ve already found everything here.' };
        }

        const randomClue = availableClues[Math.floor(Math.random() * availableClues.length)];
        this.foundClues.push(randomClue);

        return {
            clue: randomClue,
            message: `You found: ${randomClue.description}`
        };
    }

    getLocationNameById(locationId) {
        const location = this.locations.find(loc => loc.id === locationId);
        return location ? location.name : null;
    }

    checkSolution(solution) {
        if (!this.started || !this.mystery) {
            return { correct: false, message: 'Game not started yet.' };
        }

        const correct =
            solution.culprit === this.mystery.solution.culprit &&
            solution.location === this.mystery.solution.location &&
            solution.motive === this.mystery.solution.motive;

        if (correct) {
            return {
                correct: true,
                message: 'Brilliant deduction! You\'ve solved the mystery!'
            };
        } else {
            let wrongParts = [];
            if (solution.culprit !== this.mystery.solution.culprit) {
                wrongParts.push('culprit');
            }
            if (solution.location !== this.mystery.solution.location) {
                wrongParts.push('location');
            }
            if (solution.motive !== this.mystery.solution.motive) {
                wrongParts.push('motive');
            }

            return {
                correct: false,
                message: `Not quite right. Review your evidence about: ${wrongParts.join(', ')}.`
            };
        }
    }
}

