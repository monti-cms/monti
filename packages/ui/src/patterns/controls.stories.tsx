import type { Meta, StoryObj } from "@storybook/react-vite";
import { Settings2 } from "lucide-react";
import { useState } from "react";
import { Field, Icon, Menu, MenuItem } from "../foundation.ts";
import { PrefixInput, TagField, TagFieldAdd, ToggleButton } from "./controls.tsx";

const meta = {
	title: "Patterns/Controls",
	component: PrefixInput,
	args: { prefix: "/posts/", defaultValue: "why-i-rebuilt", "aria-label": "주소" },
} satisfies Meta<typeof PrefixInput>;
export default meta;

type Story = StoryObj<typeof meta>;

/** 앞머리가 붙은 입력칸(글 설정의 주소). */
export const Prefix: Story = {
	name: "앞머리 입력칸",
	render: (args) => (
		<div className="w-76">
			<Field label="주소">
				<PrefixInput {...args} />
			</Field>
		</div>
	),
};

function TagDemo() {
	const [items, setItems] = useState([
		{ id: "cms", label: "CMS" },
		{ id: "blog", label: "블로그" },
		{ id: "retro", label: "회고" },
	]);
	return (
		<div className="w-76">
			<Field label="태그">
				<TagField
					items={items}
					onRemove={(id) => setItems((prev) => prev.filter((item) => item.id !== id))}
					removeLabel={(label) => `${label} 빼기`}
					add={
						<Menu trigger={<TagFieldAdd>추가</TagFieldAdd>}>
							<MenuItem onClick={() => setItems((prev) => [...prev, { id: "design", label: "디자인" }])}>
								디자인
							</MenuItem>
						</Menu>
					}
				/>
			</Field>
		</div>
	);
}

/** 고른 태그 칩과 `+ 추가` 메뉴. */
export const Tags: Story = { name: "태그 칸", render: () => <TagDemo /> };

function ToggleDemo() {
	const [pressed, setPressed] = useState(true);
	return (
		<ToggleButton pressed={pressed} onClick={() => setPressed((on) => !on)}>
			<Icon icon={Settings2} />글 설정
		</ToggleButton>
	);
}

/** 패널을 여닫는 눌림 단추(글 설정 · 미리보기). */
export const Toggle: Story = { name: "눌림 단추", render: () => <ToggleDemo /> };
