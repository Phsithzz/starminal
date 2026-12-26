// ../shared/src/privacy.ts
const SECRET_NAMES = [
	/^\.env/,
	/^\.npmrc$/,
	/^\.netrc$/,
	/^id_(rsa|dsa|ecdsa|ed25519)/,
	/^(credentials|secrets?)\.(json|ya?ml|toml|ini|txt|env)$/,
	/\.(pem|key|p12|pfx|jks|keystore)$/
];
/** True when a file, or a folder it is in, usually holds passwords or keys. */
function isSecretPath(path) {
	return path.toLowerCase().split(/[\\/]+/).some((part) => SECRET_NAMES.some((name) => name.test(part)));
}
const HIDDEN = "•••";
const VALUE = String.raw`("[^"]*"|'[^']*'|[^\s"']+)`;
/** Hides passwords and keys that are written inside a command. */
function maskSecrets(command) {
	return command.replace(/(\bBearer\s+)[^\s"']+/gi, `$1${HIDDEN}`).replace(new RegExp(String.raw`(\b\w*(?:key|token|secret|password|passwd|pwd)=)${VALUE}`, "gi"), `$1${HIDDEN}`).replace(new RegExp(String.raw`(--(?:api-key|token|secret|password)[ =])${VALUE}`, "gi"), `$1${HIDDEN}`).replace(/(:\/\/)[^\s/@]+@/g, `$1${HIDDEN}@`).replace(/\b(sk|pk|rk|ghp|gho|github_pat|xox[abp])[-_][\w-]{12,}/g, HIDDEN);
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
		...typeof raw.model === "string" && { model: raw.model }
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
		case "UserPromptSubmit": return [...raw._parent ? [{
			type: "start",
			parentId: String(raw._parent)
		}] : [], {
			type: "prompt",
			text: userWords(String(raw.prompt ?? ""))
		}];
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
			text: String(raw.task_subject ?? ""),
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
const SYSTEM_BLOCK = /<(browser_instruction|system-reminder|task-notification|ide_\w+|local-command-\w+|command-(?:name|message))\b[^>]*>[\s\S]*?<\/\1>/g;
/** The prompt without the text that apps add around it. Empty when the user typed nothing. */
function userWords(prompt) {
	if (/^(\[SYSTEM NOTIFICATION|\/starminal:)/.test(prompt)) return "";
	return clip(prompt.replace(SYSTEM_BLOCK, " ").replace(/<\/?pasted_content\b[^>]*>/g, " "));
}
const clip = (text, max = MAX_TEXT) => {
	const flat = text.replace(/\s+/g, " ").trim();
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
	return clip(maskSecrets(text), 120);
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
	const hidden = isSecretPath(full);
	return {
		path: shortPath(full, root),
		at,
		added: count("+"),
		removed: count("-"),
		patch: hidden ? [] : lines.slice(0, MAX_LINES),
		...hidden && { hidden },
		...!hidden && lines.length > MAX_LINES && { cut: true }
	};
}
function linesOf(input, response) {
	const hunks = Array.isArray(response.structuredPatch) ? response.structuredPatch : [];
	if (!hunks.length) {
		const text = String(response.content ?? input.content ?? input.new_source ?? "").replace(/\r?\n$/, "");
		return text ? text.split(/\r?\n/).map((t) => ({
			sign: "+",
			text: t.slice(0, MAX_LINE)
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
		text: l.slice(1, MAX_LINE)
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
// src/usage.ts
/** Listens to how much a session uses and whether it waits. It hears no tool call and changes nothing. */
const register = (on) => {
	on("session.measure", async ($, e, next) => {
		const result = await next(e);
		await send($, "session.measure", e);
		return result;
	});
	on("session.state", async ($, e, next) => {
		const result = await next(e);
		await send($, "session.state", e);
		return result;
	});
};
async function send($, hook_event_name, e) {
	try {
		const home = await $.env.get("USERPROFILE") ?? await $.env.get("HOME");
		const dir = await $.env.get("STARMINAL_HOME") ?? `${home}/.starminal`;
		const { port, id } = JSON.parse(await $.fs.read(`${dir}/server.json`));
		if (!Number.isInteger(port)) return;
		const health = await $.http.fetch(`http://127.0.0.1:${port}/api/health`, { timeoutMs: 1500 });
		if (!id || JSON.parse(health.text).id !== id) return;
		const key = await $.fs.read(`${dir}/token`);
		const changes = fromClaude({
			hook_event_name,
			session_id: await $.session.id(),
			cwd: await $.session.cwd(),
			e
		}, Date.now());
		await $.http.fetch(`http://127.0.0.1:${port}/api/changes`, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${key}`,
				"Content-Type": "application/json"
			},
			body: JSON.stringify(changes),
			timeoutMs: 1500
		});
	} catch {}
}
export { register };
