import { CATEGORY_NAMES, DOODLE_WORDS, getRandomPair } from "./words.js?v=0.9.6";
import { P2PNetwork } from "./network.js?v=0.9.6";

const SESSION_KEY = "imposter-signal-session";
const HOST_STATE_KEY = "imposter-signal-host-state";
const MAX_PLAYERS = 8;
const MIN_PLAYERS = 3;
const DOODLE_MAX_STROKES = 180;
const DOODLE_MAX_POINTS = 14000;
const DOODLE_MAX_POINTS_PER_STROKE = 96;
const DOODLE_PREVIEW_INTERVAL = 60;
const DOODLE_WORD_SELECT_TIME = 15;
const DOODLE_GUESS_POINTS = [1000, 700, 500, 350, 250, 175, 125, 100];
const DOODLE_MAX_GUESSES = 160;

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const els = {
  home: $("#screen-home"), lobby: $("#screen-lobby"), game: $("#screen-game"), doodleLobby: $("#screen-doodle-lobby"), doodleGame: $("#screen-doodle-game"),
  username: $("#home-username"), joinCode: $("#join-code"),
  createButton: $("#create-room-button"), joinButton: $("#join-room-button"),
  connectionPill: $("#connection-pill"), connectionLabel: $("#connection-label"),
  roomCode: $("#room-code-display"), gameRoom: $("#game-room-display"),
  lobbyRoster: $("#lobby-roster"), emptySlots: $("#empty-slots"), lobbyCount: $("#lobby-player-count"),
  lobbyCategorySelect: $("#lobby-category-select"), lobbyImposters: $("#lobby-imposters-display"), launchHint: $("#launch-hint"),
  lobbyChat: $("#lobby-chat-log"), gameChat: $("#game-chat-log"),
  lobbyChatForm: $("#lobby-chat-form"), lobbyChatInput: $("#lobby-chat-input"),
  gameChatForm: $("#game-chat-form"), gameChatInput: $("#game-chat-input"),
  doodleRoomCode: $("#doodle-room-code-display"), doodleGameRoom: $("#doodle-game-room-display"), doodleLobbyRoster: $("#doodle-lobby-roster"), doodleEmptySlots: $("#doodle-empty-slots"), doodleLobbyCount: $("#doodle-lobby-player-count"), doodleLobbyChat: $("#doodle-lobby-chat-log"), doodleLobbyChatForm: $("#doodle-lobby-chat-form"), doodleLobbyChatInput: $("#doodle-lobby-chat-input"), doodleRounds: $("#doodle-rounds-select"), doodleTime: $("#doodle-time-select"), doodleStartButton: $("#start-doodle-button"), doodleLaunchHint: $("#doodle-launch-hint"), doodleCopyButton: $("#doodle-copy-room-button"), doodleLobbyExit: $("#doodle-lobby-exit-button"), doodleGameExit: $("#doodle-game-exit-button"), doodleCanvas: $("#doodle-canvas"), doodleCanvasEmpty: $("#doodle-canvas-empty"), doodleToolbar: $("#doodle-toolbar"), doodleClear: $("#doodle-clear-button"), doodleTimer: $("#doodle-timer"), doodleGameEyebrow: $("#doodle-game-eyebrow"), doodleCanvasLabel: $("#doodle-canvas-label"), doodlePromptKicker: $("#doodle-prompt-kicker"), doodlePrompt: $("#doodle-prompt"), doodleWordChoices: $("#doodle-word-choices"), doodlePromptCopy: $("#doodle-prompt-copy"), doodleScoreRound: $("#doodle-score-round"), doodleScoreList: $("#doodle-score-list"), doodleChat: $("#doodle-chat-log"), doodleChatForm: $("#doodle-chat-form"), doodleChatInput: $("#doodle-chat-input"),
  startButton: $("#start-game-button"), copyButton: $("#copy-room-button"), leaveButton: $("#leave-room-button"), lobbyExit: $("#lobby-exit-button"), gameExit: $("#game-exit-button"),
  gameEyebrow: $("#game-eyebrow"), gameTitle: $("#game-title"), phaseBanner: $("#phase-banner"), phaseIcon: $(".phase-icon"),
  phaseTitle: $("#phase-banner-title"), phaseCopy: $("#phase-banner-copy"), intelCard: $("#intel-card"),
  roleDisplay: $("#role-display"), secretWord: $("#secret-word"), intelTip: $("#intel-tip"),
  gameRoster: $("#game-roster"), gameCount: $("#game-player-count"), votingPanel: $("#voting-panel"), voteGrid: $("#vote-grid"), voteStatus: $("#vote-status"),
  resultCard: $("#result-card"), resultTitle: $("#result-title"), resultCopy: $("#result-copy"), nextRound: $("#next-round-button"),
  eventBackdrop: $("#event-backdrop"), missionEvent: $("#mission-event"), eventTape: $("#event-tape"), eventSymbol: $("#event-symbol"), eventEyebrow: $("#event-eyebrow"), eventTitle: $("#event-title"), eventCopy: $("#event-copy"), eventReveal: $("#event-reveal"), eventContinue: $("#event-continue-button"),
  toastStack: $("#toast-stack"), modal: $("#modal-backdrop"), modalTitle: $("#modal-title"), modalCopy: $("#modal-copy"), modalClose: $("#modal-close-button")
};

let selectedImposters = 1;
let selectedChatEnabled = true;
let selectedGame = "imposter";
let selectedDoodleChatEnabled = true;
let doodleInkColor = "#11101a";
let doodleIsDrawing = false;
let doodleActiveStroke = null;
let doodleTimerId = null;
let doodleDisplayTimerId = null;
let doodleLiveStroke = null;
let doodleStrokeId = null;
let doodlePreviewSentCount = 0;
let doodleLastPreviewAt = 0;
let doodleClockOffset = 0;
let currentScreen = "home";
let playerId = null;
let username = null;
let roomCode = null;
let mode = null;
let state = null;
let privateState = null;
let lastSeenEventId = null;
let network;

init();

function init() {
  CATEGORY_NAMES.forEach((category) => {
    els.lobbyCategorySelect.insertAdjacentHTML("beforeend", `<option value="${category}">${category.toUpperCase()}</option>`);
  });
  bindEvents();
  network = new P2PNetwork({
    onStatus: setConnectionStatus,
    onOpen: handleNetworkOpen,
    onHostPacket: handleHostPacket,
    onClientPacket: handleClientPacket,
    onIncomingConnection: () => {},
    onClientConnectionReady: () => {},
    onClientConnectionClosed: (disconnectedId) => handleClientDisconnected(disconnectedId),
    onHostDisconnected: handleHostDisconnected,
    onError: (message) => {
      setBusy(els.createButton, false, "CREATE ROOM");
      setBusy(els.joinButton, false, "JOIN");
      showToast(message, "error");
    }
  });
  attemptResume();
}

function bindEvents() {
  $$('[data-game-choice]').forEach((button) => button.addEventListener("click", () => {
    setSelectedGame(button.dataset.gameChoice);
  }));
  els.createButton.addEventListener("click", createRoom);
  els.joinButton.addEventListener("click", joinRoom);
  els.joinCode.addEventListener("input", () => { els.joinCode.value = els.joinCode.value.replace(/[^a-z0-9]/gi, "").toUpperCase(); });
  $$('[data-imposters]').forEach((button) => button.addEventListener("click", () => {
    selectedImposters = Number(button.dataset.imposters);
    $$('[data-imposters]').forEach((item) => item.classList.toggle("is-selected", item === button));
  }));
  $$('[data-chat]').forEach((button) => button.addEventListener("click", () => {
    selectedChatEnabled = button.dataset.chat === "on";
    $$('[data-chat]').forEach((item) => item.classList.toggle("is-selected", item === button));
  }));
  $$('[data-room-imposters]').forEach((button) => button.addEventListener("click", () => {
    selectedImposters = Number(button.dataset.roomImposters);
    if (mode !== "host" || !state || !["lobby", "result"].includes(state.status)) return;
    state.settings.imposterCount = selectedImposters;
    $$('[data-room-imposters]').forEach((item) => item.classList.toggle("is-selected", item === button));
    broadcastState();
    render();
  }));
  $$('[data-room-chat]').forEach((button) => button.addEventListener("click", () => {
    if (mode !== "host" || !state || !["lobby", "result"].includes(state.status)) return;
    state.settings.chatEnabled = button.dataset.roomChat === "on";
    $$('[data-room-chat]').forEach((item) => item.classList.toggle("is-selected", item === button));
    broadcastState();
    render();
  }));
  $$('[data-doodle-chat]').forEach((button) => button.addEventListener("click", () => {
    if (mode !== "host" || !state || state.gameType !== "doodleguess" || state.status !== "lobby") return;
    state.settings.chatEnabled = button.dataset.doodleChat === "on";
    selectedDoodleChatEnabled = state.settings.chatEnabled;
    $$('[data-doodle-chat]').forEach((item) => item.classList.toggle("is-selected", item === button));
    broadcastState();
    render();
  }));
  els.startButton.addEventListener("click", startMission);
  els.lobbyCategorySelect.addEventListener("change", changeRoomCategory);
  els.lobbyRoster.addEventListener("click", handleRosterClick);
  els.copyButton.addEventListener("click", copyRoomCode);
  els.leaveButton.addEventListener("click", leaveRoom);
  els.lobbyExit.addEventListener("click", leaveRoom);
  els.gameExit.addEventListener("click", leaveRoom);
  els.lobbyChatForm.addEventListener("submit", (event) => sendChat(event, els.lobbyChatInput));
  els.gameChatForm.addEventListener("submit", (event) => sendChat(event, els.gameChatInput));
  els.doodleLobbyChatForm.addEventListener("submit", (event) => sendChat(event, els.doodleLobbyChatInput));
  els.doodleChatForm.addEventListener("submit", (event) => sendChat(event, els.doodleChatInput));
  els.doodleStartButton.addEventListener("click", startDoodleMission);
  els.doodleCopyButton.addEventListener("click", copyDoodleRoomCode);
  els.doodleLobbyExit.addEventListener("click", leaveRoom);
  els.doodleGameExit.addEventListener("click", leaveRoom);
  els.doodleRounds.addEventListener("change", updateDoodleSettings);
  els.doodleTime.addEventListener("change", updateDoodleSettings);
  els.doodleToolbar.addEventListener("click", handleDoodleToolbarClick);
  els.doodleWordChoices.addEventListener("click", (event) => {
    const button = event.target.closest("[data-doodle-word]");
    if (button) chooseDoodleWord(button.dataset.doodleWord);
  });
  els.doodleClear.addEventListener("click", clearDoodleCanvas);
  els.doodleCanvas.addEventListener("pointerdown", beginDoodleStroke);
  els.doodleCanvas.addEventListener("pointermove", continueDoodleStroke);
  els.doodleCanvas.addEventListener("pointerup", finishDoodleStroke);
  els.doodleCanvas.addEventListener("pointerleave", finishDoodleStroke);
  els.nextRound.addEventListener("click", nextRound);
  els.eventContinue.addEventListener("click", continueFromEvent);
  els.modalClose.addEventListener("click", () => { els.modal.classList.add("is-hidden"); leaveRoom(); });
  window.addEventListener("beforeunload", () => network?.teardown());
}

