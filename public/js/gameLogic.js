// Game Logic Module
// Handles core game mechanics for Duel 25

// 建立一副完整的撲克牌
function createDeck() {
    const suits = ['♠️', '♥️', '♦️', '♣️'];
    const values = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    const newDeck = [];

    for (let suit of suits) {
        for (let value of values) {
            newDeck.push({ suit, value });
        }
    }

    return newDeck;
}

// 洗牌
function shuffleDeck(deck) {
    const shuffled = [...deck];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

// 取得牌的點數值
function getCardValue(card) {
    if (card.value === 'A') return 1;
    if (card.value === 'J') return 11;
    if (card.value === 'Q') return 12;
    if (card.value === 'K') return 13;
    return parseInt(card.value);
}

// 判斷牌的類型
function getCardType(card) {
    if (card.suit === '♠️' || card.suit === '♣️') return 'attack';
    if (card.suit === '♦️') return 'counter';
    if (card.suit === '♥️') return 'heal';
}

// 格式化顯示牌
function formatCard(card) {
    return `${card.value}${card.suit}`;
}

// 處理攻擊傷害
function processAttack(attackCard, targetHp) {
    const damage = getCardValue(attackCard);
    return Math.max(0, targetHp - damage);
}

// 處理回血
function processHeal(healCard, currentHp) {
    const healAmount = getCardValue(healCard);
    return Math.min(25, currentHp + healAmount);
}

// 處理一回合的戰鬥
function processBattle(playerCard, opponentCard, playerHp, opponentHp, playerName = '玩家', opponentName = '對手') {
    let battleLog = [];
    battleLog.push(`${playerName}出牌：${formatCard(playerCard)}`);
    battleLog.push(`${opponentName}出牌：${formatCard(opponentCard)}`);

    let newPlayerHp = playerHp;
    let newOpponentHp = opponentHp;

    const playerCardType = getCardType(playerCard);
    const opponentCardType = getCardType(opponentCard);

    // 第一階段：處理攻擊和反擊
    if (playerCardType === 'attack' && opponentCardType === 'attack') {
        // 雙方互相攻擊
        newOpponentHp = processAttack(playerCard, newOpponentHp);
        newPlayerHp = processAttack(opponentCard, newPlayerHp);
        battleLog.push(`雙方互相攻擊！`);
        battleLog.push(`${playerName}受傷 ${getCardValue(opponentCard)}，${opponentName}受傷 ${getCardValue(playerCard)}`);
    } else {
        // 玩家攻擊
        if (playerCardType === 'attack') {
            if (opponentCardType === 'counter') {
                newPlayerHp = processAttack(opponentCard, newPlayerHp);
                battleLog.push(`${playerName}攻擊被反擊！受到 ${getCardValue(opponentCard)} 反擊傷害`);
            } else {
                newOpponentHp = processAttack(playerCard, newOpponentHp);
                battleLog.push(`${playerName}攻擊！${opponentName}受到 ${getCardValue(playerCard)} 傷害`);
            }
        }

        // 對手攻擊
        if (opponentCardType === 'attack') {
            if (playerCardType === 'counter') {
                newOpponentHp = processAttack(playerCard, newOpponentHp);
                battleLog.push(`${opponentName}攻擊被反擊！受到 ${getCardValue(playerCard)} 反擊傷害`);
            } else {
                newPlayerHp = processAttack(opponentCard, newPlayerHp);
                battleLog.push(`${opponentName}攻擊！${playerName}受到 ${getCardValue(opponentCard)} 傷害`);
            }
        }
    }

    // 檢查致命傷害
    if (newPlayerHp <= 0 || newOpponentHp <= 0) {
        battleLog.push('致命傷害！遊戲結束！');
        return {
            playerHp: newPlayerHp,
            opponentHp: newOpponentHp,
            battleLog,
            gameEnded: true
        };
    }

    // 處理無效反擊
    if (playerCardType === 'counter' && opponentCardType !== 'attack') {
        battleLog.push(`${playerName}反擊無效（對方沒有攻擊）`);
    }
    if (opponentCardType === 'counter' && playerCardType !== 'attack') {
        battleLog.push(`${opponentName}反擊無效（對方沒有攻擊）`);
    }

    // 第二階段：處理回血
    if (playerCardType === 'heal') {
        const originalPlayerHp = newPlayerHp;
        newPlayerHp = processHeal(playerCard, newPlayerHp);
        battleLog.push(`${playerName}回血 ${newPlayerHp - originalPlayerHp} 點`);
    }

    if (opponentCardType === 'heal') {
        const originalOpponentHp = newOpponentHp;
        newOpponentHp = processHeal(opponentCard, newOpponentHp);
        battleLog.push(`${opponentName}回血 ${newOpponentHp - originalOpponentHp} 點`);
    }

    return {
        playerHp: newPlayerHp,
        opponentHp: newOpponentHp,
        battleLog,
        gameEnded: false
    };
}

// 快速戰鬥模擬（用於 AI）
function simulateBattle(playerCard, computerCard, playerHp, computerHp) {
    let newPlayerHp = playerHp;
    let newComputerHp = computerHp;

    const pType = getCardType(playerCard);
    const cType = getCardType(computerCard);

    // 攻擊和反擊邏輯
    if (pType === 'attack' && cType === 'attack') {
        newPlayerHp = Math.max(0, newPlayerHp - getCardValue(computerCard));
        newComputerHp = Math.max(0, newComputerHp - getCardValue(playerCard));
    } else {
        if (pType === 'attack') {
            if (cType === 'counter') {
                newPlayerHp = Math.max(0, newPlayerHp - getCardValue(computerCard));
            } else {
                newComputerHp = Math.max(0, newComputerHp - getCardValue(playerCard));
            }
        }
        if (cType === 'attack') {
            if (pType === 'counter') {
                newComputerHp = Math.max(0, newComputerHp - getCardValue(playerCard));
            } else {
                newPlayerHp = Math.max(0, newPlayerHp - getCardValue(computerCard));
            }
        }
    }

    // 如果有致命傷害就不回血了
    if (newPlayerHp <= 0 || newComputerHp <= 0) {
        return { playerHp: newPlayerHp, computerHp: newComputerHp };
    }

    // 回血
    if (pType === 'heal') newPlayerHp = Math.min(25, newPlayerHp + getCardValue(playerCard));
    if (cType === 'heal') newComputerHp = Math.min(25, newComputerHp + getCardValue(computerCard));

    return { playerHp: newPlayerHp, computerHp: newComputerHp };
}

// 補牌
function drawCards(currentPlayerHand, currentOpponentHand, currentDeck) {
    const newPlayerHand = [...currentPlayerHand];
    const newOpponentHand = [...currentOpponentHand];
    const newDeck = [...currentDeck];

    // 玩家補牌
    while (newPlayerHand.length < 5 && newDeck.length > 0) {
        newPlayerHand.push(newDeck.pop());
    }

    // 對手補牌
    while (newOpponentHand.length < 5 && newDeck.length > 0) {
        newOpponentHand.push(newDeck.pop());
    }

    return { newPlayerHand, newOpponentHand, newDeck };
}
