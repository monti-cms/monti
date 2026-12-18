import type { Meta, StoryObj } from "@storybook/react-vite";
import { MontiEyes, MontiLogo } from "./brand.tsx";

const meta = {
	title: "Foundations/Brand",
	component: MontiLogo,
	args: { size: "md", label: "Monti" },
} satisfies Meta<typeof MontiLogo>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

export const Sizes: Story = {
	name: "크기",
	render: () => (
		<div className="flex items-end gap-6">
			<MontiLogo size="sm" />
			<MontiLogo size="md" />
			<MontiLogo size="lg" />
		</div>
	),
};

export const Eyes: Story = {
	name: "눈",
	render: () => (
		<div className="flex items-end gap-6">
			<MontiEyes size="sm" />
			<MontiEyes size="md" />
			<MontiEyes size="lg" />
		</div>
	),
};

const FULL_STATES = ["idle", "working", "result", "done", "problem", "empty", "search", "dizzy", "puddle"] as const;
const EYES_STATES = ["idle", "working", "result", "done", "problem"] as const;

/** 움직임을 줄였거나 불러오는 동안 서는 멈춘 그림. 발 아래 선이 모든 자세에서 같은 높이다. */
export const Stills: Story = {
	name: "멈춘 자세",
	render: () => (
		<div className="flex flex-col gap-10 p-6">
			<div className="flex flex-wrap items-end gap-12">
				{FULL_STATES.map((state) => (
					<figure key={state} className="m-0 flex flex-col items-center gap-3">
						<MontiLogo size="lg" state={state} />
						<figcaption className="text-ink-soft text-type-caption">{state}</figcaption>
					</figure>
				))}
			</div>
			<div className="flex flex-wrap items-end gap-6">
				{EYES_STATES.map((state) => (
					<figure key={state} className="m-0 flex flex-col items-center gap-2">
						<MontiEyes size="lg" state={state} />
						<figcaption className="text-ink-soft text-type-caption">{state}</figcaption>
					</figure>
				))}
			</div>
		</div>
	),
};
