import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { fn } from "storybook/test";
import { Button } from "../components/ui/button.tsx";
import { withMotion } from "../stories/reduced-motion.ts";
import type { MontiEyesState } from "./brand.tsx";
import { MontiMotion, type MontiMotionState, ThinkingIndicator } from "./monti-motion.tsx";

const LOOPS: MontiEyesState[] = ["idle", "working", "problem"];
const ONCE: MontiEyesState[] = ["result", "done"];
/** 빈 화면에만 서는 전신 자세. 눈 배지는 없다. */
const SCREENS: MontiMotionState[] = ["empty", "search", "dizzy", "puddle"];

const meta = {
	title: "Foundations/MontiMotion",
	beforeEach: withMotion,
	component: MontiMotion,
	subcomponents: { ThinkingIndicator },
	args: { state: "idle", variant: "logo", size: "lg", label: "Monti", onComplete: fn() },
	argTypes: { state: { control: "select", options: [...LOOPS, ...ONCE, ...SCREENS] } },
} satisfies Meta<typeof MontiMotion>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };

function Grid({ variant, states }: { variant: "logo" | "eyes"; states: MontiEyesState[] }) {
	return (
		<div className="flex flex-wrap items-end gap-12">
			{states.map((state) => (
				<figure key={state} className="m-0 flex flex-col items-center gap-3">
					{variant === "eyes" ? (
						<MontiMotion variant="eyes" state={state} size="lg" />
					) : (
						<MontiMotion state={state} size="lg" />
					)}
					<figcaption className="text-ink-soft text-type-caption">{state}</figcaption>
				</figure>
			))}
		</div>
	);
}

export const Looping: Story = {
	name: "되풀이 상태",
	render: () => (
		<div className="flex flex-col gap-8">
			<Grid variant="logo" states={LOOPS} />
			<Grid variant="eyes" states={LOOPS} />
		</div>
	),
};

/** 한 번 노는 상태는 마지막 장면에 멈춘다. 다시 보려면 누른다. */
function Replay({ variant }: { variant: "logo" | "eyes" }) {
	const [round, setRound] = useState(0);
	return (
		<div className="flex flex-col items-start gap-3">
			<Grid key={round} variant={variant} states={ONCE} />
			<Button variant="secondary" size="sm" onClick={() => setRound((n) => n + 1)}>
				다시 보기
			</Button>
		</div>
	);
}

export const Once: Story = {
	name: "한 번 노는 상태",
	render: () => (
		<div className="flex flex-col gap-8">
			<Replay variant="logo" />
			<Replay variant="eyes" />
		</div>
	),
};

export const Sizes: Story = {
	name: "크기",
	render: () => (
		<div className="flex items-end gap-6">
			<MontiMotion state="idle" size="sm" />
			<MontiMotion state="idle" size="md" />
			<MontiMotion state="idle" size="lg" />
			<MontiMotion variant="eyes" state="idle" size="sm" />
			<MontiMotion variant="eyes" state="idle" size="md" />
			<MontiMotion variant="eyes" state="idle" size="lg" />
		</div>
	),
};

export const Screens: Story = {
	name: "빈 화면 자세",
	render: () => (
		<div className="flex flex-wrap items-end gap-16 p-6">
			{SCREENS.map((state) => (
				<figure key={state} className="m-0 flex flex-col items-center gap-3">
					<MontiMotion state={state} size="xl" />
					<figcaption className="text-ink-soft text-type-caption">{state}</figcaption>
				</figure>
			))}
		</div>
	),
};

export const Thinking: Story = {
	name: "생각하는 중 알약",
	render: () => <ThinkingIndicator label="생각하는 중" />,
};
