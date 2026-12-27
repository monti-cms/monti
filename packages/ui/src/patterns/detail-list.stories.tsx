import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { Button, Field, Input } from "../foundation.ts";
import { DetailItem, DetailList, SectionStack, StackSection } from "./detail-list.tsx";
import { FloatingPanel } from "./floating-panel.tsx";

const meta = { title: "Components/Data/DetailList", component: DetailList } satisfies Meta<typeof DetailList>;
export default meta;

type Story = StoryObj<typeof meta>;

const details = (
	<DetailList>
		<DetailItem label="키" mono>
			title
		</DetailItem>
		<DetailItem label="종류">텍스트</DetailItem>
	</DetailList>
);

export const InPanel: Story = {
	name: "패널 안 · 구역 선이 끝에서 끝까지 선다",
	args: { children: null },
	render: () => (
		<div className="flex h-80 bg-frame p-3">
			<FloatingPanel title="제목">
				<SectionStack>
					<StackSection>
						<Field label="이름">
							<Input defaultValue="제목" />
						</Field>
					</StackSection>
					<StackSection>{details}</StackSection>
				</SectionStack>
			</FloatingPanel>
		</div>
	),
	play: async ({ canvasElement }) => {
		const section = canvasElement.querySelector('[data-slot="stack-section"]') as HTMLElement;
		const panel = canvasElement.querySelector('[data-slot="floating-panel"]') as HTMLElement;
		await expect(section.offsetWidth).toBe(panel.clientWidth);
	},
};

export const OnPage: Story = {
	name: "화면 본문 · 제목이 달린 구역과 한 줄 구역",
	args: { children: null },
	render: () => (
		<div data-monti-surface="block" className="max-w-160 bg-block p-6">
			<SectionStack fit="page">
				<StackSection>{details}</StackSection>
				<StackSection title="쓰는 곳">글 › 작성자</StackSection>
				<StackSection title="컬렉션 삭제" layout="row">
					<Button variant="danger">삭제</Button>
				</StackSection>
			</SectionStack>
		</div>
	),
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("heading", { name: "쓰는 곳" })).toBeVisible();
	},
};
