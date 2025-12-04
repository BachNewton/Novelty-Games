import handEvaluator from './handEvaluator.js';

/**
 * PokerBot - Decision-making logic for poker bots
 */
class PokerBot {
    /**
     * Makes a decision for the bot based on hand strength, position, and game state
     * @param {Player} botPlayer - The bot player making the decision
     * @param {pokerHand} hand - The current poker hand
     * @returns {string|number} - The action: "fold", "check", "call", or a number for raise amount
     */
    static makeDecision(botPlayer, hand) {
        const handStrength = this.evaluateHandStrength(botPlayer, hand);
        const position = this.getPosition(botPlayer, hand);
        const potOdds = this.calculatePotOdds(botPlayer, hand);
        const toCall = hand.getCurrBet() - botPlayer.getCurrMoneyInBettingRound();
        const stackSize = botPlayer.getStackSize();
        const isPreflop = hand.preflop;

        // If player is all-in, they can't make a decision
        if (botPlayer.isAllIn()) {
            return "playerIsAllIn";
        }

        // If there's no current bet (or we've already matched it), check is available
        if (hand.getCurrBet() === 0 || hand.getCurrBet() === botPlayer.getCurrMoneyInBettingRound()) {
            // With weak hands in early position, check/fold
            if (handStrength < 0.3 && position === "early") {
                return "check";
            }
            // With decent hands, bet to build pot
            if (handStrength > 0.5) {
                const potSize = hand.getPot();
                const betAmount = Math.min(
                    Math.floor(potSize * 0.6) + botPlayer.getCurrMoneyInBettingRound(),
                    Math.floor(stackSize * 0.3) + botPlayer.getCurrMoneyInBettingRound()
                );
                // Ensure minimum bet is at least big blind
                const minBet = botPlayer.getCurrMoneyInBettingRound() + hand.theGame.getBB();
                return Math.max(betAmount, minBet);
            }
            // Default to check with marginal hands
            return "check";
        }

        // There's a bet to call
        // Calculate if we should call based on pot odds and hand strength
        const shouldCall = this.shouldCall(handStrength, potOdds, toCall, stackSize, isPreflop);

        if (!shouldCall) {
            // Don't call, fold instead
            return "fold";
        }

        // Consider raising with strong hands
        if (handStrength > 0.7 && toCall < stackSize * 0.2) {
            // Raise 2-3x the current bet or 40% of stack, whichever is smaller
            const raiseAmount = Math.min(
                Math.floor(hand.getCurrBet() * 2.5),
                Math.floor(stackSize * 0.4) + botPlayer.getCurrMoneyInBettingRound()
            );
            return raiseAmount;
        }

        if (handStrength > 0.85) {
            // Very strong hand - more aggressive raise
            const raiseAmount = Math.min(
                Math.floor(hand.getCurrBet() * 3),
                Math.floor(stackSize * 0.6) + botPlayer.getCurrMoneyInBettingRound()
            );
            return raiseAmount;
        }

        // Just call
        return "call";
    }

