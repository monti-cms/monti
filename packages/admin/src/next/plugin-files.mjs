import { randomUUID } from "node:crypto";
import {
	closeSync,
	constants,
	existsSync,
	fstatSync,
	lstatSync,
	mkdirSync,
	openSync,
	readdirSync,
	readFileSync,
	realpathSync,
	renameSync,
	rmdirSync,
	unlinkSync,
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
/** 경로의 마지막 칸이 심볼릭 링크면 커널이 열기를 거절하게 하는 값. Windows에는 없다. */
const NO_FOLLOW = constants.O_NOFOLLOW ?? 0;
/** 이름 있는 파이프를 열어도 멈추지 않는다. */
const READ = constants.O_RDONLY | NO_FOLLOW | (constants.O_NONBLOCK ?? 0);
/** 새 파일로만 연다. 그 자리에 무엇이든(링크도) 있으면 열리지 않는다. */
const CREATE = constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | NO_FOLLOW;

export function isSymlink(file) {
	return lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;
}

function assertNoSymlink(files) {
	const link = files.find(isSymlink);
	if (link !== undefined) throw new Error(`심볼릭 링크를 거쳐서는 쓰지 않는다: ${link}`);
}

/** `target`이 폴더 `cwd`이거나 그 안에 있는지. */
export function isInside(cwd, target) {
	const relative = path.relative(cwd, target);
	return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function assertInside(cwd, dir) {
	if (!isInside(cwd, dir)) throw new Error(`outDir은 프로젝트 안의 폴더여야 한다: ${dir}`);
	return path.relative(cwd, dir);
}

/**
 * `outDir`을 만들고, 링크를 모두 푼 실제 경로와 그 폴더가 그대로인지 보는 `verify`를 돌려준다. Node에는 연 폴더를 기준으로 파일을 여는
 * `openat`이 없으므로, 뒤로는 이 경로만 쓰고 만지기 직전과 연 직후에 `verify`로 다시 본다.
 */
function openFolder(cwd, outDir) {
	const parts = assertInside(cwd, outDir)
		.split(path.sep)
		.filter((part) => part !== "");
	assertNoSymlink(parts.map((_part, index) => path.join(cwd, ...parts.slice(0, index + 1))));
	mkdirSync(outDir, { recursive: true });
	const dir = realpathSync(outDir);
	assertInside(realpathSync(cwd), dir);
	const { dev, ino } = lstatSync(dir, { bigint: true });
	const verify = () => {
		const now = lstatSync(dir, { bigint: true });
		if (realpathSync(dir) !== dir || now.dev !== dev || now.ino !== ino) {
			throw new Error(`쓰는 도중 출력 폴더가 심볼릭 링크나 다른 폴더로 바뀌었다: ${dir}`);
		}
		assertNoSymlink([path.join(dir, LOCK_NAME)]);
	};
	return { dir, verify };
}

/** 파일의 글. 일반 파일이 아니면 `undefined`. */
function readText(file) {
	const fd = openSync(file, READ);
	try {
		return fstatSync(fd).isFile() ? readFileSync(fd, "utf8") : undefined;
	} finally {
		closeSync(fd);
	}
}

/** 파일이 이미 이 글인지. `text`가 `undefined`면 파일이 없어야 참이다. */
function hasText(file, text) {
	if (text === undefined) return !existsSync(file);
	try {
		return readText(file) === text;
	} catch (error) {
		if (error.code === "ENOENT") return false;
		throw error;
	}
}

/** 만든 파일 `opened`가 지금도 `file` 자리에 있는지 본다. 폴더가 바뀌었거나, 여는 순간에만 바뀌었다가 돌아왔으면 던진다. */
function assertInPlace(opened, file, verify) {
	verify();
	const now = lstatSync(file, { bigint: true, throwIfNoEntry: false });
	if (now?.dev !== opened.dev || now.ino !== opened.ino) {
		throw new Error(`여는 도중 심볼릭 링크나 다른 폴더로 바뀌어 쓰지 않는다: ${file}`);
	}
}

/**
 * 새 파일 `file`에 쓰고 `then`을 돌린다. 만든 파일이 제자리에 없으면 쓰지도 지우지도 않고 던진다: 그 경로는 이제 남의 파일을 가리킬 수 있다.
 * 쓰다가 실패했을 때도 제자리에 있는 것을 확인한 뒤에만 지운다.
 */
function createFile(file, text, verify, then = () => {}) {
	const fd = openSync(file, CREATE);
	const opened = fstatSync(fd, { bigint: true });
	try {
		assertInPlace(opened, file, verify);
	} catch (error) {
		closeSync(fd);
		throw error;
	}
	try {
		try {
			writeFileSync(fd, text);
		} finally {
			closeSync(fd);
		}
		then();
	} catch (error) {
		try {
			assertInPlace(opened, file, verify);
			unlinkSync(file);
		} catch {
			// 내 파일인지 알 수 없으면 그대로 둔다. 알릴 것은 처음의 오류다.
		}
		throw error;
	}
}

/** 읽는 쪽이 쓰다 만 파일을 보지 않도록 옆에 쓰고 이름을 바꾼다. */
function replaceFile(file, text, verify) {
	const temporary = `${file}.${randomUUID()}.tmp`;
	createFile(temporary, text, verify, () => {
		verify();
		renameSync(temporary, file);
	});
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

/** 잠금에서 `isGone`인 주인의 이름표를 지우고, 비었으면 잠금 폴더도 지운다. 이름표를 콕 집어 지우므로 그새 쥔 새 주인이나 다른 파일은 건드리지 않는다. */
function clearLock(lock, isGone) {
	try {
		for (const holder of readdirSync(lock)) if (isGone(holder)) unlinkSync(path.join(lock, holder));
		rmdirSync(lock);
	} catch (error) {
		// 다른 것이 들어 있거나 그새 사라졌다. 어느 쪽이든 더 할 일이 없다.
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
async function withLock({ dir, verify }, run) {
	const lock = path.join(dir, LOCK_NAME);
	const holder = `${process.pid}-${randomUUID()}`;
	const mine = `${lock}.${holder}`;
	const deadline = Date.now() + TIMEOUT_MS;
	verify();
	mkdirSync(mine);
	try {
		createFile(path.join(mine, holder), "", verify);
		while (!tryAcquire(mine, lock)) {
			if (Date.now() > deadline) {
				throw new Error(`다른 프로세스가 잠금을 놓지 않는다. 쓰는 프로세스가 없으면 이 폴더를 지운다: ${lock}`);
			}
			verify();
			clearLock(lock, isDead);
			await sleep(RETRY_MS);
			verify();
		}
		run(() => {
			verify();
			if (!existsSync(path.join(lock, holder))) throw new Error(`쓰는 도중 잠금을 잃었다: ${lock}`);
		});
	} finally {
		release({ verify, folders: [mine, lock], holder });
	}
}

/** 내 이름표와 잠금을 치운다. 폴더가 그새 링크로 바뀌었으면 따라가지 않도록 그대로 둔다. */
function release({ verify, folders, holder }) {
	try {
		verify();
	} catch {
		return;
	}
	for (const folder of folders) clearLock(folder, (name) => name === holder);
}

/**
 * `files`(이름마다 글, `undefined`면 남아 있는 파일을 지운다)를 `outDir`에 한 벌로 쓴다. 글이 모두 그대로면 아무것도 건드리지 않아, 파일을 지켜보는 개발 서버가 다시 묶지 않는다.
 * 동시에 쓰는 프로세스가 있어도 마지막에 남는 파일들은 한 프로세스가 쓴 것이다.
 */
export async function writePluginFiles(cwd, outDir, files) {
	const folder = openFolder(cwd, outDir);
	const entries = Object.entries(files).map(([name, text]) => [path.join(folder.dir, name), text]);
	const verifyFiles = () => assertNoSymlink(entries.map(([file]) => file));
	folder.verify();
	verifyFiles();
	if (entries.every(([file, text]) => hasText(file, text))) return;
	await withLock(folder, (verifyOwned) => {
		for (const [file, text] of entries) {
			verifyOwned();
			verifyFiles();
			if (hasText(file, text)) continue;
			if (text === undefined) unlinkSync(file);
			else replaceFile(file, text, verifyOwned);
		}
	});
}
