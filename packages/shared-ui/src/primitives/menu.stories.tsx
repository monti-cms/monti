import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Copy, Document, Folder, Launch, OverflowMenuHorizontal, TrashCan } from "../icons.ts";
import { Button } from "./button.tsx";
import { Caret } from "./caret.tsx";
import { IconButton } from "./icon-button.tsx";
import {
	DropdownMenu,
	MenuCheckboxItem,
	MenuGroup,
	MenuItem,
	MenuRadioGroup,
	MenuRadioItem,
	MenuSeparator,
	MenuSub,
} from "./menu.tsx";
import { TextButton } from "./text-button.tsx";

const meta = {
	title: "Menus/DropdownMenu",
	component: DropdownMenu,
	parameters: { layout: "fullscreen" },
	args: {
		open: true,
		trigger: (
			<IconButton label="더 보기">
				<OverflowMenuHorizontal />
			</IconButton>
		),
		children: null,
	},
} satisfies Meta<typeof DropdownMenu>;
export default meta;
type Story = StoryObj<typeof meta>;

const ACTIONS = (
	<>
		<MenuItem icon={<Document />}>열기</MenuItem>
		<MenuItem icon={<Launch />}>새 탭에서 열기</MenuItem>
		<MenuItem icon={<Copy />} shortcut={["mod", "D"]}>
			복제
		</MenuItem>
		<MenuSub icon={<Folder />} label="폴더로" value="블로그">
			<MenuItem>블로그</MenuItem>
			<MenuItem>공지</MenuItem>
		</MenuSub>
		<MenuSeparator />
		<MenuItem icon={<TrashCan />} variant="danger" shortcut={["Delete"]}>
			휴지통으로
		</MenuItem>
	</>
);

/** 행 메뉴: 아이콘, 단축키 열, 둘째 단계 ›와 지금 값, 구분선 뒤의 위험한 행. */
export const Default: Story = { args: { children: ACTIONS } };

/** 닫힌 채: 여는 버튼의 쉼 · 가리킴 · 포커스 · 누름은 버튼 스토리와 같다. */
export const Closed: Story = { args: { open: undefined, children: ACTIONS } };

/** 가리킨 행(키보드로 첫 행에 온 상태). */
export const HighlightedRow: Story = {
	args: { children: ACTIONS },
	play: async () => {
		await new Promise((resolve) => setTimeout(resolve, 200));
		document
			.querySelector<HTMLElement>(".mt-menu")
			?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
	},
};

/** 둘째 단계가 열린 행은 `bg-selected`이고, 둘째 카드는 4px 떨어져 첫 행이 그 행과 같은 높이에 선다. */
export const SecondLevel: Story = {
	args: { children: ACTIONS },
	play: async () => {
		await new Promise((resolve) => setTimeout(resolve, 200));
		const sub = [...document.querySelectorAll<HTMLElement>(".mt-menu-row")].find((row) =>
			row.textContent?.includes("폴더로"),
		);
		sub?.focus();
		sub?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
	},
};

/** 값 하나를 고른다: 지금 값의 끝에 ✓, 고르면 닫힌다. */
export const PickOne: Story = {
	render: function Render(args) {
		const [order, setOrder] = useState("updated");
		return (
			<DropdownMenu
				{...args}
				trigger={
					<TextButton>
						정렬
						<Caret />
					</TextButton>
				}
			>
				<MenuRadioGroup value={order} onValueChange={setOrder}>
					<MenuRadioItem value="updated">최근 수정</MenuRadioItem>
					<MenuRadioItem value="created">만든 날</MenuRadioItem>
					<MenuRadioItem value="title">제목</MenuRadioItem>
				</MenuRadioGroup>
			</DropdownMenu>
		);
	},
};

/** 켜고 끄는 행(앞의 체크 상자), 일부만 가진 값은 – 와 흐린 n/N. 눌러도 메뉴는 열려 있다. */
export const CheckBoxes: Story = {
	render: function Render(args) {
		const [tags, setTags] = useState<Record<string, boolean>>({ 안내: true, 공지: false, 릴리스: false });
		return (
			<DropdownMenu {...args} trigger={<Button variant="secondary">태그</Button>}>
				<MenuGroup label="태그">
					{Object.entries(tags).map(([tag, on]) => (
						<MenuCheckboxItem key={tag} checked={on} onCheckedChange={(next) => setTags({ ...tags, [tag]: next })}>
							{tag}
						</MenuCheckboxItem>
					))}
					<MenuCheckboxItem checked={false} mixed value="1/2" onCheckedChange={() => {}}>
						일부 글에만 있음
					</MenuCheckboxItem>
				</MenuGroup>
			</DropdownMenu>
		);
	},
};

/** 둘째 줄이 있는 행: 두 줄 높이, 위아래 7px, 아이콘은 이름 줄 옆. */
export const Captions: Story = {
	args: {
		children: (
			<>
				<MenuItem icon={<Document />} caption="발행일 2026. 10. 01 그대로">
					발행하기
				</MenuItem>
				<MenuItem icon={<Document />} caption="발행일 2026. 12. 11">
					오늘 날짜로 다시 발행
				</MenuItem>
			</>
		),
	},
};

/** 긴 이름은 자르지 않고 줄을 바꾼다(카드는 320px까지). 끝의 값만 "…"로 잘린다. */
export const LongLabels: Story = {
	args: {
		children: (
			<>
				<MenuItem icon={<Document />}>모든 언어 버전의 발행 상태를 초안으로 되돌리고 링크를 끊기</MenuItem>
				<MenuSub icon={<Folder />} label="폴더로" value="2026년 상반기 제품 출시 공지 모음">
					<MenuItem>2026년 상반기 제품 출시 공지 모음</MenuItem>
				</MenuSub>
				<MenuItem icon={<Copy />} shortcut={["mod", "alt", "shift", "D"]}>
					복제해서 새 초안으로 열기
				</MenuItem>
			</>
		),
	},
};

/** 항목이 많으면 카드가 창 안에서 줄고 안에서 스크롤된다. */
export const ManyItems: Story = {
	args: {
		children: (
			<MenuGroup label="폴더">
				{Array.from({ length: 40 }, (_, index) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: 고정된 예시 목록.
					<MenuItem key={index} icon={<Folder />}>
						폴더 {index + 1}
					</MenuItem>
				))}
			</MenuGroup>
		),
	},
};

/** 빈 메뉴: 행이 없으면 메뉴를 두지 않는다(여는 것을 숨긴다). 이 스토리는 카드만 보여 주는 끝 사례다. */
export const Empty: Story = { args: { children: null } };
