# Airbeep

Send a short message across a desk using sound. Once both browsers have loaded the app, the speaker and microphone carry the message and the reply.

## Try it

- **One device** — Open Try demo to encode a message and recover it in memory. Explore Lab to change background noise, echoes and missing audio.
- **Two devices** — Open the site in both browsers. Choose Receive on one, then Send on the other. Allow microphone access on both. Start with Hello World. Accept or decline on the receiver.
- **Offline** — Wait for Saved for offline use on each device before disconnecting.

## How it works

The sender packs UTF-8 text, optionally compresses it and adds a transfer ID, checksum and error correction. Web Audio plays the encoded waveform. The receiving browser checks the packet before asking for acceptance. The sender waits for a matching acoustic reply.

Standard messages can be decoded by anyone nearby. Use non-sensitive test text. History is optional and local. The pairing mode is experimental.

## Testing

Serve the dist folder at the site root over HTTPS or localhost with extensionless HTML routes enabled. The included Vercel configuration serves this directory directly. No database or backend is required.

Run the automated suite with Node.js 24 or newer using `node --test tests/*.test.mjs`. It covers decoding, damaged signals, offline caching and transfer state.

Desk tests used a Windows laptop and a OnePlus 15R running Brave. The final v17 trials recovered a greeting and a link, including matching replies. Earlier attempts missed packets. Timing, range and success vary with hardware, volume and room acoustics.

## Audio

The Bankai option uses an excerpt from Bleach. The recording belongs to its respective rights holders and is excluded from any license for the code.
