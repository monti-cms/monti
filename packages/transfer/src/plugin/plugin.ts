import { defineRead, defineWrite, type Plugin } from "@monti-cms/core";
import { exportInputSchema, importInputSchema } from "../schema";
import { runExport } from "./export";
import { runImport } from "./import";

/** `monti.config.ts`의 `plugins`에 등록하는 서버 플러그인(`data.export`, `data.import` 제공). */
export function transfer(): Plugin {
	const exportOp = defineRead({ input: exportInputSchema, run: runExport });
	const importOp = defineWrite({ input: importInputSchema, run: runImport });
	return {
		name: "@monti-cms/transfer",
		operations: {
			data: { export: exportOp, import: importOp },
		},
	};
}
