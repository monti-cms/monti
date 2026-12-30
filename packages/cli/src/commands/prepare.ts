import { type ParsedArgs, rejectUnusedArgs } from "../parse/args";
import { CliUsageError } from "../parse/error";
import { writeJson } from "./output";
import type { CliIo } from "./types";

/**
 * `monti prepare [--out <dir>]`: DB와 스키마 파일 없이, 설정 파일의 플러그인 가운데 관리자 화면을 내보내는 패키지를 찾아 `--out`(없으면
 * `.monti`)에 `admin-plugins.ts`와 `admin.css`(프로젝트에 `monti.blocks.tsx`나 `.ts`가 있으면 `admin-blocks.ts`도)를 만들고
 * `{ outDir, plugins, css, blocks? }`를 쓴다. 만드는 일은 Next.js 설정의 `withMonti`와 같은 함수가 한다. 관리자가 없는 프로젝트에서도
 * 다른 명령이 돌도록 이 명령을 실행할 때만 불러온다.
 */
export async function runPrepare(parsed: ParsedArgs, io: CliIo): Promise<void> {
	rejectUnusedArgs(parsed, "prepare", { positionals: 1, dryRun: false, options: ["out"] });
	const { out } = parsed.flags;
	if (out === true) throw new CliUsageError("--out 뒤에 값이 없다");
	const { prepareAdminPlugins } = await import("@monti-cms/admin/next/prepare");
	const prepared = await prepareAdminPlugins({
		cwd: io.cwd,
		configFile: parsed.config,
		outDir: typeof out === "string" ? out : undefined,
		loader: io.loader,
	});
	writeJson(io, prepared);
}