    /**
     * Evaluates the strength of the bot's hand (0.0 to 1.0)
     * @param {Player} botPlayer - The bot player
     * @param {pokerHand} hand - The current poker hand
     * @returns {number} - Hand strength from 0.0 (weakest) to 1.0 (strongest)
     */
    static evaluateHandStrength(botPlayer, hand) {
        if (!botPlayer.getHand()) {
            return 0;
        }

        const communityCards = hand.communityCards || [];
        const handEval = new handEvaluator(communityCards);

        // Get numeric hand value
        const handValue = handEval.evaluateHandNumberValue(botPlayer.getHand());
        if (handValue === null) {
            return 0;
        }

        // Normalize hand value to 0-1 scale
        // Based on typical poker hand rankings:
        // High card: ~0.01-0.05
        // Pair: ~0.06-0.15
        // Two pair: ~0.16-0.25
        // Three of a kind: ~0.26-0.35
        // Straight: ~0.36-0.45
        // Flush: ~0.46-0.55
        // Full house: ~0.56-0.65
        // Four of a kind: ~0.66-0.75
        // Straight flush: ~0.76-0.85
        // Royal flush: 0.86+

        // Convert hand value to strength
        if (handValue < 100) {
            // High card
            const highCard = botPlayer.getHand().getHoleCard1().getNumber();
            const highCard2 = botPlayer.getHand().getHoleCard2().getNumber();
            const maxCard = Math.max(highCard, highCard2);
            return 0.01 + (maxCard / 14) * 0.04;
        } else if (handValue < 200) {
            // Pair
            return 0.06 + ((handValue - 100) / 100) * 0.09;
        } else if (handValue < 300) {
            // Two pair
            return 0.16 + ((handValue - 200) / 100) * 0.09;
        } else if (handValue < 400) {
            // Three of a kind
            return 0.26 + ((handValue - 300) / 100) * 0.09;
        } else if (handValue < 500) {
            // Straight
            return 0.36 + ((handValue - 400) / 100) * 0.09;
        } else if (handValue < 600) {
            // Flush
            return 0.46 + ((handValue - 500) / 100) * 0.09;
        } else if (handValue < 700) {
            // Full house
            return 0.56 + ((handValue - 600) / 100) * 0.09;
        } else if (handValue < 800) {
            // Four of a kind
            return 0.66 + ((handValue - 700) / 100) * 0.09;
        } else {
            // Straight flush or royal flush
            return 0.76 + Math.min(((handValue - 800) / 100) * 0.1, 0.15);
        }
    }

    /**
     * Determines the bot's position relative to the dealer
     * @param {Player} botPlayer - The bot player
     * @param {pokerHand} hand - The current poker hand
     * @returns {string} - "early", "middle", or "late"
     */
    static getPosition(botPlayer, hand) {
        const players = hand.getPlayers();
        const dealer = hand.getDealer();

        // Find positions
        const dealerIndex = players.indexOf(dealer);
        const botIndex = players.indexOf(botPlayer);

        if (dealerIndex === -1 || botIndex === -1) {
            return "middle"; // Default
        }

        const relativePosition = (botIndex - dealerIndex + players.length) % players.length;
        const totalPlayers = players.length;

        // Early position: first 30% of players after dealer
        if (relativePosition <= Math.ceil(totalPlayers * 0.3)) {
            return "early";
        }
        // Late position: last 30% of players (including dealer button)
        else if (relativePosition >= totalPlayers - Math.ceil(totalPlayers * 0.3)) {
            return "late";
        }
        // Middle position
        else {
            return "middle";
        }
    }

    /**
     * Calculates pot odds (ratio of pot size to cost of calling)
     * @param {Player} botPlayer - The bot player
     * @param {pokerHand} hand - The current poker hand
     * @returns {number} - Pot odds as a decimal (e.g., 0.33 for 2:1 odds)
     */
    static calculatePotOdds(botPlayer, hand) {
        const toCall = hand.getCurrBet() - botPlayer.getCurrMoneyInBettingRound();
        if (toCall <= 0) {
            return 1.0; // No call needed
        }
        const pot = hand.getPot();
        return toCall / (pot + toCall);
    }

    /**
     * Determines if the bot should call based on hand strength and pot odds
     * @param {number} handStrength - Hand strength (0.0 to 1.0)
     * @param {number} potOdds - Pot odds as decimal
     * @param {number} toCall - Amount needed to call
     * @param {number} stackSize - Bot's remaining stack
     * @param {boolean} isPreflop - Whether this is preflop
     * @returns {boolean} - True if bot should call
     */
    static shouldCall(handStrength, potOdds, toCall, stackSize, isPreflop) {
        // If calling would commit too much of stack with weak hand, fold
        if (toCall > stackSize * 0.3 && handStrength < 0.5) {
            return false;
        }

        // If pot odds are very good, call even with weaker hands
        if (potOdds < 0.2) {
            return handStrength > 0.25;
        }

        // Generally, call if hand strength > pot odds (positive expected value)
        // With some adjustment for preflop (tighter)
        const threshold = isPreflop ? potOdds + 0.1 : potOdds;
        return handStrength > threshold;
    }
}

export default PokerBot;