function createRoom() {
  const name = cleanName(els.username.value);
  if (!validateName(name)) return;
  playerId = getStoredSession()?.playerId || createId("player");
  username = name;
  roomCode = generateRoomCode();
  mode = "host";
  state = createInitialState();
  saveSession();
  setBusy(els.createButton, true, "OPENING SIGNAL...");
  network.createRoom(roomCode);
}

function joinRoom() {
  const name = cleanName(els.username.value);
  const code = els.joinCode.value.trim().toUpperCase();
  if (!validateName(name) || !/^[A-Z0-9]{5,6}$/.test(code)) {
    showToast("Enter a codename and a valid 5–6 character room code.", "error");
    return;
  }
  playerId = getStoredSession()?.playerId || createId("player");
  username = name;
  roomCode = code;
  mode = "client";
  saveSession();
  setBusy(els.joinButton, true, "CONNECTING...");
  network.joinRoom(roomCode, { id: playerId, name: username });
}

function handleNetworkOpen(networkMode) {
  if (networkMode === "host") {
    state = state || createInitialState();
    showScreen(screenForState(state));
    render();
    setBusy(els.createButton, false, "CREATE ROOM");
    showToast(`Room ${roomCode} is live. Send the code.`, "info");
  }
}

function handleHostPacket(packet, connection) {
  if (!packet) return;
  if (packet.kind === "action") {
    handleHostAction(packet, connection);
    return;
  }
  if (packet.kind !== "hello") return;
  if (packet.player?.id === playerId) return;
  const incoming = { id: packet.player?.id, name: cleanName(packet.player?.name) };
  if (!incoming.id || !incoming.name) return network.rejectPlayer(connection, "Invalid player identity.");
  const returningPlayer = state?.players?.find((item) => item.id === incoming.id);
  const canAcceptNewPlayer = state?.status === "lobby" || state?.status === "result";
  if (!state || (!canAcceptNewPlayer && !returningPlayer)) {
    const reason = state?.status === "voting" ? "Voting is in progress. Join after this mission ends." : "A mission is already in progress. Join between missions.";
    return network.rejectPlayer(connection, reason);
  }
  if (state.players.length >= MAX_PLAYERS && !state.players.some((item) => item.id === incoming.id)) return network.rejectPlayer(connection, "The crew manifest is full.");
  const duplicate = state.players.find((item) => item.id !== incoming.id && item.name.toLowerCase() === incoming.name.toLowerCase());
  if (duplicate) return network.rejectPlayer(connection, "That codename is already in use.");
  let player = returningPlayer;
  if (player) {
    player.name = incoming.name;
    player.connectionStatus = "online";
  } else {
    player = { id: incoming.id, name: incoming.name, isHost: false, connectionStatus: "online", role: null, word: null, voteTarget: null, hasVoted: false, ejected: false };
    state.players.push(player);
  }
  network.acceptPlayer(connection, publicState(), privateFor(player), player.id);
  render();
  broadcastState();
  showToast(`${player.name} joined the crew.`, "info");
}

function handleClientPacket(packet) {
  if (!packet) return;
  if (packet.kind === "removed") {
    clearSession();
    network.teardown();
    els.modalTitle.textContent = "REMOVED FROM ROOM";
    els.modalCopy.textContent = packet.reason || "The host removed you from this room.";
    els.modal.classList.remove("is-hidden");
    setConnectionStatus("idle");
    return;
  }
  if (packet.kind === "joinAccepted") {
    setBusy(els.joinButton, false, "JOIN");
    if (!packet.accepted) {
      clearSession();
      showToast(packet.reason || "The room rejected your signal.", "error");
      network.teardown();
      return;
    }
    roomCode = packet.roomCode || roomCode;
    state = packet.state;
    doodleLiveStroke = null;
    syncDoodleClock(state);
    setSelectedGame(state.gameType || selectedGame);
    privateState = packet.privateState;
    // A reload should restore the word without replaying an old win/ejection popup.
    lastSeenEventId = state?.lastEvent?.id || null;
    saveSession();
    showScreen(screenForState(state));
    render();
    if (!privateState && ["playing", "voting"].includes(state.status)) network.sendAction({ type: "REQUEST_PRIVATE" });
    showToast("Signal locked. Welcome to the crew.", "info");
  }
  if (["doodle-preview", "doodle-stroke", "doodle-clear"].includes(packet.kind)) {
    handleDoodlePacket(packet);
    return;
  }
  if (packet.kind === "state") {
    const preserveLiveStroke = state?.gameType === "doodleguess" && state.status === "drawing" && packet.state?.gameType === "doodleguess" && packet.state.status === "drawing" && state.round === packet.state.round;
    const previousDoodle = state?.doodle;
    if (packet.state?.gameType === "doodleguess" && packet.state.doodle && previousDoodle && state.round === packet.state.round && !Object.prototype.hasOwnProperty.call(packet.state.doodle, "strokes")) {
      packet.state.doodle.strokes = previousDoodle.strokes || [];
    }
    state = packet.state;
    syncDoodleClock(state);
    if (!preserveLiveStroke) doodleLiveStroke = null;
    setSelectedGame(state.gameType || selectedGame);
    const nextScreen = screenForState(state);
    if (currentScreen !== nextScreen) showScreen(nextScreen);
    render();
  }
  if (packet.kind === "private") {
    privateState = packet.privateState;
    if (state?.gameType === "doodleguess") render();
    else renderPrivateIntel();
  }
}

function handleClientDisconnected(disconnectedId) {
  if (!disconnectedId || !state) return;
  const player = state.players.find((item) => item.id === disconnectedId);
  if (player) player.connectionStatus = "offline";
  if (mode === "host" && state.gameType === "doodleguess") {
    if (["wordselect", "drawing"].includes(state.status) && state.doodle?.drawerId === disconnectedId) endDoodleRound("artist-left");
    render();
    broadcastState();
    return;
  }
  if (mode === "host" && state.status !== "lobby" && state.status !== "result") {
    if (finishGameIfNeeded()) {
      broadcastState();
    } else if (state.status === "voting" && allActivePlayersVoted()) {
      resolveVote();
      return;
    }
  }
  render();
  broadcastState();
}

function handleHostDisconnected() {
  if (mode !== "client") return;
  network.teardown();
  clearSession();
  els.modalTitle.textContent = "SIGNAL LOST";
  els.modalCopy.textContent = "The Host disconnected. The room has collapsed.";
  els.modal.classList.remove("is-hidden");
  setConnectionStatus("idle");
}

function startMission() {
  if (mode !== "host") return;
  const activePlayers = state.players.filter((player) => player.connectionStatus === "online");
  if (activePlayers.length < MIN_PLAYERS) {
    showToast(`You need at least ${MIN_PLAYERS} online players to launch.`, "error");
    return;
  }
  const pair = getRandomPair(state.settings.category);
  // The host is a normal participant. Authority and role are separate, so everyone gets the same draw.
  const smallRoomCap = Math.max(1, Math.floor(activePlayers.length / 2));
  const imposterCount = Math.min(state.settings.imposterCount, smallRoomCap, activePlayers.length - 1);
  const shuffled = shuffle([...activePlayers]);
  const imposterIds = new Set(shuffled.slice(0, imposterCount).map((player) => player.id));
  state.status = "playing";
  state.round = 1;
  state.activeWord = { category: pair.category, crewmateWord: pair.crewmateWord, imposterWord: pair.imposterWord };
  state.settings.liveImposterCount = imposterCount;
  state.result = null;
  state.lastEvent = null;
  state.players.forEach((player) => {
    player.voteTarget = null;
    player.hasVoted = false;
    player.ejected = false;
    if (player.connectionStatus === "online") {
      player.role = imposterIds.has(player.id) ? "imposter" : "crewmate";
      player.word = player.role === "imposter" ? pair.imposterWord : pair.crewmateWord;
    } else {
      player.role = null;
      player.word = null;
    }
  });
  privateState = privateFor(currentPlayer());
  showScreen("game");
  render();
  broadcastState();
  for (const player of state.players) if (!player.isHost && player.connectionStatus === "online") network.sendPrivate(player.id, privateFor(player));
  if (imposterCount < state.settings.imposterCount) {
    showToast(`Small crew detected: using ${imposterCount} imposter for a fair round.`, "info");
  } else {
    showToast("Mission started. Keep your clues vague.", "info");
  }
}

