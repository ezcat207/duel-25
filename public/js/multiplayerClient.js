// Multiplayer Client Module
// Handles Socket.IO communication and multiplayer game state

let socket = null;
let currentMode = null; // 'ai' or 'multiplayer'
let isInMultiplayerGame = false;
let myPlayerId = null;
let opponentPlayerId = null;
let currentRoomCode = null;
let isWaitingForOpponent = false;

// Initialize Socket.IO connection
function initSocket() {
    if (!socket) {
        socket = io();
        setupSocketListeners();
    }
}

// Setup Socket.IO event listeners
function setupSocketListeners() {
    // Player joined the room
    socket.on('playerJoined', (data) => {
        showStatus(`對手已加入！(${data.playerCount}/2)`, 'success');
        if (data.playerCount === 2) {
            document.getElementById('waitingMessage').textContent = '對手已就位！';
            document.getElementById('startGameBtn').style.display = 'block';
        }
    });

    // Room is ready (2 players)
    socket.on('roomReady', (data) => {
        showStatus(data.message, 'success');
    });

    // Game started
    socket.on('gameStarted', (data) => {
        myPlayerId = data.yourId;
        opponentPlayerId = data.opponentId;
        isInMultiplayerGame = true;

        // Initialize multiplayer game
        initMultiplayerGame(data);
    });

    // Opponent played a card
    socket.on('opponentPlayed', () => {
        showStatus('對手已出牌，等待處理...', 'info');
    });

    // Battle result received
    socket.on('battleResult', (data) => {
        handleBattleResult(data);
    });

    // Player left
    socket.on('playerLeft', (data) => {
        showStatus(data.message, 'error');
        if (isInMultiplayerGame) {
            gameState.gameEnded = true;
            gameState.gameOverMessage = '對手已離開';
            updateDisplay();
            document.getElementById('restartButton').style.display = 'block';
        } else {
            // In lobby
            document.getElementById('waitingMessage').textContent = '對手離開了，等待新對手...';
            document.getElementById('startGameBtn').style.display = 'none';
        }
    });

    // Connection error
    socket.on('connect_error', (error) => {
        showStatus('連線錯誤，請重新整理頁面', 'error');
        console.error('Socket connection error:', error);
    });
}

// Create a new room
function createRoom(playerName) {
    initSocket();

    socket.emit('createRoom', playerName, (response) => {
        if (response.success) {
            currentRoomCode = response.roomCode;
            currentMode = 'multiplayer';

            // Show room info
            document.getElementById('displayRoomCode').textContent = response.roomCode;
            document.getElementById('roomInfo').style.display = 'block';
            document.querySelector('.mode-buttons').style.display = 'none';
            document.querySelector('.input-group').style.display = 'none';

            showStatus(`房間已建立！代碼：${response.roomCode}`, 'success');
        } else {
            showStatus(response.message || '建立房間失敗', 'error');
        }
    });
}

// Join an existing room
function joinRoom(roomCode, playerName) {
    initSocket();

    socket.emit('joinRoom', roomCode.toUpperCase(), playerName, (response) => {
        if (response.success) {
            currentRoomCode = roomCode.toUpperCase();
            currentMode = 'multiplayer';

            // Show room info
            document.getElementById('displayRoomCode').textContent = currentRoomCode;
            document.getElementById('roomInfo').style.display = 'block';
            document.querySelector('.mode-buttons').style.display = 'none';
            document.querySelector('.input-group').style.display = 'none';
            document.getElementById('roomCodeInput').style.display = 'none';

            if (response.canStart) {
                document.getElementById('waitingMessage').textContent = '對手已就位！';
                document.getElementById('startGameBtn').style.display = 'block';
            }

            showStatus('成功加入房間！', 'success');
        } else {
            showStatus(response.message || '加入房間失敗', 'error');
        }
    });
}

// Start multiplayer game
function startMultiplayerGame() {
    socket.emit('startGame', (response) => {
        if (response.success) {
            showStatus('遊戲開始！', 'success');
        } else {
            showStatus(response.message || '開始遊戲失敗', 'error');
        }
    });
}

