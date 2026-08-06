# Imposter//Signal — local testing guide

This is a static browser app. The room host is the authoritative game state, and PeerJS provides the WebRTC signaling needed for players to connect directly.

## Run it locally

From this folder, start any static server. For example, if Python is installed:

```text
python -m http.server 4173
```

Open `http://localhost:4173` in two or more separate browser profiles (incognito windows work when the browser allows multiple private windows). Do not open `index.html` directly with `file://`; module loading and PeerJS connections are more reliable from `http://localhost`.

## Exercise the game loop

1. In window A, enter a codename and create a room. Copy the six-character room code.
2. In windows B and C, enter different codenames and the room code, then join.
3. Confirm the lobby roster and open-channel chat update in every window.
4. Start the mission from the host. Confirm each window sees only its own role and word.
5. Discuss, open the vote from the host, cast one vote in each window, and verify that the result is synchronized.
6. Repeat until either all imposters are removed or imposters equal/outnumber the remaining crew.
7. Create another room with `VOICE ONLY` selected. Confirm the chat panels collapse into the offline/table-talk notice and cannot accept messages.
8. After each vote, verify the result overlay identifies the eliminated player and reveals `IMPOSTER` or `CREWMATE`. If the game continues, the host should be able to start the next vote directly from that overlay; if the game ends, `NEW MISSION` should return everyone to the lobby.
9. In the lobby, change `CASE FILE` from the host and verify every connected client sees the same category. Start a new mission and confirm the word pair comes from the selected category.

## Exercise DoodleGuess

1. Return home, select `DOODLEGUESS`, enter a codename, and create a room. Confirm the DoodleGuess lobby has its own roster, chat, round count, draw-time, and chat-mode controls.
2. Join from at least one other browser with a different codename. Start the game from the host and verify the first drawer receives three private word choices while everyone else sees blanks.
3. Choose a word, draw on the canvas, and confirm strokes, colors, clear, timer, and mobile touch drawing synchronize to the other players.
4. Draw continuously for several seconds. Verify other players see the live line before pointer-up, then verify the completed stroke remains after the preview is committed.
5. Submit wrong guesses and a correct guess before the timer expires. Verify every window has the same guess feed: wrong text is visible, while a correct guess only says who guessed right, their rank, and points. Confirm first/second/third correct guesses receive descending scores.
6. Let a round time out, complete all configured rounds, and verify the final overlay shows the winner before the host returns the room to the DoodleGuess lobby.
7. With chat disabled, confirm the lobby chat is unavailable but guessers can still submit guesses during a drawing round.
8. Draw enough strokes to exceed the canvas history budget. Confirm the canvas stays responsive and late join/reload receives a bounded snapshot.

## Edge cases to check

- Try an empty, one-character, and duplicate codename. The host must reject invalid/duplicate joins.
- Try joining during discussion or voting. The host must reject the late joiner with an active-mission notice.
- Finish a mission, leave the result screen open, and join with a new browser using the room code. The join should be accepted before the next mission starts.
- In the lobby, use the host-only `×` control to remove a member. Confirm their connection closes and the same codename can be used again afterward.
- Reload a client during the lobby and during a mission. Its stored player id should reconnect to the existing player slot and recover private intel.
- Reload while a vote result is on screen. The old popup must not replay as a fresh event, and the player should see the recovered word/role in the private intel card.
- Refresh the host during a mission. The room state should reopen from the saved host session instead of silently turning the round into a win.
- Close the host window while a client is connected. The client should show: “The Host disconnected. The room has collapsed.”
- Confirm the host is included in the role draw and can be either crewmate or imposter across repeated rooms.
- With three players, select two imposters. The game should cap the round at one imposter and explain why.
- Get down to two active players and verify the next vote immediately resolves to the correct winner instead of leaving the room stuck.
- Use the visible `EXIT ROOM` action from both the lobby and mission screens. The home form should be blank and ready for a new room.
- Test at a narrow phone viewport (320–430px). The controls stack vertically, vote targets become full-width, the chat input remains tappable, and the mission button moves below the phase banner.
- Test DoodleGuess at the same narrow view. The canvas stays within the viewport, the color toolbar wraps, the drawing surface responds to touch without page scrolling, and the score/chat panels stack below it.