function startVoting() {
  if (mode !== "host" || state.status !== "playing") return;
  if (finishGameIfNeeded()) {
    render();
    broadcastState();
    return;
  }
  state.status = "voting";
  state.players.forEach((player) => { player.voteTarget = null; player.hasVoted = false; });
  state.result = null;
  state.lastEvent = null;
  render();
  broadcastState();
}

function castVote(targetId) {
  if (state?.status !== "voting") return;
  if (mode === "host") processAction({ type: "CAST_VOTE", payload: { targetId }, playerId });
  else network.sendAction({ type: "CAST_VOTE", payload: { targetId } });
}

function processAction(action, actingPlayerId, connection = null) {
  if (!state || mode !== "host") return;
  const actorId = actingPlayerId || action.playerId;
  const actor = state.players.find((player) => player.id === actorId);
  if (!actor || actor.connectionStatus !== "online" || (actor.ejected && !actor.isHost)) return;
  if (state.gameType === "doodleguess" && action.type.startsWith("DOODLE_")) {
    processDoodleAction(action, actor);
    return;
  }
  switch (action.type) {
    case "CHAT_MESSAGE": {
      if (state.settings.chatEnabled === false) return;
      const message = String(action.payload?.message || "").trim().slice(0, 120);
      if (!message) return;
      state.chatLog.push({ id: createId("msg"), playerId: actor.id, name: actor.name, message, createdAt: Date.now() });
      state.chatLog = state.chatLog.slice(-80);
      broadcastState(); render();
      break;
    }
    case "START_VOTING": startVoting(); break;
    case "CAST_VOTE": {
      if (state.status !== "voting") return;
      const target = state.players.find((player) => player.id === action.payload?.targetId && !player.ejected && player.connectionStatus === "online");
      if (!target || target.id === actor.id || actor.hasVoted) return;
      actor.voteTarget = target.id;
      actor.hasVoted = true;
      if (allActivePlayersVoted()) resolveVote();
      else { broadcastState(); render(); }
      break;
    }
    case "RETURN_TO_LOBBY": if (state.status === "result" && actor.isHost) state.gameType === "doodleguess" ? returnToDoodleLobby() : returnToLobby(); break;
    default: break;
  }
}

function resolveVote() {
  const votes = new Map();
  state.players.filter((player) => player.connectionStatus === "online" && !player.ejected).forEach((player) => {
    if (player.voteTarget) votes.set(player.voteTarget, (votes.get(player.voteTarget) || 0) + 1);
  });
  const highest = Math.max(0, ...votes.values());
  const leaders = [...votes.entries()].filter(([, count]) => count === highest && count > 0).map(([id]) => id);
  const ejected = leaders.length === 1 ? state.players.find((player) => player.id === leaders[0]) : null;
  if (ejected) ejected.ejected = true;
  const winner = winnerFromBoard();
  state.result = { ejectedId: ejected?.id || null, ejectedRole: ejected?.role || null, tied: leaders.length > 1 || !ejected, winner, votes: Object.fromEntries(votes) };
  state.lastEvent = { id: createId("event"), type: "vote-resolved", ejectedId: ejected?.id || null, ejectedRole: ejected?.role || null, tied: leaders.length > 1 || !ejected, winner };
  if (winner) state.status = "result";
  else { state.status = "playing"; state.round += 1; }
  state.players.forEach((player) => { player.voteTarget = null; player.hasVoted = false; });
  broadcastState(); render();
}

function winnerFromBoard() {
  // A reload briefly marks a player offline; connection status is not an elimination.
  const activePlayers = state.players.filter((player) => !player.ejected);
  const impostersLeft = activePlayers.filter((player) => player.role === "imposter").length;
  const crewLeft = activePlayers.filter((player) => player.role === "crewmate").length;
  if (impostersLeft === 0) return "crewmates";
  if (impostersLeft >= crewLeft) return "imposters";
  return null;
}

function finishGameIfNeeded() {
  const winner = winnerFromBoard();
  if (!winner) return false;
  state.status = "result";
  state.result = { ...(state.result || {}), ejectedId: state.result?.ejectedId || null, ejectedRole: state.result?.ejectedRole || null, tied: state.result?.tied || false, winner, votes: state.result?.votes || {} };
  state.lastEvent = { id: createId("event"), type: "game-over", ejectedId: state.result.ejectedId, ejectedRole: state.result.ejectedRole, tied: false, winner };
  state.players.forEach((player) => { player.voteTarget = null; player.hasVoted = false; });
  return true;
}

function resetToDiscussion() {
  state.status = "playing";
  state.result = null;
  state.lastEvent = null;
  state.round += 1;
  state.players.forEach((player) => { player.voteTarget = null; player.hasVoted = false; });
  broadcastState(); render();
}

function returnToLobby() {
  if (mode !== "host") return;
  closeGameEvent();
  privateState = null;
  state.status = "lobby";
  state.round = 0;
  state.result = null;
  state.lastEvent = null;
  state.activeWord = null;
  state.settings.liveImposterCount = null;
  state.players.forEach((player) => {
    player.role = null;
    player.word = null;
    player.voteTarget = null;
    player.hasVoted = false;
    player.ejected = false;
  });
  lastSeenEventId = null;
  showScreen("lobby");
  render();
  broadcastState();
}

function sendChat(event, input) {
  event.preventDefault();
  const isDoodleGuess = state?.gameType === "doodleguess" && input === els.doodleChatInput && state.status === "drawing";
  if (state?.settings?.chatEnabled === false && !isDoodleGuess) {
    showToast("This room is voice-only.", "info");
    return;
  }
  const message = input.value.trim().slice(0, 120);
  if (!message) return;
  const action = isDoodleGuess ? { type: "DOODLE_GUESS", payload: { guess: message } } : { type: "CHAT_MESSAGE", payload: { message } };
  if (mode === "host") processAction(action, playerId);
  else network.sendAction(action);
  input.value = "";
  input.focus();
}

function handleHostAction(packet, connection) {
  if (!packet?.action || !connection?.playerId) return;
  if (packet.action.type === "REQUEST_PRIVATE") {
    const player = state?.players?.find((item) => item.id === connection.playerId);
    if (player) network.sendPrivate(player.id, privateFor(player));
    return;
  }
  if (packet.action.type === "REQUEST_DOODLE_SNAPSHOT") {
    const player = state?.players?.find((item) => item.id === connection.playerId);
    if (player && state?.gameType === "doodleguess") network.sendPacket(player.id, { kind: "state", state: publicState() });
    return;
  }
  processAction(packet.action, connection.playerId, connection);
}

function render() {
  if (!state) return;
  els.leaveButton.textContent = mode === "host" ? "END ROOM" : "LEAVE ROOM";
  if (currentScreen === "lobby") renderLobby();
  if (currentScreen === "game") renderGame();
  if (currentScreen === "doodleLobby") renderDoodleLobby();
  if (currentScreen === "doodleGame") renderDoodleGame();
  renderChat(els.lobbyChat, state.chatLog || []);
  renderChat(els.gameChat, state.chatLog || []);
  renderChat(els.doodleLobbyChat, state.chatLog || []);
  renderChat(els.doodleChat, state.chatLog || []);
  if (state.lastEvent?.id && state.lastEvent.id !== lastSeenEventId && ["game", "doodleGame"].includes(currentScreen)) {
    lastSeenEventId = state.lastEvent.id;
    showGameEvent(state.lastEvent);
  }
  saveSession();
}

function renderLobby() {
  const active = state.players.filter((player) => player.connectionStatus === "online");
  els.roomCode.textContent = roomCode || state.roomCode || "------";
  els.lobbyCount.textContent = `${String(active.length).padStart(2, "0")} / ${MAX_PLAYERS}`;
  els.lobbyCategorySelect.value = state.settings.category || "All";
  els.lobbyCategorySelect.disabled = mode !== "host";
  els.lobbyImposters.textContent = String(state.settings.imposterCount).padStart(2, "0");
  $$('[data-room-imposters]').forEach((button) => { button.classList.toggle("is-selected", Number(button.dataset.roomImposters) === Number(state.settings.imposterCount)); button.disabled = mode !== "host"; });
  $$('[data-room-chat]').forEach((button) => { button.classList.toggle("is-selected", (state.settings.chatEnabled !== false) === (button.dataset.roomChat === "on")); button.disabled = mode !== "host"; });
  applyChatMode(state.settings.chatEnabled !== false);
  els.lobbyRoster.innerHTML = state.players.map(rosterRow).join("");
  els.emptySlots.innerHTML = Array.from({ length: Math.max(0, MAX_PLAYERS - state.players.length) }, () => `<span class="empty-slot"></span>`).join("");
  els.startButton.classList.toggle("is-hidden", mode !== "host");
  els.launchHint.textContent = active.length < MIN_PLAYERS ? `Waiting for ${MIN_PLAYERS - active.length} more operator${MIN_PLAYERS - active.length === 1 ? "" : "s"}...` : "All systems ready. Launch when you dare.";
  els.startButton.disabled = active.length < MIN_PLAYERS;
  els.startButton.style.opacity = active.length < MIN_PLAYERS ? ".55" : "1";
}

