const express = require('express');
const http = require('http');
const socketIO = require('socket.io');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIO(server);

const PORT = process.env.PORT || 3000;

// Serve static files from the public directory
app.use(express.static(path.join(__dirname, 'public')));

// Data structures for game rooms and players
const rooms = new Map();
const playerRooms = new Map(); // Track which room each player is in

// Room class to manage game state
class Room {
  constructor(roomCode, creatorId) {
    this.roomCode = roomCode;
    this.players = [];
    this.playerData = new Map();
    this.gameState = null;
    this.createdAt = Date.now();
    this.gameStarted = false;
    this.waitingForMoves = new Set();
    this.currentMoves = new Map();
  }

  addPlayer(playerId, playerName) {
    if (this.players.length >= 2) {
      return { success: false, message: 'Room is full' };
    }

    this.players.push(playerId);
    this.playerData.set(playerId, {
      id: playerId,
      name: playerName || `Player ${this.players.length}`,
      ready: false
    });

    return { success: true };
  }

  removePlayer(playerId) {
    const index = this.players.indexOf(playerId);
    if (index > -1) {
      this.players.splice(index, 1);
      this.playerData.delete(playerId);
    }

    // Reset game if a player leaves during the game
    if (this.gameStarted) {
      this.gameStarted = false;
      this.gameState = null;
      this.waitingForMoves.clear();
      this.currentMoves.clear();
    }
  }

  isFull() {
    return this.players.length === 2;
  }

  isEmpty() {
    return this.players.length === 0;
  }

  canStartGame() {
    return this.players.length === 2;
  }

  initGame() {
    if (!this.canStartGame()) return false;

    // Create and shuffle deck
    const deck = this.createDeck();

    // Deal cards to both players
    const player1Hand = deck.splice(0, 5);
    const player2Hand = deck.splice(0, 5);

    this.gameState = {
      player1: {
        id: this.players[0],
        hp: 25,
        hand: player1Hand,
        name: this.playerData.get(this.players[0]).name
      },
      player2: {
        id: this.players[1],
        hp: 25,
        hand: player2Hand,
        name: this.playerData.get(this.players[1]).name
      },
      deck: deck,
      gameEnded: false,
      currentRound: 1
    };

    this.gameStarted = true;
    return true;
  }

  createDeck() {
    const suits = ['♠️', '♣️', '♦️', '♥️'];
    const values = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
    const deck = [];

    for (let suit of suits) {
      for (let value of values) {
        deck.push({ suit, value });
      }
    }

    // Shuffle deck
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }

