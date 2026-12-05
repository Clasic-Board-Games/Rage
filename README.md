# Tantrum

![Tantrum](docs/brand/logo-horizontal.png)

A loud bid-your-tricks card game for family nights, online. Say how many tricks you'll take, then try to take
exactly that many while everyone else wrecks your plans with action cards. 2 to 6 players, with AI bots at four
levels to fill empty seats, and a practice mode that runs right in the browser.

Everything here is original: the name, the six suits (Ember, Tide, Moss, Volt, Dusk, Frost), the five action cards
(Flare, Swap, Snuff, Gift, Grudge), the art and the rules text. It uses classic trick-taking and bidding
mechanics, which are not protected, but no other game's name, artwork or wording. The repository is called
"Rage" because that was the working title.

It is built on the same architecture as [Skyline Syndicate](https://github.com/Clasic-Board-Games/Acquire)
and plugs into the [Game Launcher](https://github.com/Clasic-Board-Games/Game-Launcher) the same way.

## How to play

* **Deck:** 96 number cards (six suits, 0 to 15) plus 18 action cards.
* **Rounds:** round 1 deals 10 cards each, then one fewer every round down to 1 (Quick: 6 down to 1). A card is turned up and its suit is **trump**.
* **Bid:** starting left of the dealer, everyone says how many tricks they'll take.
* **Play:** follow the suit that was led if you can. Highest trump wins the trick, otherwise the highest card of the led suit.
* **Action cards** can be played any time, even when you could follow suit:
  * **Flare** (6): name a suit; counts as a 16 of that suit.
  * **Swap** (4): name a new trump suit, effective immediately.
  * **Snuff** (4): no trump for the rest of the round.
  * **Gift** (2): whoever wins this trick gains 5 points. **Grudge** (2): whoever wins it loses 5.
* **Score:** 1 point per trick, +10 for hitting your bid exactly, −5 for missing it. Most points after the last round wins.

Ranked ladders: **Classic** (10 rounds), **Quick** (6 rounds) and **Cutthroat** (the dealer may not make the bids add up, and a miss costs 10).

## Try it without installing anything

`npm run build:mockup -w @tantrum/client` writes `packages/client/dist-mockup/tantrum-mockup.html`: one file with
the whole game against bots. Open it in any browser.

## What's in the repo

| Package | What it is |
| --- | --- |
| `packages/rules` | The game rules as one pure TypeScript module: the deck, dealing, trump, bidding (including the no-even-bids rule), follow-suit, action cards, trick winners, scoring, ranked-preset matching, the four bot levels, and what each player is allowed to see. The server runs it for real; the browser runs it too for practice games. |
| `packages/server` | The game server (Node.js + [Colyseus](https://colyseus.io) 0.16): lobby with live table list and chat, tables with turn timers, bots, reconnects, spectators, host kick, reports. Sends signed match results to the launcher and hands out LiveKit voice tokens. |
| `packages/client` | The web client (Vite, no framework): lobby, practice vs bots, create-table screen with presets, the card table (fanned hand, trick in the middle, bids and scores around the table, score sheet), profile with mic/speaker/camera settings, and rankings. Works on phones and installs as a web app. |
| `packages/launcher-mock` | A stand-in for the Game Launcher, for local play. It implements the launcher side of the contract, including OpenSkill ratings, so you can use it as a reference. |
| `docs/launcher-sync.md` | **The contract between this game and the Game Launcher**: player tokens, settings, stats, match results, reports. |
| `deploy/` | Dockerfile and Fly.io config for the game server, plus a LiveKit config for self-hosting voice and video. |

## How the pieces fit

```
 Game Launcher ──(signed player token in the URL: #lt=JWT)──► Browser (packages/client)
      ▲   ▲                                                     │   │
      │   └──── settings, stats, leaderboards (player token) ───┘   │ WebSocket: lobby, tables, moves, chat
      │                                                             ▼
      └──── signed match results + reports (HMAC, retried) ─── Game server (packages/server)
                                                                    │ LiveKit tokens (seated players only)
                                                                    ▼
                                                        Self-hosted LiveKit (voice + video)
```

* The **launcher owns all player data and ranks**. The game keeps no player database. It holds only live tables and an outbox of results waiting to be sent.
* The **server owns the game**. Hands and the deck never leave it. Every move is checked by `packages/rules`, and timers run on the server clock.
* **Ranked** means the table's rules exactly match a built-in preset (Classic, Quick or Marathon). Anything else is casual.

## Run it locally

You need Node.js 20 or newer.

```bash
npm install
npm run dev
```

This starts the dev launcher on :4000, the game server on :2567 and the client on http://localhost:5173.
Open the client, type a name to sign in through the dev launcher (or press **Practice vs bots without signing in**), and play. Open a second browser (or a private
window) with another name to play against yourself. Bots fill any empty seats.

The game server reads local dev defaults from `packages/server/dev.env` (they match the dev launcher). To change them, copy `packages/server/.env.example` to `packages/server/.env`. The defaults are:

```
LAUNCHER_API_URL=http://localhost:4000
LAUNCHER_JWT_SECRET=dev-launcher-secret
LAUNCHER_ISSUER=tantrum-dev-launcher
LAUNCHER_RESULT_SECRET=dev-result-secret
```

Voice and video need a LiveKit server. Without one, the game runs fine and shows "Voice is not configured".

### Tests

```bash
npm run build   # rules first, then everything else
npm test        # rules engine (full bot games, trick and scoring rules, hidden info) and server integration tests
```

## Deploying

### Same server as the Game Launcher (the plan for games.hardynetworks.net)

One container runs the game server **and** serves the built client:

```bash
docker build -f deploy/Dockerfile --build-arg VITE_BASE=/play/tantrum/ -t tantrum .
```

* The launcher's Caddy sends `/play/tantrum/*` to this container on port 2567 with the prefix stripped (`handle_path`), WebSockets included.
* In a build the client finds everything on its own origin: the game server at `wss://<site>/play/tantrum` and the launcher API at `https://<site>/api`. No client env vars are needed. Dev sign-in is off in the image.
* Container env: `LAUNCHER_API_URL`, `LAUNCHER_JWKS_URL`, `LAUNCHER_ISSUER`, `LAUNCHER_AUDIENCE`, `LAUNCHER_RESULT_SECRET`, `CLIENT_ORIGINS`, `DATA_DIR=/data` (mount a volume), and the three `LIVEKIT_*` values. Inside the compose network the launcher URLs can be internal, for example `http://launcher:3000/api`.
* Run **one** game container: tables live in memory.

**Voice and video on the shared games server.** The launcher's own `docker-compose.yml` runs LiveKit (its `voice/compose.yml`, host networking, keys from `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` in the launcher's `.env`). Caddy serves LiveKit at `VOICE_ADDRESS`, which defaults to `voice.hardynetworks.net`, and the game container gets `LIVEKIT_URL=wss://voice.hardynetworks.net` and the same key pair automatically. Nothing extra is needed on the game side. (`deploy/docker-compose.livekit.yml` and `deploy/livekit.yaml` are only for running the game on its own server.)

### Separate hosting (alternative)

1. **Game server.** Use `deploy/Dockerfile` with `deploy/fly.toml` (Fly.io), or any Docker host with a small persistent disk at `/data`.
2. **Client.** Either let the server serve it (as above), or build it with `VITE_SERVER_URL=wss://your-server`, `VITE_LAUNCHER_API=https://your-launcher/api` and `VITE_DEV_LOGIN=0`, then host `packages/client/dist` on any static host.
3. **LiveKit.** Run `deploy/docker-compose.livekit.yml` with `deploy/livekit.yaml` on host networking behind TLS on its own subdomain (LiveKit doesn't work behind a path prefix). Open UDP 50000–60000 and TCP 7881, then set `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` on the game server.
4. **Launcher.** Implement `docs/launcher-sync.md`, share the result secret, and open the game at `https://<game-url>/#lt=<player token>`.

## Game decisions this build follows

* 2 to 6 players. Bots fill empty seats at Easy, Normal, Hard, Expert or mixed levels. Hard and Expert bots bid by
  playing the round out in their heads (6 and 24 times); Expert also counts the cards already played.
* Bidding goes around the table in order, starting left of the dealer, and every bid is public.
* Host-only table settings: cards in the first round (3 to 10), exact-bid bonus, miss penalty, action cards on or off,
  the no-even-bids rule, and a move timer (an Easy bot moves when it runs out).
* Ranked play only on the approved presets, each with its own ladder, plus a family-wide overall rank kept by the launcher.
* Practice games run entirely in the browser and are never ranked or reported.
* Voice in the lobby (push-to-talk) and at the table (open mic, push-to-talk optional). Cameras start off. Spectators get the table and chat only.
* Moderation: mute, block, report, and host kick (an Easy bot takes the seat).

## Brand

`docs/brand/build.py` builds every logo and the key art as SVG with the letters outlined (see the script for the
fonts it needs), and `docs/brand/render.js` renders the PNG icons. The mark is a ticked-off flame on a card that is
blowing up; the wordmark is Big Shoulders Display Black with a fire gradient and a crack through it.