function renderDoodleLobby() {
  const active = state.players.filter((player) => player.connectionStatus === "online");
  els.doodleRoomCode.textContent = roomCode || state.roomCode || "------";
  els.doodleLobbyCount.textContent = `${String(active.length).padStart(2, "0")} / ${MAX_PLAYERS}`;
  els.doodleLobbyRoster.innerHTML = state.players.map(rosterRow).join("");
  els.doodleEmptySlots.innerHTML = Array.from({ length: Math.max(0, MAX_PLAYERS - state.players.length) }, () => `<span class="empty-slot"></span>`).join("");
  els.doodleRounds.value = String(state.settings.rounds || 3);
  els.doodleTime.value = String(state.settings.drawTime || 80);
  $$('[data-doodle-chat]').forEach((button) => {
    button.classList.toggle("is-selected", (state.settings.chatEnabled !== false) === (button.dataset.doodleChat === "on"));
    button.disabled = mode !== "host";
  });
  els.doodleRounds.disabled = mode !== "host";
  els.doodleTime.disabled = mode !== "host";
  els.doodleStartButton.classList.toggle("is-hidden", mode !== "host");
  els.doodleStartButton.disabled = active.length < 2;
  els.doodleStartButton.style.opacity = active.length < 2 ? ".55" : "1";
  els.doodleLaunchHint.textContent = active.length < 2 ? "Waiting for another artist..." : "All artists ready. Start the scribble storm.";
  applyDoodleChatMode(state.settings.chatEnabled !== false);
}

function renderDoodleGame() {
  const doodle = state.doodle || {};
  const isDrawing = state.status === "drawing";
  const isWordSelect = state.status === "wordselect";
  const isScoreboard = state.status === "scoreboard";
  const drawer = state.players.find((player) => player.id === doodle.drawerId);
  const isDrawer = drawer?.id === playerId;
  const timeLeft = isDrawing ? doodleTimeRemaining() : isWordSelect ? doodleWordSelectionRemaining() : 0;
  els.doodleGameRoom.textContent = roomCode || state.roomCode || "------";
  els.doodleGameEyebrow.textContent = state.status === "result" ? "DOODLEGUESS / FINAL BOARD" : `DOODLEGUESS / ROUND ${String(state.round || 1).padStart(2, "0")} OF ${String(state.settings.rounds || 3).padStart(2, "0")}`;
  els.doodleTimer.textContent = isDrawing || isWordSelect ? String(timeLeft).padStart(2, "0") : "--";
  els.doodleCanvasLabel.textContent = isDrawing ? (isDrawer ? "YOUR DRAWING BOARD" : `${drawer?.name || "ARTIST"} IS DRAWING`) : isWordSelect ? "WORD PICK IN PROGRESS" : isScoreboard ? "ROUND COMPLETE" : "FINAL GALLERY";
  els.doodleCanvasEmpty.classList.toggle("is-hidden", isDrawing);
  els.doodleToolbar.classList.toggle("is-hidden", !isDrawer || !isDrawing);
  els.doodlePromptKicker.textContent = isDrawer ? "YOUR SECRET WORD" : isScoreboard ? "THE ANSWER WAS" : "GUESS THE DOODLE";
  if (isDrawer && (isDrawing || isWordSelect)) {
    const choices = privateState?.wordChoices?.length ? privateState.wordChoices : (doodle.wordChoices || []);
    els.doodlePrompt.textContent = doodle.secretWord || privateState?.secretWord || "CHOOSE A WORD";
    els.doodleWordChoices.classList.toggle("is-hidden", !choices.length);
    els.doodleWordChoices.innerHTML = choices.map((word) => `<button class="doodle-word-choice ${word === doodle.secretWord ? "is-chosen" : ""}" data-doodle-word="${escapeHtml(word)}" type="button">${escapeHtml(word)}</button>`).join("");
    els.doodlePromptCopy.textContent = isWordSelect ? "Choose one word to start the clock." : "Pick a word, then draw it without spelling it out.";
  } else {
    els.doodleWordChoices.classList.add("is-hidden");
    els.doodlePrompt.textContent = isScoreboard || state.status === "result" ? (doodle.revealedWord || "THE ANSWER") : wordBlanks(doodle.wordLength || privateState?.wordLength || 0);
    els.doodlePromptCopy.textContent = isWordSelect ? "Waiting for the artist to choose a word..." : isScoreboard ? "Round points are locked. Get ready for the next artist." : "Type your guess below before the timer hits zero.";
  }
  els.doodleScoreRound.textContent = state.status === "result" ? "FINAL" : `ROUND ${String(state.round || 1).padStart(2, "0")}`;
  els.doodleScoreList.innerHTML = [...state.players].sort((a, b) => (b.score || 0) - (a.score || 0)).map((player, index) => `<div class="doodle-score-row ${player.id === playerId ? "is-me" : ""}"><span class="doodle-rank">${index + 1}</span><span class="doodle-score-name">${escapeHtml(player.name)}</span><strong>${player.score || 0}</strong></div>`).join("");
  applyDoodleChatMode(state.settings.chatEnabled !== false, isDrawing && !isDrawer && !currentPlayer()?.hasGuessed);
  drawDoodleCanvas(doodle.strokes || [], doodle.liveStroke || doodleLiveStroke);
  if ((isDrawing || isWordSelect) && mode === "host") ensureDoodleTicker();
  if (isDrawing || isWordSelect) ensureDoodleDisplayTicker();
  else { stopDoodleTicker(); stopDoodleDisplayTicker(); }
}

function updateDoodleSettings() {
  if (mode !== "host" || !state || state.gameType !== "doodleguess" || state.status !== "lobby") return;
  state.settings.rounds = Number(els.doodleRounds.value);
  state.settings.drawTime = Number(els.doodleTime.value);
  broadcastState();
  render();
}

function startDoodleMission() {
  if (mode !== "host" || state.gameType !== "doodleguess") return;
  const activePlayers = state.players.filter((player) => player.connectionStatus === "online");
  if (activePlayers.length < 2) {
    showToast("You need at least 2 artists to start DoodleGuess.", "error");
    return;
  }
  state.settings.rounds = Number(els.doodleRounds.value);
  state.settings.drawTime = Number(els.doodleTime.value);
  state.round = 1;
  state.result = null;
  state.lastEvent = null;
  activePlayers.forEach((player) => { player.score = 0; player.hasGuessed = false; player.isDrawing = false; });
  startDoodleRound();
  showScreen("doodleGame");
  render();
  broadcastState();
  sendDoodlePrivateState();
  showToast("DoodleGuess started. Pick a word and draw fast.", "info");
}

function startDoodleRound() {
  const activePlayers = state.players.filter((player) => player.connectionStatus === "online");
  if (activePlayers.length < 2) return;
  const drawer = activePlayers[(state.round - 1) % activePlayers.length];
  const wordChoices = shuffle([...DOODLE_WORDS]).slice(0, 3);
  state.status = "wordselect";
  const hostNow = Date.now();
  state.doodle = { drawerId: drawer.id, wordChoices, secretWord: null, wordLength: 0, strokes: [], strokeRevision: 0, liveStroke: null, guesses: [], guessedIds: [], timeLeft: DOODLE_WORD_SELECT_TIME, hostNow, wordSelectEndsAt: hostNow + (DOODLE_WORD_SELECT_TIME * 1000), roundStartedAt: null, roundEndsAt: null, phase: "wordselect", revealedWord: null };
  doodleLiveStroke = null;
  state.players.forEach((player) => { player.hasGuessed = false; player.isDrawing = player.id === drawer.id; });
  state.lastEvent = null;
  privateState = privateFor(currentPlayer());
  stopDoodleTicker();
  stopDoodleDisplayTicker();
  sendDoodlePrivateState();
}

function chooseDoodleWord(word) {
  if (mode === "host") processAction({ type: "DOODLE_CHOOSE_WORD", payload: { word } }, playerId);
  else network.sendAction({ type: "DOODLE_CHOOSE_WORD", payload: { word } });
}

function beginDoodleDrawing(word) {
  if (!state.doodle?.wordChoices?.includes(word)) return;
  state.doodle.secretWord = word;
  state.doodle.wordLength = word.length;
  state.doodle.hostNow = Date.now();
  state.doodle.roundStartedAt = state.doodle.hostNow;
  state.doodle.roundEndsAt = state.doodle.roundStartedAt + (state.settings.drawTime * 1000);
  state.doodle.wordSelectEndsAt = null;
  state.doodle.timeLeft = state.settings.drawTime;
  state.doodle.phase = "drawing";
  state.status = "drawing";
  state.lastEvent = null;
  sendDoodlePrivateState();
  broadcastState();
  render();
  ensureDoodleTicker();
}

