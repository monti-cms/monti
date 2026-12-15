import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";
import { SecretInput } from "../../primitives/secret-input.tsx";
import { AiMark } from "./ai-mark.tsx";
import { Checkbox } from "./checkbox.tsx";
import { Field } from "./field.tsx";
import { Input } from "./input.tsx";
import { MultiSelect } from "./multi-select.tsx";
import { Radio, RadioGroup } from "./radio-group.tsx";
import { Select } from "./select.tsx";
import { Switch } from "./switch.tsx";
import { Textarea } from "./textarea.tsx";

const meta = {
	title: "Components/AiMark",
	component: AiMark,
} satisfies Meta<typeof AiMark>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

/** AI가 제안한 값은 어느 부품이든 이름 옆의 한 고리로만 알린다. 값 글자와 켜진 색은 사람이 넣은 값과 같다. */
export const Everywhere: Story = {
	name: "서는 자리",
	render: () => (
		<div className="flex w-65 flex-col gap-5">
			<Field label="사이트 이름" ai>
				<Input defaultValue="example.dev" />
			</Field>
			<Field label="요약" ai>
				<Textarea defaultValue="관리 화면에서 API 키를 넣는 길을 안내한다." />
			</Field>
			<Field label="폴더" ai>
				<Select aria-label="폴더" defaultValue="guide" options={[{ value: "guide", label: "안내" }]} />
			</Field>
			<Field label="태그" ai>
				<MultiSelect
					aria-label="태그"
					options={[
						{ value: "review", label: "리뷰" },
						{ value: "translate", label: "번역" },
					]}
					value={["review", "translate"]}
					onValueChange={() => undefined}
				/>
			</Field>
			<Field label="API 키" ai>
				<SecretInput defaultValue="sk-monti-1234" />
			</Field>
			<Checkbox label="공개" ai defaultChecked />
			<Switch label="목록에 숨기기" ai defaultChecked />
			<RadioGroup aria-label="주소에 언어 표시" defaultValue="always">
				<Radio value="translated" label="번역만" />
				<Radio value="always" label="항상" ai />
			</RadioGroup>
		</div>
	),
	play: async ({ canvas }) => {
		// 고리는 컨트롤의 이름에 섞이지 않고 설명으로 읽힌다.
		const marked = [
			canvas.getByRole("textbox", { name: "사이트 이름" }),
			canvas.getByRole("textbox", { name: "요약" }),
			canvas.getByRole("combobox", { name: "폴더" }),
			canvas.getByRole("combobox", { name: "태그" }),
			canvas.getByLabelText("API 키"),
			canvas.getByRole("checkbox", { name: "공개" }),
			canvas.getByRole("switch", { name: "목록에 숨기기" }),
			canvas.getByRole("radio", { name: "항상" }),
		];
		for (const control of marked) await expect(control).toHaveAccessibleDescription("Monti가 제안한 값");
		await expect(canvas.getByRole("radio", { name: "번역만" })).not.toHaveAccessibleDescription();
	},
};
