import { type Monti, MontiError } from "@monti-cms/core";
import { jsonFormat } from "../format/json";
import { parseBundle } from "../schema";
import { assertMaxBytes } from "../store/path";
import type {
	DataClient,
	DryRunClient,
	ExportToOptions,
	ExportToResult,
	ImportFromOptions,
	ImportFromResult,
	TransferSource,
	TransferTarget,
} from "../types";
import { downloadMediaFiles, readMediaFiles, uploadMediaFiles } from "./media";

interface RawDataResource {
	export?: DataClient["export"];
	import?: DataClient["import"];
}

function readDataResource(client: object): RawDataResource {
	const resource = Reflect.get(client, "data");
	if (typeof resource !== "object" || resource === null) {
		throw new MontiError("BAD_REQUEST", "엔진에 transfer() 플러그인이 등록되어 있지 않다");
	}
	return resource as RawDataResource;
}

/** `transfer()` 플러그인이 등록된 `monti`나 `dryRun`·`transaction`의 `tx`에서 `data` 작업을 꺼낸다. */
export function dataOf(monti: Monti): DataClient;
export function dataOf(tx: DryRunClient): Pick<DataClient, "import">;
export function dataOf(client: Monti | DryRunClient): DataClient | Pick<DataClient, "import"> {
	const data = readDataResource(client);
	if (typeof data.import !== "function") {
		throw new MontiError("BAD_REQUEST", "엔진에 transfer() 플러그인의 data.import가 등록되어 있지 않다");
	}
	if (typeof data.export === "function") return { export: data.export, import: data.import };
	if ("spec" in client) {
		throw new MontiError("BAD_REQUEST", "엔진에 transfer() 플러그인의 data.export가 등록되어 있지 않다");
	}
	return { import: data.import };
}

/** `data.export`로 번들을 수집해 미디어 바이너리와 함께 `format`으로 `target`에 기록한다. */
export async function exportTo(
	monti: Monti,
	target: TransferTarget,
	options: ExportToOptions = {},
): Promise<ExportToResult> {
	if (options.maxMediaBytes !== undefined) assertMaxBytes(options.maxMediaBytes);
	const data = dataOf(monti);
	const format = options.format ?? jsonFormat;
	const config = await monti.config.get();
	const bundle = await data.export({ collections: options.collections, includeMedia: options.includeMedia });
	const media = await downloadMediaFiles(bundle.media, target, options.maxMediaBytes, options.signal);
	const docOptions = {
		...(config.blocks !== undefined ? { blocks: config.blocks } : {}),
		...(config.marks !== undefined ? { marks: config.marks } : {}),
	};
	await format.write({ ...bundle, media }, target, { docOptions });
	return {
		format: format.name,
		counts: {
			folders: bundle.folders.length,
			media: media.length,
			templates: bundle.templates.length,
			entries: bundle.entries.length,
		},
	};
}

/** `format`으로 번들을 읽고 미디어를 업로드한 뒤 `data.import`(또는 `dryRun`)로 복원한다. */
export async function importFrom(
	monti: Monti,
	source: TransferSource,
	options: ImportFromOptions = {},
): Promise<ImportFromResult> {
	if (options.maxMediaBytes !== undefined) assertMaxBytes(options.maxMediaBytes);
	const data = dataOf(monti);
	const format = options.format ?? jsonFormat;
	const schema = await monti.schema.get();
	const config = await monti.config.get();
	const docOptions = {
		...(config.blocks !== undefined ? { blocks: config.blocks } : {}),
		...(config.marks !== undefined ? { marks: config.marks } : {}),
	};
	const raw = await format.read(source, { schema, docOptions });
	const bundle = parseBundle(raw);
	if (bundle.media.length > 0 && config.storage === undefined) {
		throw new MontiError("BAD_REQUEST", "미디어 저장소가 설정되지 않았다");
	}
	const mediaFiles = await readMediaFiles(bundle.media, source, options.maxMediaBytes);
	if (options.dryRun === true) {
		const result = await monti.dryRun((tx) => dataOf(tx).import({ bundle }));
		return {
			...result,
			format: format.name,
			dryRun: true,
			idMap: { folders: {}, media: {}, templates: {}, entries: {} },
		};
	}
	const mediaKeys = mediaFiles.length > 0 ? await uploadMediaFiles(monti, mediaFiles, options.signal) : undefined;
	const result = await data.import({ bundle, mediaKeys });
	return { ...result, format: format.name, dryRun: false };
}
