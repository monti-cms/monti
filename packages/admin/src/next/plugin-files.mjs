import { randomUUID } from "node:crypto";
import {
	existsSync,
	lstatSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmdirSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const LOCK_NAME = ".admin-plugins.lock";
const RETRY_MS = 20;
const TIMEOUT_MS = 30_000;
/** 다른 프로세스가 잠금을 쥐고 있을 때 폴더 이름 바꾸기가 내는 오류. `EPERM`과 `EACCES`는 Windows의 것이다. */
const BUSY_CODES = new Set(["EEXIST", "ENOTEMPTY", "EPERM", "EACCES"]);
/** 잠금 주인의 이름표: `<프로세스 번호>-<UUID>`. */
const HOLDER = /^(\d+)-[\da-f-]{36}$/;

function assertNoSymlink(files) {
	const link = files.find((file) => lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink());
	if (link !== undefined) throw new Error(`심볼릭 링크를 거쳐서는 쓰지 않는다: ${link}`);
}

/** `outDir`이 프로젝트 안에 있고, 거기까지의 폴더와 잠금에 심볼릭 링크가 없는지 본다. */
function assertFolder(cwd, outDir) {
	const relative = path.relative(cwd, outDir);
	if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
		throw new Error(`outDir은 프로젝트 안의 폴더여야 한다: ${outDir}`);
	}
	const parts = relative.split(path.sep).filter((part) => part !== "");
	const folders = parts.map((_part, index) => path.join(cwd, ...parts.slice(0, index + 1)));
	assertNoSymlink([...folders, path.join(outDir, LOCK_NAME)]);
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
	} catch (error) {
		rmSync(temporary, { force: true });
		throw error;
	}
}

/** 이름표의 주인이 이미 끝난 프로세스인지. 끝났다고 확인된 것만 참이다(이름표가 아니거나 남의 프로세스라 알 수 없으면 거짓). */
function isDead(holder) {
	const pid = HOLDER.exec(holder)?.[1];
	if (pid === undefined) return false;
	try {
		process.kill(Number(pid), 0);
		return false;
	} catch (error) {
		return error.code === "ESRCH";
	}
}

/** 잠금에서 `isGone`인 주인의 이름표를 지우고, 주인이 없으면 잠금 폴더도 지운다. 이름표를 콕 집어 지우므로 그새 쥔 새 주인은 건드리지 않는다. */
function clearLock(lock, isGone) {
	try {
		for (const holder of readdirSync(lock)) if (isGone(holder)) rmSync(path.join(lock, holder), { force: true });
		rmdirSync(lock);
	} catch (error) {
		// 주인이 있거나(비어 있지 않음) 그새 사라졌다. 어느 쪽이든 다시 쥐어 본다.
		if (error.code !== "ENOENT" && !BUSY_CODES.has(error.code)) throw error;
	}
}

/** 주인의 이름표가 든 폴더 `mine`의 이름을 `lock`으로 바꾼다. 다른 주인의 이름표가 든 `lock`은 바꿀 수 없으므로 하나만 성공한다. */
function tryAcquire(mine, lock) {
	try {
		renameSync(mine, lock);
		return true;
	} catch (error) {
		if (BUSY_CODES.has(error.code)) return false;
		throw error;
	}
}

/**
 * 여러 프로세스 가운데 하나씩만 `run`을 돌린다. 살아 있는 주인의 잠금은 아무리 오래돼도 빼앗지 않고, 기다리다 안 되면 던진다. 기다리는 사이
 * 폴더가 바뀔 수 있으므로 만지기 직전마다 `verify`로 다시 본다. `run`은 쓰기 직전마다 부를 확인 함수(폴더와 잠금)를 받는다.
 */
async function withLock(outDir, verify, run) {
	const lock = path.join(outDir, LOCK_NAME);
	const holder = `${process.pid}-${randomUUID()}`;
	const mine = `${lock}.${holder}`;
	const deadline = Date.now() + TIMEOUT_MS;
	verify();
	mkdirSync(mine);
	try {
		writeFileSync(path.join(mine, holder), "");
		while (!tryAcquire(mine, lock)) {
			if (Date.now() > deadline) {
				throw new Error(`다른 프로세스가 잠금을 놓지 않는다. 쓰는 프로세스가 없으면 이 폴더를 지운다: ${lock}`);
			}
			clearLock(lock, isDead);
			await sleep(RETRY_MS);
			verify();
		}
		run(() => {
			verify();
			if (!existsSync(path.join(lock, holder))) throw new Error(`쓰는 도중 잠금을 잃었다: ${lock}`);
		});
	} finally {
		release({ verify, mine, lock, holder });
	}
}

/** 내 이름표와 잠금을 치운다. 폴더가 그새 링크로 바뀌었으면 따라가지 않도록 그대로 둔다. */
function release({ verify, mine, lock, holder }) {
	try {
		verify();
	} catch {
		return;
	}
	rmSync(mine, { recursive: true, force: true });
	clearLock(lock, (name) => name === holder);
}

/**
 * `files`(이름마다 글)를 `outDir`에 한 벌로 쓴다. 글이 모두 그대로면 아무것도 건드리지 않아, 파일을 지켜보는 개발 서버가 다시 묶지 않는다.
 * 동시에 쓰는 프로세스가 있어도 마지막에 남는 파일들은 한 프로세스가 쓴 것이다.
 */
export async function writePluginFiles(cwd, outDir, files) {
	const entries = Object.entries(files).map(([name, text]) => [path.join(outDir, name), text]);
	const verify = () => assertFolder(cwd, outDir);
	const verifyFiles = () => assertNoSymlink(entries.map(([file]) => file));
	verify();
	verifyFiles();
	if (entries.every(([file, text]) => hasText(file, text))) return;
	mkdirSync(outDir, { recursive: true });
	await withLock(outDir, verify, (verifyOwned) => {
		for (const [file, text] of entries) {
			verifyOwned();
			verifyFiles();
			if (!hasText(file, text)) replaceFile(file, text);
		}
	});
}
