import { existsSync, linkSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
// ../server/src/claudeList.ts
const SILENT = 12e4;
const STATUS = {
	busy: "working",
	waiting: "waiting",
	idle: "done"
};
/**
* Compares what the server believes with the sessions that Claude Code says are open.
* Events are newer and richer, so the list only decides about sessions that have been silent.
*/
function compare(state, list, now) {
	if (!Array.isArray(list)) return [];
	const open = new Set(list.map((e) => e?.sessionId));
	const seen = list.filter(isEntry).flatMap((e) => {
		const known = state.sessions.find((s) => s.id === e.sessionId), status = STATUS[e.status];
		if (known && (known.status === status || !mayDecide(known, now))) return [];
		const about = known ? {} : { name: e.cwd.split(/[\\/]+/).filter(Boolean).at(-1) ?? "" };
		return [{
			session: e.sessionId,
			at: now,
			...about,
			type: "seen",
			status,
			...typeof e.startedAt === "number" && { startedAt: e.startedAt }
		}];
	});
	const gone = state.sessions.filter((s) => !open.has(s.id) && s.status !== "closed" && mayDecide(s, now)).map((s) => ({
		session: s.id,
		at: now,
		type: "end"
	}));
	return [...seen, ...gone];
}
const mayDecide = (s, now) => s.seenOnly || now - s.lastEventAt > SILENT;
const isEntry = (e) => typeof e?.sessionId === "string" && typeof e.cwd === "string" && typeof e.status === "string" && Object.hasOwn(STATUS, e.status);
/** Compares at the start, and then again and again while somebody looks at the page. */
function watchClaude(hub, { list, isNeeded, everyMs = 6e4 }) {
	let checkedAt = 0;
	const check = async () => {
		checkedAt = Date.now();
		const found = await list().catch(() => null);
		hub.push(compare(hub.state(), found, Date.now()));
	};
	check();
	const timer = setInterval(() => {
		if (isNeeded() && Date.now() - checkedAt >= everyMs) check();
	}, 5e3);
	return () => clearInterval(timer);
}
function askClaude() {
	return new Promise((done, fail) => {
		const isWindows = process.platform === "win32";
		execFile("claude", ["agents", "--json"], {
			cwd: homedir(),
			shell: isWindows,
			windowsHide: true,
			timeout: 15e3,
			maxBuffer: 4194304
		}, (error, text) => {
			if (error) return fail(error);
			try {
				done(JSON.parse(text));
			} catch (e) {
				fail(e);
			}
		});
	});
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
// ../shared/src/types.ts
/** The longest answer of a session that is kept. */
const MAX_SAYS = 2e4;
const MINUTE$2 = 6e4;
const CLOSED_FOR = 10 * MINUTE$2;
const SILENT_FOR = 10080 * MINUTE$2;
const EMPTY = {
	sessions: [],
	limits: []
};
/** The one place that decides what a session looks like. The server, the page and the demo all use it. */
function reduce(state, change) {
	const index = state.sessions.findIndex((s) => s.id === change.session);
	const before = index < 0 ? newSession(change) : state.sessions[index];
	const after = apply(before, change);
	if (change.type === "seen") {
		if (index < 0) Object.assign(after, {
			seenOnly: true,
			startedAt: change.startedAt ?? change.at
		});
	} else {
		after.lastEventAt = Math.max(before.lastEventAt, change.at);
		delete after.seenOnly;
	}
	if (!after.name && change.name) after.name = change.name;
	if (change.model) after.model = change.model;
	if (change.app && change.app !== "unknown") after.app = change.app;
	return {
		sessions: index < 0 ? [...state.sessions, after] : state.sessions.with(index, after),
		limits: change.type === "usage" && change.limits ? mergeLimits(state.limits, change.limits) : state.limits
	};
}
/** Drops sessions that closed a while ago or went silent. */
function expire(state, now) {
	const sessions = state.sessions.filter((s) => now - s.lastEventAt <= (s.status === "closed" ? CLOSED_FOR : SILENT_FOR));
	return sessions.length === state.sessions.length ? state : {
		...state,
		sessions
	};
}
function newSession(c) {
	return {
		id: c.session,
		tool: "claude-code",
		app: c.app ?? "unknown",
		name: c.name ?? "",
		title: "",
		status: "done",
		statusAt: c.at,
		startedAt: c.at,
		lastEventAt: c.at,
		files: [],
		touched: [],
		added: 0,
		removed: 0,
		agents: []
	};
}
/** Always gives a new object. */
function apply(s, c) {
	switch (c.type) {
		case "start": return {
			...s.status === "closed" ? to(s, "done", c.at) : s,
			...c.parentId && { parentId: c.parentId }
		};
		case "prompt": return {
			...to(s, "working", c.at),
			title: c.text || s.title,
			now: void 0,
			says: void 0,
			plan: s.plan?.every((p) => p.state === "done") ? void 0 : s.plan
		};
		case "step":
			if (isLate(s, c.at)) return { ...s };
			return {
				...s.status === "waiting" ? s : to(s, "working", c.at),
				now: c.agent ? s.now : c.step
			};
		case "stepEnd": {
			const next = s.status === "waiting" && c.tool !== void 0 && c.tool === s.ask?.tool ? to(s, "working", c.at) : s;
			return c.ok && c.file ? addFile(next, c.file) : { ...next };
		}
		case "file": return addFile(s, c.file);
		case "ask": return {
			...s,
			ask: c.ask
		};
		case "waiting":
		case "working": return to(s, c.type, c.at);
		case "idle": return s.status === "closed" ? { ...s } : {
			...to(s, "done", c.at),
			agents: []
		};
		case "says": return {
			...s,
			says: c.text
		};
		case "turnEnd": return s.agents.length ? { ...s } : to(s, "done", c.at);
		case "plan": return {
			...s,
			plan: c.items
		};
		case "planItem": return {
			...s,
			plan: setItem(s.plan ?? [], c)
		};
		case "planAdvance": return {
			...s,
			plan: s.plan && advance(s.plan)
		};
		case "agentStart": return {
			...s,
			agents: [...s.agents.filter((a) => a.id !== c.agent.id), c.agent]
		};
		case "agentEnd": return {
			...s,
			agents: s.agents.filter((a) => a.id !== c.id)
		};
		case "usage": return {
			...s,
			context: c.context ?? s.context,
			costUsd: c.costUsd ?? s.costUsd
		};
		case "seen": return {
			...to(s, c.status, c.at),
			...c.status === "done" && { agents: [] }
		};
		case "end": return {
			...to(s, "closed", c.at),
			agents: []
		};
	}
}
/** Each event comes from its own small program, so an older one can arrive after a newer one. */
const isLate = (s, at) => at < s.statusAt;
function to(s, status, at) {
	if (isLate(s, at)) return { ...s };
	return {
		...s,
		status,
		statusAt: s.status === status ? s.statusAt : at,
		ask: status === "waiting" ? s.ask : void 0,
		now: status === "done" || status === "closed" ? void 0 : s.now
	};
}
function addFile(s, file) {
	return {
		...s,
		files: [file, ...s.files.filter((f) => f.path !== file.path)].slice(0, 20),
		touched: s.touched.includes(file.path) ? s.touched : [...s.touched, file.path],
		added: s.added + file.added,
		removed: s.removed + file.removed
	};
}
function setItem(plan, c) {
	if (plan.some((p) => p.id === c.id)) return plan.map((p) => p.id === c.id ? {
		...p,
		text: c.text ?? p.text,
		state: c.state
	} : p);
	return c.text ? [...plan, {
		id: c.id,
		text: c.text,
		state: c.state
	}] : plan;
}
function advance(plan) {
	const doing = plan.findIndex((p) => p.state === "doing");
	const next = plan.findIndex((p, i) => i > doing && p.state === "todo");
	return plan.map((p, i) => i === doing ? {
		...p,
		state: "done"
	} : i === next ? {
		...p,
		state: "doing"
	} : p);
}
function mergeLimits(old, fresh) {
	return [...old.map((l) => fresh.find((f) => f.kind === l.kind) ?? l), ...fresh.filter((f) => !old.some((l) => l.kind === f.kind))];
}
String.raw`("[^"]*"|'[^']*'|[^\s"']+)`;
// ../shared/src/check.ts
const MINUTE$1 = 6e4;
const MAX_ID = 200;
const MAX_TEXT = 2e3;
const MAX_LINES = 400;
const MAX_LINE = 400;
const MAX_ITEMS = 200;
/** Reads one change that another program sent. Gives null when it is not one, and keeps only what the page knows. */
function readChange(value, now) {
	const raw = record(value);
	if (!raw || !isId(raw.session) || !isNumber(raw.at)) return null;
	const body = readBody(raw);
	if (!body) return null;
	return {
		session: raw.session,
		at: Math.abs(raw.at - now) > MINUTE$1 ? now : raw.at,
		...typeof raw.name === "string" && { name: cut(raw.name, MAX_ID) },
		...isOneOf(raw.app, [
			"terminal",
			"vscode",
			"desktop",
			"headless",
			"unknown"
		]) && { app: raw.app },
		...typeof raw.model === "string" && { model: cut(raw.model, MAX_ID) },
		...body
	};
}
function readBody(raw) {
	switch (raw.type) {
		case "waiting":
		case "working":
		case "idle":
		case "turnEnd":
		case "planAdvance":
		case "end": return { type: raw.type };
		case "start": return {
			type: "start",
			...isId(raw.parentId) && { parentId: raw.parentId }
		};
		case "prompt":
		case "says": return typeof raw.text === "string" ? {
			type: raw.type,
			text: cut(raw.text, raw.type === "says" ? MAX_SAYS : MAX_TEXT)
		} : null;
		case "step": {
			const step = readStep(raw.step);
			return step && {
				type: "step",
				step,
				...agentOf(raw)
			};
		}
		case "stepEnd": {
			const step = readStep(raw.step), file = readFile(raw.file);
			return step && {
				type: "stepEnd",
				step,
				ok: raw.ok === true,
				...typeof raw.tool === "string" && { tool: cut(raw.tool, MAX_ID) },
				...file && { file },
				...agentOf(raw)
			};
		}
		case "file": {
			const file = readFile(raw.file);
			return file && {
				type: "file",
				file
			};
		}
		case "ask": {
			const ask = record(raw.ask);
			if (!ask || !isOneOf(ask.kind, [
				"question",
				"permission",
				"other"
			]) || typeof ask.text !== "string") return null;
			return {
				type: "ask",
				ask: {
					kind: ask.kind,
					text: cut(ask.text),
					...typeof ask.tool === "string" && { tool: cut(ask.tool, MAX_ID) }
				}
			};
		}
		case "plan": return Array.isArray(raw.items) ? {
			type: "plan",
			items: raw.items.slice(0, MAX_ITEMS).flatMap(readItem)
		} : null;
		case "planItem": return isId(raw.id) && isPlanState(raw.state) ? {
			type: "planItem",
			id: raw.id,
			state: raw.state,
			...typeof raw.text === "string" && { text: cut(raw.text) }
		} : null;
		case "agentStart": {
			const agent = record(raw.agent);
			return agent && isId(agent.id) ? {
				type: "agentStart",
				agent: {
					id: agent.id,
					type: cut(String(agent.type ?? ""), MAX_ID)
				}
			} : null;
		}
		case "agentEnd": return isId(raw.id) ? {
			type: "agentEnd",
			id: raw.id
		} : null;
		case "usage": {
			const context = record(raw.context);
			return {
				type: "usage",
				...context && isNumber(context.percent) && { context: {
					percent: context.percent,
					tokens: isNumber(context.tokens) ? context.tokens : 0
				} },
				...isNumber(raw.costUsd) && { costUsd: raw.costUsd },
				...Array.isArray(raw.limits) && { limits: raw.limits.slice(0, MAX_ITEMS).flatMap(readLimit) }
			};
		}
		case "seen": return isOneOf(raw.status, [
			"working",
			"waiting",
			"done"
		]) ? {
			type: "seen",
			status: raw.status,
			...isNumber(raw.startedAt) && { startedAt: raw.startedAt }
		} : null;
		default: return null;
	}
}
function readStep(value) {
	const step = record(value);
	return step && isOneOf(step.kind, [
		"read",
		"edit",
		"run",
		"test",
		"agent",
		"other"
	]) && typeof step.target === "string" ? {
		kind: step.kind,
		target: cut(step.target)
	} : null;
}
function readFile(value) {
	const file = record(value);
	if (!file || typeof file.path !== "string" || !isNumber(file.at)) return null;
	const hidden = file.hidden === true;
	const lines = Array.isArray(file.patch) && !hidden ? file.patch : [];
	return {
		path: cut(file.path),
		at: file.at,
		added: isNumber(file.added) ? file.added : 0,
		removed: isNumber(file.removed) ? file.removed : 0,
		patch: lines.slice(0, MAX_LINES).flatMap((l) => {
			const line = record(l);
			return line && isOneOf(line.sign, [
				"+",
				"-",
				" "
			]) && typeof line.text === "string" ? [{
				sign: line.sign,
				text: line.text.slice(0, MAX_LINE)
			}] : [];
		}),
		...(file.cut === true || lines.length > MAX_LINES) && { cut: true },
		...hidden && { hidden }
	};
}
function readItem(value) {
	const item = record(value);
	return item && typeof item.text === "string" && isPlanState(item.state) ? [{
		...isId(item.id) && { id: item.id },
		text: cut(item.text),
		state: item.state
	}] : [];
}
function readLimit(value) {
	const limit = record(value);
	return limit && isId(limit.kind) && isNumber(limit.percentUsed) ? [{
		kind: limit.kind,
		percentUsed: limit.percentUsed,
		...typeof limit.resetsAt === "string" && { resetsAt: cut(limit.resetsAt, MAX_ID) }
	}] : [];
}
const agentOf = (raw) => isId(raw.agent) ? { agent: raw.agent } : {};
const record = (value) => typeof value === "object" && value !== null && !Array.isArray(value) ? value : null;
const cut = (text, max = MAX_TEXT) => text.slice(0, max);
const isId = (value) => typeof value === "string" && value.length > 0 && value.length <= MAX_ID;
const isNumber = (value) => typeof value === "number" && Number.isFinite(value);
const isOneOf = (value, list) => list.includes(value);
const isPlanState = (value) => isOneOf(value, [
	"todo",
	"doing",
	"done"
]);
// ../server/src/http.ts
const MAX_BODY = 1048576;
const MAX_UNSENT = 16777216;
const PING_EVERY = 15e3;
const TYPES = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".json": "application/json",
	".svg": "image/svg+xml",
	".png": "image/png",
	".ico": "image/x-icon",
	".woff": "font/woff",
	".woff2": "font/woff2"
};
/** The page may load its own files and talk to this server, and nothing else. */
const POLICY = [
	"default-src 'self'",
	"style-src 'self' 'unsafe-inline'",
	"img-src 'self' data: blob:",
	"font-src 'self' data:",
	"object-src 'none'",
	"base-uri 'none'",
	"form-action 'none'",
	"frame-ancestors 'none'"
].join("; ");
function createApp({ hub, token, version, webDir, onQuit }) {
	const files = webDir ? listFiles(webDir) : /* @__PURE__ */ new Map();
	return (req, res) => {
		res.setHeader("X-Content-Type-Options", "nosniff");
		res.setHeader("Referrer-Policy", "no-referrer");
		const path = (req.url ?? "/").split("?")[0];
		if (!isOwnAddress(req)) return end(res, 403);
		if (path === "/api/health") return json(res, {
			app: "starminal",
			version,
			id: idOf(token)
		});
		if (path.startsWith("/api/") && !hasKey(req, token)) return end(res, 401);
		const route = `${req.method} ${path}`;
		if (route === "POST /api/changes") return void takeChanges(req, res, hub);
		if (route === "GET /api/stream") return stream(res, hub);
		if (route === "POST /api/quit") return void res.on("finish", onQuit).writeHead(204).end();
		if ([
			"/api/changes",
			"/api/stream",
			"/api/quit"
		].includes(path)) return end(res, 405);
		if (path.startsWith("/api/")) return end(res, 404);
		if (req.method !== "GET" && req.method !== "HEAD") return end(res, 405);
		sendFile(res, files.get(path === "/" ? "/index.html" : path), path);
	};
}
/** A website can point its own name at this computer. The browser still sends that name, so it shows here. */
function isOwnAddress(req) {
	const port = req.socket.localPort;
	const own = [`127.0.0.1:${port}`, `localhost:${port}`];
	const { host, origin } = req.headers;
	return own.includes(host ?? "") && (origin === void 0 || own.includes(origin.replace(/^http:\/\//, "")));
}
/** Lets a program see whose server this is without sending or showing the key. */
const idOf = (token) => createHash("sha256").update(`id ${token}`).digest("hex").slice(0, 16);
const digest = (text) => createHash("sha256").update(text).digest();
const hasKey = (req, token) => timingSafeEqual(digest(req.headers.authorization ?? ""), digest(`Bearer ${token}`));
const end = (res, status) => {
	res.writeHead(status).end();
};
const json = (res, value) => {
	res.writeHead(200, {
		"Content-Type": "application/json",
		"Cache-Control": "no-store"
	}).end(JSON.stringify(value));
};
async function takeChanges(req, res, hub) {
	const parts = [];
	let size = 0;
	try {
		for await (const part of req) {
			size += part.length;
			if (size <= MAX_BODY) parts.push(part);
		}
		if (size > MAX_BODY) return end(res, 413);
		const list = JSON.parse(Buffer.concat(parts).toString("utf8"));
		if (!Array.isArray(list)) return end(res, 400);
		const now = Date.now();
		hub.push(list.flatMap((value) => readChange(value, now) ?? []));
		end(res, 204);
	} catch {
		if (!res.headersSent) end(res, 400);
	}
}
function stream(res, hub) {
	const send = (event, data) => {
		if (res.writableLength > MAX_UNSENT) return void res.destroy();
		res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
	};
	res.writeHead(200, {
		"Content-Type": "text/event-stream",
		"Cache-Control": "no-store"
	});
	send("state", hub.state());
	const stop = hub.watch((change) => send("change", change));
	const ping = setInterval(() => res.write(": ping\n\n"), PING_EVERY);
	res.on("close", () => {
		stop();
		clearInterval(ping);
	});
}
/** Only files found here at the start can ever be sent, so no address can reach outside the folder. */
function listFiles(dir) {
	if (!existsSync(dir)) return /* @__PURE__ */ new Map();
	const found = readdirSync(dir, {
		recursive: true,
		withFileTypes: true
	}).filter((f) => f.isFile());
	return new Map(found.map((f) => {
		const full = join(f.parentPath, f.name);
		return [full.slice(dir.length).replace(/\\/g, "/").replace(/^\/?/, "/"), full];
	}));
}
function sendFile(res, file, path) {
	let body;
	try {
		if (!file) return end(res, 404);
		body = readFileSync(file);
	} catch {
		return end(res, 404);
	}
	if (file.endsWith(".html")) body = body.toString("utf8").replace("<head>", "<head><meta name=\"starminal\" content=\"live\">");
	res.writeHead(200, {
		"Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
		"Content-Security-Policy": POLICY,
		"Cache-Control": path.startsWith("/assets/") ? "max-age=31536000, immutable" : "no-cache"
	}).end(body);
}
// ../server/src/hub.ts
/** Holds what is known about every session. It knows nothing about the network, files or any AI tool. */
function createHub(start, { holdMs = 200 } = {}) {
	let state = start;
	let held = [];
	const watching = /* @__PURE__ */ new Set();
	function release(until) {
		const ready = held.filter((c) => c.at <= until).sort((a, b) => a.at - b.at);
		held = held.filter((c) => c.at > until);
		for (const change of ready) {
			state = reduce(state, change);
			for (const tell of watching) try {
				tell(change);
			} catch {}
		}
	}
	return {
		state: () => state,
		push(changes) {
			if (!changes.length) return;
			held.push(...changes);
			const newest = Math.max(...changes.map((c) => c.at));
			setTimeout(() => release(newest), holdMs);
		},
		watch(fn) {
			watching.add(fn);
			return () => {
				watching.delete(fn);
			};
		},
		watchers: () => watching.size,
		prune(now) {
			state = expire(state, now);
		},
		flush: () => release(1e400)
	};
}
// ../server/src/save.ts
const FORMAT = 1;
const BREAK = 12e4;
/** Writes the state to a file, at most once per `everyMs`. */
function saveSoon(file, state, everyMs = 1e3) {
	let timer;
	function flush() {
		if (!timer) return;
		clearTimeout(timer);
		timer = void 0;
		try {
			writeFileSync(file + ".new", JSON.stringify({
				v: FORMAT,
				at: Date.now(),
				...state()
			}), { mode: 384 });
			renameSync(file + ".new", file);
		} catch {}
	}
	return {
		flush,
		touch() {
			timer ??= setTimeout(flush, everyMs);
		}
	};
}
/** What the last server knew, or nothing when the file cannot be used. */
function readSaved(file, now) {
	try {
		const { v, at, sessions, limits } = JSON.parse(readFileSync(file, "utf8"));
		if (v !== FORMAT || !Array.isArray(limits) || !Array.isArray(sessions) || !sessions.every(isSession)) return EMPTY;
		return expire({
			limits,
			sessions: now - at <= BREAK ? sessions : sessions.map(rest)
		}, now);
	} catch {
		return EMPTY;
	}
}
const isSession = (s) => typeof s?.id === "string" && typeof s.lastEventAt === "number" && Array.isArray(s.files) && Array.isArray(s.touched) && Array.isArray(s.agents);
function rest(s) {
	const { ask: _ask, now: _now, ...known } = s;
	return s.status === "closed" ? s : {
		...known,
		status: "done",
		agents: []
	};
}
// ../server/src/single.ts
const PORTS_TO_TRY = 10;
/** Windows may keep a whole block of ports for itself. The next ones to try are far away from it. */
const FAR = 2e4;
const TRIES = 200;
const ANSWER_WITHIN = 1500;
/** Makes sure that only one server runs for this person. Gives the port, or null when another one already does the work. */
async function takePort(server, { home, port, version }) {
	const noted = readNote(home);
	if (noted !== void 0 && noted !== port) {
		const found = await look(noted, home);
		if (typeof found === "object") {
			if (!isOlder(found.version, version)) return null;
			await askToQuit(noted, home);
		}
	}
	const near = Array.from({ length: PORTS_TO_TRY }, (_, i) => port + i);
	for (const p of [...near, ...near.map((n) => n - FAR).filter((n) => n > 1023)]) for (let i = 0; i < TRIES; i++) {
		const result = await listen(server, p);
		if (result === "ok") return p;
		if (result === "refused") break;
		const found = await look(p, home);
		if (found === "other") break;
		if (typeof found === "object") {
			if (!isOlder(found.version, version)) return null;
			await askToQuit(p, home);
		}
		await sleep(50);
	}
	return null;
}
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
	for (let i = 0; i < 3; i++) try {
		const health = await (await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(ANSWER_WITHIN) })).json().catch(() => null);
		return health?.app === "starminal" && health.id === idOf(home.token) ? { version: String(health.version) } : "other";
	} catch (error) {
		if (codeOf(error) === "ECONNREFUSED") return "free";
	}
	return "other";
}
function isOlder(a, b) {
	const [x, y] = [a, b].map((v) => v.split(".").map((n) => parseInt(n, 10) || 0));
	for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0);
	return false;
}
const askToQuit = (port, home) => fetch(`http://127.0.0.1:${port}/api/quit`, {
	method: "POST",
	headers: { Authorization: `Bearer ${home.token}` },
	signal: AbortSignal.timeout(ANSWER_WITHIN)
}).catch(() => {});
function listen(server, port) {
	return new Promise((done) => {
		const onError = (error) => {
			server.off("listening", onListening);
			done(error.code === "EADDRINUSE" ? "busy" : "refused");
		};
		const onListening = () => {
			server.off("error", onError);
			done("ok");
		};
		server.once("error", onError).once("listening", onListening).listen(port, "127.0.0.1");
	});
}
const codeOf = (error) => error.cause?.code;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
// ../server/src/serve.ts
const MINUTE = 6e4;
/** Starts the server, or gives null when one already runs. */
async function serve({ home, version, port: wanted = PORT, webDir, idleMs = 30 * MINUTE, tickMs = MINUTE, list }) {
	const server = createServer();
	const port = await takePort(server, {
		home,
		port: wanted,
		version
	});
	if (port === null) return null;
	const hub = createHub(readSaved(home.stateFile, Date.now()));
	const saver = saveSoon(home.stateFile, hub.state);
	hub.watch(saver.touch);
	const pages = () => hub.watchers() - 1;
	let ended = () => {};
	const stopped = new Promise((done) => {
		ended = done;
	});
	let stopping;
	const stop = () => stopping ??= new Promise((done) => {
		clearInterval(tick);
		stopList?.();
		hub.flush();
		saver.flush();
		server.close(() => {
			ended();
			done();
		});
		server.closeAllConnections();
	});
	server.on("request", createApp({
		hub,
		token: home.token,
		version,
		webDir,
		onQuit: stop
	}));
	writeFileSync(home.infoFile, JSON.stringify({
		port,
		pid: process.pid,
		version,
		id: idOf(home.token)
	}));
	let neededAt = Date.now();
	const stopList = list && watchClaude(hub, {
		list,
		isNeeded: () => pages() > 0
	});
	const tick = setInterval(() => {
		const now = Date.now();
		hub.prune(now);
		const lastEvents = hub.state().sessions.filter((s) => s.status !== "closed").map((s) => s.lastEventAt);
		neededAt = pages() > 0 ? now : Math.max(neededAt, ...lastEvents);
		if (now - neededAt >= idleMs) stop();
	}, tickMs);
	return {
		port,
		hub,
		stop,
		stopped
	};
}
// ../server/src/main.ts
const home = openHome();
process.on("uncaughtException", (error) => {
	try {
		writeFileSync(join(home.dir, "crash.log"), `${(/* @__PURE__ */ new Date()).toISOString()} 0.1.0 ${error.stack}\n`, { mode: 384 });
	} catch {}
	process.exit(1);
});
const running = await serve({
	home,
	version: "0.1.0",
	webDir: join(import.meta.dirname, "web"),
	list: askClaude
});
for (const signal of [
	"SIGINT",
	"SIGTERM",
	"SIGHUP"
]) process.on(signal, () => void running?.stop().then(() => process.exit(0)));
export {};
