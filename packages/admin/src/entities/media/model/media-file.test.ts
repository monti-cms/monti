import { describe, expect, it } from "vitest";
import { ko } from "../../../shared/i18n/ko.ts";
import {
	buildMediaListInput,
	formatBytes,
	MEDIA_PAGE_SIZES,
	mediaFolderHref,
	mediaKindLabel,
	mediaMetaText,
} from "./media-file.ts";
import { MEDIA_KIND_OPTIONS, mediaKindOptionLabel } from "./media-kind.ts";

describe("파일 표시", () => {
	it("크기는 1024에서 다음 단위로 넘어가고, 알 수 없는 크기는 0 B다", () => {
		const sizes = [1023, 1024, 1024 ** 2, 1024 ** 3, 0, -1, Number.NaN, Number.POSITIVE_INFINITY];
		expect(sizes.map(formatBytes)).toEqual(["1023 B", "1 KB", "1.0 MB", "1.0 GB", "0 B", "0 B", "0 B", "0 B"]);
	});

	it("흔한 형식은 사람이 아는 확장자 이름으로, 알 수 없는 형식은 일반 파일로 부른다", () => {
		const office = "application/vnd.openxmlformats-officedocument";
		const types = {
			"image/jpeg": "JPG 이미지",
			"image/svg+xml": "SVG 이미지",
			"IMAGE/PNG; q=1": "PNG 이미지",
			"audio/mpeg": "MP3 오디오",
			"video/quicktime": "MOV 동영상",
			"video/x-msvideo": "AVI 동영상",
			"text/plain": "TXT 파일",
			[`${office}.wordprocessingml.document`]: "DOCX 파일",
			[`${office}.spreadsheetml.sheet`]: "XLSX 파일",
			"application/octet-stream": "일반 파일",
			"": "일반 파일",
		};
		expect(Object.keys(types).map(mediaKindLabel)).toEqual(Object.values(types));
	});

	it("해상도는 그림에만, 가로와 세로를 모두 알 때만 적는다", () => {
		const file = { mime_type: "image/png", width: 10, height: 20, size: 8 };
		expect([
			mediaMetaText({ ...file, height: null }),
			mediaMetaText({ ...file, width: null }),
			mediaMetaText({ ...file, mime_type: "video/mp4" }),
		]).toEqual(["PNG · 8 B", "PNG · 8 B", "MP4 · 8 B"]);
	});
});

describe("미디어 목록 조건", () => {
	it("쪽 번호가 1 이상의 정수가 아니면 첫 쪽을 읽는다", () => {
		const offset = (page: number) =>
			buildMediaListInput({ folderId: null, search: "", kind: "all", sort: "size", order: "asc", page, pageSize: 24 })
				.offset;
		expect([0, -1, 1.5, Number.NaN, 1, 2].map(offset)).toEqual([0, 0, 0, 0, 0, 24]);
	});

	it("폴더 주소는 폴더 id를 안전하게 적고, 맨 위는 조건 없는 주소다", () => {
		expect([mediaFolderHref("a&b"), mediaFolderHref(null)]).toEqual(["#/media?folder=a%26b", "#/media"]);
	});

	it("종류 필터와 쪽 크기의 선택지가 정한 차례로 나온다", () => {
		expect(MEDIA_KIND_OPTIONS.map((kind) => [kind, mediaKindOptionLabel(ko, kind)])).toEqual([
			["all", ko.media.kindAll],
			["image", ko.media.kindImage],
			["video", ko.media.kindVideo],
			["audio", ko.media.kindAudio],
			["file", ko.media.kindFile],
		]);
		expect(MEDIA_PAGE_SIZES).toEqual([24, 48, 96]);
	});
});