    return deck;
  }

  submitMove(playerId, cardIndex) {
    if (!this.gameStarted || this.gameState.gameEnded) {
      return { success: false, message: 'Game not in progress' };
    }

    this.currentMoves.set(playerId, cardIndex);
    this.waitingForMoves.delete(playerId);

    // Check if both players have submitted their moves
    if (this.currentMoves.size === 2) {
      return { success: true, bothReady: true };
    }

    return { success: true, bothReady: false };
  }

  processBattle() {
    if (this.currentMoves.size !== 2) {
      return null;
    }

    const player1Id = this.players[0];
    const player2Id = this.players[1];

    const player1CardIndex = this.currentMoves.get(player1Id);
    const player2CardIndex = this.currentMoves.get(player2Id);

    const player1Card = this.gameState.player1.hand[player1CardIndex];
    const player2Card = this.gameState.player2.hand[player2CardIndex];

    // Calculate battle result
    const result = this.calculateBattle(player1Card, player2Card);

    // Remove played cards
    this.gameState.player1.hand.splice(player1CardIndex, 1);
    this.gameState.player2.hand.splice(player2CardIndex, 1);

    // Draw new cards if deck has cards
    if (this.gameState.deck.length > 0) {
      this.gameState.player1.hand.push(this.gameState.deck.pop());
    }
    if (this.gameState.deck.length > 0) {
      this.gameState.player2.hand.push(this.gameState.deck.pop());
    }

    // Check for game end
    if (this.gameState.player1.hp <= 0 || this.gameState.player2.hp <= 0) {
      this.gameState.gameEnded = true;
    }

    // Reset moves for next round
    this.currentMoves.clear();
    this.waitingForMoves = new Set([player1Id, player2Id]);
    this.gameState.currentRound++;

    return {
      player1Card,
      player2Card,
      result,
      newState: this.getGameStateForPlayers()
    };
  }

  calculateBattle(player1Card, player2Card) {
    const getCardValue = (card) => {
      if (card.value === 'A') return 1;
      if (card.value === 'J') return 11;
      if (card.value === 'Q') return 12;
      if (card.value === 'K') return 13;
      return parseInt(card.value);
    };

    const isAttack = (card) => card.suit === '♠️' || card.suit === '♣️';
    const isCounter = (card) => card.suit === '♦️';
    const isHeal = (card) => card.suit === '♥️';

    const p1Value = getCardValue(player1Card);
    const p2Value = getCardValue(player2Card);

    let p1Damage = 0;
    let p2Damage = 0;
    let battleLog = [];

    // Attack phase
    if (isAttack(player1Card) && !isCounter(player2Card)) {
      p2Damage += p1Value;
      battleLog.push(`${this.gameState.player1.name} attacks for ${p1Value} damage`);
    } else if (isAttack(player1Card) && isCounter(player2Card)) {
      p1Damage += p2Value;
      battleLog.push(`${this.gameState.player2.name} counters and reflects ${p2Value} damage`);
    }

    if (isAttack(player2Card) && !isCounter(player1Card)) {
      p1Damage += p2Value;
      battleLog.push(`${this.gameState.player2.name} attacks for ${p2Value} damage`);
    } else if (isAttack(player2Card) && isCounter(player1Card)) {
      p2Damage += p1Value;
      battleLog.push(`${this.gameState.player1.name} counters and reflects ${p1Value} damage`);
    }

    // Apply damage
    this.gameState.player1.hp -= p1Damage;
    this.gameState.player2.hp -= p2Damage;

    // Heal phase (only if player survives)
    if (isHeal(player1Card) && this.gameState.player1.hp > 0) {
      const healAmount = p1Value;
      this.gameState.player1.hp = Math.min(25, this.gameState.player1.hp + healAmount);
      battleLog.push(`${this.gameState.player1.name} heals for ${healAmount} HP`);
    }

    if (isHeal(player2Card) && this.gameState.player2.hp > 0) {
      const healAmount = p2Value;
      this.gameState.player2.hp = Math.min(25, this.gameState.player2.hp + healAmount);
      battleLog.push(`${this.gameState.player2.name} heals for ${healAmount} HP`);
    }

    return {
      player1Damage: p1Damage,
      player2Damage: p2Damage,
      player1NewHp: this.gameState.player1.hp,
      player2NewHp: this.gameState.player2.hp,
      battleLog
    };
  }

  getGameStateForPlayers() {
    return {
      player1: {
        id: this.gameState.player1.id,
        hp: this.gameState.player1.hp,
        handSize: this.gameState.player1.hand.length,
        name: this.gameState.player1.name
      },
      player2: {
        id: this.gameState.player2.id,
        hp: this.gameState.player2.hp,
        handSize: this.gameState.player2.hand.length,
        name: this.gameState.player2.name
      },
      deckSize: this.gameState.deck.length,
      gameEnded: this.gameState.gameEnded,
      currentRound: this.gameState.currentRound
    };
  }

  getHandForPlayer(playerId) {
    if (playerId === this.gameState.player1.id) {
      return this.gameState.player1.hand;
    } else if (playerId === this.gameState.player2.id) {
      return this.gameState.player2.hand;
    }
    return [];
  }
}

