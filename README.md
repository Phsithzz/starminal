# Starminal

See every AI coding session you have running, live, on one local page: what each one is doing, which one needs you, and how much of your plan is left.

> Early work in progress. The page and the local server work. The Claude Code plugin that feeds them is next, so there is nothing to install yet.

Every session is a universe in a glass bubble. Go in to see its planet, its helpers and the files it changed, then go closer to read an edit. The page is in English, and one click turns it into Thai.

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

## Project structure

```
shared/              What the page, the server and the plugin all use
  src/
    types.ts         What a session is: status, prompt, files, plan, cost
    reduce.ts        Turns one event at a time into the state of all sessions
    claude.ts        Reads Claude Code events. Another AI tool gets its own file like this one
    check.ts         Checks what arrives from another program
    privacy.ts       Hides secret files and keys
    fake.ts          The sample sessions
  test/

server/              The small program on your computer between Claude Code and the page
  src/
    main.ts          Where it starts
    serve.ts         Puts the parts together and stops when nobody needs it
    single.ts        Makes sure that only one runs, and replaces an older version
    http.ts          The addresses it answers, and who may ask
    hub.ts           Holds the state of all sessions and tells the page what changed
    claudeList.ts    Compares with the sessions that Claude Code says are open
    save.ts          Remembers the sessions after a restart
    home.ts          The private folder and its key, in ~/.starminal
  test/

web/                 The page
  public/            The tab icon
  src/
    index.css        Colors, fonts, shapes and shadows
    ui/              What you see beside and on top of the 3D scene
      kit/           The small pieces the rest is made of
    theme/
      types.ts       What a 3D theme is given
      multiverse/    The 3D scene
    app/             Puts the page together and keeps its state
    lib/             Helpers with no look of their own: texts, time, sorting
    source/          Where the sessions come from: the server, or made-up ones
  test/              Tests for the logic
  e2e/               Tests that click through the page in Chrome

scripts/             Small tools for development
.github/workflows/   The checks GitHub runs on every push
```

Folders are split by job, not by file type. A file ends in `.tsx` when it has markup such as `<div>` in it, and in `.ts` when it does not.

### I want to change...

| What | Where |
| --- | --- |
| A session card | `web/src/ui/SessionCard.tsx`, and see every case at `/#cards` |
| The order of the cards | `sortForList` in `web/src/lib/sessions.ts` |
| Colors, fonts, shadows | `web/src/index.css` |
| Any text, in Thai or English | `web/src/lib/i18n.tsx` |
| The red header and the limits | `web/src/ui/Header.tsx`, `LimitMeter.tsx` |
| The filter above the cards | `web/src/ui/FilterBar.tsx` |
| The panel that shows an edit | `web/src/ui/FilePanel.tsx` |
| The zoom out button, the path and the layout switch | `web/src/ui/StageControls.tsx` |
| The "needs you" message | `web/src/ui/Toast.tsx` |
| Bars, switches and the yellow caption box | `web/src/ui/kit/` |
| How the page is divided | `web/src/app/App.tsx` |
| The colors and kind of each world | `web/src/lib/look.ts` |
| Where the bubbles go in Web, Rings and Tower | `web/src/theme/multiverse/layout.ts` |
| A bubble and what is inside it | `web/src/theme/multiverse/Universe.tsx`, then `Town.tsx`, `Helper.tsx`, `Atom.tsx` |
| How planets, glass and light are painted | `web/src/theme/multiverse/glsl.ts` |
| The camera, dragging and zooming | `web/src/theme/multiverse/Rig.tsx` |
| The PASS! burst | `web/src/theme/multiverse/Pows.tsx` |
| The sample sessions | `shared/src/fake.ts` |
| How the page connects again after a break | `web/src/source/live.ts` |
| Who may read the sessions | `server/src/http.ts` |
| When the server stops by itself | `server/src/serve.ts` |

### Which folder may use which

`shared` knows nothing about the page or the server. `server` uses only `shared` and what comes with Node. `lib` may use `shared`. `ui` and `theme` may use `lib` and `shared`, but not each other, so a new theme never touches the cards. `app` may use all of them. `web/test/architecture.test.ts` checks this.

## License

MIT