function processDoodleAction(action, actor) {
  if (!state.doodle) return;
  if (state.status === "drawing" && doodleTimeRemaining() <= 0) {
    endDoodleRound("time");
    return;
  }
  if (state.status === "wordselect" && doodleWordSelectionRemaining() <= 0) {
    const fallbackWord = state.doodle.wordChoices?.[0];
    if (fallbackWord) beginDoodleDrawing(fallbackWord);
    else endDoodleRound("no-word");
    return;
  }
  switch (action.type) {
    case "DOODLE_CHOOSE_WORD":
      if (state.status === "wordselect" && actor.id === state.doodle.drawerId && typeof action.payload?.word === "string") beginDoodleDrawing(action.payload.word);
      break;
    case "DOODLE_STROKE_PREVIEW": {
      if (state.status !== "drawing" || actor.id !== state.doodle.drawerId) return;
      const preview = sanitizeDoodleStroke(action.payload);
      const strokeId = String(action.payload?.strokeId || "");
      if (!preview || !strokeId) return;
      const reset = Boolean(action.payload?.reset) || state.doodle.liveStroke?.strokeId !== strokeId;
      const liveStroke = reset
        ? { strokeId, color: preview.color, width: preview.width, points: [] }
        : (state.doodle.liveStroke || { strokeId, color: preview.color, width: preview.width, points: [] });
      liveStroke.points = [...liveStroke.points, ...preview.points].slice(-DOODLE_MAX_POINTS_PER_STROKE);
      liveStroke.color = preview.color;
      liveStroke.width = preview.width;
      state.doodle.liveStroke = liveStroke;
      broadcastDoodlePacket({ kind: "doodle-preview", drawerId: actor.id, preview: { strokeId, color: liveStroke.color, width: liveStroke.width, points: preview.points, reset } });
      renderDoodleCanvasOnly();
      break;
    }
    case "DOODLE_STROKE":
      if (state.status !== "drawing" || actor.id !== state.doodle.drawerId) return;
      const stroke = sanitizeDoodleStroke(action.payload);
      if (!stroke || stroke.points.length < 1) return;
      state.doodle.liveStroke = null;
      appendDoodleStroke(stroke);
      state.doodle.strokeRevision += 1;
      broadcastDoodlePacket({ kind: "doodle-stroke", drawerId: actor.id, revision: state.doodle.strokeRevision, stroke });
      render();
      break;
    case "DOODLE_CLEAR":
      if (state.status !== "drawing" || actor.id !== state.doodle.drawerId) return;
      state.doodle.strokes = [];
      state.doodle.liveStroke = null;
      state.doodle.strokeRevision += 1;
      broadcastDoodlePacket({ kind: "doodle-clear", drawerId: actor.id, revision: state.doodle.strokeRevision });
      render();
      break;
    case "DOODLE_GUESS":
      if (state.status !== "drawing" || actor.id === state.doodle.drawerId || actor.hasGuessed) return;
      handleDoodleGuess(actor, String(action.payload?.guess || "").trim().slice(0, 120));
      break;
    case "DOODLE_NEXT_ROUND":
      if (state.status === "scoreboard" && actor.isHost) startNextDoodleRound();
      break;
    default:
      break;
  }
}

function handleDoodleGuess(actor, guess) {
  if (!guess) return;
  const correct = normalizeGuess(guess) === normalizeGuess(state.doodle.secretWord);
  const guessRecord = { playerId: actor.id, name: actor.name, guess, correct, createdAt: Date.now() };
  state.doodle.guesses.push(guessRecord);
  state.doodle.guesses = state.doodle.guesses.slice(-DOODLE_MAX_GUESSES);
  if (correct) {
    actor.hasGuessed = true;
    const correctRank = state.doodle.guesses.filter((item) => item.correct).length;
    const points = DOODLE_GUESS_POINTS[Math.min(correctRank - 1, DOODLE_GUESS_POINTS.length - 1)];
    guessRecord.rank = correctRank;
    guessRecord.points = points;
    actor.score = (actor.score || 0) + points;
    state.chatLog.push({ id: createId("guess"), playerId: actor.id, name: actor.name, message: `guessed right — #${correctRank} +${points} pts`, createdAt: Date.now(), system: true, guessRank: correctRank, points });
    const drawer = state.players.find((player) => player.id === state.doodle.drawerId);
    if (drawer) drawer.score = (drawer.score || 0) + 75;
    if (state.players.filter((player) => player.connectionStatus === "online" && player.id !== state.doodle.drawerId).every((player) => player.hasGuessed)) {
      endDoodleRound("cleared");
      return;
    }
  } else {
    state.chatLog.push({ id: createId("guess"), playerId: actor.id, name: actor.name, message: guess, createdAt: Date.now() });
  }
  state.chatLog = state.chatLog.slice(-80);
  broadcastState({ includeDoodleStrokes: false });
  render();
}

function endDoodleRound(reason) {
  if (!state.doodle || !["drawing", "wordselect"].includes(state.status)) return;
  stopDoodleTicker();
  stopDoodleDisplayTicker();
  state.doodle.liveStroke = null;
  state.doodle.phase = "scoreboard";
  state.doodle.timeLeft = 0;
  state.doodle.wordSelectEndsAt = null;
  state.doodle.roundEndsAt = null;
  state.doodle.revealedWord = state.doodle.secretWord || "No word selected";
  const isFinal = state.round >= state.settings.rounds;
  state.status = isFinal ? "result" : "scoreboard";
  state.result = isFinal ? { winner: "doodleguess", reason } : null;
  state.lastEvent = { id: createId("event"), type: isFinal ? "doodle-game-end" : "doodle-round-end", word: state.doodle.revealedWord, drawerId: state.doodle.drawerId, reason, correctCount: state.doodle.guesses.filter((item) => item.correct).length };
  state.players.forEach((player) => { player.isDrawing = false; });
  broadcastState();
  render();
}

function startNextDoodleRound() {
  if (mode !== "host" || state.gameType !== "doodleguess" || state.status !== "scoreboard") return;
  state.round += 1;
  startDoodleRound();
  broadcastState();
  render();
}

function returnToDoodleLobby() {
  if (mode !== "host") return;
  closeGameEvent();
  stopDoodleTicker();
  stopDoodleDisplayTicker();
  privateState = null;
  state.status = "lobby";
  state.round = 0;
  state.result = null;
  state.lastEvent = null;
  state.doodle = null;
  state.players.forEach((player) => { player.score = 0; player.hasGuessed = false; player.isDrawing = false; });
  lastSeenEventId = null;
  showScreen("doodleLobby");
  render();
  broadcastState();
}

function sendDoodlePrivateState() {
  if (mode !== "host") return;
  privateState = privateFor(currentPlayer());
  for (const player of state.players) if (player.connectionStatus === "online") network.sendPrivate(player.id, privateFor(player));
}

function ensureDoodleTicker() {
  if (mode !== "host" || doodleTimerId || !state?.doodle || !["wordselect", "drawing"].includes(state.status)) return;
  doodleTimerId = window.setInterval(() => {
    if (!state || state.gameType !== "doodleguess" || !state.doodle || !["wordselect", "drawing"].includes(state.status)) {
      stopDoodleTicker();
      return;
    }
    if (state.status === "wordselect") {
      state.doodle.timeLeft = doodleWordSelectionRemaining();
      if (state.doodle.timeLeft <= 0) {
        const fallbackWord = state.doodle.wordChoices?.[0];
        if (fallbackWord) beginDoodleDrawing(fallbackWord);
        else endDoodleRound("no-word");
      } else updateDoodleTimer();
      return;
    }
    state.doodle.timeLeft = doodleTimeRemaining();
    if (state.doodle.timeLeft <= 0) endDoodleRound("time");
    else updateDoodleTimer();
  }, 250);
}

function stopDoodleTicker() {
  if (doodleTimerId) window.clearInterval(doodleTimerId);
  doodleTimerId = null;
}

function ensureDoodleDisplayTicker() {
  if (doodleDisplayTimerId || !state?.doodle || !["wordselect", "drawing"].includes(state.status)) return;
  doodleDisplayTimerId = window.setInterval(() => {
    if (!state?.doodle || !["wordselect", "drawing"].includes(state.status)) return stopDoodleDisplayTicker();
    updateDoodleTimer();
  }, 250);
}

function stopDoodleDisplayTicker() {
  if (doodleDisplayTimerId) window.clearInterval(doodleDisplayTimerId);
  doodleDisplayTimerId = null;
}

function doodleTimeRemaining() {
  if (!state?.doodle?.roundEndsAt) return Math.max(0, Number(state?.doodle?.timeLeft || 0));
  return Math.max(0, Math.ceil((state.doodle.roundEndsAt - (Date.now() + doodleClockOffset)) / 1000));
}

function doodleWordSelectionRemaining() {
  if (!state?.doodle?.wordSelectEndsAt) return Math.max(0, Number(state?.doodle?.timeLeft || 0));
  return Math.max(0, Math.ceil((state.doodle.wordSelectEndsAt - (Date.now() + doodleClockOffset)) / 1000));
}

function updateDoodleTimer() {
  if (!state?.doodle || !["wordselect", "drawing"].includes(state.status)) return;
  const remaining = state.status === "drawing" ? doodleTimeRemaining() : doodleWordSelectionRemaining();
  els.doodleTimer.textContent = String(remaining).padStart(2, "0");
}

