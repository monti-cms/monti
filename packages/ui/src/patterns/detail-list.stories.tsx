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
					<StackSection title="선택지">{details}</StackSection>
				</SectionStack>
			</FloatingPanel>
		</div>
	),
	play: async ({ canvas, canvasElement }) => {
		const section = canvasElement.querySelector('[data-slot="stack-section"]') as HTMLElement;
		const panel = canvasElement.querySelector('[data-slot="floating-panel"]') as HTMLElement;
		await expect(section.offsetWidth).toBe(panel.clientWidth);
		await expect(getComputedStyle(canvas.getByRole("heading", { name: "선택지" })).fontSize).toBe("14px");
	},
};

export const Compact: Story = {
	name: "좁은 곁 구역 · 제목이 흐린 작은 글자이고 오른쪽 단추가 나타나도 높이가 같다",
	args: { children: null },
	render: () => (
		<div data-monti-surface="frame" className="w-62 bg-frame px-5 py-4">
			<SectionStack>
				<StackSection title="정보" size="sm" action={<Button size="xs">저장</Button>}>
					{details}
				</StackSection>
				<StackSection title="태그" size="sm" action={null}>
					{details}
				</StackSection>
			</SectionStack>
		</div>
	),
	play: async ({ canvas, canvasElement }) => {
		const title = canvas.getByRole("heading", { name: "정보" });
		await expect(getComputedStyle(title).fontSize).toBe("12px");
		const [first, second] = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot="stack-section-header"]')];
		await expect([first?.offsetHeight, second?.offsetHeight]).toEqual([24, 24]);
	},
};

export const PageRows: Story = {
	name: "화면 본문 · 가는 선으로 나눈 줄",
	args: { children: null },
	render: () => (
		<div data-monti-surface="block" className="max-w-160 bg-block p-6">
			<DetailList fit="page">
				<DetailItem label="이름">글</DetailItem>
				<DetailItem label="키" mono>
					posts
				</DetailItem>
				<DetailItem label="설명">생각을 정리해 두는 글. 짧게 쓰고 자주 고친다.</DetailItem>
			</DetailList>
		</div>
	),
	play: async ({ canvas, canvasElement }) => {
		const [first, second] = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot="detail-item"]')];
		await expect(first?.offsetHeight).toBeGreaterThanOrEqual(44);
		await expect(second?.offsetWidth).toBe(canvas.getByText("글").closest("dl")?.offsetWidth);
	},
};

export const OnPage: Story = {
	name: "화면 본문 · 제목이 달린 구역과 한 줄 구역",
	args: { children: null },
	render: () => (
		<div data-monti-surface="block" className="max-w-160 bg-block p-6">
			<SectionStack fit="page">
				<StackSection>{details}</StackSection>
				<StackSection title="컬렉션 삭제" layout="row">
					<Button variant="danger">삭제</Button>
				</StackSection>
			</SectionStack>
		</div>
	),
	play: async ({ canvas }) => {
		const title = canvas.getByRole("heading", { name: "컬렉션 삭제" });
		await expect([getComputedStyle(title).fontSize, getComputedStyle(title).fontWeight]).toEqual(["14px", "700"]);
	},
};
