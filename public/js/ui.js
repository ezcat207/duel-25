// UI Controller Module
// Handles all UI interactions and game state display

// 遊戲狀態
let gameState = {
    playerHp: 25,
    computerHp: 25,
    playerHand: [],
    computerHand: [],
    deck: [],
    gameEnded: false,
    battleResult: '點擊手牌出牌開始對戰！',
    gameOverMessage: ''
};

// Show status message
function showStatus(message, type = 'info') {
    const statusEl = document.getElementById('statusMessage');
    statusEl.textContent = message;
    statusEl.className = `status-message ${type}`;
}

// Event Listeners Setup
document.addEventListener('DOMContentLoaded', () => {
    // Mode selection buttons
    document.getElementById('createRoomBtn').addEventListener('click', () => {
        const playerName = document.getElementById('playerNameInput').value.trim() || '玩家';
        createRoom(playerName);
    });

    document.getElementById('joinRoomBtn').addEventListener('click', () => {
        document.getElementById('roomCodeInput').style.display = 'block';
        document.querySelector('.mode-buttons').style.display = 'none';
    });

    document.getElementById('playAIBtn').addEventListener('click', () => {
        const playerName = document.getElementById('playerNameInput').value.trim() || '玩家';
        startAIGame(playerName);
    });

    // Room code input
    document.getElementById('joinRoomSubmit').addEventListener('click', () => {
        const roomCode = document.getElementById('roomCodeField').value.trim();
        const playerName = document.getElementById('playerNameInput').value.trim() || '玩家';

        if (roomCode.length === 6) {
            joinRoom(roomCode, playerName);
        } else {
            showStatus('請輸入6位房間代碼', 'error');
        }
    });

    document.getElementById('cancelJoin').addEventListener('click', () => {
        document.getElementById('roomCodeInput').style.display = 'none';
        document.querySelector('.mode-buttons').style.display = 'flex';
        document.getElementById('roomCodeField').value = '';
    });

    // Start game button (multiplayer)
    document.getElementById('startGameBtn').addEventListener('click', () => {
        startMultiplayerGame();
    });

    // Leave lobby
    document.getElementById('leaveLobby').addEventListener('click', () => {
        leaveLobby();
    });

    // Restart button
    document.getElementById('restartButton').addEventListener('click', () => {
        returnToLobby();
    });

    // Room code field - auto uppercase
    document.getElementById('roomCodeField').addEventListener('input', (e) => {
        e.target.value = e.target.value.toUpperCase();
    });
});

// Start AI game (single player)
function startAIGame(playerName) {
    currentMode = 'ai';

    // Hide lobby, show game
    document.getElementById('lobbyContainer').style.display = 'none';
    document.getElementById('gameContainer').style.display = 'block';

    // Set game mode info
    document.getElementById('gameModeInfo').textContent = '單人模式 vs AI';

    // Set player names
    document.getElementById('playerName').textContent = playerName;
    document.getElementById('opponentName').textContent = '電腦';

    // Initialize game
    initAIGame();
}

// Initialize AI game
function initAIGame() {
    // Reset game state
    gameState.playerHp = 25;
    gameState.computerHp = 25;
    gameState.gameEnded = false;
    gameState.gameOverMessage = '';
    gameState.battleResult = '點擊手牌出牌開始對戰！';

    // Create and shuffle deck
    const newDeck = shuffleDeck(createDeck());

    // Deal initial hands
    const initialPlayerHand = [];
    const initialComputerHand = [];

    for (let i = 0; i < 5; i++) {
        initialPlayerHand.push(newDeck.pop());
        initialComputerHand.push(newDeck.pop());
    }

    gameState.playerHand = initialPlayerHand;
    gameState.computerHand = initialComputerHand;
    gameState.deck = newDeck;

    updateDisplay();
}

// Play card (routes to AI or multiplayer)
function playCard(cardIndex) {
    if (gameState.gameEnded) return;

    if (currentMode === 'ai') {
        playCardAI(cardIndex);
    } else if (currentMode === 'multiplayer') {
        playCardMultiplayer(cardIndex);
    }
}