function normalizeGuess(value) { return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
function wordBlanks(length) { return length > 0 ? Array.from({ length }, () => "_").join(" ") : "WAITING FOR ARTIST"; }
function sanitizeDoodleStroke(payload) {
  if (!Array.isArray(payload?.points)) return null;
  const rawPoints = payload.points.slice(0, DOODLE_MAX_POINTS_PER_STROKE * 2).map((point) => ({ x: Math.round(Math.max(0, Math.min(1, Number(point.x) || 0)) * 1000) / 1000, y: Math.round(Math.max(0, Math.min(1, Number(point.y) || 0)) * 1000) / 1000 }));
  const points = reduceDoodlePoints(rawPoints, DOODLE_MAX_POINTS_PER_STROKE);
  if (!points.length) return null;
  const color = /^#[0-9a-f]{6}$/i.test(payload.color) ? payload.color : "#11101a";
  return { points, color, width: Math.max(2, Math.min(42, Number(payload.width) || 7)) };
}

function reduceDoodlePoints(points, maxPoints) {
  if (points.length <= maxPoints) return points;
  const reduced = [];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let index = 0; index < maxPoints; index += 1) reduced.push(points[Math.round(index * step)]);
  return reduced;
}

function handleDoodleToolbarClick(event) {
  const button = event.target.closest("[data-doodle-color]");
  if (!button) return;
  doodleInkColor = button.dataset.doodleColor;
  $$("[data-doodle-color]").forEach((item) => item.classList.toggle("is-selected", item === button));
}

function beginDoodleStroke(event) {
  if (state?.gameType !== "doodleguess" || state.status !== "drawing" || state.doodle?.drawerId !== playerId) return;
  doodleIsDrawing = true;
  doodleStrokeId = createId("stroke");
  doodlePreviewSentCount = 0;
  doodleLastPreviewAt = 0;
  doodleActiveStroke = { points: [canvasPoint(event)], color: doodleInkColor, width: doodleInkColor === "#fff9e8" ? 24 : 7 };
  els.doodleCanvas.setPointerCapture?.(event.pointerId);
  sendDoodlePreview([doodleActiveStroke.points[0]], true);
  drawDoodleCanvas(state.doodle?.strokes || [], doodleActiveStroke);
}

function continueDoodleStroke(event) {
  if (!doodleIsDrawing || !doodleActiveStroke) return;
  const point = canvasPoint(event);
  if (doodleActiveStroke.points.length < DOODLE_MAX_POINTS_PER_STROKE * 2) doodleActiveStroke.points.push(point);
  else doodleActiveStroke.points[doodleActiveStroke.points.length - 1] = point;
  if (Date.now() - doodleLastPreviewAt >= DOODLE_PREVIEW_INTERVAL) {
    const startIndex = Math.min(doodlePreviewSentCount, Math.max(0, doodleActiveStroke.points.length - 1));
    const delta = doodleActiveStroke.points.slice(startIndex);
    doodlePreviewSentCount = doodleActiveStroke.points.length;
    doodleLastPreviewAt = Date.now();
    sendDoodlePreview(delta.length ? delta : [point], false);
  }
  drawDoodleCanvas(state.doodle?.strokes || [], doodleActiveStroke);
}

function finishDoodleStroke() {
  if (!doodleIsDrawing || !doodleActiveStroke) return;
  doodleIsDrawing = false;
  const stroke = doodleActiveStroke;
  doodleActiveStroke = null;
  doodleStrokeId = null;
  const action = { type: "DOODLE_STROKE", payload: stroke };
  if (mode === "host") processAction(action, playerId);
  else network.sendAction(action);
}

function canvasPoint(event) {
  const rect = els.doodleCanvas.getBoundingClientRect();
  return { x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) };
}

function clearDoodleCanvas() {
  doodleLiveStroke = null;
  if (mode === "host") processAction({ type: "DOODLE_CLEAR" }, playerId);
  else network.sendAction({ type: "DOODLE_CLEAR" });
}

function sendDoodlePreview(points, reset) {
  if (!points?.length || !doodleStrokeId) return;
  const action = { type: "DOODLE_STROKE_PREVIEW", payload: { strokeId: doodleStrokeId, points, color: doodleActiveStroke?.color || doodleInkColor, width: doodleActiveStroke?.width || 7, reset } };
  if (mode === "host") processAction(action, playerId);
  else network.sendAction(action);
}

function drawDoodleCanvas(strokes, activeStroke = null) {
  const canvas = els.doodleCanvas;
  const context = canvas.getContext("2d");
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#fff9e8";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.lineCap = "round";
  context.lineJoin = "round";
  for (const stroke of activeStroke ? [...strokes, activeStroke] : strokes) {
    if (!stroke?.points?.length) continue;
    context.strokeStyle = stroke.color || "#11101a";
    context.lineWidth = stroke.width || 7;
    context.beginPath();
    stroke.points.forEach((point, index) => { const x = point.x * canvas.width; const y = point.y * canvas.height; if (index === 0) context.moveTo(x, y); else context.lineTo(x, y); });
    if (stroke.points.length === 1) { const point = stroke.points[0]; context.arc(point.x * canvas.width, point.y * canvas.height, context.lineWidth / 2, 0, Math.PI * 2); }
    context.stroke();
  }
}

function renderDoodleCanvasOnly() {
  if (!state?.doodle) return;
  drawDoodleCanvas(state.doodle.strokes || [], state.doodle.liveStroke || doodleLiveStroke);
}

function appendDoodleStroke(stroke) {
  if (!state?.doodle || !stroke?.points?.length) return;
  state.doodle.strokes.push(stroke);
  let pointCount = state.doodle.strokes.reduce((total, item) => total + item.points.length, 0);
  while (state.doodle.strokes.length > DOODLE_MAX_STROKES || pointCount > DOODLE_MAX_POINTS) {
    const removed = state.doodle.strokes.shift();
    pointCount -= removed?.points?.length || 0;
  }
}

function handleDoodlePacket(packet) {
  if (!state?.doodle || packet.round !== state.round) return;
  if (packet.kind === "doodle-preview") {
    if (packet.drawerId === playerId || !packet.preview?.strokeId) return;
    const preview = sanitizeDoodleStroke(packet.preview);
    if (!preview) return;
    const reset = Boolean(packet.preview.reset) || doodleLiveStroke?.strokeId !== packet.preview.strokeId;
    if (reset) doodleLiveStroke = { strokeId: packet.preview.strokeId, color: preview.color, width: preview.width, points: [] };
    doodleLiveStroke.points = [...doodleLiveStroke.points, ...preview.points].slice(-DOODLE_MAX_POINTS_PER_STROKE);
    doodleLiveStroke.color = preview.color;
    doodleLiveStroke.width = preview.width;
    renderDoodleCanvasOnly();
    return;
  }
  const currentRevision = Number(state.doodle.strokeRevision || 0);
  if (packet.revision <= currentRevision) return;
  if (packet.revision !== currentRevision + 1) {
    network.sendAction({ type: "REQUEST_DOODLE_SNAPSHOT" });
    return;
  }
  if (packet.kind === "doodle-stroke") {
    const stroke = sanitizeDoodleStroke(packet.stroke);
    if (!stroke) return;
    appendDoodleStroke(stroke);
    state.doodle.liveStroke = null;
    doodleLiveStroke = null;
    state.doodle.strokeRevision = packet.revision;
    renderDoodleCanvasOnly();
  } else if (packet.kind === "doodle-clear") {
    state.doodle.strokes = [];
    state.doodle.liveStroke = null;
    doodleLiveStroke = null;
    state.doodle.strokeRevision = packet.revision;
    renderDoodleCanvasOnly();
  }
}

function changeRoomCategory(event) {
  if (mode !== "host" || !state || !["lobby", "result"].includes(state.status)) return;
  state.settings.category = event.target.value;
  broadcastState();
  render();
  showToast(`Category changed to ${event.target.options[event.target.selectedIndex].text}.`, "info");
}

function handleRosterClick(event) {
  const button = event.target.closest("[data-remove-player]");
  if (!button) return;
  removePlayer(button.dataset.removePlayer);
}

function removePlayer(targetId) {
  if (mode !== "host" || !state || !["lobby", "result"].includes(state.status)) return;
  const player = state.players.find((item) => item.id === targetId);
  if (!player || player.isHost) return;
  state.players = state.players.filter((item) => item.id !== targetId);
  network.dropPlayer(targetId);
  broadcastState();
  render();
  showToast(`${player.name} was removed from the room.`, "info");
}

function renderGame() {
  const isResult = state.status === "result";
  const isVoting = state.status === "voting";
  els.gameRoom.textContent = roomCode || state.roomCode || "------";
  els.gameEyebrow.textContent = `ROUND ${String(state.round || 1).padStart(2, "0")} / ${isVoting ? "VOTE" : isResult ? "REPORT" : "DISCUSSION"}`;
  els.gameTitle.innerHTML = isResult ? "THE TRUTH<br /><span>HURTS.</span>" : isVoting ? "POINT THE<br /><span>FINGER.</span>" : "FIND THE<br /><span>IMPOSTER.</span>";
  applyChatMode(state.settings.chatEnabled !== false);
  els.votingPanel.classList.toggle("is-hidden", !isVoting);
  els.nextRound.classList.toggle("is-hidden", !(isResult && mode === "host"));
  updatePhaseBanner(isVoting, isResult);
  renderPrivateIntel();
  const alive = state.players.filter((player) => !player.ejected);
  els.gameCount.textContent = String(alive.length).padStart(2, "0");
  els.gameRoster.innerHTML = state.players.map((player) => `<div class="mini-roster-row ${player.id === playerId ? "is-me" : ""}"><i class="mini-roster-dot ${player.ejected ? "ejected" : ""}"></i><span>${escapeHtml(player.name)}</span><small>${player.ejected ? "OUT" : player.connectionStatus === "offline" ? "AWAY" : player.id === playerId ? "YOU" : "IN"}</small></div>`).join("");
  if (isVoting) renderVoteGrid();
  renderResult();
}

