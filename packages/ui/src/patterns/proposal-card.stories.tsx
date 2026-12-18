import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn } from "storybook/test";
import { Button, DiffAdded, DiffRemoved } from "../foundation.ts";
import { ProposalCard, type ProposalItem } from "./proposal-card.tsx";

const SETTINGS: ProposalItem[] = [
	{
		id: "summary",
		label: "요약",
		value: (
			<>
				<DiffAdded>관리 화면에서</DiffAdded> API 키를 넣는 방법을 <DiffRemoved>차근차근</DiffRemoved> 설명한다.{" "}
				<DiffAdded>키는 한 번만 보인다.</DiffAdded>
			</>
		),
	},
	{
		id: "tags",
		label: "태그",
		value: (
			<>
				안내, <DiffRemoved>메모</DiffRemoved>, <DiffAdded>API</DiffAdded>
			</>
		),
	},
	{
		id: "hidden",
		label: "목록에 숨기기",
		value: (
			<>
				<DiffRemoved>끔</DiffRemoved> <DiffAdded>켬</DiffAdded>
			</>
		),
	},
];

const BODY: ProposalItem[] = [
	{
		id: "body-1",
		label: "본문 1",
		number: 1,
		value: (
			<>
				<DiffAdded>이번이 마지막이다.</DiffAdded>{" "}
				<DiffRemoved>이번에는 정말로 마지막이라고 몇 번이나 다짐했지만,</DiffRemoved>
			</>
		),
	},
	{
		id: "body-2",
		label: "본문 2",
		number: 2,
		value: (
			<>
				주소가 <DiffAdded>길고</DiffAdded> 읽기 어려웠고
			</>
		),
	},
	{ id: "body-3", label: "본문 3", number: 3, value: <DiffRemoved>그래서 오래 고민했다.</DiffRemoved> },
];

/** 답한 뒤 줄에 남는 값: [수락하면, 거절하면]. */
const SETTLED: Record<string, [string, string]> = {
	summary: [
		"관리 화면에서 API 키를 넣는 방법을 설명한다. 키는 한 번만 보인다.",
		"API 키를 넣는 방법을 차근차근 설명한다.",
	],
	tags: ["안내, API", "안내, 메모"],
	hidden: ["켬", "끔"],
	"body-2": ["주소가 길고 읽기 어려웠고", "주소가 읽기 어려웠고"],
};

function settle(items: readonly ProposalItem[], ids: string[], status: "accepted" | "rejected"): ProposalItem[] {
	return items.map((item) =>
		ids.includes(item.id) ? { ...item, status, value: SETTLED[item.id][status === "accepted" ? 0 : 1] } : item,
	);
}

const meta = {
	title: "AI/ProposalCard",
	tags: ["autodocs"],
	component: ProposalCard,
	args: { title: "API 키 넣기", items: SETTINGS, onOpen: fn(), onAccept: fn(), onReject: fn() },
	argTypes: { items: { control: false } },
	decorators: [
		(Story) => (
			<div data-monti-surface="frame" className="w-fit bg-frame p-5">
				<div className="w-90">
					<Story />
				</div>
			</div>
		),
	],
} satisfies Meta<typeof ProposalCard>;
export default meta;

type Story = StoryObj<typeof meta>;

/** 글 설정만 고침: 모두 체크되어 있고 버튼은 `모두 수락`. 잘린 글에만 펼치기가 선다. */
export const Settings: Story = {
	name: "글 설정",
	play: async ({ args, canvas, userEvent }) => {
		const expand = await canvas.findByRole("button", { name: "요약 펼치기" });
		await expect(canvas.queryByRole("button", { name: "태그 펼치기" })).toBeNull();
		await userEvent.click(expand);
		await expect(expand).toHaveAttribute("aria-expanded", "true");
		await userEvent.click(expand);
		// 다시 접어도 같은 버튼이 남아 초점을 잃지 않는다.
		await expect(expand).toHaveFocus();
		await userEvent.click(canvas.getByRole("button", { name: "API 키 넣기" }));
		await expect(args.onOpen).toHaveBeenCalledOnce();
		await userEvent.click(canvas.getByRole("button", { name: "모두 수락" }));
		await expect(args.onAccept).toHaveBeenCalledWith(["summary", "tags", "hidden"]);
	},
};

/** 글 설정과 본문을 함께 고침: 한 카드에 모으고 가는 선으로 나눈다. 본문 줄은 본문의 빨간 번호를 그대로 쓴다. */
export const WithBody: Story = { name: "글 설정과 본문", args: { items: [...SETTINGS, ...BODY] } };

