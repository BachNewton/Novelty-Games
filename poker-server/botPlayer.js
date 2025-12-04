import Player from './player.js';

/**
 * BotPlayer - A Player subclass for computer-controlled players
 * Uses a special socket ID prefix to identify it as a bot
 */
class BotPlayer extends Player {
    constructor(name, stacksize, room) {
        // Use special socket ID format: "BOT_" + timestamp + "_" + name
        const botSocketId = "BOT_" + Date.now() + "_" + name.replace(/\s/g, "_");
        super(name, stacksize, botSocketId, room);
        this.isBot = true;
    }

    /**
     * Check if a socket ID belongs to a bot
     */
    static isBotSocketId(sockId) {
        return sockId && sockId.startsWith("BOT_");
    }
}

export default BotPlayer;

