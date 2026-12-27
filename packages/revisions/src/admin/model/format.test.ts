import type { AdminPluginContext } from "@monti-cms/admin";
import { expect, test } from "vitest";
import type { RestoreWarning } from "../../types.ts";
import { formatRestoreWarning, formatRevisionFieldValue } from "./format.ts";

const schema: NonNullable<AdminPluginContext["collectionSchema"]> = {
	label: "글",
	body: true,
	fields: {
		title: { type: "text", label: "제목" },
		tags: { type: "relation", label: "태그", to: "tags", many: true },
		hero: {
			type: "conditional",
			label: "히어로",
			options: { image: { fields: { cover: { type: "media", label: "표지" } } } },
		},
	},
};

test("REV-ADM-17 복원하면 빠지거나 유지되는 내용을 편집자의 언어로 알려 준다", () => {
	const warnings: RestoreWarning[] = [
		{ kind: "dropped_field", path: "legacy" },
		{ kind: "incompatible_field", path: "title", reason: "내부 사정" },
		{ kind: "dropped_reference", path: "tags", refId: "t1" },
		{ kind: "dropped_body" },
		{ kind: "incompatible_body", issues: [{ path: "blocks[0]", message: "내부 사정" }] },
		{ kind: "body_unchanged" },
		{ kind: "slug_conflict", requested: "old", kept: "new" },
	];
	const nested: RestoreWarning[] = [
		{ kind: "dropped_reference", path: "hero.image.cover", refId: "m1" },
		{ kind: "dropped_field", path: "hero.quote" },
		{ kind: "dropped_field", path: "hero.quote.note" },
		{ kind: "dropped_reference", path: "body", refId: "m2" },
		{ kind: "dropped_reference", path: "title.image.cover", refId: "m3" },
		{ kind: "dropped_reference", path: "legacy.image.cover", refId: "m4" },
	];
	// REV-ADM-17.1
	expect(warnings.map((warning) => formatRestoreWarning(warning, "ko", schema))).toEqual([
		"삭제된 필드(legacy)는 복원하지 않아요.",
		"형식이 바뀐 필드(제목)는 복원하지 않아요.",
		"삭제된 참조(태그)는 복원하지 않아요.",
		"본문이 꺼져 있어 본문은 복원하지 않아요.",
		"현재 본문 규칙에 맞지 않아 지금 본문을 유지해요.",
		"이력에 본문이 없어 지금 본문을 유지해요.",
		"이전 주소가 이미 쓰이고 있어 현재 주소를 유지해요.",
	]);
	// REV-ADM-17.1
	expect(nested.map((warning) => formatRestoreWarning(warning, "ko", schema))).toEqual([
		"삭제된 참조(히어로 · 표지)는 복원하지 않아요.",
		"삭제된 필드(히어로 · quote)는 복원하지 않아요.",
		"삭제된 필드(히어로 · note)는 복원하지 않아요.",
		"삭제된 참조(본문)는 복원하지 않아요.",
		"삭제된 참조(제목 · cover)는 복원하지 않아요.",
		"삭제된 참조(legacy · cover)는 복원하지 않아요.",
	]);
	// REV-ADM-17.1
	expect(formatRestoreWarning({ kind: "dropped_field", path: "legacy" }, "ko", undefined)).toBe(
		"삭제된 필드(legacy)는 복원하지 않아요.",
	);
	// REV-ADM-17.2
	expect(warnings.map((warning) => formatRestoreWarning(warning, "en", schema))).toEqual([
		"Removed field (legacy) will not be restored.",
		"Incompatible field (제목) will not be restored.",
		"Deleted reference in 태그 will not be restored.",
		"Body will not be restored because body is disabled.",
		"Current draft body will be kept because the snapshot body is incompatible.",
		"Current draft body will be kept because this revision has no body.",
		"Current slug will be kept because the previous slug is already in use.",
	]);
	// REV-ADM-17.2
	expect(formatRestoreWarning({ kind: "dropped_reference", path: "body", refId: "m2" }, "en", schema)).toBe(
		"Deleted reference in Body will not be restored.",
	);
});

test("REV-ADM-19 필드 값을 비교 화면에 알맞은 문자열로 바꾼다", () => {
	const values = [undefined, null, "", [], 0, false, true];
	// REV-ADM-19.1
	expect(values.map((value) => formatRevisionFieldValue(value, "ko"))).toEqual([
		"—",
		"—",
		"—",
		"—",
		"0",
		"아니오",
		"예",
	]);
	// REV-ADM-19.1
	expect([formatRevisionFieldValue(true, "en"), formatRevisionFieldValue(false, "en")]).toEqual(["Yes", "No"]);
	const external = { option: "external", fields: { url: "https://monti.dev" } };
	// REV-ADM-19.2
	expect([formatRevisionFieldValue(["a", "b"], "ko"), formatRevisionFieldValue(external, "ko")]).toEqual([
		"a, b",
		"external (url: https://monti.dev)",
	]);
	const flags = { option: "both", fields: { on: true, tags: ["a", "b"] } };
	// REV-ADM-19.2
	expect([
		formatRevisionFieldValue(flags, "en"),
		formatRevisionFieldValue({ option: "none", fields: {} }, "ko"),
		formatRevisionFieldValue({ option: "none" }, "ko"),
		formatRevisionFieldValue({ lat: 37 }, "ko"),
		formatRevisionFieldValue({ option: 3 }, "ko"),
	]).toEqual(["both (on: Yes, tags: a, b)", "none", "none", '{"lat":37}', '{"option":3}']);
});