function renderPrivateIntel() {
  const me = currentPlayer();
  const mine = privateState || privateFor(me);
  if (!mine?.role) {
    const betweenMissions = state?.status === "lobby" || state?.status === "result";
    els.roleDisplay.textContent = betweenMissions ? "READY" : "SYNCING...";
    els.roleDisplay.style.color = "var(--purple)";
    els.secretWord.textContent = betweenMissions ? "NEXT ROUND" : "••••••";
    els.intelTip.textContent = betweenMissions ? "Join the crew. Your private role and word arrive when the next mission starts." : "Restoring your private intel. Your word is never included in public state.";
    return;
  }
  const imposter = mine.role === "imposter";
  els.roleDisplay.textContent = imposter ? "IMPOSTER" : "CREWMATE";
  els.roleDisplay.style.color = imposter ? "var(--pink)" : "var(--purple)";
  els.secretWord.textContent = mine.word || "NO WORD";
  els.intelTip.textContent = imposter ? "You have a neighboring word. Blend in, then redirect suspicion." : "Keep your clue subtle. Too specific is a giveaway.";
  els.intelCard.style.background = imposter ? "#ffb7d5" : "var(--yellow)";
}

function updatePhaseBanner(isVoting, isResult) {
  if (isResult) { els.phaseIcon.textContent = "!"; els.phaseTitle.textContent = state.result?.winner === "imposters" ? "IMPOSTERS WIN" : "CREWMATES WIN"; els.phaseCopy.textContent = "The mission is over. Read the report below."; }
  else if (isVoting) { els.phaseIcon.textContent = "×"; els.phaseTitle.textContent = "VOTING PHASE"; els.phaseCopy.textContent = "Choose one operator. Once locked, your vote is final."; }
  else { els.phaseIcon.textContent = "?"; els.phaseTitle.textContent = "DISCUSSION PHASE"; els.phaseCopy.textContent = "Drop a clue. Listen for the one that does not belong."; }
  if (mode === "host" && !isVoting && !isResult) {
    if (!$("#open-vote-button")) {
      const button = document.createElement("button"); button.id = "open-vote-button"; button.className = "comic-button button-pink button-small"; button.textContent = "OPEN VOTE"; button.addEventListener("click", startVoting); els.phaseBanner.append(button);
    }
  } else $("#open-vote-button")?.remove();
}

function renderVoteGrid() {
  const active = state.players.filter((player) => !player.ejected && player.connectionStatus === "online");
  const me = currentPlayer();
  const locked = Boolean(me?.hasVoted);
  els.voteStatus.textContent = `${state.players.filter((player) => player.hasVoted).length} / ${active.length} LOCKED`;
  els.voteGrid.innerHTML = active.filter((player) => player.id !== playerId).map((player) => `<button class="vote-target ${locked ? "is-locked" : ""}" data-vote-target="${player.id}" ${locked ? "disabled" : ""}><span class="vote-target-avatar">${initial(player.name)}</span><span class="vote-target-name">${escapeHtml(player.name)}</span>${locked && me?.voteTarget === player.id ? `<span class="vote-target-mark">YOU</span>` : ""}</button>`).join("") || `<p class="microcopy">No other active operators to target.</p>`;
  $$("[data-vote-target]").forEach((button) => button.addEventListener("click", () => castVote(button.dataset.voteTarget)));
}

function renderResult() {
  const result = state.result;
  const show = state.status === "result" || (state.status === "playing" && result);
  els.resultCard.classList.toggle("is-hidden", !show);
  if (!show) return;
  const ejected = state.players.find((player) => player.id === result?.ejectedId);
  if (result?.winner) {
    els.resultTitle.textContent = result.winner === "imposters" ? "IMPOSTERS TAKE IT." : "CREW CLEARS THE BOARD.";
    els.resultCopy.textContent = result.winner === "imposters" ? "The imposters now control the room." : "Every imposter has been exposed.";
  } else if (result?.tied) {
    els.resultTitle.textContent = "THE VOTE COLLAPSED.";
    els.resultCopy.textContent = "It was a tie. Nobody is ejected. Talk faster.";
  } else {
    els.resultTitle.textContent = `${ejected?.name || "SOMEONE"} WAS EJECTED.`;
    els.resultCopy.textContent = result?.ejectedRole === "imposter" ? "That was an imposter. Keep hunting." : "Wrong call. The imposter is still in the room.";
  }
}

function showGameEvent(event) {
  if (event.type?.startsWith("doodle-")) {
    showDoodleEvent(event);
    return;
  }
  const ejected = state.players.find((player) => player.id === event.ejectedId);
  const isFinal = Boolean(event.winner);
  const isTie = Boolean(event.tied && !event.winner);
  const caughtImposter = event.ejectedRole === "imposter";
  els.missionEvent.dataset.kind = isFinal ? event.winner : isTie ? "tie" : caughtImposter ? "imposter-caught" : "crew-ejected";
  els.eventTape.textContent = isFinal ? "MISSION REPORT" : "VOTE REPORT";
  els.eventSymbol.textContent = isFinal ? "!" : isTie ? "=" : caughtImposter ? "✓" : "×";
  els.eventEyebrow.textContent = isFinal ? "THE BOARD HAS SPOKEN" : isTie ? "NO ONE GOES HOME" : "ELIMINATION UPDATE";
  if (isFinal) {
    els.eventTitle.textContent = event.winner === "imposters" ? "IMPOSTERS WIN!" : "CREWMATES WIN!";
    els.eventCopy.textContent = event.winner === "imposters" ? "The imposters now control the room." : "Every imposter has been exposed.";
    els.eventReveal.innerHTML = "<span>FINAL RESULT</span>";
    els.eventContinue.textContent = mode === "host" ? "NEW MISSION" : "VIEW REPORT";
  } else if (isTie) {
    els.eventTitle.textContent = "THE VOTE TIED.";
    els.eventCopy.textContent = "Nobody is eliminated this round. Talk it out and try again.";
    els.eventReveal.innerHTML = "<span>NO ELIMINATION</span>";
    els.eventContinue.textContent = mode === "host" ? "OPEN NEXT VOTE" : "CONTINUE MISSION";
  } else {
    els.eventTitle.textContent = caughtImposter ? "IMPOSTER CAUGHT!" : "WRONG TARGET!";
    els.eventCopy.textContent = `${ejected?.name || "The target"} has been eliminated.`;
    els.eventReveal.innerHTML = `<span>ROLE EXPOSED</span><strong>${caughtImposter ? "IMPOSTER" : "CREWMATE"}</strong>`;
    els.eventContinue.textContent = mode === "host" ? "OPEN NEXT VOTE" : "CONTINUE MISSION";
  }
  els.eventBackdrop.classList.remove("is-hidden");
}

function showDoodleEvent(event) {
  const isFinal = event.type === "doodle-game-end";
  els.missionEvent.dataset.kind = isFinal ? "doodleguess-final" : "doodleguess-round";
  els.eventTape.textContent = isFinal ? "FINAL GALLERY" : "ROUND RECAP";
  els.eventSymbol.textContent = isFinal ? "★" : "✎";
  els.eventEyebrow.textContent = isFinal ? "THE DOODLES ARE DONE" : "WORD REVEALED";
  els.eventTitle.textContent = isFinal ? "DOODLEGUESS COMPLETE!" : "THE WORD WAS...";
  els.eventCopy.textContent = isFinal ? "The highest score takes the sketchbook." : `${event.correctCount || 0} artist${event.correctCount === 1 ? "" : "s"} guessed it correctly.`;
  els.eventReveal.innerHTML = `<span>SECRET WORD</span><strong>${escapeHtml(event.word || "UNKNOWN")}</strong>`;
  els.eventContinue.textContent = mode === "host" ? (isFinal ? "NEW DOODLEGUESS" : "NEXT DRAW") : "VIEW BOARD";
  els.eventBackdrop.classList.remove("is-hidden");
}

function continueFromEvent() {
  const event = state?.lastEvent;
  closeGameEvent();
  if (event?.type === "doodle-round-end" && mode === "host" && state?.status === "scoreboard") {
    startNextDoodleRound();
    return;
  }
  if (event?.type === "doodle-game-end" && mode === "host" && state?.status === "result") {
    returnToDoodleLobby();
    return;
  }
  if (event?.winner && mode === "host" && state?.status === "result") {
    returnToLobby();
    return;
  }
  if (!event?.winner && mode === "host" && state?.status === "playing") {
    startVoting();
    return;
  }
  els.resultCard.scrollIntoView({ behavior: "smooth", block: "center" });
}

function closeGameEvent() {
  els.eventBackdrop.classList.add("is-hidden");
}

function renderChat(container, messages) {
  if (!container) return;
  container.innerHTML = messages.length ? messages.map((item) => `<div class="chat-message ${item.playerId === playerId ? "is-me" : ""} ${item.system ? "is-system" : ""}"><span class="chat-author">${escapeHtml(item.name)}</span>${escapeHtml(item.message)}</div>`).join("") : `<div class="microcopy">Channel quiet. Somebody say something.</div>`;
  container.scrollTop = container.scrollHeight;
}

function applyChatMode(enabled) {
  const lobbyPanel = els.lobbyChat.closest(".lobby-chat-panel");
  const gamePanel = els.gameChat.closest(".discussion-panel");
  [lobbyPanel, gamePanel].forEach((panel) => panel?.classList.toggle("chat-disabled", !enabled));
  [els.lobbyChatInput, els.gameChatInput].forEach((input) => { input.disabled = !enabled; });
}

