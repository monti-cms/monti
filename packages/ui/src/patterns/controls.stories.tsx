import type { Meta, StoryObj } from "@storybook/react-vite";
import { Settings2 } from "lucide-react";
import { useState } from "react";
import { Icon } from "../foundation.ts";
import { ToggleButton } from "./controls.tsx";

const meta = {
	title: "Components/Actions/ToggleButton",
	component: ToggleButton,
	args: { pressed: true },
} satisfies Meta<typeof ToggleButton>;
export default meta;

type Story = StoryObj<typeof meta>;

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
