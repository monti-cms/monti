import type { Meta, StoryObj } from "@storybook/react-vite";
import { Line } from "../stories/kit.tsx";
import { formatShortcut, Shortcut } from "./shortcut.tsx";

const meta = {
	title: "Status/Shortcut",
	component: Shortcut,
	args: { keys: ["mod", "shift", "D"] },
} satisfies Meta<typeof Shortcut>;
export default meta;
type Story = StoryObj<typeof meta>;

/** 이 시스템의 표기(Mac은 ⇧⌘D, 다른 곳은 Ctrl+Shift+D). */
export const Default: Story = {};

/** 두 표기를 나란히(formatShortcut). */
export const BothSystems: Story = {
	render: () => (
		<Line>
			{[["mod", "S"], ["mod", "shift", "D"], ["Delete"], ["alt", "ArrowUp"]].map((keys) => (
				<span key={keys.join("+")} className="mt-text-caption">
					{formatShortcut(keys, true)} · {formatShortcut(keys, false)}
				</span>
			))}
		</Line>
	),
};
