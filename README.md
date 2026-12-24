<div align="center">

# Film night

**Runs a film screening from a phone.**
One computer shows the film and every screen around it. The phone is the remote control.

![Python 3.8+](https://img.shields.io/badge/Python-3.8%2B-1f5fbf)
![No package](https://img.shields.io/badge/packages-none-417e38)

<img src="docs/images/waiting.webp" width="720" alt="Waiting screen">

[What it does](#what-it-does) · [Run it](#run-it) · [How it works](#how-it-works) · [Versions](#versions)

</div>

Made for the film screening of EURECOM's student union, in December 2026.

## What it does

- **The whole evening**: waiting screen, countdown, film, pause and closing screens, each with its transition
- **A remote on the phone**, live; the main button must be held for three seconds, so nothing starts by accident
- **Subtitles** that can be shifted, resized and hidden during the film
- **Louder dialogue**, with a limiter so the sound does not saturate
- **Back to the right second** after a pause or a reload

| Countdown | Pause |
|---|---|
| ![Countdown](docs/images/countdown.webp) | ![Pause](docs/images/pause.webp) |
| **Closing screen** | **Remote** |
| ![Closing screen](docs/images/closing.webp) | <img src="docs/images/remote.webp" width="240" alt="Phone remote"> |

## Run it

You need Python 3.8 or later, and nothing else.

1. Put a film (`film.mp4`) and its subtitles (`subtitles.srt`) in this folder.
2. Run `python cinema_server.py --open-screen`.
3. Open the address shown in the window on a phone. The access code is drawn at random on first start.

## How it works

```mermaid
flowchart LR
  R["Phone<br/>remote.html"] -- "start, pause, subtitles" --> S["cinema_server.py<br/>keeps the state"]
  S -- "live events" --> P["Projector<br/>screen.html"]
  S -- "live events" --> R
  F[("Film and subtitles")] --> S
```

```
cinema_server.py   the server: state, film, subtitles, access code
screen.html        what the projector shows
screens/           waiting, countdown, pause, closing
remote.html        the phone remote
assets/            drawings, animations, fonts
```

## Versions

| Version | Date | What changed |
|---|---|---|
| [`v1`](../../tree/v1) | 8 December 2026 | Server, screens and phone remote |
| [`v2`](../../tree/v2) | 9 December 2026 | New sea scenery, works without internet |

The dates are those of the files. The film and the music are not here.

## Credits

Idea, concept and design: **Mohamed Amine Hmida** ([projects](https://amineacademy.com/me)). Uses [three.js](https://threejs.org) (MIT) and fonts under the [Open Font License](assets/fonts-LICENSE-OFL.txt).
