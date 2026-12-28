import { closeSync, existsSync, linkSync, mkdirSync, openSync, readFileSync, readSync, rmSync, statSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
// ../shared/src/privacy.ts
/** Names of files and folders that usually hold passwords or keys. */
const SECRET_NAMES = [
	/^\.env/,
	/^\.(npmrc|netrc|git-credentials|pypirc|htpasswd|dev\.vars)$/,
	/^\.(aws|ssh|gnupg|kube)$/,
	/^kubeconfig$/,
	/^id_(rsa|dsa|ecdsa|ed25519)/,
	/^(credentials|secrets?)\.(json|ya?ml|toml|ini|txt|env)$/,
	/^(.*firebase-adminsdk|service[-_]?account|client_secret).*\.json$/,
	/\.(pem|key|p12|pfx|jks|keystore|tfvars|tfstate)$/
];
/** Names that say nothing by themselves, only at the end of the path. */
const SECRET_ENDS = /(^|\/)(credentials|\.docker\/config\.json)$/;
/** True when a file, or a folder it is in, usually holds passwords or keys. */
function isSecretPath(path) {
	const parts = path.toLowerCase().split(/[\\/]+/);
	return SECRET_ENDS.test(parts.join("/")) || parts.some((part) => SECRET_NAMES.some((name) => name.test(part)));
}
const HIDDEN = "•••";
/** Keys that can be told by their look, wherever they stand. A digit is asked for where the beginning is also an ordinary word. */
const KEYS = new RegExp([
	String.raw`-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]{0,30}PRIVATE KEY-----|$)`,
	String.raw`\b[spr]k_(?:live|test)_\w{10,}`,
	String.raw`\b[spr]k-(?=[\w-]*\d)[\w-]{12,}`,
	String.raw`\bwhsec_[\w+/=]{12,}`,
	String.raw`\b(?:gh[pousr]|github_pat)_\w{12,}`,
	String.raw`\bglpat-[\w-]{12,}`,
	String.raw`\bxox[a-z]-[\w-]{10,}`,
	String.raw`\b(?:npm|hf)_[A-Za-z0-9]{30,}`,
	String.raw`\b(?:AKIA|ASIA)[A-Z0-9]{12,}`,
	String.raw`\bAIza[\w-]{30,}`,
	String.raw`\beyJ[\w-]{8,}\.eyJ[\w-]{8,}\.[\w-]*`
].join("|"), "g");
const VALUE = String.raw`("[^"]*"|'[^']*'|[^\s"']+)`;
const IN_WORDS = [
	[/(\bBearer\s+)[^\s"']+/gi, `$1${HIDDEN}`],
	[new RegExp(String.raw`(\b\w*(?:key|token|secret|password|passwd|pwd)=)${VALUE}`, "gi"), `$1${HIDDEN}`],
	[new RegExp(String.raw`(--(?:api-key|token|secret|password)[ =])${VALUE}`, "gi"), `$1${HIDDEN}`],
	[new RegExp(String.raw`((?:\b(?:password|passwd|pwd)|รหัสผ่าน)\s?:\s?)${VALUE}`, "gi"), `$1${HIDDEN}`],
	[/(:\/\/)[^\s/@]+@/g, `$1${HIDDEN}@`]
];
/** Hides passwords and keys in a command or in what somebody wrote. */
const maskSecrets = (text) => replaceAll(text.replace(KEYS, HIDDEN), IN_WORDS);
const NAME = String.raw`(?<![\w-])["'\x60]?[\w.-]{0,60}(?:api[-_]?key|access[-_]?key|secret[-_]?key|private[-_]?key|secret|token|password|passwd|pwd)["'\x60]?`;
/** Code is full of names like `token`, so only a written value counts, never one that is read from somewhere. */
const IN_CODE = [
	[/(\bBearer\s+)[\w.~+/-]{16,}=*/g, `$1${HIDDEN}`],
	[new RegExp(String.raw`(${NAME}\s{0,9}(?::\s{0,9}\w{1,40}\s{0,9})?(?:=>|:=|[:=])\s{0,9})(["'\x60])[^\s"'\x60$]{6,}\2`, "gi"), `$1$2${HIDDEN}$2`],
	[/^([\s-]{0,40}(?:export\s+)?[A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|PWD)=)[^\s"'`$<{(]\S*/, `$1${HIDDEN}`],
	[/(:\/\/)[^\s/@:"'`]+:[^\s/@"'`$]+@/g, `$1${HIDDEN}@`]
];
const SETTINGS_FILE = /\.(ya?ml|properties|ini|conf|cfg|toml)$/i;
const IN_SETTINGS = [[new RegExp(String.raw`^([\s-]{0,40}${NAME}\s{0,9}[:=]\s{0,9})[^\s"'$<{(#]\S*`, "i"), `$1${HIDDEN}`]];
/** The page shows only the beginning of a line, so what is far behind it needs no look. */
const FAR = 4e3;
/** Hides passwords and keys that are written in the lines of a file. */
function maskLines(lines, path) {
	const rules = SETTINGS_FILE.test(path) ? [...IN_CODE, ...IN_SETTINGS] : IN_CODE;
	let isInKey = false;
	return lines.map((full) => {
		const line = full.slice(0, FAR), wasInKey = isInKey;
		if (/-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----/.test(line)) isInKey = true;
		if (/-----END [A-Z ]{0,30}PRIVATE KEY-----/.test(line)) isInKey = false;
		return wasInKey ? HIDDEN : replaceAll(line.replace(KEYS, HIDDEN), rules);
	});
}
const replaceAll = (text, rules) => rules.reduce((t, [find, put]) => t.replace(find, put), text);
// ../shared/src/proof.ts
/**
* How a server shows that it has the key of this person, before anybody sends it the key or a prompt. On a computer with
* several users another program may have the port. The answer fits only one question, so nobody can keep it for later, and
* only one port, so nobody can pass it on.
*/
async function proofOf(key, port, question) {
	const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`proof ${port} ${question} ${key}`));
	return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
const newQuestion = () => crypto.randomUUID();
/** `answer` is what a server said about itself. */
async function isOurs(answer, key, port, question) {
	const { app, proof } = answer ?? {};
	return app === "starminal" && proof === await proofOf(key, port, question);
}
// ../shared/src/claude.ts
const MAX_LINES = 400;
const MAX_LINE = 400;
const MAX_TEXT = 500;
const APPS = {
	cli: "terminal",
	"claude-vscode": "vscode",
	"claude-desktop": "desktop",
	"sdk-cli": "headless",
	"sdk-ts": "headless",
	"sdk-py": "headless"
};
/** Turns one Claude Code event into changes. Unknown or broken events give none. */
function fromClaude(raw, at) {
	if (typeof raw?.session_id !== "string") return [];
	const root = [raw._client?.root, raw.cwd].find((folder) => folder && typeof folder === "string") ?? "";
	const about = {
		session: raw.session_id,
		at,
		...root && { name: slashes(root).split("/").filter(Boolean).at(-1) ?? "" },
		...raw._client && { app: APPS[raw._client.entrypoint] ?? "unknown" },
		...typeof raw.model === "string" && { model: raw.model },
		...typeof raw._client?.address === "string" && { address: addressOf(raw._client.address) },
		...typeof raw._client?.idInApp === "string" && { idInApp: raw._client.idInApp }
	};
	return bodies(raw, root, at).map((body) => ({
		...about,
		...body
	}));
}
function bodies(raw, root, at) {
	const input = raw.tool_input ?? {};
	const tool = raw.tool_name ?? "";
	const agent = raw.agent_id ? { agent: raw.agent_id } : {};
	switch (raw.hook_event_name) {
		case "SessionStart": return [{
			type: "start",
			...raw._parent && { parentId: String(raw._parent) }
		}];
		case "UserPromptSubmit": return [
			...raw._parent ? [{
				type: "start",
				parentId: String(raw._parent)
			}] : [],
			{
				type: "prompt",
				text: userWords(String(raw.prompt ?? ""))
			},
			...messages(String(raw.prompt ?? ""))
		];
		case "PreToolUse":
			if (tool === "AskUserQuestion") return [];
			return planOf(tool, input) ?? [{
				type: "step",
				step: stepOf(tool, input, root),
				...agent
			}];
		case "PostToolUse":
			if (planOf(tool, input)) return [];
			return [{
				type: "stepEnd",
				tool,
				...agent,
				...result(tool, input, raw.tool_response ?? {}, root, at)
			}, ...shellEdits(raw.tool_response?.bashEditDiff, root, at)];
		case "PostToolUseFailure": {
			const step = stepOf(tool, input, root);
			return [{
				type: "stepEnd",
				tool,
				ok: false,
				...agent,
				step: raw.is_interrupt && step.kind === "test" ? {
					...step,
					kind: "run"
				} : step
			}];
		}
		case "PermissionRequest": return [{
			type: "ask",
			ask: askOf(tool, input, root)
		}, ...FOR_USER.has(tool) ? [{ type: "waiting" }] : []];
		case "Notification": return raw.notification_type === "permission_prompt" ? [{ type: "waiting" }] : [];
		case "SubagentStart": return [{
			type: "agentStart",
			agent: {
				id: String(raw.agent_id),
				type: String(raw.agent_type ?? "")
			}
		}];
		case "SubagentStop": return [{
			type: "agentEnd",
			id: String(raw.agent_id)
		}];
		case "TaskCreated": return [{
			type: "planItem",
			id: String(raw.task_id),
			text: clip(String(raw.task_subject ?? ""), 200),
			state: "todo"
		}];
		case "TaskCompleted": return [{
			type: "planItem",
			id: String(raw.task_id),
			state: "done"
		}];
		case "Stop": return [...says(raw.last_assistant_message), { type: "turnEnd" }];
		case "StopFailure": return [...says(raw.error_details ?? raw.error), { type: "turnEnd" }];
		case "Interrupt": return [{ type: "idle" }];
		case "SessionEnd": return [{ type: "end" }];
		case "session.state": {
			const status = raw.e?.status;
			return status === "busy" ? [{ type: "working" }] : status === "waiting" || status === "idle" ? [{ type: status }] : [];
		}
		case "session.measure": return raw.e ? [usageOf(raw.e)] : [];
		default: return [];
	}
}
const SYSTEM_BLOCK = /<(cross-session-message|browser_instruction|system-reminder|task-notification|ide_\w+|local-command-\w+|command-(?:name|message))\b[^>]*>[\s\S]*?<\/\1>/g;
/** The prompt without the text that apps add around it. Empty when the user typed nothing. */
function userWords(prompt) {
	if (/^(\[SYSTEM NOTIFICATION|\/starminal:)/.test(prompt)) return "";
	return clip(prompt.replace(SYSTEM_BLOCK, " ").replace(/<\/?pasted_content\b[^>]*>/g, " "));
}
/** The file name of a socket or a pipe. The folder before it says nothing more, and may hold the name of the user. */
const addressOf = (path) => path.split(/[\\/:]/).at(-1);
/** Messages from other sessions arrive as a prompt of their own. Anywhere else such a text is only a quote. */
function messages(prompt) {
	if (!prompt.startsWith("<cross-session-message ")) return [];
	return [...prompt.matchAll(/^<cross-session-message\b[^>\n]*? from="([^"\n]+)"/gm)].map(([, from]) => ({
		type: "message",
		from: addressOf(from)
	}));
}
/** Every text that people or the AI wrote goes through here or through `says`, so no key gets past. */
const clip = (text, max = MAX_TEXT) => {
	const flat = maskSecrets(text.replace(/\s+/g, " ").trim());
	return flat.length > max ? flat.slice(0, max - 1) + "…" : flat;
};
/** The last words keep their lines, because the page can show them whole. */
function says(raw) {
	const text = typeof raw === "string" ? maskSecrets(raw.replace(/\r\n/g, "\n").trim()) : "";
	return text ? [{
		type: "says",
		text: text.length > 2e4 ? text.slice(0, 19999) + "…" : text
	}] : [];
}
const READS = /* @__PURE__ */ new Set([
	"Read",
	"Glob",
	"Grep",
	"LS",
	"NotebookRead",
	"WebFetch",
	"WebSearch"
]);
const EDITS = /* @__PURE__ */ new Set([
	"Edit",
	"Write",
	"MultiEdit",
	"NotebookEdit"
]);
const SHELLS = /* @__PURE__ */ new Set(["Bash", "PowerShell"]);
const AGENTS = /* @__PURE__ */ new Set(["Agent", "Task"]);
function stepOf(tool, input, root) {
	const path = input.file_path ?? input.notebook_path;
	if (EDITS.has(tool)) return {
		kind: "edit",
		target: shortPath(String(path ?? ""), root)
	};
	if (READS.has(tool)) return {
		kind: "read",
		target: path ? shortPath(String(path), root) : clip(String(input.pattern ?? input.url ?? input.query ?? ""), 120)
	};
	if (SHELLS.has(tool)) return {
		kind: isTest(String(input.command ?? "")) ? "test" : "run",
		target: commandLine(input.command)
	};
	if (AGENTS.has(tool)) return {
		kind: "agent",
		target: clip(String(input.description ?? input.subagent_type ?? ""), 120)
	};
	return {
		kind: "other",
		target: tool.replace(/^mcp__(.+?)__/, "$1: ")
	};
}
function commandLine(command) {
	const text = String(command ?? "").replace(/^\s*cd\s+("[^"]*"|'[^']*'|\S+)\s*(&&|;)\s*/, "");
	return clip(text, 120);
}
const TEST_COMMAND = [
	/^(npm|pnpm|yarn|bun)\s+(run\s+)?(t|test)\b/,
	/^(vitest|jest|pytest|mocha|ava|phpunit|rspec|playwright\s+test|cypress\s+run)\b/,
	/^(flutter|dart|go|cargo|dotnet|deno|mvn|gradle|\.\/gradlew)\s+test\b/,
	/^node\s+(--test\b|\S+\.(test|spec)\.\w+)/,
	/^python3?\s+-m\s+(pytest|unittest)\b/
];
/** Looks only at how each part of the command starts, so `npm install vitest` is not a test. */
function isTest(command) {
	return command.replace(/"[^"]*"|'[^']*'/g, "\"\"").split(/&&|\|\||[;|\n]/).some((part) => {
		const start = part.trim().replace(/^(\w+=\S*\s+)+/, "").replace(/^(npx|bunx|pnpm exec|yarn dlx)\s+(-\S+\s+)*/, "");
		return TEST_COMMAND.some((t) => t.test(start));
	});
}
/** A pipe hides the exit code of the tests, so their own summary decides. */
const testsFailed = (output) => /\b[1-9]\d*\s+(failed|failing|failures?)\b|^\s*FAIL(ED)?\b/m.test(String(output ?? ""));
function result(tool, input, response, root, at) {
	const step = stepOf(tool, input, root);
	if (step.kind === "test") {
		if (input.run_in_background || response.backgroundTaskId) return {
			step: {
				...step,
				kind: "run"
			},
			ok: true
		};
		return {
			step,
			ok: !testsFailed(response.stdout)
		};
	}
	return step.kind === "edit" ? {
		step,
		ok: true,
		file: fileOf(input, response, root, at)
	} : {
		step,
		ok: true
	};
}
const slashes = (path) => path.replace(/\\/g, "/");
/** The path inside the project folder, or the whole path when the file is somewhere else. */
function shortPath(path, root) {
	const full = slashes(path), start = slashes(root).replace(/\/$/, "") + "/";
	return full.toLowerCase().startsWith(start.toLowerCase()) ? full.slice(start.length) : full;
}
function fileOf(input, response, root, at) {
	return changeOf(String(input.file_path ?? input.notebook_path ?? response.filePath ?? ""), linesOf(input, response), root, at);
}
/** Claude often edits with a script. Claude Code then tells which files the command changed, in auto mode at least. */
function shellEdits(diff, root, at) {
	return (Array.isArray(diff?.files) ? diff.files : []).filter((f) => typeof f?.filePath === "string" && Array.isArray(f.hunks)).map((f) => ({
		lines: linesOfHunks(f.hunks),
		path: f.filePath
	})).filter((f) => f.lines.length).map((f) => ({
		type: "file",
		file: changeOf(f.path, f.lines, root, at)
	}));
}
function changeOf(full, lines, root, at) {
	const count = (sign) => lines.filter((l) => l.sign === sign).length;
	const hidden = isSecretPath(full), first = hidden ? [] : lines.slice(0, MAX_LINES);
	const texts = maskLines(first.map((l) => l.text), full);
	return {
		path: shortPath(full, root),
		at,
		added: count("+"),
		removed: count("-"),
		patch: first.map(({ sign }, i) => ({
			sign,
			text: texts[i].slice(0, MAX_LINE)
		})),
		...hidden && { hidden },
		...!hidden && lines.length > MAX_LINES && { cut: true }
	};
}
function linesOf(input, response) {
	const hunks = Array.isArray(response.structuredPatch) ? response.structuredPatch : [];
	if (!hunks.length) {
		const text = String(response.content ?? input.content ?? input.new_source ?? "").replace(/\r?\n$/, "");
		return text ? text.split(/\r?\n/).map((text) => ({
			sign: "+",
			text
		})) : [];
	}
	return linesOfHunks(hunks);
}
function linesOfHunks(hunks) {
	return hunks.filter((h) => Array.isArray(h?.lines)).flatMap((hunk, i) => [...i ? [{
		sign: " ",
		text: "⋯"
	}] : [], ...hunk.lines.filter((l) => !l.startsWith("\\")).map((l) => ({
		sign: l[0] ?? " ",
		text: l.slice(1)
	}))]);
}
function askOf(tool, input, root) {
	if (tool === "AskUserQuestion") return {
		kind: "question",
		text: clip(String(input.questions?.[0]?.question ?? "")),
		tool
	};
	if (tool === "ExitPlanMode") return {
		kind: "other",
		text: "",
		tool
	};
	return {
		kind: "permission",
		text: stepOf(tool, input, root).target,
		tool
	};
}
/** Only the user can answer these. Any other request may be settled by a rule or by auto mode. */
const FOR_USER = /* @__PURE__ */ new Set(["AskUserQuestion", "ExitPlanMode"]);
const PLAN_STATE = {
	in_progress: "doing",
	completed: "done"
};
/** The step list, from the terminal's to-do tool or from the plan tool of the desktop app. */
function planOf(tool, input) {
	const isDesktop = tool === "mcp__ccd_turn__update_plan";
	if (!isDesktop && tool !== "TodoWrite") return void 0;
	const items = isDesktop ? input.items : input.todos;
	if (!Array.isArray(items)) return input.advance ? [{ type: "planAdvance" }] : [];
	return [{
		type: "plan",
		items: items.map((i) => ({
			text: clip(String(i.content ?? ""), 200),
			state: PLAN_STATE[i.status] ?? "todo"
		}))
	}];
}
function usageOf(e) {
	return {
		type: "usage",
		...typeof e.context?.percent === "number" && { context: {
			percent: e.context.percent,
			tokens: e.context.tokens ?? 0
		} },
		...typeof e.cost?.usd === "number" && { costUsd: e.cost.usd },
		...Array.isArray(e.rateLimits) && { limits: e.rateLimits.map((l) => ({
			kind: String(l.kind),
			percentUsed: Number(l.percentUsed),
			...l.resetsAt && { resetsAt: String(l.resetsAt) }
		})) }
	};
}
/** The session that this one was forked from. It is in the first lines of the saved conversation, once the first prompt is sent. */
function parentOf(transcriptHead) {
	const line = transcriptHead.split("\n").find((l) => l.includes("\"type\":\"derived-from\""));
	try {
		const { sessions } = JSON.parse(line ?? "{}");
		const id = Array.isArray(sessions) && sessions.filter((s) => s?.via === "fork").at(-1)?.id;
		return typeof id === "string" ? id : void 0;
	} catch {
		return;
	}
}
// ../server/src/home.ts
/** Where the server runs, unless another program is there. */
const PORT = Number(process.env.STARMINAL_PORT) || 47700;
const DEFAULT_DIR = () => process.env.STARMINAL_HOME || join(homedir(), ".starminal");
/** The folder with everything Starminal keeps on this computer. Makes it, and its secret key, the first time. */
function openHome(dir = DEFAULT_DIR()) {
	mkdirSync(dir, {
		recursive: true,
		mode: 448
	});
	return {
		dir,
		token: readKey(dir) ?? makeKey(dir),
		stateFile: join(dir, "state.json"),
		infoFile: join(dir, "server.json")
	};
}
function readKey(dir) {
	try {
		const key = readFileSync(join(dir, "token"), "utf8");
		return /^[\w-]{43}$/.test(key) ? key : void 0;
	} catch {
		return;
	}
}
function makeKey(dir) {
	const file = join(dir, "token"), draft = join(dir, `token.${process.pid}.${randomBytes(4).toString("hex")}`);
	if (existsSync(file) && !readKey(dir)) rmSync(file, { force: true });
	writeFileSync(draft, randomBytes(32).toString("base64url"), { mode: 384 });
	try {
		linkSync(draft, file);
	} catch {}
	const key = readKey(dir) ?? readFileSync(draft, "utf8");
	rmSync(draft, { force: true });
	return key;
}
// ../server/src/single.ts
const ANSWER_WITHIN$1 = 1500;
/** The port in the note of the last server, which may be gone by now. */
function readNote(home) {
	try {
		const { port } = JSON.parse(readFileSync(home.infoFile, "utf8"));
		return Number.isInteger(port) && port > 0 && port < 65536 ? port : void 0;
	} catch {
		return;
	}
}
/** Who answers on a port: nobody, this person's Starminal, or something that is not ours to touch. */
async function look(port, home) {
	for (let i = 0; i < 3; i++) {
		const question = newQuestion();
		try {
			const health = await (await fetch(`http://127.0.0.1:${port}/api/health?ask=${question}`, { signal: AbortSignal.timeout(ANSWER_WITHIN$1) })).json().catch(() => null);
			return await isOurs(health, home.token, port, question) ? { version: String(health.version) } : "other";
		} catch (error) {
			if (codeOf(error) === "ECONNREFUSED") return "free";
		}
	}
	return "other";
}
function isOlder(a, b) {
	const [x, y] = [a, b].map((v) => v.split(".").map((n) => parseInt(n, 10) || 0));
	for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0);
	return false;
}
const codeOf = (error) => error.cause?.code;
// src/launch.ts
const START_WITHIN = 8e3;
/** After a failed start the hooks leave it for a while. They run for every step of every session. */
const REST = 6e4;
const portOf = (home) => readNote(home) ?? PORT;
/** Starts the server when none runs, or when the one that runs is from an older plugin. Gives its port. */
async function ensureServer(home) {
	return await runningPort(home) ?? startServer(home);
}
const failedFile = (home) => join(home.dir, "failed");
const failedAt = (home) => statSync(failedFile(home), { throwIfNoEntry: false })?.mtimeMs ?? 0;
async function runningPort(home) {
	const port = portOf(home), found = await look(port, home);
	return typeof found === "object" && !isOlder(found.version, "0.2.0") ? port : null;
}
/** The server decides itself whether it is needed, so it does no harm when several hooks do this at once. */
async function startServer(home) {
	if (Date.now() - failedAt(home) < REST) return null;
	let crashed = false;
	spawn(process.execPath, [join(import.meta.dirname, "server.mjs")], {
		cwd: home.dir,
		detached: true,
		stdio: "ignore",
		windowsHide: true
	}).on("error", () => {
		crashed = true;
	}).on("exit", (code) => {
		crashed = code !== 0;
	}).unref();
	const end = Date.now() + START_WITHIN;
	while (Date.now() < end && !crashed) {
		await new Promise((done) => setTimeout(done, 100));
		const port = await runningPort(home);
		if (port !== null) {
			rmSync(failedFile(home), { force: true });
			return port;
		}
	}
	writeFileSync(failedFile(home), "");
	return null;
}
// src/send.ts
/**
* Claude Code runs this for every event, with the event as JSON on the standard input.
* It never prints and never fails, because Claude Code would show that to the user.
*/
const ANSWER_WITHIN = 3e3;
const HEAD = 65536;
async function run() {
	const raw = JSON.parse(await readInput());
	const event = raw?.hook_event_name;
	if (event === "SessionStart" || event === "UserPromptSubmit") raw._parent = parentOf(headOf(String(raw.transcript_path ?? "")));
	raw._client = {
		entrypoint: process.env.CLAUDE_CODE_ENTRYPOINT,
		root: process.env.CLAUDE_PROJECT_DIR,
		address: process.env.CLAUDE_CODE_MESSAGING_SOCKET,
		idInApp: process.env.CLAUDE_CODE_HOST_SESSION_ID
	};
	const changes = fromClaude(raw, Math.round(performance.timeOrigin));
	if (!changes.length) return;
	const home = openHome();
	if (event === "SessionStart") await ensureServer(home);
	if (await post(home, changes) === "gone" && event !== "SessionEnd" && await startServer(home) !== null) await post(home, changes);
}
/** `gone` means that surely nobody got the changes, so they can be sent again. */
async function post(home, changes) {
	const port = portOf(home);
	if (typeof await look(port, home) !== "object") return "gone";
	try {
		return (await fetch(`http://127.0.0.1:${port}/api/changes`, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${home.token}`,
				"Content-Type": "application/json"
			},
			body: JSON.stringify(changes),
			signal: AbortSignal.timeout(ANSWER_WITHIN)
		})).status === 204 ? "sent" : "gone";
	} catch (error) {
		return error.cause?.code === "ECONNREFUSED" ? "gone" : "unknown";
	}
}
async function readInput() {
	const parts = [];
	for await (const part of process.stdin) parts.push(part);
	return Buffer.concat(parts).toString("utf8");
}
function headOf(file) {
	try {
		const open = openSync(file, "r");
		try {
			const head = Buffer.alloc(HEAD);
			return head.toString("utf8", 0, readSync(open, head, 0, HEAD, 0));
		} finally {
			closeSync(open);
		}
	} catch {
		return "";
	}
}
await run().catch(() => {});
process.exit(0);
export {};
