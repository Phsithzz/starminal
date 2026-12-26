import { createHash, randomBytes } from "node:crypto";
import { existsSync, linkSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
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
String.raw`("[^"]*"|'[^']*'|[^\s"']+)`;
[
	"default-src 'self'",
	"style-src 'self' 'unsafe-inline'",
	"img-src 'self' data: blob:",
	"font-src 'self' data:",
	"object-src 'none'",
	"base-uri 'none'",
	"form-action 'none'",
	"frame-ancestors 'none'"
].join("; ");
/** Lets a program see whose server this is without sending or showing the key. */
const idOf = (token) => createHash("sha256").update(`id ${token}`).digest("hex").slice(0, 16);
// ../server/src/single.ts
const ANSWER_WITHIN = 1500;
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
/** For a person who waits for the page: tries again even right after a failed start. */
async function ensureServerNow(home) {
	rmSync(failedFile(home), { force: true });
	return ensureServer(home);
}
const failedFile = (home) => join(home.dir, "failed");
const failedAt = (home) => statSync(failedFile(home), { throwIfNoEntry: false })?.mtimeMs ?? 0;
async function runningPort(home) {
	const port = portOf(home), found = await look(port, home);
	return typeof found === "object" && !isOlder(found.version, "0.1.0") ? port : null;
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
// src/open.ts
/** Opens the page and gives the words for the user. The key stays out of them, because they are kept in the conversation. */
async function openPage({ key, start, browse }) {
	const port = await start();
	if (port === null) return "Starminal could not start its local server.";
	return await browse(`http://127.0.0.1:${port}/#key=${key}`) ? "Starminal is open in your browser." : "Starminal is running, but it could not open a browser on this computer.";
}
function browserCommand(system, url) {
	if (system === "win32") return ["rundll32", ["url.dll,FileProtocolHandler", url]];
	return [system === "darwin" ? "open" : "xdg-open", [url]];
}
function browse(url) {
	const [command, args] = browserCommand(process.platform, url);
	return new Promise((done) => {
		spawn(command, args, {
			stdio: "ignore",
			detached: true
		}).on("error", () => done(false)).on("exit", (code) => done(code === 0)).unref();
		setTimeout(() => done(true), 3e3);
	});
}
// src/openMain.ts
const home = openHome();
console.log(await openPage({
	key: home.token,
	start: () => ensureServerNow(home),
	browse
}));
process.exit(0);
export {};
