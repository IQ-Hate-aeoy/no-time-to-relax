# No Time to Relax — HTML Remake (with Multiplayer)

A vibrant, browser-based remake of the classic life-simulation board game **No Time to Relax**, built with pure HTML, CSS, and JavaScript. Race against friends or AI to hit your **Wealth**, **Happiness**, **Education**, and **Career** goals before the weeks run out — without starving, going broke, or burning out!

## Features

- **12 Interactive Town Locations** arranged around a sunlit town board with smooth animated travel and a live park clock tower.
- **4-Pillar Goal Race**: Balance **Wealth**, **Happiness**, **Education**, and **Career** across configurable game lengths (Quick, Standard, or Marathon).
- **Weekly Time Management**: Spend your 60 weekly hours wisely moving, studying, working, shopping, hitting the gym, managing stocks, and resting.
- **Dynamic Economy & Random Events**: Stock market swings with live news tickers, savings interest, loans, rent cycles, hunger, outfits/dress codes, appliances, and weekly event cards.
- **Shady Alley Hexes & Lottery**: Sabotage rivals with hilarious hexes (*Flat Tire*, *Spam Calls*, *Cold Flu*, *Bad Hair Day*, *Rent Hike*) or test your luck on scratch tickets.
- **Multiplayer Modes**:
  - **Local Hotseat & AI Bots**: 1–4 players on one screen, mixing humans with distinct AI personalities.
  - **Online P2P Multiplayer (PeerJS / WebRTC)**: Create a room with a shareable 6-character code or invite link — works directly on **GitHub Pages** with zero backend server!
- **Synthesized Web Audio SFX**: Crisp coin clinks, footstep pops, chimes, zaps, and victory fanfares (with a mute toggle).

## Play Locally

Just open `index.html` in any modern browser, or serve the folder with a quick local server:

```bash
npx serve .
# or
python -m http.server 8000
```

## Deploy to GitHub Pages

1. Push this repository to GitHub.
2. Go to **Settings → Pages**.
3. Set **Source** to **Deploy from a branch**, select `main` and `/ (root)`.
4. Save and play at `https://<your-username>.github.io/<repo-name>/`.

Online multiplayer uses PeerJS WebRTC over HTTPS automatically on GitHub Pages.

## Controls

- Click any building on the board to move there (time cost shown on hover).
- Click your current building (or use the action panel) to perform actions.
- Press `Space` / `Enter` or click **End Week** when you're ready to wrap up your turn.
- Press `M` to mute/unmute sound effects.
