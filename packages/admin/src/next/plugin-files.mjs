import { randomUUID } from "node:crypto";
import {
	lstatSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmdirSync,
	rmSync,
	statSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const LOCK_NAME = ".admin-plugins.lock";
const RETRY_MS = 20;
/** 잠금은 작은 파일 둘을 쓰는 동안만 쥔다. 이보다 오래됐으면 쥔 프로세스가 도중에 죽은 것이다. */
const STALE_MS = 5_000;
const TIMEOUT_MS = 30_000;
/** 다른 프로세스가 잠금을 쥐고 있을 때 폴더 이름 바꾸기가 내는 오류. `EPERM`과 `EACCES`는 Windows의 것이다. */
const BUSY_CODES = new Set(["EEXIST", "ENOTEMPTY", "EPERM", "EACCES"]);

const isSymlink = (file) => lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;

/** `outDir`이 프로젝트 안에 있고, 거기까지의 폴더와 쓸 파일에 심볼릭 링크가 없는지 본다. 아니면 아무것도 쓰기 전에 던진다. */
function assertInsideProject(cwd, outDir, names) {
	const relative = path.relative(cwd, outDir);
	if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
		throw new Error(`outDir은 프로젝트 안의 폴더여야 한다: ${outDir}`);
	}
	const folders = relative.split(path.sep).map((_part, index, parts) => path.join(cwd, ...parts.slice(0, index + 1)));
	const link = [...(relative === "" ? [] : folders), ...names.map((name) => path.join(outDir, name))].find(isSymlink);
	if (link !== undefined) throw new Error(`심볼릭 링크를 거쳐서는 쓰지 않는다: ${link}`);
}

function hasText(file, text) {
	try {
		return readFileSync(file, "utf8") === text;
	} catch (error) {
		if (error.code === "ENOENT") return false;
		throw error;
	}
}

/** 읽는 쪽이 쓰다 만 파일을 보지 않도록 옆에 쓰고 이름을 바꾼다. */
function replaceFile(file, text) {
	const temporary = `${file}.${randomUUID()}.tmp`;
	try {
		writeFileSync(temporary, text);
		renameSync(temporary, file);
	} finally {
		rmSync(temporary, { force: true });
	}
}

/** 오래된 주인의 이름표를 지우고, 주인이 없으면 잠금 폴더도 지운다. 이름표를 콕 집어 지우므로 그새 쥔 새 주인은 건드리지 않는다. */
function clearStale(lock) {
	try {
		for (const holder of readdirSync(lock)) {
			const file = path.join(lock, holder);
			const { mtimeMs } = statSync(file);
			if (Date.now() - mtimeMs > STALE_MS) rmSync(file, { force: true });
		}
		rmdirSync(lock);
	} catch {
		// 주인이 있거나(비어 있지 않음) 그새 사라졌다. 어느 쪽이든 다시 쥐어 본다.
	}
}

/** 주인의 이름표가 든 폴더 `mine`의 이름을 `lock`으로 바꾼다. 다른 주인의 이름표가 든 `lock`은 바꿀 수 없으므로 하나만 성공한다. */
function tryAcquire(mine, holder, lock) {
	const now = new Date();
	utimesSync(path.join(mine, holder), now, now);
	try {
		renameSync(mine, lock);
		return true;
	} catch (error) {
		if (BUSY_CODES.has(error.code)) return false;
		throw error;
	}
}

/** 여러 프로세스 가운데 하나씩만 `run`을 돌린다. */
async function withLock(outDir, run) {
	const lock = path.join(outDir, LOCK_NAME);
	const holder = randomUUID();
	const mine = `${lock}.${holder}`;
	const deadline = Date.now() + TIMEOUT_MS;
	mkdirSync(mine);
	try {
		writeFileSync(path.join(mine, holder), "");
		while (!tryAcquire(mine, holder, lock)) {
			if (Date.now() > deadline) throw new Error(`다른 프로세스가 쓰는 중이라 기다리다 그만뒀다: ${lock}`);
			clearStale(lock);
			await sleep(RETRY_MS);
		}
		run();
	} finally {
		rmSync(mine, { recursive: true, force: true });
		rmSync(path.join(lock, holder), { force: true });
		clearStale(lock);
	}
}

/**
 * `files`(이름마다 글)를 `outDir`에 한 벌로 쓴다. 글이 모두 그대로면 아무것도 건드리지 않아, 파일을 지켜보는 개발 서버가 다시 묶지 않는다.
 * 동시에 쓰는 프로세스가 있어도 마지막에 남는 파일들은 한 프로세스가 쓴 것이다.
 */
export async function writePluginFiles(cwd, outDir, files) {
	const entries = Object.entries(files).map(([name, text]) => [path.join(outDir, name), text]);
	assertInsideProject(cwd, outDir, Object.keys(files));
	if (entries.every(([file, text]) => hasText(file, text))) return;
	mkdirSync(outDir, { recursive: true });
	await withLock(outDir, () => {
		for (const [file, text] of entries) if (!hasText(file, text)) replaceFile(file, text);
	});
}
