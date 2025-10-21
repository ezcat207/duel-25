// AI Engine Module
// MCTS (Monte Carlo Tree Search) based AI for Duel 25

// MCTS AI 選牌
function mctsChooseCard(gameStateForAI) {
    const { computerHand, playerHp, computerHp } = gameStateForAI;
    let bestCard = 0;
    let bestWinRate = -1;
    let debugInfo = [];

    // 對每張手牌模擬 5000 次對局
    for (let i = 0; i < computerHand.length; i++) {
        let wins = 0;
        for (let sim = 0; sim < 5000; sim++) {
            if (simulateGame(gameStateForAI, i)) wins++;
        }
        const winRate = wins / 5000;
        const card = computerHand[i];
        debugInfo.push(`${formatCard(card)}: ${(winRate * 100).toFixed(1)}% 勝率`);

        if (winRate > bestWinRate) {
            bestWinRate = winRate;
            bestCard = i;
        }
    }

    // 輸出 debug 資訊
    console.log(`🤖 MCTS 思考中... (血量 ${computerHp}/${playerHp})`);
    console.log(debugInfo.join(' | '));
    console.log(`→ 選擇 ${formatCard(computerHand[bestCard])} (${(bestWinRate * 100).toFixed(1)}% 勝率)`);

    return bestCard;
}

// 模擬完整對局（電腦視角，回傳電腦是否獲勝）
function simulateGame(gameStateForSim, computerCardIndex) {
    let simPlayerHp = gameStateForSim.playerHp;
    let simComputerHp = gameStateForSim.computerHp;
    let simDeck = [...gameStateForSim.deck];
    let simPlayerHand = [...gameStateForSim.playerHand];
    let simComputerHand = [...gameStateForSim.computerHand];

    // 第一回合：電腦出指定牌，玩家隨機出牌
    const computerCard = simComputerHand.splice(computerCardIndex, 1)[0];
    const playerCard = simPlayerHand.splice(Math.floor(Math.random() * simPlayerHand.length), 1)[0];

    const result = simulateBattle(playerCard, computerCard, simPlayerHp, simComputerHp);
    simPlayerHp = result.playerHp;
    simComputerHp = result.computerHp;

    if (simPlayerHp <= 0) return true;
    if (simComputerHp <= 0) return false;

    // 補牌並繼續隨機對局
    while (simPlayerHand.length < 5 && simDeck.length > 0) simPlayerHand.push(simDeck.pop());
    while (simComputerHand.length < 5 && simDeck.length > 0) simComputerHand.push(simDeck.pop());

    // 後續回合都隨機出牌
    for (let turn = 0; turn < 20 && simPlayerHp > 0 && simComputerHp > 0 && simDeck.length > 0; turn++) {
        if (simPlayerHand.length === 0 || simComputerHand.length === 0) break;

        const pCard = simPlayerHand.splice(Math.floor(Math.random() * simPlayerHand.length), 1)[0];
        const cCard = simComputerHand.splice(Math.floor(Math.random() * simComputerHand.length), 1)[0];

        const battleResult = simulateBattle(pCard, cCard, simPlayerHp, simComputerHp);
        simPlayerHp = battleResult.playerHp;
        simComputerHp = battleResult.computerHp;

        if (simPlayerHp <= 0) return true;
        if (simComputerHp <= 0) return false;

        while (simPlayerHand.length < 5 && simDeck.length > 0) simPlayerHand.push(simDeck.pop());
        while (simComputerHand.length < 5 && simDeck.length > 0) simComputerHand.push(simDeck.pop());
    }

    return simComputerHp > simPlayerHp;
}
