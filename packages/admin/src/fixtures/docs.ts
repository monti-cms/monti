import type { Block, Doc } from "@monti-cms/core";

// fixture의 본문(core `Doc`): render가 바로 그린다.

let next = 0;
function blockId(): string {
	next += 1;
	return `b${next.toString(36)}`;
}

const text = (value: string, marks?: { type: string; [attr: string]: unknown }[]) =>
	marks === undefined ? { type: "text" as const, text: value } : { type: "text" as const, text: value, marks };

const paragraph = (...content: NonNullable<Block["content"]>): Block => ({
	id: blockId(),
	type: "paragraph",
	content,
});
const heading = (level: number, value: string): Block => ({
	id: blockId(),
	type: "heading",
	attrs: { level },
	content: [text(value)],
});

/** `id`를 정해 둔 문단. 번역 본문처럼 원문 블록과 이어야 할 때 쓴다. */
export const para = (id: string, value: string): Block => ({ id, type: "paragraph", content: [text(value)] });

/** `block`의 글을 `beforeText`로 바꾼 이전 원문(`바뀜` 비교용). */
export function changedCopy(block: Block, beforeText: string): Block {
	return { ...structuredClone(block), content: [text(beforeText)] };
}

/** 짧은 본문: 문단 둘. */
export function shortDoc(title: string): Doc {
	return {
		blocks: [
			paragraph(text(`${title}에 대해 적은 글입니다.`)),
			paragraph(text("두 번째 문단은 "), text("굵게", [{ type: "bold" }]), text(" 쓴 말을 담습니다.")),
		],
	};
}

/** 본문 블록과 마크를 거의 다 쓰는 본문(render 스토리 · 테스트). `mediaId`는 그림 블록이 가리키는 미디어. */
export function richDoc(mediaId: string): Doc {
	return {
		blocks: [
			heading(2, "들어가며"),
			paragraph(
				text("Monti는 "),
				text("글", [{ type: "bold" }]),
				text("과 "),
				text("미디어", [{ type: "italic" }]),
				text("를 다루는 CMS입니다. 자세한 내용은 "),
				text("문서", [{ type: "link", href: "https://example.dev/docs" }]),
				text("를 보세요. 코드는 "),
				text("monti.config.ts", [{ type: "code" }]),
				text("에 둡니다."),
				{ type: "footnoteRef", id: "fn1" },
			),
			{ id: blockId(), type: "image", attrs: { mediaId, alt: "표지 그림", caption: "그림의 캡션" } },
			heading(3, "목록"),
			{
				id: blockId(),
				type: "bulletList",
				children: [
					{ id: blockId(), type: "listItem", children: [paragraph(text("첫째 항목"))] },
					{ id: blockId(), type: "listItem", children: [paragraph(text("둘째 항목"))] },
				],
			},
			{
				id: blockId(),
				type: "orderedList",
				children: [
					{ id: blockId(), type: "listItem", children: [paragraph(text("하나"))] },
					{ id: blockId(), type: "listItem", children: [paragraph(text("둘"))] },
				],
			},
			{ id: blockId(), type: "quote", children: [paragraph(text("인용한 말은 이렇게 보입니다."))] },
			{ id: blockId(), type: "codeBlock", attrs: { language: "ts" }, content: [text('const site = "example.dev";')] },
			{ id: blockId(), type: "divider" },
			{
				id: blockId(),
				type: "table",
				attrs: {
					header: true,
					rows: [
						[[text("이름")], [text("값")]],
						[[text("언어")], [text("4개")]],
					],
				},
			},
			{ id: "fn1", type: "footnote", content: [text("각주의 말입니다.")] },
		],
	};
}

/** 시안의 글 «블로그를 다시 만든 이유». 제안이 가리키는 문단은 이름 붙은 id(`why-1` …)를 쓴다. */
export function rebuiltDoc(mediaId: string): Doc {
	const named = (id: string, value: string): Block => ({ id, type: "paragraph", content: [text(value)] });
	return {
		blocks: [
			named(
				"why-1",
				"세 번째로 블로그를 갈아엎었다. 이번에는 정말로 마지막이라고 몇 번이나 다짐했지만, 사실 그 다짐도 세 번째다. 그래도 이번엔 이유가 조금 다르다. 글을 쓰는 시간보다 도구를 고치는 시간이 더 길어졌기 때문이다.",
			),
			named(
				"why-2",
				"처음 만든 블로그는 정적 사이트 생성기 위에 올렸다. 마크다운 파일을 저장소에 넣고, 빌드하고, 배포하는 흐름은 개발자에게 익숙했지만 휴대폰에서 생각난 문장 하나를 고치려면 노트북을 열어야 했다.",
			),
			named(
				"why-3",
				"두 번째는 노션을 그대로 블로그로 쓰는 방식이었다. 쓰기는 편했지만 주소가 길고 읽기 어려웠고, 다른 언어로 옮긴 글을 한 글에 묶어 둘 방법이 없었다.",
			),
			named(
				"why-4",
				"그래서 이번에는 쓰기와 옮기기, 발행을 한곳에서 하는 작은 CMS를 직접 만들었다. 받을지 말지는 언제나 내가 정한다.",
			),
			named("why-5", "이 글은 그 CMS로 쓴 첫 글이다. 아직 고칠 곳이 많지만, 적어도 이제는 도구보다 글을 더 자주 연다."),
			{
				id: "why-6",
				type: "image",
				attrs: { mediaId, alt: "처음 만든 편집기 화면", caption: "처음 만든 편집기 화면" },
			},
			named(
				"why-7",
				"앞으로는 이 CMS를 어떻게 만들었는지 하나씩 적어 보려고 한다. 글 주소를 정하는 방법, 한 글을 여러 언어로 묶는 구조, 그리고 AI 제안을 받고 버리는 흐름까지.",
			),
		],
	};
}

