import { MontiError } from "@monti-cms/core";
import type {
	FormatReadContext,
	FormatWriteContext,
	TransferBundle,
	TransferFormat,
	TransferSource,
	TransferTarget,
} from "@monti-cms/transfer";
import { DEFAULT_MAX_BYTES } from "../constants.ts";
import { withMontiError } from "../monti-error.ts";
import type { MdxFormatOptions } from "../types.ts";
import { assertSafeValue } from "../values.ts";
import { assertSyntax } from "../write/write-mdx.ts";
import { type ReadLimits, readBundle } from "./read-bundle.ts";
import { INCOMPLETE_MANIFEST, MANIFEST, type RenderedBundle, renderBundle } from "./render-bundle.ts";

const MAX_BYTES_LIMIT = 2_147_483_647;
const DEFAULT_METADATA_MAX_BYTES = 50 * 1024 * 1024;

function limitsFor(maxBytes: number | undefined): ReadLimits {
	if (maxBytes === undefined) return { metadata: DEFAULT_METADATA_MAX_BYTES, entry: DEFAULT_MAX_BYTES };
	if (!Number.isInteger(maxBytes) || maxBytes < 1 || maxBytes > MAX_BYTES_LIMIT) {
		throw new MontiError("BAD_REQUEST", `maxBytes는 1 이상 ${MAX_BYTES_LIMIT} 이하의 정수여야 한다`);
	}
	return { metadata: maxBytes, entry: maxBytes };
}

/** 아직 쓰지 않은 파일들을 저장소처럼 읽는다. */
function sourceOf({ files, manifest }: RenderedBundle): TransferSource {
	const all = new Map([...files, [MANIFEST, manifest]]);
	const list = async () => [...all.keys()];
	const read = async (file: string) => {
		const text = all.get(file);
		return text === undefined ? null : new TextEncoder().encode(text);
	};
	return { list, read };
}

/**
 * 글을 `.mdx` 파일로 주고받는 `@monti-cms/transfer` 형식. `exportTo` · `importFrom`의 `format`에 넘긴다. 쓸 때는 다시 읽을 수
 * 있는 번들인지 먼저 확인하고, 다시 읽을 수 없으면 아무 파일도 쓰지 않고 `BAD_REQUEST`로 거절한다.
 */
export function mdxFormat({ maxBytes, syntax = "jsx" }: MdxFormatOptions = {}): TransferFormat {
	const limits = limitsFor(maxBytes);
	withMontiError(() => assertSyntax(syntax));

	async function write(bundle: TransferBundle, target: TransferTarget, ctx: FormatWriteContext): Promise<void> {
		const rendered = renderBundle(bundle, syntax);
		const readBack = await readBundle(sourceOf(rendered), ctx.docOptions, limits);
		// 파일마다는 얕아도 `importFrom`은 합친 번들을 통째로 세어 거절한다.
		withMontiError(() => assertSafeValue(readBack));
		// 쓰다가 실패해도 새 파일과 옛 파일이 섞인 번들이 읽히지 않게, 매니페스트를 먼저 무효로 만들고 마지막에 완성한다.
		await target.write(MANIFEST, INCOMPLETE_MANIFEST);
		for (const [file, text] of rendered.files) await target.write(file, text);
		await target.write(MANIFEST, rendered.manifest);
	}

	function read(source: TransferSource, ctx: FormatReadContext): Promise<TransferBundle> {
		return readBundle(source, ctx.docOptions, limits);
	}

	return { name: "mdx", write, read };
}
