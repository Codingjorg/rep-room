# Rep Room

Work out on camera together. Everyone who opens the page gets an equal share of the screen; every squat, kick, punch, hook, uppercut, backwards roll and single leg lateral hop (LFSLLH / RFSLLH) counts as one action, and the most actions leads.

- `/challenge/` asks for one movement at a time, a new one every 20 seconds, the same for everybody.
- `/solo/` is for one person: a new movement every 35 seconds, no connection to anyone.
- In both interval rooms a voice calls the next movement 5 seconds ahead, and after 40 minutes each person gets the total for every movement.
- Runs in Chrome, Edge and other Chromium browsers on a PC. No install, no account.
- Each browser tracks only its own camera (MediaPipe Pose, on the graphics chip when that works, otherwise on the processor). Only the video and the counts are sent.
- Video goes directly between the browsers (WebRTC). Public Nostr relays are only used so that the browsers can find each other. No sound, no recording.
- The open room is for anyone with the address. "Make a private room" gives a link only you share.
- Counts are worked out by each player's own browser, so a cheater could fake them.

`docs/` is the whole website. `tests/check.mjs` compares the movement rules with the PC version; `tests/room.mjs` lets several browsers join a room with films as cameras.

- The solo room can play music from a linked Spotify Premium account (`docs/spotify.js`; client ID in `docs/spotify-config.js`). Sign-in is OAuth with PKCE on Spotify's own page: the site never gets a user name or password.

The voice in `docs/voice/` was made with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0).

Uses [MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache 2.0) and [Trystero](https://github.com/dmotz/trystero) (MIT).
