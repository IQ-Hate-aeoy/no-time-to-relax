// PeerJS WebRTC P2P Multiplayer Manager (Host-Authoritative, Zero Server Required!)
(function () {
  const ROOM_PREFIX = 'nttr-relax-';

  function genCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  class NetManager {
    constructor() {
      this.peer = null;
      this.role = null; // 'host' | 'client'
      this.roomCode = null;
      this.myPeerId = null;
      this.conns = new Map(); // peerId -> DataConnection (host only)
      this.hostConn = null; // client only
      this.lobbyPlayers = []; // [{ peerId, name, ready }]
      this.onUpdate = null;
      this.onState = null;
      this.onToast = null;
    }

    emitToast(msg, type = 'info') {
      if (this.onToast) this.onToast(msg, type);
    }

    emitUpdate() {
      if (this.onUpdate) this.onUpdate(this.getSnapshot());
    }

    getSnapshot() {
      return {
        active: Boolean(this.role),
        role: this.role,
        roomCode: this.roomCode,
        myPeerId: this.myPeerId,
        lobbyPlayers: this.lobbyPlayers.slice(),
        shareUrl: this.roomCode ? `${location.origin}${location.pathname}?room=${this.roomCode}` : '',
      };
    }

    cleanup() {
      try {
        this.conns.forEach((c) => c.close());
        this.conns.clear();
        if (this.hostConn) this.hostConn.close();
        this.hostConn = null;
        if (this.peer) this.peer.destroy();
      } catch (_) {}
      this.peer = null;
      this.role = null;
      this.roomCode = null;
      this.myPeerId = null;
      this.lobbyPlayers = [];
      this.emitUpdate();
    }

    hasPeerJS() {
      return typeof window.Peer === 'function';
    }

    hostRoom(playerName) {
      return new Promise((resolve, reject) => {
        if (!this.hasPeerJS()) {
          return reject(new Error('PeerJS library not loaded. Check your internet connection or play Local/AI mode.'));
        }
        this.cleanup();
        const code = genCode();
        const peer = new window.Peer(ROOM_PREFIX + code, {
          debug: 0,
        });
        this.peer = peer;
        this.role = 'host';
        this.roomCode = code;

        peer.on('open', (id) => {
          this.myPeerId = id;
          this.lobbyPlayers = [{ peerId: id, name: playerName || 'Host', isHost: true }];
          this.emitUpdate();
          resolve(this.getSnapshot());
        });

        peer.on('connection', (conn) => {
          conn.on('open', () => {
            if (this.lobbyPlayers.length >= 4) {
              conn.send({ type: 'error', msg: 'Room is full (max 4 players).' });
              setTimeout(() => conn.close(), 200);
              return;
            }
            this.conns.set(conn.peer, conn);
          });

          conn.on('data', (msg) => {
            this.handleHostMessage(conn, msg);
          });

          conn.on('close', () => {
            this.conns.delete(conn.peer);
            this.lobbyPlayers = this.lobbyPlayers.filter((p) => p.peerId !== conn.peer);
            this.broadcast({ type: 'lobby', players: this.lobbyPlayers });
            this.emitUpdate();
            this.emitToast('A player disconnected.');
          });
        });

        peer.on('error', (err) => {
          this.emitToast('Network error: ' + (err.message || err.type), 'bad');
          reject(err);
        });
      });
    }

    joinRoom(code, playerName) {
      return new Promise((resolve, reject) => {
        if (!this.hasPeerJS()) {
          return reject(new Error('PeerJS library not loaded. Check your internet connection or play Local/AI mode.'));
        }
        const cleanCode = (code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (cleanCode.length < 4) return reject(new Error('Enter a valid 6-character room code.'));

        this.cleanup();
        const peer = new window.Peer({ debug: 0 });
        this.peer = peer;
        this.role = 'client';
        this.roomCode = cleanCode;

        peer.on('open', (id) => {
          this.myPeerId = id;
          const conn = peer.connect(ROOM_PREFIX + cleanCode, { reliable: true });
          this.hostConn = conn;

          conn.on('open', () => {
            conn.send({ type: 'join', name: playerName || 'Player' });
            this.emitUpdate();
            resolve(this.getSnapshot());
          });

          conn.on('data', (msg) => {
            this.handleClientMessage(msg);
          });

          conn.on('close', () => {
            this.emitToast('Disconnected from host.', 'bad');
          });

          conn.on('error', (err) => {
            reject(err);
          });
        });

        peer.on('error', (err) => {
          this.emitToast('Could not join room: ' + (err.message || err.type), 'bad');
          reject(err);
        });
      });
    }

    handleHostMessage(conn, msg) {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'join') {
        const name = String(msg.name || 'Player').slice(0, 16);
        if (!this.lobbyPlayers.find((p) => p.peerId === conn.peer)) {
          this.lobbyPlayers.push({ peerId: conn.peer, name, isHost: false });
        }
        this.broadcast({ type: 'lobby', players: this.lobbyPlayers });
        this.emitUpdate();
        this.emitToast(`${name} joined the room!`);
      } else if (msg.type === 'cmd') {
        if (this.onRemoteCmd) {
          this.onRemoteCmd(conn.peer, msg.cmd);
        }
      }
    }

    handleClientMessage(msg) {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'lobby') {
        this.lobbyPlayers = msg.players || [];
        this.emitUpdate();
      } else if (msg.type === 'state') {
        if (this.onState) this.onState(msg.state, msg.toast);
      } else if (msg.type === 'error') {
        this.emitToast(msg.msg, 'bad');
      }
    }

    broadcast(payload) {
      this.conns.forEach((conn) => {
        if (conn.open) {
          try {
            conn.send(payload);
          } catch (_) {}
        }
      });
    }

    broadcastState(game, toast = null) {
      if (this.role === 'host') {
        this.broadcast({ type: 'state', state: game, toast });
      }
    }

    sendCmd(cmd) {
      if (this.role === 'client' && this.hostConn && this.hostConn.open) {
        this.hostConn.send({ type: 'cmd', cmd });
      }
    }
  }

  window.Net = new NetManager();
})();