export const BodyOnly: Story = { name: "본문", args: { items: BODY } };

/** 제안이 처음부터 하나: 고를 것이 없어 체크박스 없이 다 펼쳐 둔다. */
export const Single: Story = {
	name: "하나",
	args: { items: SETTINGS.slice(0, 1) },
	play: async ({ args, canvas, userEvent }) => {
		await expect(canvas.queryByRole("checkbox")).toBeNull();
		await userEvent.click(canvas.getByRole("button", { name: "1개 거절" }));
		await expect(args.onReject).toHaveBeenCalledWith(["summary"]);
	},
};

/** 여럿이던 카드에서 다른 곳(글 설정 · 본문)이 하나를 답해 하나만 남아도, 체크박스가 남아 빼 둔 것을 다시 고를 수 있다. */
export const OneLeft: Story = {
	name: "하나만 남아도 다시 고를 수 있다",
	args: { items: SETTINGS.slice(0, 2) },
	render: (args) => {
		const [items, setItems] = useState<readonly ProposalItem[]>(args.items);
		return (
			<div className="flex flex-col gap-3">
				<Button size="sm" onClick={() => setItems(items.filter((item) => item.id !== "summary"))}>
					요약을 다른 곳에서 답함
				</Button>
				<ProposalCard {...args} items={items} />
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("checkbox", { name: "태그" }));
		await userEvent.click(canvas.getByRole("button", { name: "요약을 다른 곳에서 답함" }));
		await expect(canvas.queryByRole("checkbox", { name: "태그" })).toBeInTheDocument();
		const tags = canvas.getByRole("checkbox", { name: "태그" });
		await expect(tags).not.toBeChecked();
		await userEvent.click(tags);
		await expect(canvas.getByRole("button", { name: "1개 수락" })).toBeEnabled();
	},
};

/** 요약은 이미 수락했고 셋이 남음. 체크한 것만 수락하면 답한 줄에는 결과가, 남은 줄에는 다시 체크가 선다. 다 답하면 눈과 버튼이 사라진다. */
export const Partly: Story = {
	name: "일부만 답함",
	args: { items: settle([...SETTINGS, BODY[1]], ["summary"], "accepted") },
	render: (args) => {
		const [items, setItems] = useState<readonly ProposalItem[]>(args.items);
		return (
			<ProposalCard
				{...args}
				items={items}
				onAccept={(ids) => setItems(settle(items, ids, "accepted"))}
				onReject={(ids) => setItems(settle(items, ids, "rejected"))}
			/>
		);
	},
	play: async ({ canvas, canvasElement, userEvent }) => {
		for (const name of ["태그", "목록에 숨기기", "본문 2"])
			await userEvent.click(canvas.getByRole("checkbox", { name }));
		await expect(canvas.getByRole("button", { name: "0개 수락" })).toBeDisabled();
		await userEvent.click(canvas.getByRole("checkbox", { name: "본문 2" }));
		await userEvent.click(canvas.getByRole("checkbox", { name: "목록에 숨기기" }));
		await userEvent.click(canvas.getByRole("button", { name: "2개 수락" }));
		await expect(canvas.getByRole("checkbox", { name: "태그" })).toBeChecked();
		await userEvent.click(canvas.getByRole("button", { name: "1개 거절" }));
		await expect(canvas.getByText("안내, 메모")).toBeVisible();
		await expect(canvas.getAllByText("수락함")).toHaveLength(3);
		await expect(canvas.queryByRole("button", { name: /수락$/ })).toBeNull();
		await expect(canvasElement.querySelector('[data-monti-brand="eyes"]')).toBeNull();
	},
};

/** 두 번 누르기: 첫 번째만 듣는다. 빼 둔 제안이 다시 체크되자마자 함께 답해지지 않는다. */
export const DoubleClick: Story = {
	...Partly,
	name: "두 번 누르기",
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole("checkbox", { name: "태그" }));
		await userEvent.dblClick(canvas.getByRole("button", { name: "2개 수락" }));
		await expect(canvas.getByRole("checkbox", { name: "태그" })).toBeChecked();
	},
};

/** 다 답함: 눈과 버튼이 사라지고 줄마다 결과와 남은 값이 선다. */
export const Done: Story = {
	name: "다 답함",
	args: { items: settle(settle(SETTINGS, ["summary", "hidden"], "accepted"), ["tags"], "rejected") },
};
