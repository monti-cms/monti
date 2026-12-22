import type { Meta, StoryObj } from "@storybook/react-vite";
import { Wand2 } from "lucide-react";
import { useRef } from "react";
import { expect, fn, waitFor } from "storybook/test";
import { ActionInput } from "../../primitives/action-input.tsx";
import { Input } from "./input.tsx";

const meta = {
	title: "Components/Forms/Input",
	component: Input,
	args: { "aria-label": "사이트 이름", placeholder: "글 찾기", size: "md" },
	decorators: [(Story) => <div className="max-w-65">{Story()}</div>],
} satisfies Meta<typeof Input>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
	name: "기본",
	play: async ({ canvas, userEvent }) => {
		const input = canvas.getByRole("textbox", { name: "사이트 이름" });
		await userEvent.type(input, "Monti");
		await expect(input).toHaveValue("Monti");
	},
};

export const Sizes: Story = {
	name: "크기",
	render: (args) => (
		<div className="flex flex-col gap-3">
			<Input {...args} size="sm" defaultValue="sm 28px" />
			<Input {...args} size="md" defaultValue="md 32px" />
		</div>
	),
};

export const States: Story = {
	name: "상태",
	render: (args) => (
		<div className="flex flex-col gap-3">
			<Input {...args} aria-invalid defaultValue="post-" />
			<Input {...args} disabled defaultValue="꺼진 칸" />
		</div>
	),
};

/** 칸 안 오른쪽에 아이콘 버튼 하나(`ActionInput`). 비밀 값 칸의 보기 버튼과 같은 자리이고, 말풍선이 이름을 보인다. */
const onMakeSlug = fn();

export const WithAction: Story = {
	name: "칸 안 버튼 · ActionInput",
	render: function Render() {
		const ref = useRef<HTMLInputElement>(null);
		return (
			<div className="flex flex-col gap-3">
				<ActionInput
					ref={ref}
					aria-label="주소"
					defaultValue="api-key"
					action={{
						icon: Wand2,
						label: "제목으로 만들기",
						onClick: () => {
							onMakeSlug();
							ref.current?.select();
						},
					}}
				/>
				<ActionInput
					aria-label="꺼진 버튼"
					defaultValue="api-key"
					action={{ icon: Wand2, label: "제목으로 만들기", onClick: fn(), disabled: true }}
				/>
				<ActionInput
					aria-label="꺼진 칸"
					disabled
					defaultValue="api-key"
					action={{ icon: Wand2, label: "제목으로 만들기", onClick: fn() }}
				/>
			</div>
		);
	},
	play: async ({ canvas, userEvent }) => {
		onMakeSlug.mockClear();
		const input = canvas.getByRole("textbox", { name: "주소" }) as HTMLInputElement;
		const [button] = canvas.getAllByRole("button", { name: "제목으로 만들기" });
		if (!button) throw new Error("버튼이 없다");
		// 버튼은 칸 안 오른쪽 끝에서 아이콘 가운데가 16px 안쪽에 선다.
		const group = input.closest('[data-slot="input-group"]') as HTMLElement;
		const box = button.getBoundingClientRect();
		await expect(Math.round(group.getBoundingClientRect().right - (box.left + box.width / 2))).toBe(16);
		await expect(box.height).toBe(24);
		await userEvent.hover(button);
		await waitFor(() =>
			expect(document.querySelector('[data-slot="tooltip-content"]')).toHaveTextContent("제목으로 만들기"),
		);
		await userEvent.click(button);
		await expect(onMakeSlug).toHaveBeenCalledOnce();
		// `ref`는 안의 입력칸을 가리켜 `select()`가 듣는다.
		await expect([input.selectionStart, input.selectionEnd]).toEqual([0, "api-key".length]);
		// 버튼만 꺼지면 칸은 흐려지지 않고 버튼만 흐려진다.
		const offInput = canvas.getByRole("textbox", { name: "꺼진 버튼" });
		const offGroup = offInput.closest('[data-slot="input-group"]') as HTMLElement;
		await expect(getComputedStyle(offGroup).opacity).toBe("1");
		await expect(offInput).toBeEnabled();
		const offButton = offGroup.querySelector("button") as HTMLElement;
		await expect(getComputedStyle(offButton).opacity).toBe("0.4");
		// 칸이 꺼지면 값은 흐린 글자색으로 읽히고 버튼만 40%로 흐려진다.
		const disabledGroup = canvas.getByRole("textbox", { name: "꺼진 칸" }).closest('[data-slot="input-group"]');
		await expect(getComputedStyle(disabledGroup as HTMLElement).opacity).toBe("1");
		await expect(getComputedStyle(disabledGroup?.querySelector("button") as HTMLElement).opacity).toBe("0.4");
	},
};
