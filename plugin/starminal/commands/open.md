---
description: Open the Starminal page in your browser
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/dist/open.mjs"), PowerShell(node "${CLAUDE_PLUGIN_ROOT}/dist/open.mjs")
disable-model-invocation: true
---

Run this one command and nothing else:

```
node "${CLAUDE_PLUGIN_ROOT}/dist/open.mjs"
```

It prints one line. Tell the user what it says in one short sentence, in the language they use.

If the computer does not know the command `node`, tell the user that Starminal needs Node.js 20.19 or newer, that they can get it from https://nodejs.org, and that they must close and open Claude again after the install. Do not install it yourself.
