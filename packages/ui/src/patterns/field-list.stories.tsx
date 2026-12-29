import type { Meta, StoryObj } from "@storybook/react-vite";
import { Ellipsis, Plus } from "lucide-react";
import { useState } from "react";
import { expect, fn, screen, waitFor } from "storybook/test";
import { Button, Icon, Menu, MenuItem } from "../foundation.ts";
import {
	FieldBranch,
	FieldBranches,
	FieldBranchToggle,
	FieldList,
	FieldListItem,
	FieldRow,
	RowGrip,
} from "./field-list.tsx";

const meta = {
	title: "Components/Data/FieldList",
	component: FieldRow,
	decorators: [
		(Story) => (
			<div data-monti-surface="block" className="max-w-160 bg-block p-6">
				<Story />
			</div>
		),
	],
	args: { name: "제목", type: "텍스트", required: "필수", label: "제목, 텍스트, 필수", onOpen: fn() },
} satisfies Meta<typeof FieldRow>;
export default meta;

type Story = StoryObj<typeof meta>;

function moreMenu(name: string) {
	return (
		<Menu
			align="end"
			trigger={
				<Button variant="quiet" size="xs" iconOnly aria-label={`${name} 더 보기`}>
					<Icon icon={Ellipsis} size="sm" />
				</Button>
			}
		>
			<MenuItem>위로</MenuItem>
		</Menu>
	);
}

const editing = (name: string) => ({ grip: <RowGrip label={`${name} 순서 바꾸기`} />, menu: moreMenu(name) });

const rectOf = (element: Element) => element.getBoundingClientRect();
const leftOf = (element: Element) => element.getBoundingClientRect().left;

export const Default: Story = {
	name: "기본 · 손잡이와 …는 가리킬 때 나타난다",
	render: (args) => (
		<FieldList>
			<FieldListItem>
				<FieldRow {...args} {...editing("제목")} />
			</FieldListItem>
			<FieldListItem>
				<FieldRow {...args} name="분류" type="선택" required={undefined} label="분류, 선택" current />
			</FieldListItem>
		</FieldList>
	),
	play: async ({ args, canvas, userEvent }) => {
		const more = canvas.getByRole("button", { name: "제목 더 보기" });
		const slot = more.parentElement as HTMLElement;
		const revealed = () => getComputedStyle(slot).opacity;
		await expect(revealed()).toBe("0");
		more.focus();
		await expect(revealed()).toBe("1");
		await userEvent.click(more);
		await screen.findByRole("menuitem", { name: "위로" });
		await expect(revealed()).toBe("1");
		await userEvent.keyboard("{Escape}");
		await userEvent.click(canvas.getByRole("button", { name: "제목, 텍스트, 필수" }));
		await expect(args.onOpen).toHaveBeenCalledOnce();
		await expect(canvas.getByRole("button", { name: "분류, 선택" })).toHaveAttribute("aria-current", "true");
	},
};

export const Conditional: Story = {
	name: "조건부 · 줄 맨 앞의 28px 화살표로 펼치면 글자가 24px씩 들어간다",
	render: (args) => {
		const [expanded, setExpanded] = useState(false);
		return (
			<FieldList>
				<FieldListItem>
					<FieldRow
						{...args}
						{...editing("히어로")}
						name="히어로"
						type="조건부"
						label="히어로, 조건부, 필수"
						selected={!expanded}
						note="분기 2"
						toggle={
							<FieldBranchToggle
								expanded={expanded}
								label={expanded ? "히어로 분기 2개 접기" : "히어로 분기 2개 펼치기"}
								onClick={() => setExpanded(!expanded)}
							/>
						}
					/>
					{expanded ? (
						<FieldBranches>
							<FieldBranch
								name="영상"
								after="일 때"
								action={
									<Button variant="quiet" size="xs" aria-label="영상일 때 하위 필드 추가">
										<Icon icon={Plus} size="sm" />
										하위 필드 추가
									</Button>
								}
							>
								<FieldListItem>
									<FieldRow {...args} {...editing("주소")} name="주소" label="주소, 텍스트, 필수" />
								</FieldListItem>
							</FieldBranch>
							<FieldBranch
								name="매체 없음"
								after="일 때"
								action={<span className="text-ink-soft text-type-caption">비어 있음</span>}
							/>
						</FieldBranches>
					) : null}
				</FieldListItem>
				<FieldListItem>
					<FieldRow {...args} {...editing("제목")} alignToggle />
				</FieldListItem>
			</FieldList>
		);
	},
	play: async ({ canvas, userEvent }) => {
		const parent = leftOf(canvas.getByText("히어로"));
		const toggle = canvas.getByRole("button", { name: "히어로 분기 2개 펼치기" });
		await expect([rectOf(toggle).width, rectOf(toggle).height, toggle.ariaExpanded]).toEqual([28, 28, "false"]);
		// 화살표는 이름 앞에, 분기 수는 이름 뒤에 서고, 화살표가 없는 줄의 이름도 같은 선에서 시작한다.
		await expect(rectOf(toggle).right).toBeLessThanOrEqual(parent);
		await expect(leftOf(canvas.getByText("분기 2"))).toBeGreaterThan(rectOf(canvas.getByText("히어로")).right);
		await expect(leftOf(canvas.getByText("제목"))).toBe(parent);
		await userEvent.click(toggle);
		await expect(toggle.ariaExpanded).toBe("true");
		const branch = leftOf(canvas.getByRole("heading", { name: "영상일 때" }));
		const child = leftOf(canvas.getByText("주소"));
		await expect([branch - parent, child - branch]).toEqual([24, 24]);
		const title = canvas.getByRole("heading", { name: "영상일 때" });
		await expect(getComputedStyle(title).fontSize).toBe(getComputedStyle(canvas.getByText("주소")).fontSize);
	},
};