/** `value`를 되풀이해 정확히 `length`글자로 맞춘 글. */
const filled = (value: string, length: number) => value.repeat(Math.ceil(length / value.length)).slice(0, length);

const LONG_URL = filled("https://example.dev/a-very-long-path-without-any-break/", 120);

const CHECKLIST = [
	"짧은 일",
	"한 줄로는 끝나지 않을 만큼 길게 적어 둔 할 일이라서 본문 너비에서 두 줄 넘게 꺾이고 체크 상자는 첫 줄 옆에 남아야 하는 항목",
	"WithoutAnySpacesSoItCannotBeBrokenAtAWordBoundaryEvenThoughItIsLongerThanTheBodyColumnOfTheEditor",
	"이모지 🎉🧑‍💻 와 日本語 · العربية 가 섞인 일",
	"끝낸 일",
];

const TABLE_COLUMNS = ["항목", "아주 길게 적은 열 이름이라 꺾이는 머리 칸", "Status", "담당자 이메일", "링크", "비고"];
const TABLE_CELLS = [
	"가",
	"칸 하나에 문장을 통째로 적어 두어서 다른 칸보다 훨씬 높아지는 값입니다. 두 번째 문장도 있습니다.",
	"InProgressWaitingForReview",
	"a-very-long-address-for-a-reviewer@example-company-domain.dev",
	LONG_URL,
	"",
];

/** 편집기가 무너지기 쉬운 것을 모은 본문: 꺾이지 않는 링크, 여섯 열 표, 긴 파일 이름 · 캡션, 긴 코드 한 줄, 긴 각주 여섯. */
export function extremeDoc(files: { image: string; file: string }): Doc {
	const notes = Array.from({ length: 6 }, (_, index) => `extreme-note-${index + 1}`);
	const ref = (index: number) => ({ type: "footnoteRef" as const, id: notes[index] ?? "" });
	return {
		blocks: [
			heading(2, "제목 블록도 한 줄을 넘길 만큼 길게 적으면 어떻게 꺾이는지 보려고 일부러 길게 쓴 두 번째 단계 제목"),
			paragraph(
				text("문장 가운데 꺾이지 않는 주소 "),
				text(LONG_URL, [{ type: "link", href: LONG_URL }]),
				text(" 가 끼어 있는 문단입니다."),
				ref(0),
				ref(1),
			),
			paragraph(text(filled("긴 문단은 본문 너비 안에서 여러 줄로 꺾여야 합니다. ", 600)), ref(2)),
			heading(3, "여섯 열 표"),
			{
				id: blockId(),
				type: "table",
				attrs: {
					header: true,
					rows: [
						TABLE_COLUMNS.map((name) => [text(name)]),
						...Array.from({ length: 4 }, (_, row) =>
							TABLE_CELLS.map((_cell, column) => {
								const value = TABLE_CELLS[(column + row) % TABLE_CELLS.length];
								return value ? [text(value)] : [];
							}),
						),
					],
				},
			},
			heading(3, "미디어"),
			{ id: blockId(), type: "file", attrs: { mediaId: files.file } },
			{
				id: blockId(),
				type: "image",
				attrs: {
					mediaId: files.image,
					alt: filled("길게 적은 대체 텍스트 ", 80).trimEnd(),
					caption: filled("그림 아래에 길게 적은 캡션 ", 80).trimEnd(),
				},
			},
			heading(3, "할 일"),
			{
				id: blockId(),
				type: "checklist",
				children: CHECKLIST.map((item, index) => ({
					id: blockId(),
					type: "listItem",
					attrs: { checked: index === CHECKLIST.length - 1 },
					children: [paragraph(text(item))],
				})),
			},
			heading(4, "코드"),
			{
				id: blockId(),
				type: "codeBlock",
				attrs: { language: "ts" },
				content: [text(filled("const averyveryverylongvariablename = 1; ", 200))],
			},
			paragraph(text("각주가 더 있습니다."), ref(3), ref(4), ref(5)),
			...notes.map((id, index) => ({
				id,
				type: "footnote",
				content: [text(filled(`${index + 1}번째 각주의 말은 여러 줄로 꺾일 만큼 길게 적었습니다. `, 220).trimEnd())],
			})),
		],
	};
}
