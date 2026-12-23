import { describe, expect, it } from "vitest";
import type { TranslationStatus } from "../../../data/types.ts";
import type { CollectedDiagnostic } from "../../../entities/plugin/model/diagnostics.ts";
import { buildEditorIssues, issueGroup } from "./editor-issues.ts";

const statusOf = (
	fields: TranslationStatus["fields"],
	blocks: TranslationStatus["blocks"],
	removed_blocks: TranslationStatus["removed_blocks"] = [],
): TranslationStatus => ({
	id: "e-1",
	collection: "posts",
	locale: "en",
	source_locale: "ko",
	fields,
	blocks,
	removed_blocks,
});

const diagnostic = (tone: "neutral" | "warning"): CollectedDiagnostic => ({
	id: "summary",
	key: "style:summary",
	plugin: "style",
	label: "요약이 비어 있어요",
	tone,
});

/** 줄마다 `<종류>:<갈래>:<자리>:<키>`(진단은 `diagnostic:<키>`). */
const rows = (items: ReturnType<typeof buildEditorIssues>["items"]) =>
	items.map((item) =>
		item.kind === "diagnostic"
			? `${item.kind}:${item.diagnostic.key}`
			: `${item.kind}:${item.state}:${item.target.kind}:${item.target.key}`,
	);

describe("확인할 일", () => {
	it("ADM-TRN-26 번역 상태와 플러그인 진단을 합쳐 확인할 일 순서와 경고 여부를 계산한다", () => {
		const status = statusOf(
			{ summary: { status: "unseen" }, title: { status: "outdated" }, tags: { status: "outdated" } },
			[
				{ id: "b-seen", status: "seen" },
				{ id: "b-outdated", status: "outdated" },
				{ id: "b-unseen", status: "unseen" },
			],
			[{ id: "gone", link: "en-9", seen_value: { id: "gone", type: "paragraph" } }],
		);
		const issues = buildEditorIssues({ status, titleKey: "title", diagnostics: [diagnostic("neutral")] });
		// ADM-TRN-26.1
		expect(rows(issues.items)).toEqual([
			"translation:outdated:title:title",
			"translation:outdated:block:b-outdated",
			"translation:outdated:field:tags",
			"translation:removed:removed:gone",
			"translation:unseen:block:b-unseen",
			"translation:unseen:field:summary",
			"diagnostic:style:summary",
		]);
		// ADM-TRN-26.2
		expect(issues.hasWarning).toBe(true);
	});

	it("ADM-TRN-40 바뀜이나 원문 삭제나 경고 진단이 없으면 확인할 일의 경고 표시를 끈다", () => {
		const status = statusOf({}, [{ id: "b-unseen", status: "unseen" }]);
		const issues = buildEditorIssues({ status, titleKey: "title", diagnostics: [diagnostic("neutral")] });
		// ADM-TRN-40.1
		expect(issues.items).toHaveLength(2);
		// ADM-TRN-40.2
		expect(issues.hasWarning).toBe(false);
	});

	it("번역 상태가 없으면 진단만 담고, 경고 진단 하나로도 경고 표시를 켠다", () => {
		const issues = buildEditorIssues({ status: undefined, titleKey: "title", diagnostics: [diagnostic("warning")] });
		expect([rows(issues.items), issues.hasWarning]).toEqual([["diagnostic:style:summary"], true]);
	});

	it("원문 삭제 블록 하나만 있어도 경고 표시를 켠다", () => {
		const status = statusOf({}, [], [{ id: "gone", link: "en-9", seen_value: { id: "gone", type: "paragraph" } }]);
		expect(buildEditorIssues({ status, titleKey: "title", diagnostics: [] }).hasWarning).toBe(true);
	});

	it("번역 상태마다 한 묶음, 플러그인 진단은 경고 여부와 상관없이 한 묶음이다", () => {
		const status = statusOf(
			{ title: { status: "outdated" }, summary: { status: "unseen" } },
			[{ id: "b-outdated", status: "outdated" }],
			[{ id: "gone", link: "en-9", seen_value: { id: "gone", type: "paragraph" } }],
		);
		const diagnostics = [diagnostic("neutral"), diagnostic("warning")];
		expect(buildEditorIssues({ status, titleKey: "title", diagnostics }).items.map(issueGroup)).toEqual([
			"translation:outdated",
			"translation:outdated",
			"translation:removed",
			"translation:unseen",
			"diagnostic",
			"diagnostic",
		]);
	});
});
