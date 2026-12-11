import type { Meta, StoryObj } from "@storybook/react-vite";
import { Checkbox, RadioGroup, Switch } from "../primitives/choice.tsx";
import { Segmented } from "../primitives/segmented.tsx";
import { PSEUDO, Sheet, StateRow } from "../stories/kit.tsx";

/** 고르는 무리 전부를 상태마다 한 장에: 스크린숏 시트용. */
const meta = { title: "Overview/Choices", parameters: PSEUDO } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const COLUMNS = ["rest", "hover", "focus-visible", "pressed", "disabled"];
const SEGMENTS = [
	{ value: "same", label: "모두 같음" },
	{ value: "each", label: "언어마다" },
];

export const Overview: Story = {
	render: () => (
		<Sheet columns={COLUMNS}>
			<StateRow name="Checkbox off" render={(disabled) => <Checkbox label="보이기" disabled={disabled} />} />
			<StateRow
				name="Checkbox on"
				render={(disabled) => <Checkbox label="보이기" defaultChecked disabled={disabled} />}
			/>
			<StateRow
				name="Checkbox mixed"
				render={(disabled) => <Checkbox label="보이기" indeterminate disabled={disabled} />}
			/>
			<StateRow name="Checkbox error" render={(disabled) => <Checkbox label="보이기" invalid disabled={disabled} />} />
			<StateRow
				name="Checkbox read-only"
				render={(disabled) => <Checkbox label="적용함" readOnly defaultChecked disabled={disabled} />}
			/>
			<StateRow
				name="Radio"
				render={(disabled) => (
					<RadioGroup
						aria-label="처리"
						height="sm"
						disabled={disabled}
						defaultValue="a"
						items={[
							{ value: "a", label: "옮기기" },
							{ value: "b", label: "비우기" },
						]}
					/>
				)}
			/>
			<StateRow name="Switch off" render={(disabled) => <Switch label="폴더 사용" disabled={disabled} />} />
			<StateRow
				name="Switch on"
				render={(disabled) => <Switch label="폴더 사용" defaultChecked disabled={disabled} />}
			/>
			<StateRow
				name="Segmented md"
				render={(disabled) => (
					<Segmented
						label="값"
						width="fit"
						items={SEGMENTS}
						value="same"
						onValueChange={() => {}}
						disabled={disabled}
					/>
				)}
			/>
			<StateRow
				name="Segmented sm"
				render={(disabled) => (
					<Segmented
						label="값"
						size="sm"
						width="fit"
						items={SEGMENTS}
						value="same"
						onValueChange={() => {}}
						disabled={disabled}
					/>
				)}
			/>
			<StateRow
				name="Segmented · 고른 것 없음"
				render={(disabled) => (
					<Segmented
						label="값"
						width="fit"
						items={SEGMENTS}
						value={null}
						onValueChange={() => {}}
						disabled={disabled}
					/>
				)}
			/>
		</Sheet>
	),
};
