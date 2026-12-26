# Starminal usage

An add-on for the `starminal` plugin. It puts four more things on the page: how much of your 5-hour and weekly limits is left, how full the context of each session is, what a session would cost at API prices, and the exact moment when a session begins to wait for you.

It does nothing without the `starminal` plugin.

## About the warning when you install it

Claude Code only gives these numbers to a plugin with a hooks module, and it cannot check what such a module does. So it warns about every one of them: "A hook may approve or rewrite every tool call before you're asked".

This module does not do that. It listens to two events, `session.measure` and `session.state`, and never to a tool call. It reads the key in the folder `.starminal` in your home folder and sends the numbers to the Starminal server on this computer at `127.0.0.1`. Nothing goes to the internet. The whole source is one short file: https://github.com/Phsithzz/starminal/blob/main/plugin/src/usage.ts

If you would rather not have it, uninstall it. The rest of Starminal works without it.
