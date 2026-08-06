const HOST_PREFIX = "imposter-game-host-";

function hostPeerId(roomCode) {
  return `${HOST_PREFIX}${roomCode.toLowerCase()}`;
}

export class P2PNetwork {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.peer = null;
    this.mode = null;
    this.roomCode = null;
    this.connection = null;
    this.connections = new Map();
    this.closedIntentionally = false;
    this.openTimeout = null;
  }

  createRoom(roomCode) {
    this.teardown();
    this.mode = "host";
    this.roomCode = roomCode;
    this.closedIntentionally = false;
    if (!window.Peer) {
      this.fail("PeerJS could not load. Check your connection and refresh.");
      return;
    }
    this.callbacks.onStatus?.("connecting");
    try {
      this.peer = new window.Peer(hostPeerId(roomCode), { debug: 1 });
      this.bindPeer();
      this.armOpenTimeout();
    } catch (error) {
      this.fail(this.friendlyError(error));
    }
  }

  joinRoom(roomCode, player) {
    this.teardown();
    this.mode = "client";
    this.roomCode = roomCode;
    this.player = player;
    this.closedIntentionally = false;
    if (!window.Peer) {
      this.fail("PeerJS could not load. Check your connection and refresh.");
      return;
    }
    this.callbacks.onStatus?.("connecting");
    try {
      this.peer = new window.Peer(undefined, { debug: 1 });
      this.bindPeer();
      this.armOpenTimeout();
    } catch (error) {
      this.fail(this.friendlyError(error));
    }
  }

  bindPeer() {
    this.peer.on("open", () => {
      this.clearOpenTimeout();
      this.callbacks.onStatus?.("connected");
      this.callbacks.onOpen?.(this.mode, this.peer.id);
      if (this.mode === "client") this.connectToHost();
    });
    this.peer.on("connection", (connection) => this.acceptHostConnection(connection));
    this.peer.on("disconnected", () => {
      if (!this.closedIntentionally) this.callbacks.onStatus?.("connecting");
    });
    this.peer.on("close", () => {
      if (!this.closedIntentionally && this.mode === "client") this.callbacks.onHostDisconnected?.();
    });
    this.peer.on("error", (error) => {
      const fatalClientError = this.mode === "client" && ["peer-unavailable", "network", "server-error"].includes(error.type);
      if (fatalClientError) this.callbacks.onHostDisconnected?.();
      this.fail(this.friendlyError(error));
    });
  }

  connectToHost() {
    const connection = this.peer.connect(hostPeerId(this.roomCode), { reliable: true, serialization: "json" });
    this.connection = connection;
    this.bindConnection(connection, "host");
  }

  acceptHostConnection(connection) {
    this.bindConnection(connection, "client");
  }

  bindConnection(connection, direction) {
    connection.on("open", () => {
      if (direction === "host") {
        this.callbacks.onClientConnectionReady?.(connection);
        this.sendRaw({ kind: "hello", player: this.player }, connection);
      } else {
        this.callbacks.onIncomingConnection?.(connection);
      }
    });
    connection.on("data", (packet) => {
      if (direction === "client") this.callbacks.onHostPacket?.(packet, connection);
      else this.callbacks.onClientPacket?.(packet, connection);
    });
    connection.on("close", () => {
      if (direction === "client") this.callbacks.onClientConnectionClosed?.(connection.playerId);
      else if (!this.closedIntentionally) this.callbacks.onHostDisconnected?.();
    });
    connection.on("error", (error) => this.callbacks.onError?.(this.friendlyError(error)));
  }

  sendAction(action) {
    if (this.mode !== "client" || !this.connection?.open) {
      this.callbacks.onError?.("The signal is not connected yet.");
      return;
    }
    this.sendRaw({ kind: "action", action }, this.connection);
  }

  acceptPlayer(connection, publicState, privateState, playerId, accepted = true, reason = "") {
    const previousConnection = this.connections.get(playerId);
    if (previousConnection && previousConnection !== connection) previousConnection.close();
    connection.playerId = playerId;
    this.connections.set(playerId, connection);
    this.sendRaw({ kind: "joinAccepted", accepted, reason, playerId, roomCode: this.roomCode, state: publicState, privateState }, connection);
  }

  rejectPlayer(connection, reason) {
    this.sendRaw({ kind: "joinAccepted", accepted: false, reason }, connection);
    window.setTimeout(() => connection.close(), 120);
  }

  sendPrivate(playerId, privateState) {
    const connection = this.connections.get(playerId);
    if (connection?.open) this.sendRaw({ kind: "private", privateState }, connection);
  }

  sendPacket(playerId, packet) {
    const connection = this.connections.get(playerId);
    if (connection?.open) this.sendRaw(packet, connection);
  }

  dropPlayer(playerId, reason = "The host removed you from this room.") {
    const connection = this.connections.get(playerId);
    if (connection) {
      this.sendRaw({ kind: "removed", reason }, connection);
      window.setTimeout(() => connection.close(), 120);
    }
    this.connections.delete(playerId);
  }

  broadcast(publicState) {
    this.broadcastPacket({ kind: "state", state: publicState });
  }

  broadcastPacket(packet) {
    for (const connection of this.connections.values()) {
      if (connection.open) this.sendRaw(packet, connection);
    }
  }

  sendRaw(packet, connection) {
    try { connection?.send(packet); } catch (error) { this.callbacks.onError?.("Signal packet failed to send."); }
  }

  teardown() {
    this.clearOpenTimeout();
    this.closedIntentionally = true;
    for (const connection of this.connections.values()) connection.close();
    this.connections.clear();
    this.connection?.close();
    this.connection = null;
    this.peer?.destroy();
    this.peer = null;
  }

  armOpenTimeout() {
    this.clearOpenTimeout();
    this.openTimeout = window.setTimeout(() => {
      if (this.peer && !this.peer.open) this.fail("The signal server did not respond. Check your connection and try again.");
    }, 12000);
  }

  clearOpenTimeout() {
    if (this.openTimeout) window.clearTimeout(this.openTimeout);
    this.openTimeout = null;
  }

  fail(message) {
    this.clearOpenTimeout();
    this.callbacks.onStatus?.("idle");
    this.callbacks.onError?.(message);
    this.teardown();
  }

  friendlyError(error) {
    if (error?.type === "unavailable-id") return "That room code is already active. Try another code.";
    if (error?.type === "peer-unavailable") return "Room not found. Check the code and try again.";
    if (error?.type === "network") return "The peer-to-peer signal is unstable. Retrying...";
    return error?.message || "Something interrupted the signal.";
  }
}

export { HOST_PREFIX, hostPeerId };
