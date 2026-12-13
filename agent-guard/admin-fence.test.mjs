import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { adminTargetSlice, checkFence } from "./fence.mjs";

const roots = [];
after(() => {
	for (const root of roots) rmSync(root, { recursive: true, force: true });
});

function fence(files) {
	const root = realpathSync(mkdtempSync(path.join(tmpdir(), "monti-admin-fence-test-")));
	roots.push(root);
	for (const [file, content] of Object.entries(files)) {
		mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
		writeFileSync(path.join(root, file), content);
	}
	return checkFence(root);
}

const passes = (files) => assert.deepEqual(fence(files), []);

function fails(files, ...patterns) {
	const problems = fence(files).join("\n");
	assert.notEqual(problems, "", "the admin fence passed unexpectedly");
	for (const pattern of patterns) assert.match(problems, pattern);
}

const LIST_AC = `# \`list\` 화면 인수 조건

<details>
<summary><strong><code>ADM-LST-1</code></strong> <code>[unit]</code> 범위를 넘은 쪽 번호는 마지막 유효 쪽으로 맞춘다</summary>

- **전제**: 글 10건, 쪽 크기 5
- **행동**: 99쪽을 계산한다
- **결과**:
  - \`ADM-LST-1.1\` 2쪽을 돌려준다

</details>

<details>
<summary><strong><code>ADM-LST-2</code></strong> <code>[story]</code> 조회 실패 시 오류 안내와 다시 시도 버튼을 보인다</summary>

- **전제**: 목록 조회가 실패하도록 설정한다
- **행동**: 목록 화면을 연다
- **결과**:
  - \`ADM-LST-2.1\` 오류 안내가 보인다
  - \`ADM-LST-2.2\` 다시 시도 버튼이 보인다

</details>
`;

const LIST_UNIT = `import { expect, it } from "vitest";

it("ADM-LST-1 범위를 넘은 쪽 번호는 마지막 유효 쪽으로 맞춘다", () => {
	// ADM-LST-1.1
	expect(2).toBe(2);
});
`;

const LIST_STORY = `import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";

const meta = { title: "Pages/List" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const LoadError: Story = {
	name: "ADM-LST-2 조회 실패 시 오류 안내와 다시 시도 버튼을 보인다",
	play: async ({ canvas }) => {
		// ADM-LST-2.1
		await expect(canvas.getByText("불러오지 못했어요")).toBeVisible();
		// ADM-LST-2.2
		await waitFor(() => expect(canvas.getByRole("button", { name: "다시 시도" })).toBeVisible());
	},
};
`;

describe("adminTargetSlice", () => {
	test("FSD 경로를 1:1 대상 폴더로 매핑한다", () => {
		assert.equal(adminTargetSlice("app.md"), "app");
		assert.equal(adminTargetSlice("pages/list.md"), "pages/list");
		assert.equal(adminTargetSlice("pages/editor/body.md"), "pages/editor");
		assert.equal(adminTargetSlice("entities/entry.md"), "entities/entry");
	});
});