// Generate a unique 6-character room code
function generateRoomCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log(`New connection: ${socket.id}`);

  // Create a new room
  socket.on('createRoom', (playerName, callback) => {
    let roomCode;
    do {
      roomCode = generateRoomCode();
    } while (rooms.has(roomCode));

    const room = new Room(roomCode, socket.id);
    const result = room.addPlayer(socket.id, playerName);

    if (result.success) {
      rooms.set(roomCode, room);
      playerRooms.set(socket.id, roomCode);
      socket.join(roomCode);

      console.log(`Room created: ${roomCode} by ${socket.id}`);

      callback({
        success: true,
        roomCode,
        playerCount: room.players.length
      });
    } else {
      callback({ success: false, message: result.message });
    }
  });

  // Join an existing room
  socket.on('joinRoom', (roomCode, playerName, callback) => {
    const room = rooms.get(roomCode);

    if (!room) {
      return callback({ success: false, message: 'Room not found' });
    }

    if (room.isFull()) {
      return callback({ success: false, message: 'Room is full' });
    }

    const result = room.addPlayer(socket.id, playerName);

    if (result.success) {
      playerRooms.set(socket.id, roomCode);
      socket.join(roomCode);

      console.log(`${socket.id} joined room ${roomCode}`);

      // Notify the other player
      socket.to(roomCode).emit('playerJoined', {
        playerName,
        playerCount: room.players.length
      });

      callback({
        success: true,
        roomCode,
        playerCount: room.players.length,
        canStart: room.canStartGame()
      });

      // If room is full, notify both players they can start
      if (room.canStartGame()) {
        io.to(roomCode).emit('roomReady', {
          message: 'Both players connected. Ready to start!'
        });
      }
    } else {
      callback({ success: false, message: result.message });
    }
  });

  // Start the game
  socket.on('startGame', (callback) => {
    const roomCode = playerRooms.get(socket.id);
    const room = rooms.get(roomCode);

    if (!room) {
      return callback({ success: false, message: 'Room not found' });
    }

    if (!room.canStartGame()) {
      return callback({ success: false, message: 'Need 2 players to start' });
    }

    const success = room.initGame();

    if (success) {
      const gameState = room.getGameStateForPlayers();

      // Send game state to both players
      room.players.forEach(playerId => {
        const playerSocket = io.sockets.sockets.get(playerId);
        if (playerSocket) {
          playerSocket.emit('gameStarted', {
            gameState,
            yourHand: room.getHandForPlayer(playerId),
            yourId: playerId,
            opponentId: room.players.find(id => id !== playerId)
          });
        }
      });

      // Initialize waiting for moves
      room.waitingForMoves = new Set(room.players);

      callback({ success: true });
    } else {
      callback({ success: false, message: 'Failed to start game' });
    }
  });

  // Submit a card play
  socket.on('playCard', (cardIndex, callback) => {
    const roomCode = playerRooms.get(socket.id);
    const room = rooms.get(roomCode);

    if (!room) {
      return callback({ success: false, message: 'Room not found' });
    }

    const result = room.submitMove(socket.id, cardIndex);

    if (!result.success) {
      return callback(result);
    }

    // Notify opponent that this player has played
    socket.to(roomCode).emit('opponentPlayed');

    callback({ success: true, waiting: !result.bothReady });

    // If both players have played, process the battle
    if (result.bothReady) {
      const battleResult = room.processBattle();

      if (battleResult) {
        // Send battle results to both players
        room.players.forEach((playerId, index) => {
          const playerSocket = io.sockets.sockets.get(playerId);
          if (playerSocket) {
            playerSocket.emit('battleResult', {
              yourCard: index === 0 ? battleResult.player1Card : battleResult.player2Card,
              opponentCard: index === 0 ? battleResult.player2Card : battleResult.player1Card,
              result: battleResult.result,
              gameState: battleResult.newState,
              yourHand: room.getHandForPlayer(playerId)
            });
          }
        });
      }
    }
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log(`Disconnected: ${socket.id}`);

    const roomCode = playerRooms.get(socket.id);
    if (roomCode) {
      const room = rooms.get(roomCode);
      if (room) {
        room.removePlayer(socket.id);

        // Notify other players in the room
        socket.to(roomCode).emit('playerLeft', {
          message: 'Opponent disconnected'
        });

        // Delete room if empty
        if (room.isEmpty()) {
          rooms.delete(roomCode);
          console.log(`Room ${roomCode} deleted`);
        }
      }
      playerRooms.delete(socket.id);
    }
  });

  // Play against AI
  socket.on('playWithAI', (playerName, callback) => {
    // For AI mode, client handles everything
    // This is just an acknowledgment
    callback({ success: true, mode: 'ai' });
  });
});

// Start server
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Open http://localhost:${PORT} in your browser`);
});
