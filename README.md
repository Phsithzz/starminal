# Starminal

See every AI coding session you have running, live, on one local page: what each one is doing, which one needs you, and how much of your plan is left.

**[Try it in your browser](https://starminal.vercel.app)** with made-up sessions, nothing to install.

![Starminal with eight sample sessions: a card for each on the left, and each as a glass bubble in space on the right. One is yellow because it needs an answer.](docs/starminal.jpg)

> Early work in progress. It works with Claude Code. It is used on Windows and tested on Linux, but nobody has tried it on a Mac yet.

Every session is a universe in a glass bubble. Go in to see its planet, its helpers and the files it changed, then go closer to read an edit. The page is in English, and one click turns it into Thai.

Everything stays on your computer. Starminal sends no prompts, code or usage data anywhere.

Questions, ideas and bugs: [Discord](https://discord.gg/zMnt2jxxwb)

## Install it

You need Claude Code and Node 20.19 or newer.

```sh
claude plugin marketplace add Phsithzz/starminal
claude plugin install starminal@starminal
```

Start a new Claude Code session and type `/starminal:open`. It follows every session you start from then on, in the terminal, in VS Code and in the desktop app. One that was open before shows only its name and status until you type `/reload-plugins` in it, or restart it.

Files that Claude changes with a shell command show up too when Claude Code reports them, which it does in auto mode. To have that in every mode, set `"bashEditDiffEnabled": true` in your Claude Code settings.

There are two plugins, so you choose how much to allow:

| Plugin | What it adds | What Claude Code says when you install it |
| --- | --- | --- |
| `starminal` | The page, the sessions, their steps and files | It reads every prompt you send |
| `starminal-usage` | Plan limits, context, cost, and the exact moment a session waits for you | A stronger warning, that it may approve or rewrite tool calls. It does not, and [its README](plugin/starminal-usage/README.md) says why the warning is there |

For the second one, run `claude plugin install starminal-usage@starminal`.

## Use it

Type `/starminal:open` in any Claude Code session. The page opens in your browser and follows your sessions by itself, so you can leave it open on a second screen.

**On the left, one card for each session.** It shows your last prompt, where the session runs, what it is doing right now and for how long. Sessions that need you stand on top with a yellow border, and the browser tab counts them too. The buttons above the cards show only the sessions that work, need you or are done.

**On the right, the same sessions as universes.** When one session writes to another, a yellow line connects the two, and each message flies along it. The line fades within 10 minutes after the last one.

![Going into a session, reading its code on the whole screen, coming back out and changing to the tower.](docs/starminal.gif)

| To do this | Do that |
| --- | --- |
| Go into a session | Click its card or its bubble, or zoom in on it with the mouse wheel |
| Go to the window where a session runs | Open its card and click **Go to this session**. A card that needs you shows the button right away |
| See what changed in a file | Click the file's name. Blue lines were added, red ones removed |
| Pick from all files of a session | Click `File 3/12` under the code |
| Read code or the last answer on the whole screen | Click the arrows in the corner of its panel. The files are tabs there |
| Go back out | Click **Zoom out** or empty space, or press Esc |
| Look around | Drag |
| Arrange the universes in another way | **Web**, **Rings** or **Tower** |
| Read the page in Thai | **TH** |

Starminal never answers for you. The button only brings the window to the front, and you answer questions and permissions in Claude Code itself.

| The session runs in | What the button does |
| --- | --- |
| A terminal, on Windows | Brings its window to the front, and its tab too in Windows Terminal. Two tabs with the same name look alike, so then it asks you to pick |
| The desktop app | Opens the session with a link of the app, in the window or the split view that already shows it. Tried on Windows so far |
| VS Code, on every system | Opens the session with the link of the Claude Code extension, in the VS Code window you used last |

There is no button yet for terminals on macOS and Linux.

For the desktop app and VS Code, your browser asks first whether this page may open the app. That is normal. Tick the box in that question if you don't want to be asked again.

## Look after it

### Update it

```sh
claude plugin marketplace update starminal
claude plugin update starminal@starminal
```

### What it keeps

The folder `.starminal` in your home folder holds the key that protects the page and the last state of your sessions, with their newest edits and last answers, for at most 7 days. Of a message between two sessions it keeps who wrote to whom and when, not the message. The server listens only on `127.0.0.1`, and it stops after 30 minutes without use.

Starminal sends nothing to the internet. Passwords and keys that it recognizes show as `•••`, and of files such as `.env` it shows only the name. It can't recognize every secret, so look at the page before you share your screen or a picture of it.

### Remove it

```sh
claude plugin uninstall starminal-usage@starminal
claude plugin uninstall starminal@starminal
claude plugin marketplace remove starminal
```

Then delete the folder `.starminal` in your home folder.

## Work on it

```sh
npm install
npm run dev
```

This opens the page with made-up sessions. Add `/#cards` to the address to see the session card in every state.

| Command | What it does |
| --- | --- |
| `npm test` | Tests for the logic |
| `npm run e2e` | Tests the built page in your installed Chrome |
| `npm run typecheck` | Checks the types |
| `npm run build` | Builds the page into `web/dist`, then both plugins into their `dist` folders |
| `npm run pictures` | Takes the pictures of this README and of the demo's link again, from the page you built last. It needs Chrome |
| `claude plugin marketplace add ./plugin` | Installs from this folder instead of GitHub, so every session uses what you built last |
| `claude --plugin-dir plugin/starminal` | Starts one session with the plugin from this folder, without an install |

### Change the texts

The words of the page are translated in Tolgee and kept in `web/src/lib/texts`, so the page itself never needs the internet. You can edit the files by hand, or let the two meet. Sign in once with `npx tolgee login`, then:

```sh
npm run texts:pull   # what changed in Tolgee comes into the files
npm run texts:push   # what changed in the files goes to Tolgee
npm test             # both languages complete, and nothing misspelled between { and }
```

### Put the demo online

The [demo](https://starminal.vercel.app) is the same page with the sample sessions, as plain files on Vercel. `vercel.json` says how to build it and lets it load as little as the page on your computer. A push puts nothing online by itself.

### Release it

Raise `version` in the `plugin.json` of both plugins, and push a tag with the same number:

```sh
git tag v0.2.0
git push origin v0.2.0
```

GitHub then builds both plugins and puts them on the branch `release`, which is where Claude Code installs them from. That keeps built files out of `main`.

## Project structure

```
shared/              What the page, the server and the plugin all use
  src/
    types.ts         What a session is: status, prompt, files, plan, cost
    reduce.ts        Turns one event at a time into the state of all sessions
    claude.ts        Reads Claude Code events. Another AI tool gets its own file like this one
    check.ts         Checks what arrives from another program
    privacy.ts       Hides secret files and keys
    proof.ts         How the server shows that it has the key
    fake.ts          The sample sessions
  test/

server/              The small program on your computer between Claude Code and the page
  src/
    main.ts          Where it starts
    serve.ts         Puts the parts together and stops when nobody needs it
    single.ts        Makes sure that only one runs, and replaces an older version
    http.ts          The addresses it answers, and who may ask
    passes.ts        Lets the page in once, so the key never stands in an address
    caller.ts        Tells on Linux whether another user of the computer asks
    hub.ts           Holds the state of all sessions and tells the page what changed
    claudeList.ts    Compares with the sessions that Claude Code says are open
    goTo.ts          Finds the program of a session, for the button that leads there
    window.ts        Brings the window of a program to the front, on Windows
    save.ts          Remembers the sessions after a restart
    home.ts          The private folder and its key, in ~/.starminal
  test/

plugin/              What people install
  src/
    send.ts          Runs for every event of a session and passes it to the server
    launch.ts        Starts the server when none runs
    open.ts          Opens the page in the browser, for /starminal:open
    openMain.ts      Where /starminal:open starts
    usage.ts         The add-on that reads limits, context and cost
  starminal/         The plugin: its settings, hooks and command. The build adds dist/
  starminal-usage/   The add-on
  .claude-plugin/    The same list of plugins, for an install from this folder
  test/              Runs the built files the way Claude Code does

web/                 The page
  public/            The tab icon and the licenses of the fonts
  licenses/          Collects the licenses of the libraries into the built page
  demo/              What a shared link to the demo shows
  src/
    index.css        Colors, fonts, shapes and shadows
    fonts.css        The font files, one for Latin and one for Thai in each role
    ui/              What you see beside and on top of the 3D scene
      kit/           The small pieces the rest is made of
    theme/
      types.ts       What a 3D theme is given
      multiverse/    The 3D scene
    app/             Puts the page together and keeps its state
    lib/             Helpers with no look of their own: texts, time, sorting
      texts/         Every word of the page, one file for each language
    source/          Where the sessions come from: the server, or made-up ones
  test/              Tests for the logic
  e2e/               Tests that click through the page in Chrome

scripts/             Small tools for development, the build and release of the plugins, and the pictures
docs/                The pictures of this README, and the one that a link to the demo shows
.claude-plugin/      The list of plugins that Claude Code reads from GitHub
.github/workflows/   The checks GitHub runs on every push, and the release for every tag
```

Folders are split by job, not by file type. A file ends in `.tsx` when it has markup such as `<div>` in it, and in `.ts` when it does not.

### I want to change...

| What | Where |
| --- | --- |
| A session card | `web/src/ui/SessionCard.tsx`, and see every case at `/#cards` |
| The order of the cards | `sortForList` in `web/src/lib/sessions.ts` |
| Colors, shadows, and which font is used where | `web/src/index.css`, and the font files in `web/src/fonts.css` |
| Any text, in Thai or English | `web/src/lib/texts/en.json` and `th.json`, or in [Tolgee](https://tolgee.io), see below |
| The red header and the limits | `web/src/ui/Header.tsx`, `LimitMeter.tsx` |
| The Discord invite | `web/src/lib/links.ts` and the line in this README |
| The filter above the cards | `web/src/ui/FilterBar.tsx` |
| The panel that shows an edit | `web/src/ui/FilePanel.tsx` |
| The list of files and the tabs | `web/src/ui/Files.tsx` |
| Reading over the whole screen | `web/src/ui/kit/BigPage.tsx`, and how an answer looks in `web/src/ui/Prose.tsx` |
| The colors of code | `--color-code-…` in `web/src/index.css`, and which word gets which in `web/src/lib/paint.ts` |
| The zoom out button, the path and the layout switch | `web/src/ui/StageControls.tsx` |
| The "needs you" message | `web/src/ui/Toast.tsx` |
| Bars, switches and the yellow caption box | `web/src/ui/kit/` |
| How the page is divided | `web/src/app/App.tsx` |
| The colors and kind of each world | `web/src/lib/look.ts` |
| Where the bubbles go in Web, Rings and Tower, and how many files a planet shows | `web/src/theme/multiverse/layout.ts` |
| A bubble and what is inside it | `web/src/theme/multiverse/Universe.tsx`, then `Town.tsx`, `Helper.tsx`, `Atom.tsx` |
| How planets, glass and light are painted | `web/src/theme/multiverse/glsl.ts` |
| The camera, dragging and zooming | `web/src/theme/multiverse/Rig.tsx` |
| The line between sessions that write to each other | `web/src/theme/multiverse/Talks.tsx`, and how long it stays in `web/src/lib/talks.ts` |
| The PASS! burst | `web/src/theme/multiverse/Pows.tsx` |
| The sample sessions | `shared/src/fake.ts` |
| How the page connects again after a break | `web/src/source/live.ts` |
| Who may read the sessions | `server/src/http.ts`, and how the page gets in with `server/src/passes.ts` |
| Where **Go to this session** leads | `server/src/window.ts` for Windows, `web/src/lib/reach.ts` for VS Code and the desktop app |
| When the server stops by itself | `server/src/serve.ts` |
| Which events of Claude Code are used | `plugin/starminal/hooks/hooks.json`, and what they mean in `shared/src/claude.ts` |
| What `/starminal:open` says | `plugin/starminal/commands/open.md`, `plugin/src/open.ts` |

### Which folder may use which

`shared` knows nothing about the page or the server. `server` uses only `shared` and what comes with Node. `plugin` is the same, and may also use the two files of `server` that find it. `lib` may use `shared`. `ui` and `theme` may use `lib` and `shared`, but not each other, so a new theme never touches the cards. `app` may use all of them. `web/test/architecture.test.ts` checks this.

## License

MIT. The fonts and libraries that come with the page keep their own licenses, and the build puts all of them beside the page in `font-licenses.txt` and `library-licenses.txt`.
