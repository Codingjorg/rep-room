# Rep Room

Work out on camera together. Everyone who opens the page gets an equal share of the screen; every squat, push-up, sit-up, kick and punch counts as one action, and the most actions leads.

- Runs in Chrome, Edge and other Chromium browsers on a PC. No install, no account.
- Each browser tracks only its own camera (MediaPipe Pose, on the graphics chip when that works, otherwise on the processor). Only the video and the counts are sent.
- Video goes directly between the browsers (WebRTC). Public Nostr relays are only used so that the browsers can find each other. No sound, no recording.
- The open room is for anyone with the address. "Make a private room" gives a link only you share.
- Counts are worked out by each player's own browser, so a cheater could fake them.

`docs/` is the whole website. `tests/check.mjs` compares the movement rules with the PC version; `tests/room.mjs` lets several browsers join a room with films as cameras.

Uses [MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache 2.0) and [Trystero](https://github.com/dmotz/trystero) (MIT).
