import { randomBytes } from "node:crypto";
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
new RegExp([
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
new RegExp(String.raw`(\b\w*(?:key|token|secret|password|passwd|pwd)=)${VALUE}`, "gi"), new RegExp(String.raw`(--(?:api-key|token|secret|password)[ =])${VALUE}`, "gi"), new RegExp(String.raw`((?:\b(?:password|passwd|pwd)|รหัสผ่าน)\s?:\s?)${VALUE}`, "gi");
const NAME = String.raw`(?<![\w-])["'\x60]?[\w.-]{0,60}(?:api[-_]?key|access[-_]?key|secret[-_]?key|private[-_]?key|secret|token|password|passwd|pwd)["'\x60]?`;
new RegExp(String.raw`(${NAME}\s{0,9}(?::\s{0,9}\w{1,40}\s{0,9})?(?:=>|:=|[:=])\s{0,9})(["'\x60])[^\s"'\x60$]{6,}\2`, "gi");
new RegExp(String.raw`^([\s-]{0,40}${NAME}\s{0,9}[:=]\s{0,9})[^\s"'$<{(#]\S*`, "i");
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
	for (let i = 0; i < 3; i++) {
		const question = newQuestion();
		try {
			const health = await (await fetch(`http://127.0.0.1:${port}/api/health?ask=${question}`, { signal: AbortSignal.timeout(ANSWER_WITHIN) })).json().catch(() => null);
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
/** For a person who waits for the page: tries again even right after a failed start. */
async function ensureServerNow(home) {
	rmSync(failedFile(home), { force: true });
	return ensureServer(home);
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
// src/open.ts
/** Opens the page and gives the words for the user. The pass stays out of them, because they are kept in the conversation. */
async function openPage({ start, getPass, browse }) {
	const port = await start(), pass = port === null ? null : await getPass(port);
	if (pass === null) return "Starminal could not start its local server.";
	return await browse(`http://127.0.0.1:${port}/#pass=${pass}`) ? "Starminal is open in your browser." : "Starminal is running, but it could not open a browser on this computer.";
}
/** Asks for a pass that opens the page once. The key itself never stands in an address, where other programs could see it. */
const passWith = (key) => async (port) => {
	try {
		return (await (await fetch(`http://127.0.0.1:${port}/api/pass`, {
			method: "POST",
			headers: { Authorization: `Bearer ${key}` },
			signal: AbortSignal.timeout(3e3)
		})).json()).pass;
	} catch {
		return null;
	}
};
/** The ways to open an address, the best first. */
function browserCommands(system, url) {
	if (system === "win32") return [{
		command: "rundll32",
		args: ["url.dll,FileProtocolHandler", url]
	}];
	if (system !== "darwin") return [{
		command: "xdg-open",
		args: [url]
	}];
	return [{
		command: "osascript",
		args: ["-"],
		input: `open location "${url}"`
	}, {
		command: "open",
		args: [url]
	}];
}
async function browse(url) {
	for (const way of browserCommands(process.platform, url)) if (await run(way)) return true;
	return false;
}
function run({ command, args, input }) {
	return new Promise((done) => {
		const child = spawn(command, args, {
			stdio: [
				input ? "pipe" : "ignore",
				"ignore",
				"ignore"
			],
			detached: true
		});
		child.on("error", () => done(false)).on("exit", (code) => done(code === 0)).unref();
		child.stdin?.on("error", () => {}).end(input);
		setTimeout(() => done(true), 3e3);
	});
}
// src/openMain.ts
const home = openHome();
console.log(await openPage({
	start: () => ensureServerNow(home),
	getPass: passWith(home.token),
	browse
}));
process.exit(0);
export {};