function applyDoodleChatMode(enabled, allowGuess = false) {
  const lobbyPanel = els.doodleLobbyChat.closest(".doodle-lobby-chat-panel");
  const gamePanel = els.doodleChat.closest(".doodle-chat-panel");
  [lobbyPanel, gamePanel].forEach((panel) => panel?.classList.toggle("chat-disabled", !enabled));
  els.doodleLobbyChatInput.disabled = !enabled;
  els.doodleChatInput.disabled = !(enabled || allowGuess);
}

function rosterRow(player) {
  const removable = mode === "host" && !player.isHost && ["lobby", "result"].includes(state.status);
  return `<div class="roster-row"><span class="roster-avatar">${initial(player.name)}</span><span class="roster-name">${escapeHtml(player.name)}</span><span class="roster-status ${player.connectionStatus === "offline" ? "offline" : ""}">${player.connectionStatus === "offline" ? "AWAY" : "ONLINE"}</span>${player.isHost ? `<span class="host-tag">HOST</span>` : ""}${removable ? `<button class="remove-player-button" type="button" data-remove-player="${escapeHtml(player.id)}" aria-label="Remove ${escapeHtml(player.name)}">×</button>` : ""}</div>`;
}

function publicState({ includeDoodleStrokes = true } = {}) {
  const safePlayers = state.players.map(({ role, word, voteTarget, ...publicPlayer }) => publicPlayer);
  if (state.gameType === "doodleguess") {
    const safeGuesses = state.doodle?.guesses?.map((guess) => guess.correct ? { ...guess, guess: undefined } : guess) || [];
    const safeDoodle = state.doodle ? { ...state.doodle, strokes: includeDoodleStrokes ? state.doodle.strokes : undefined, guesses: safeGuesses, secretWord: undefined, wordChoices: undefined, liveStroke: undefined } : null;
    return JSON.parse(JSON.stringify({ ...state, activeWord: undefined, doodle: safeDoodle, players: safePlayers }));
  }
  return JSON.parse(JSON.stringify({ ...state, activeWord: undefined, players: safePlayers }));
}

function privateFor(player) {
  if (!player) return null;
  if (state?.gameType === "doodleguess") return player.id === state.doodle?.drawerId ? { gameType: "doodleguess", role: "drawer", secretWord: state.doodle?.secretWord || null, wordChoices: state.doodle?.wordChoices || [], wordLength: state.doodle?.secretWord?.length || 0 } : { gameType: "doodleguess", role: "guesser", wordLength: state.doodle?.secretWord?.length || state.doodle?.wordLength || 0 };
  return player?.role ? { role: player.role, word: player.word, category: state?.activeWord?.category || null, round: state?.round || 1 } : null;
}
function currentPlayer() { return state?.players?.find((player) => player.id === playerId) || { id: playerId, name: username, role: null, word: null }; }
function allActivePlayersVoted() { return state.players.filter((player) => player.connectionStatus === "online" && !player.ejected).every((player) => player.hasVoted); }
function broadcastState(options = {}) { if (mode === "host") network.broadcast(publicState(options)); }
function broadcastDoodlePacket(packet) { if (mode === "host") network.broadcastPacket({ ...packet, gameType: "doodleguess", round: state.round }); }
function createInitialState() { return { gameType: selectedGame, roomCode, status: "lobby", round: 0, players: [{ id: playerId, name: username, isHost: true, connectionStatus: "online", role: null, word: null, voteTarget: null, hasVoted: false, ejected: false, score: 0 }], settings: { imposterCount: selectedImposters, category: "All", chatEnabled: selectedGame === "doodleguess" ? selectedDoodleChatEnabled : selectedChatEnabled, rounds: 3, drawTime: 80 }, chatLog: [], result: null, lastEvent: null, activeWord: null, doodle: null }; }

function nextRound() { if (mode === "host") processAction({ type: "RETURN_TO_LOBBY" }, playerId); else network.sendAction({ type: "RETURN_TO_LOBBY" }); }

function showScreen(screen) {
  currentScreen = screen;
  [els.home, els.lobby, els.game, els.doodleLobby, els.doodleGame].forEach((element) => element.classList.add("is-hidden"));
  ({ home: els.home, lobby: els.lobby, game: els.game, doodleLobby: els.doodleLobby, doodleGame: els.doodleGame }[screen]).classList.remove("is-hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function screenForState(nextState) {
  if (!nextState || nextState.gameType === "imposter") return nextState?.status === "lobby" ? "lobby" : "game";
  return nextState.status === "lobby" ? "doodleLobby" : "doodleGame";
}

function setSelectedGame(game) {
  selectedGame = ["imposter", "doodleguess"].includes(game) ? game : "imposter";
  $$('[data-game-choice]').forEach((item) => item.classList.toggle("is-selected", item.dataset.gameChoice === selectedGame));
}

function syncDoodleClock(nextState) {
  doodleClockOffset = mode === "host" || nextState?.gameType !== "doodleguess" || !Number.isFinite(nextState?.doodle?.hostNow) ? 0 : nextState.doodle.hostNow - Date.now();
}

function setConnectionStatus(status) {
  const labels = { idle: "OFFLINE", connecting: "CONNECTING", connected: "CONNECTED" };
  els.connectionPill.dataset.state = status;
  els.connectionLabel.textContent = labels[status] || status.toUpperCase();
}

function setBusy(button, busy, label) {
  button.disabled = busy;
  const labelNode = button.querySelector("span:not(.button-arrow)");
  if (labelNode) labelNode.replaceChildren(document.createTextNode(label));
  else button.textContent = label;
  if (!busy) button.style.opacity = "1";
}
function validateName(name) { if (!name || name.length < 2) { showToast("Your codename needs at least 2 characters.", "error"); return false; } return true; }
function cleanName(value) { return String(value || "").replace(/[^a-z0-9 _-]/gi, "").replace(/\s+/g, " ").trim().slice(0, 16); }
function generateRoomCode() { const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let code = ""; for (let index = 0; index < 6; index += 1) code += alphabet[Math.floor(Math.random() * alphabet.length)]; return code; }
function createId(prefix) { return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`; }
function shuffle(items) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1);
    [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
  }
  return items;
}
function randomInt(max) {
  if (window.crypto?.getRandomValues) {
    const values = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / max) * max;
    do { window.crypto.getRandomValues(values); } while (values[0] >= limit);
    return values[0] % max;
  }
  return Math.floor(Math.random() * max);
}
function initial(name) { return (name || "?").trim().charAt(0).toUpperCase(); }
function escapeHtml(value) { return String(value ?? "").replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char])); }
function showToast(message, type = "") { const toast = document.createElement("div"); toast.className = `toast ${type ? `is-${type}` : ""}`; toast.textContent = message; els.toastStack.append(toast); window.setTimeout(() => toast.remove(), 4200); }
function saveSession() {
  if (!playerId || !username || !roomCode || !mode) return;
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ playerId, username, roomCode, mode, gameType: state?.gameType || selectedGame }));
  if (mode === "host" && state) sessionStorage.setItem(HOST_STATE_KEY, JSON.stringify(state));
}
function getStoredSession() { try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); } catch { return null; } }
function getStoredHostState() {
  try {
    const stored = JSON.parse(sessionStorage.getItem(HOST_STATE_KEY) || "null");
    return stored?.roomCode === roomCode && stored?.players?.some((player) => player.id === playerId) ? stored : null;
  } catch { return null; }
}
function clearSession() { sessionStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(HOST_STATE_KEY); }

function attemptResume() {
  const session = getStoredSession();
  if (!session?.roomCode || !session?.username || !session?.playerId) return;
  playerId = session.playerId; username = session.username; roomCode = session.roomCode; mode = session.mode; setSelectedGame(session.gameType || selectedGame);
  if (mode === "client") {
    showToast("Reconnecting to your last signal...", "info");
    setBusy(els.joinButton, true, "RECONNECTING...");
    network.joinRoom(roomCode, { id: playerId, name: username });
  } else {
    mode = "host";
    state = getStoredHostState() || createInitialState();
    state.roomCode = roomCode;
    const host = state.players.find((player) => player.id === playerId);
    if (host) {
      host.name = username;
      host.isHost = true;
      host.connectionStatus = "online";
      privateState = privateFor(host);
    }
    state.players.filter((player) => !player.isHost).forEach((player) => { player.connectionStatus = "offline"; });
    lastSeenEventId = state.lastEvent?.id || null;
    showToast("Reopening your host signal...", "info");
    setBusy(els.createButton, true, "REOPENING...");
    network.createRoom(roomCode);
  }
}

function copyRoomCode() {
  if (!roomCode) return;
  const copyPromise = navigator.clipboard?.writeText(roomCode);
  if (copyPromise) copyPromise.then(() => showToast("Room code copied.", "info")).catch(() => showToast(`Room code: ${roomCode}`, "info"));
  else showToast(`Room code: ${roomCode}`, "info");
}

function copyDoodleRoomCode() {
  copyRoomCode();
}

function leaveRoom() {
  network.teardown();
  clearSession();
  state = null; privateState = null; mode = null; roomCode = null; playerId = null; username = null;
  doodleClockOffset = 0;
  doodleLiveStroke = null;
  lastSeenEventId = null;
  els.username.value = "";
  els.joinCode.value = "";
  els.leaveButton.textContent = "LEAVE ROOM";
  els.modal.classList.add("is-hidden");
  closeGameEvent();
  setConnectionStatus("idle"); showScreen("home");
}