describe("checkAdminFence", () => {
	test("README.md만 있으면 아직 잠긴 슬라이스가 없으므로 통과한다", () => {
		passes({
			"docs/acceptance/admin/README.md": "# admin AC 안내\n",
			"packages/admin/src/shared/i18n/i18n.test.ts": `it("untagged legacy test", () => { expect(1).toBe(1); });\n`,
		});
	});

	test("[unit]과 [story]가 1:1로 맞고 잠기지 않은 다른 폴더는 건드리지 않으면 통과한다", () => {
		passes({
			"docs/acceptance/admin/pages/list.md": LIST_AC,
			"packages/admin/src/pages/list/model/query.test.ts": LIST_UNIT,
			"packages/admin/src/pages/list/ui/list.stories.tsx": LIST_STORY,
			"packages/admin/src/shared/i18n/i18n.test.ts": `it("legacy shared test", () => { expect(1).toBe(1); });\n`,
		});
	});

	test("AC 번호가 없는 회귀 스토리와 회귀 유닛 테스트는 expect가 있으면 허용하고, 빈 스토리는 거절한다", () => {
		passes({
			"docs/acceptance/admin/pages/list.md": LIST_AC,
			"packages/admin/src/pages/list/model/query.test.ts": `${LIST_UNIT}
it("회귀: 음수 쪽 번호도 1쪽으로 보정한다", () => {
	expect(1).toBe(1);
});
`,
			"packages/admin/src/pages/list/ui/list.stories.tsx": `${LIST_STORY}
export const RegressionStory: Story = {
	name: "회귀: 빈 화면에서도 우클릭 메뉴가 열린다",
	play: async ({ canvas }) => {
		await expect(canvas.getByText("불러오지 못했어요")).toBeVisible();
	},
};
`,
		});
		fails(
			{
				"docs/acceptance/admin/pages/list.md": LIST_AC,
				"packages/admin/src/pages/list/model/query.test.ts": LIST_UNIT,
				"packages/admin/src/pages/list/ui/list.stories.tsx": `${LIST_STORY}
export const EmptyExtraStory: Story = {
	name: "빈 회귀 스토리",
	play: async () => {},
};
`,
			},
			/빈 회귀 스토리 has no expect/,
		);
	});

	test("AC에 없는 번호로 스토리를 추가하면 거절한다", () => {
		fails(
			{
				"docs/acceptance/admin/pages/list.md": LIST_AC,
				"packages/admin/src/pages/list/model/query.test.ts": LIST_UNIT,
				"packages/admin/src/pages/list/ui/list.stories.tsx": `${LIST_STORY}
export const GhostStory: Story = {
	name: "ADM-LST-99 없는 AC 스토리",
	play: async () => {
		// ADM-LST-99.1
		expect(true).toBe(true);
	},
};
`,
			},
			/ADM-LST-99 is not in docs\/acceptance\/admin\/pages\/list/,
		);
	});

	test("[unit] AC를 스토리로, 또는 [story] AC를 unit 테스트로 잘못 연결하면 거절한다", () => {
		fails(
			{
				"docs/acceptance/admin/pages/list.md": LIST_AC,
				"packages/admin/src/pages/list/model/query.test.ts": `it("ADM-LST-2 스토리인데 유닛에 적음", () => {
	// ADM-LST-2.1
	expect(1).toBe(1);
	// ADM-LST-2.2
	expect(2).toBe(2);
});
`,
				"packages/admin/src/pages/list/ui/list.stories.tsx": LIST_STORY,
			},
			/ADM-LST-2 is marked \[story\] in AC, not \[unit\]/,
			/ADM-LST-1 \(\[unit\]\) has no matching test/,
		);
	});

	test("[unit]/[story] 태그가 없거나 [eye] 같은 허용되지 않은 태그가 있으면 거절한다", () => {
		fails(
			{
				"docs/acceptance/admin/pages/list.md": `<details>
<summary><strong><code>ADM-LST-1</code></strong> <code>[eye]</code> 여백이 보기 좋다</summary>

- **결과**:
  - \`ADM-LST-1.1\` 예쁘다

</details>
`,
			},
			/ADM-LST-1 must start with <code>\[unit\]<\/code> or <code>\[story\]<\/code>/,
		);
	});

	test("잠긴 슬라이스 안의 biome-ignore 주석을 거절한다", () => {
		fails(
			{
				"docs/acceptance/admin/pages/list.md": LIST_AC,
				"packages/admin/src/pages/list/model/query.test.ts": LIST_UNIT,
				"packages/admin/src/pages/list/ui/list.stories.tsx": LIST_STORY,
				"packages/admin/src/pages/list/ui/list-page.tsx": `// biome-ignore lint/a11y/noStaticElementInteractions: hide\nexport const x = 1;\n`,
			},
			/suppression comment hides a problem/,
		);
	});

	test("큰 화면을 여러 파일(pages/editor/*.md)로 나눠도 하나의 슬라이스로 합쳐 검사한다", () => {
		passes({
			"docs/acceptance/admin/pages/editor/body.md": `<details>
<summary><strong><code>ADM-EDT-1</code></strong> <code>[unit]</code> 블록을 분할한다</summary>

- **결과**:
  - \`ADM-EDT-1.1\` 두 블록이 된다

</details>
`,
			"docs/acceptance/admin/pages/editor/proposals.md": `<details>
<summary><strong><code>ADM-EDT-2</code></strong> <code>[story]</code> 제안을 수락한다</summary>

- **결과**:
  - \`ADM-EDT-2.1\` 수락 상태로 바뀐다

</details>
`,
			"packages/admin/src/pages/editor/model/blocks.test.ts": `it("ADM-EDT-1 블록을 분할한다", () => {
	// ADM-EDT-1.1
	expect(2).toBe(2);
});
`,
			"packages/admin/src/pages/editor/ui/proposals.stories.tsx": `export const Accept: Story = {
	name: "ADM-EDT-2 제안을 수락한다",
	play: async () => {
		// ADM-EDT-2.1
		expect(true).toBe(true);
	},
};
`,
		});
	});
});