// Play card against AI
function playCardAI(cardIndex) {
    if (gameState.gameEnded) return;

    // Player plays card
    const newPlayerHand = [...gameState.playerHand];
    const playerCard = newPlayerHand.splice(cardIndex, 1)[0];

    // AI uses MCTS to choose card
    const newComputerHand = [...gameState.computerHand];
    const gameStateForAI = {
        playerHp: gameState.playerHp,
        computerHp: gameState.computerHp,
        deck: gameState.deck,
        playerHand: newPlayerHand,
        computerHand: newComputerHand
    };
    const computerCardIndex = mctsChooseCard(gameStateForAI);
    const computerCard = newComputerHand.splice(computerCardIndex, 1)[0];

    // Process battle
    const playerName = document.getElementById('playerName').textContent;
    const opponentName = document.getElementById('opponentName').textContent;

    const result = processBattle(
        playerCard,
        computerCard,
        gameState.playerHp,
        gameState.computerHp,
        playerName,
        opponentName
    );

    gameState.playerHp = result.playerHp;
    gameState.computerHp = result.opponentHp;
    gameState.battleResult = result.battleLog.join('<br>');

    // Check if game ended from battle
    if (result.gameEnded) {
        gameState.gameEnded = true;

        if (gameState.playerHp <= 0 && gameState.computerHp <= 0) {
            gameState.gameOverMessage = '平手！';
        } else if (gameState.playerHp <= 0) {
            gameState.gameOverMessage = '電腦勝利！';
        } else if (gameState.computerHp <= 0) {
            gameState.gameOverMessage = '你贏了！';
        }

        updateDisplay();
        return;
    }

    // Draw cards
    const { newPlayerHand: finalPlayerHand, newOpponentHand: finalComputerHand, newDeck } =
        drawCards(newPlayerHand, newComputerHand, gameState.deck);

    gameState.playerHand = finalPlayerHand;
    gameState.computerHand = finalComputerHand;
    gameState.deck = newDeck;

    // Check if deck is empty
    if (newDeck.length < 2 && !gameState.gameEnded) {
        gameState.gameEnded = true;
        gameState.gameOverMessage = '牌堆用完，平手！';
    }

    updateDisplay();
}

// Update display
function updateDisplay() {
    document.getElementById('playerHp').textContent = gameState.playerHp;
    document.getElementById('computerHp').textContent = gameState.computerHp;
    document.getElementById('battleResult').innerHTML = gameState.battleResult;
    document.getElementById('gameOverMessage').textContent = gameState.gameOverMessage;

    // Update hand display
    const playerHandDiv = document.getElementById('playerHand');
    playerHandDiv.innerHTML = '';
    gameState.playerHand.forEach((card, index) => {
        const cardDiv = document.createElement('div');
        cardDiv.className = 'card';
        cardDiv.textContent = formatCard(card);
        cardDiv.onclick = () => playCard(index);

        // Disable if game ended or waiting for opponent
        if (gameState.gameEnded || (currentMode === 'multiplayer' && isWaitingForOpponent)) {
            cardDiv.classList.add('disabled');
        }

        playerHandDiv.appendChild(cardDiv);
    });

    // Show/hide restart button
    const restartButton = document.getElementById('restartButton');
    if (gameState.gameEnded) {
        restartButton.style.display = 'block';
    } else {
        restartButton.style.display = 'none';
    }
}

// Return to lobby
function returnToLobby() {
    // Disconnect socket if in multiplayer
    if (socket && currentMode === 'multiplayer') {
        socket.disconnect();
        socket = null;
    }

    // Reset state
    currentMode = null;
    currentRoomCode = null;
    isInMultiplayerGame = false;
    myPlayerId = null;
    opponentPlayerId = null;
    isWaitingForOpponent = false;

    // Hide game, show lobby
    document.getElementById('gameContainer').style.display = 'none';
    document.getElementById('lobbyContainer').style.display = 'block';

    // Reset lobby UI
    document.getElementById('roomInfo').style.display = 'none';
    document.querySelector('.mode-buttons').style.display = 'flex';
    document.querySelector('.input-group').style.display = 'block';
    document.getElementById('roomCodeInput').style.display = 'none';
    document.getElementById('startGameBtn').style.display = 'none';
    document.getElementById('waitingMessage').textContent = '等待對手加入...';
    document.getElementById('statusMessage').textContent = '';
    document.getElementById('statusMessage').className = 'status-message';
    document.getElementById('roomCodeField').value = '';
    document.getElementById('waitingIndicator').style.display = 'none';

    // Reset game state
    gameState = {
        playerHp: 25,
        computerHp: 25,
        playerHand: [],
        computerHand: [],
        deck: [],
        gameEnded: false,
        battleResult: '點擊手牌出牌開始對戰！',
        gameOverMessage: ''
    };
}