export const WithKey: Story = {
	name: "이름 뒤 키 · 좁으면 키가 먼저 줄고 숨는다",
	render: (args) => (
		<div className="flex flex-col gap-6">
			{["w-160", "w-100", "w-80"].map((width) => (
				<div key={width} className={width}>
					<FieldList>
						<FieldListItem>
							<FieldRow
								{...args}
								{...editing("대표 이미지")}
								name="대표 이미지"
								fieldKey="cover_image_for_social_preview_card"
							/>
						</FieldListItem>
					</FieldList>
				</div>
			))}
		</div>
	),
	play: async ({ canvas, canvasElement }) => {
		const keys = [...canvasElement.querySelectorAll<HTMLElement>('[data-slot="field-row-key"]')];
		const names = canvas.getAllByText("대표 이미지", { selector: "span" });
		await expect(keys.map((key) => [key.checkVisibility(), key.scrollWidth > key.clientWidth])).toEqual([
			[true, false],
			[true, true],
			[false, false],
		]);
		await expect(names.every((name) => name.scrollWidth <= name.clientWidth)).toBe(true);
	},
};

export const WithBadge: Story = {
	name: "이름 뒤 배지 · 이유는 말풍선, 눌러도 필드가 열리고 Tab은 줄 버튼만 받는다",
	render: (args) => (
		<FieldList>
			<FieldListItem>
				<FieldRow {...args} {...editing("제목")} badge={{ label: "글 제목", hint: "목록에서 글 이름으로 써요." }} />
			</FieldListItem>
		</FieldList>
	),
	play: async ({ args, canvas, userEvent }) => {
		const badge = canvas.getByText("글 제목");
		await userEvent.hover(badge);
		const hint = await screen.findByText("목록에서 글 이름으로 써요.");
		await waitFor(() => expect(hint).toBeVisible());
		await userEvent.click(badge);
		await expect(args.onOpen).toHaveBeenCalledOnce();
		const open = canvas.getByRole("button", { name: "제목, 텍스트, 필수" });
		await expect(open).toHaveFocus();
		await expect(open).toHaveAccessibleDescription("글 제목. 목록에서 글 이름으로 써요.");
		await userEvent.tab();
		await expect(canvas.getByRole("button", { name: "제목 순서 바꾸기" })).toHaveFocus();
		await userEvent.tab();
		await expect(canvas.getByRole("button", { name: "제목 더 보기" })).toHaveFocus();
	},
};

export const Moving: Story = {
	name: "끌어 옮기는 중 · 흐린 자리와 놓을 자리 선",
	render: (args) => (
		<FieldList>
			<FieldListItem dragging>
				<FieldRow {...args} />
			</FieldListItem>
			<FieldListItem drop="after">
				<FieldRow {...args} name="분류" label="분류, 텍스트, 필수" />
			</FieldListItem>
		</FieldList>
	),
	play: async ({ canvasElement }) => {
		await expect(canvasElement.querySelector('[data-slot="drop-mark"]')).toHaveAttribute("data-edge", "after");
	},
};

export const Narrow: Story = {
	name: "좁은 칸 · 긴 이름은 줄이고 종류는 남긴다",
	render: (args) => (
		<div className="w-72">
			<FieldList>
				<FieldListItem>
					<FieldRow {...args} name="검색 결과와 공유 카드에 함께 쓰는 아주 긴 제목" />
				</FieldListItem>
			</FieldList>
		</div>
	),
	play: async ({ canvasElement }) => {
		const row = canvasElement.querySelector('[data-slot="field-row"]') as HTMLElement;
		await expect(row.scrollWidth).toBeLessThanOrEqual(row.offsetWidth);
	},
};
