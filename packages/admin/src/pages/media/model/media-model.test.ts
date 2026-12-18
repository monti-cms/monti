import { describe, expect, it } from "vitest";
import {
	buildMediaListInput,
	clampMediaPage,
	formatBytes,
	mediaKindLabel,
	mediaMetaText,
} from "../../../entities/media/model/media-file.ts";
import { dedupeMediaUses, joinFilename, parseMediaViewPrefs, splitFilename } from "./media-model.ts";

describe("pages/media 순수 계산 규칙", () => {
	it("ADM-MED-29 파일 크기를 B·KB·MB·GB 문자열로 읽기 쉽게 바꾼다", () => {
		// ADM-MED-29.1
		expect([formatBytes(8), formatBytes(27_648), formatBytes(2_202_009), formatBytes(4_812_000_000)]).toEqual([
			"8 B",
			"27 KB",
			"2.1 MB",
			"4.5 GB",
		]);
	});

	it("ADM-MED-30 MIME 형식과 해상도로 파일 종류 라벨과 타일 메타 문자열을 만든다", () => {
		// ADM-MED-30.1
		expect([mediaKindLabel("image/png"), mediaKindLabel("text/csv")]).toEqual(["PNG 이미지", "CSV 파일"]);
		// ADM-MED-30.2
		expect([
			mediaMetaText({ mime_type: "image/png", width: 1600, height: 900, size: 27_648 }),
			mediaMetaText({ mime_type: "text/csv", width: null, height: null, size: 8 }),
		]).toEqual(["1600×900 · 27 KB", "CSV · 8 B"]);
	});

	it("ADM-MED-31 파일 이름과 확장자를 분리하고 다시 합친다", () => {
		// ADM-MED-31.1
		expect([splitFilename("photo.png"), splitFilename("archive.tar.gz")]).toEqual([
			{ stem: "photo", ext: ".png" },
			{ stem: "archive.tar", ext: ".gz" },
		]);
		// ADM-MED-31.2
		expect([splitFilename("README"), splitFilename(".gitignore")]).toEqual([
			{ stem: "README", ext: "" },
			{ stem: ".gitignore", ext: "" },
		]);
		// ADM-MED-31.3
		expect([joinFilename("  cover  ", ".png"), joinFilename("   ", ".png")]).toEqual(["cover.png", null]);
	});

	it("ADM-MED-32 화면 상태에서 core media.list 입력 파라미터를 조립한다", () => {
		// ADM-MED-32.1
		expect([
			buildMediaListInput({
				folderId: null,
				search: "",
				kind: "all",
				sort: "created_at",
				order: "desc",
				page: 1,
				pageSize: 24,
			}),
			buildMediaListInput({
				folderId: "folder-1",
				search: "",
				kind: "image",
				sort: "created_at",
				order: "desc",
				page: 1,
				pageSize: 24,
			}),
		]).toEqual([
			{ folder_id: null, sort: "created_at", order: "desc", limit: 24, offset: 0 },
			{ folder_id: "folder-1", kind: "image", sort: "created_at", order: "desc", limit: 24, offset: 0 },
		]);
		const longQuery = `${"a".repeat(205)}`;
		const withSearch = buildMediaListInput({
			folderId: "folder-1",
			search: longQuery,
			kind: "all",
			sort: "filename",
			order: "asc",
			page: 1,
			pageSize: 24,
		});
		const blankSearch = buildMediaListInput({
			folderId: "folder-1",
			search: "   ",
			kind: "all",
			sort: "filename",
			order: "asc",
			page: 1,
			pageSize: 24,
		});
		// ADM-MED-32.2
		expect([
			"folder_id" in withSearch,
			withSearch.search?.length,
			blankSearch.folder_id,
			"search" in blankSearch,
		]).toEqual([false, 200, "folder-1", false]);
		// ADM-MED-32.3
		expect(
			buildMediaListInput({
				folderId: null,
				search: "",
				kind: "all",
				sort: "size",
				order: "desc",
				page: 3,
				pageSize: 48,
			}),
		).toEqual({
			folder_id: null,
			sort: "size",
			order: "desc",
			limit: 48,
			offset: 96,
		});
	});

	it("ADM-MED-33 범위 밖 페이지와 빈 결과의 표시 범위를 안전하게 보정한다", () => {
		// ADM-MED-33.1
		expect(clampMediaPage(0, 1, 24)).toEqual({ page: 1, totalPages: 1, from: 0, to: 0 });
		// ADM-MED-33.2
		expect([clampMediaPage(30, 0, 24), clampMediaPage(30, 9, 24)]).toEqual([
			{ page: 1, totalPages: 2, from: 1, to: 24 },
			{ page: 2, totalPages: 2, from: 25, to: 30 },
		]);
	});

	it("ADM-MED-34 손상되거나 알 수 없는 미디어 보기 설정은 기본값으로 되돌린다", () => {
		// ADM-MED-34.1
		expect([
			parseMediaViewPrefs("{broken"),
			parseMediaViewPrefs({ view: "unknown", pageSize: 10 }),
			parseMediaViewPrefs(null),
		]).toEqual([
			{ view: "grid", pageSize: 24 },
			{ view: "grid", pageSize: 24 },
			{ view: "grid", pageSize: 24 },
		]);
	});
});

describe("미디어 화면의 저장된 설정과 쓰는 곳", () => {
	it("저장한 보기 설정은 글자로 읽어도 그대로 되살리고, 알 수 없는 칸만 기본값으로 되돌린다", () => {
		const sizes = [24, 48, 96].map((pageSize) => ({ view: "list", pageSize }));
		expect(sizes.map((prefs) => parseMediaViewPrefs(JSON.stringify(prefs)))).toEqual(sizes);
		expect(parseMediaViewPrefs({ view: "list", pageSize: 25 })).toEqual({ view: "list", pageSize: 24 });
		expect(parseMediaViewPrefs("7")).toEqual({ view: "grid", pageSize: 24 });
	});

	it("점으로 끝나는 이름은 확장자가 없는 것으로 본다", () => {
		expect(splitFilename("메모.")).toEqual({ stem: "메모.", ext: "" });
	});

	it("한 글이 파일을 여러 칸에서 써도 쓰는 곳은 한 번만 세고, 종류가 다르면 따로 센다", () => {
		const use = (source_kind: string, source_id: string, field_path: string) => ({
			source_kind,
			source_id,
			field_path,
		});
		const uses = [
			use("entry", "1", "cover"),
			use("entry", "1", "body"),
			use("version", "1", "cover"),
			use("entry", "2", "cover"),
		];
		expect(dedupeMediaUses(uses as Parameters<typeof dedupeMediaUses>[0])).toEqual([
			{ source_kind: "entry", source_id: "1" },
			{ source_kind: "version", source_id: "1" },
			{ source_kind: "entry", source_id: "2" },
		]);
	});
});