// Initialize multiplayer game state
function initMultiplayerGame(data) {
    // Hide lobby, show game
    document.getElementById('lobbyContainer').style.display = 'none';
    document.getElementById('gameContainer').style.display = 'block';

    // Set game mode info
    document.getElementById('gameModeInfo').textContent = `房間: ${currentRoomCode}`;

    // Initialize game state
    gameState = {
        playerHp: data.gameState.player1.id === myPlayerId ? data.gameState.player1.hp : data.gameState.player2.hp,
        computerHp: data.gameState.player1.id === myPlayerId ? data.gameState.player2.hp : data.gameState.player1.hp,
        playerHand: data.yourHand,
        computerHand: [], // We don't know opponent's hand
        deck: [],
        gameEnded: false,
        battleResult: '開始對戰！',
        gameOverMessage: ''
    };

    // Set player names
    const playerName = data.gameState.player1.id === myPlayerId ? data.gameState.player1.name : data.gameState.player2.name;
    const opponentName = data.gameState.player1.id === myPlayerId ? data.gameState.player2.name : data.gameState.player1.name;

    document.getElementById('playerName').textContent = playerName;
    document.getElementById('opponentName').textContent = opponentName;

    updateDisplay();
}

// Play card in multiplayer mode
function playCardMultiplayer(cardIndex) {
    if (gameState.gameEnded || isWaitingForOpponent) return;

    // Mark as waiting
    isWaitingForOpponent = true;
    const playedCard = gameState.playerHand[cardIndex];

    // Disable all cards
    disableAllCards();

    // Show waiting indicator
    document.getElementById('waitingIndicator').style.display = 'block';
    gameState.battleResult = `你出了 ${formatCard(playedCard)}，等待對手...`;
    updateDisplay();

    // Send to server
    socket.emit('playCard', cardIndex, (response) => {
        if (!response.success) {
            showStatus(response.message || '出牌失敗', 'error');
            isWaitingForOpponent = false;
            enableAllCards();
            document.getElementById('waitingIndicator').style.display = 'none';
        }
    });
}

// Handle battle result from server
function handleBattleResult(data) {
    isWaitingForOpponent = false;
    document.getElementById('waitingIndicator').style.display = 'none';

    // Process battle result
    const result = processBattle(
        data.yourCard,
        data.opponentCard,
        gameState.playerHp,
        gameState.computerHp,
        document.getElementById('playerName').textContent,
        document.getElementById('opponentName').textContent
    );

    gameState.playerHp = result.playerHp;
    gameState.computerHp = result.opponentHp;
    gameState.battleResult = result.battleLog.join('<br>');

    // Update hand
    gameState.playerHand = data.yourHand;

    // Check game end
    if (data.gameState.gameEnded || result.gameEnded) {
        gameState.gameEnded = true;

        if (gameState.playerHp <= 0 && gameState.computerHp <= 0) {
            gameState.gameOverMessage = '平手！';
        } else if (gameState.playerHp <= 0) {
            gameState.gameOverMessage = '你輸了！';
        } else if (gameState.computerHp <= 0) {
            gameState.gameOverMessage = '你贏了！';
        }
    }

    updateDisplay();

    // Re-enable cards if game continues
    if (!gameState.gameEnded) {
        enableAllCards();
    }
}

// Disable all cards (when waiting)
function disableAllCards() {
    const cards = document.querySelectorAll('.card');
    cards.forEach(card => {
        card.classList.add('disabled');
    });
}

// Enable all cards
function enableAllCards() {
    const cards = document.querySelectorAll('.card');
    cards.forEach(card => {
        card.classList.remove('disabled');
    });
}

// Leave lobby and return to mode selection
function leaveLobby() {
    if (socket) {
        socket.disconnect();
        socket = null;
    }

    currentMode = null;
    currentRoomCode = null;
    isInMultiplayerGame = false;
    myPlayerId = null;
    opponentPlayerId = null;

    // Reset UI
    document.getElementById('roomInfo').style.display = 'none';
    document.querySelector('.mode-buttons').style.display = 'flex';
    document.querySelector('.input-group').style.display = 'block';
    document.getElementById('startGameBtn').style.display = 'none';
    document.getElementById('statusMessage').textContent = '';
    document.getElementById('statusMessage').className = 'status-message';
}
