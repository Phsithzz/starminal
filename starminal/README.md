# Starminal

See every AI coding session on this computer live on one local page: what each one is doing, which one needs you, and which files it changed.

## Use it

Type `/starminal:open` in Claude Code. The page opens in your browser and follows every session you start after the install, in the terminal, in VS Code and in the desktop app. Sessions that were already open show only their name and status until you type `/reload-plugins` in them, or restart them.

You need Node.js 20.19 or newer from https://nodejs.org.

## What it reads

A small program runs after each step of a session and passes on your prompt, the name of the tool, the command or file name, the lines an edit changed and the last message of each answer. It runs in the background, so Claude never waits for it, and it cannot approve, change or stop anything.

Contents of files that usually hold secrets, such as `.env`, are never passed on, and keys inside commands and answers are hidden when they look like keys.

## Where it goes

Only to a server on this computer at `127.0.0.1:47700`, and from there to your browser. Nothing is sent to the internet. The server starts by itself and stops after 30 minutes without use.

The folder `.starminal` in your home folder holds the key that protects the page and the last state of your sessions, for at most 7 days. Delete the folder after you uninstall the plugin if you do not want to keep it.

## Plan limits

The add-on `starminal-usage` shows how much of your 5-hour and weekly limits is left. It is separate because Claude Code shows a stronger warning for the kind of plugin that can read them.
