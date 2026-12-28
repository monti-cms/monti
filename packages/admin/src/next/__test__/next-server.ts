import { type ChildProcess, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { setTimeout as sleep } from "node:timers/promises";

const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");

/** 떠 있는 Next.js 개발 서버. */
export interface NextServer {
	origin: string;
	stop: () => Promise<void>;
}

/** 서버가 뜨기를 기다리는 시간. 넘기면 Vitest의 제한 시간(60초)보다 먼저 스스로 끝내, 남는 프로세스가 없게 한다. */
const READY_TIMEOUT_MS = 40_000;

/** 개발 서버가 뜨며 적는 주소. 뜨지 못하고 끝나거나 제때 뜨지 않으면 그때까지의 출력을 싣고 실패한다. */
function originOf(child: ChildProcess): Promise<string> {
	let timer: NodeJS.Timeout | undefined;
	return new Promise<string>((resolve, reject) => {
		let output = "";
		timer = setTimeout(
			() => reject(new Error(`Next.js가 ${READY_TIMEOUT_MS}ms 안에 뜨지 않았다: ${output}`)),
			READY_TIMEOUT_MS,
		);
		const read = (chunk: Buffer) => {
			output += chunk;
			const [address] = output.match(/http:\/\/127\.0\.0\.1:\d+/) ?? [];
			if (address !== undefined && output.includes("Ready")) resolve(address);
		};
		child.stdout?.on("data", read);
		child.stderr?.on("data", read);
		child.once("error", reject);
		child.once("exit", () => reject(new Error(`Next.js가 뜨지 못했다: ${output}`)));
	}).finally(() => clearTimeout(timer));
}

/** 서버와 그것이 띄운 워커에 함께 신호를 보낸다. Windows에는 프로세스 그룹이 없어 서버에만 보낸다. */
function signalAll(child: ChildProcess, pid: number, signal: NodeJS.Signals) {
	if (process.platform === "win32") {
		child.kill(signal);
		return;
	}
	try {
		process.kill(-pid, signal);
	} catch (error) {
		// 그룹에 남은 프로세스가 없다.
		if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
	}
}

/** 서버를 끝낸다. 스스로 끝나지 않으면 기다리다 그만두고, 어느 쪽이든 남은 워커까지 강제로 끝낸다. */
async function stop(child: ChildProcess): Promise<void> {
	// 시작하지 못했다.
	if (child.pid === undefined) return;
	const exited = new Promise((resolve) => child.once("exit", resolve));
	if (child.exitCode === null && child.signalCode === null) {
		signalAll(child, child.pid, "SIGTERM");
		await Promise.race([exited, sleep(5_000)]);
	}
	signalAll(child, child.pid, "SIGKILL");
	if (child.exitCode === null && child.signalCode === null) await Promise.race([exited, sleep(5_000)]);
}

/** 폴더 `dir`의 앱을 설치된 Next.js의 개발 서버로 띄운다. `flags`는 `next dev`에 더할 옵션이다. */
export async function startNextDev(dir: string, flags: readonly string[] = []): Promise<NextServer> {
	const child = spawn(process.execPath, [nextBin, "dev", dir, "--hostname", "127.0.0.1", "--port", "0", ...flags], {
		// `withMonti`는 설정 파일을 연 작업 폴더를 프로젝트로 본다.
		cwd: dir,
		env: { ...process.env, NODE_ENV: "development", NEXT_TELEMETRY_DISABLED: "1" },
		stdio: ["ignore", "pipe", "pipe"],
		// 프로세스 그룹을 따로 두어, 끝낼 때 워커까지 한 번에 끝낸다.
		detached: process.platform !== "win32",
	});
	try {
		return { origin: await originOf(child), stop: () => stop(child) };
	} catch (error) {
		await stop(child);
		throw error;
	}
}
