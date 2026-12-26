# Starminal

See every AI coding session you have running, live, on one local page: what each one is doing, which one needs you, and how much of your plan is left.

> Early work in progress. The page runs on sample data. The part that reads real Claude Code sessions is next, so there is nothing to install yet.

Every session is a universe in a glass bubble. Go in to see its planet, its helpers and the files it changed, then go closer to read an edit. The page is in Thai and English.

Everything stays on your computer. Starminal sends no prompts, code or usage data anywhere.

## Run it

You need Node 20.19 or newer.

```sh
npm install
npm run dev
```

Open the address it prints. Add `/#cards` to see the session card in every state.

| Command | What it does |
| --- | --- |
| `npm test` | Tests for the logic |
| `npm run e2e` | Tests the built page in your installed Chrome |
| `npm run typecheck` | Checks the types |
| `npm run build` | Builds the page into `web/dist` |

## Where things are

| Folder | What is in it |
| --- | --- |
| `shared/src` | Session types, and the code that turns Claude Code events into them |
| `web/src/ui` | The session card, the list, the header and the panels |
| `web/src/ui/kit` | The small pieces they are made of |
| `web/src/index.css` | Colors, fonts and shapes |
| `web/src/theme/multiverse` | The 3D scene. It gets the props in `web/src/theme/types.ts`, so another theme can take its place |
| `web/src/app` | Puts the page together |

## License

MIT
