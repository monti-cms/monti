import { PageColumn } from "@monti-cms/shared-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fixturesOf } from "../fixtures/scenarios.ts";
import { ReadingDoc } from "./reading-doc.tsx";

const { entries, media } = fixturesOf("default");
const doc = entries[0].body ?? { blocks: [] };

/** 읽기 전용 본문: fixture의 `Doc`을 @monti-cms/render로 그리고 관리자 토큰의 읽기 타이포를 입힌다. */
const meta = {
	title: "Render/Reading doc",
	component: ReadingDoc,
	args: { doc, media, idPrefix: "preview-", backLabel: "본문으로" },
	render: (args) => (
		<PageColumn>
			<ReadingDoc {...args} />
		</PageColumn>
	),
} satisfies Meta<typeof ReadingDoc>;
export default meta;

export const AllBlocks: StoryObj<typeof meta> = {};
