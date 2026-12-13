import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef } from "react";
import { Button } from "../components/ui/button.tsx";
import { MontiActor, type MontiActorHandle } from "./monti-actor.tsx";

const meta = {
	title: "Primitives/MontiActor",
	component: MontiActor,
	args: { pose: "melted", size: "xl", label: "녹아 있는 Monti" },
} satisfies Meta<typeof MontiActor>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Melted: Story = { name: "녹은 채로 숨 쉬기" };

export const MeltTransition: Story = {
	name: "녹아내리기",
	args: { pose: "melt", size: "xl" },
};

function InteractiveDemo() {
	const actorRef = useRef<MontiActorHandle>(null);
	return (
		<div className="flex flex-col items-center gap-5 py-6">
			<MontiActor ref={actorRef} pose="standing" size="xl" label="상호작용 Monti" />
			<div className="flex flex-wrap justify-center gap-2">
				<Button variant="secondary" size="sm" onClick={() => actorRef.current?.cover(true)}>
					눈 감기
				</Button>
				<Button
					variant="secondary"
					size="sm"
					onClick={() => {
						actorRef.current?.cover(true);
						actorRef.current?.peek(true);
					}}
				>
					한쪽 눈 엿보기
				</Button>
				<Button variant="secondary" size="sm" onClick={() => actorRef.current?.react("ok")}>
					성공 웃음
				</Button>
				<Button variant="secondary" size="sm" onClick={() => actorRef.current?.react("fail")}>
					실패(녹았다 복구)
				</Button>
				<Button variant="secondary" size="sm" onClick={() => actorRef.current?.react("melt")}>
					녹기만 하기
				</Button>
				<Button variant="secondary" size="sm" onClick={() => actorRef.current?.recover()}>
					다시 일어나기
				</Button>
				<Button variant="quiet" size="sm" onClick={() => actorRef.current?.reset()}>
					처음으로
				</Button>
			</div>
		</div>
	);
}

export const Interactive: Story = {
	name: "상태 제어",
	render: () => <InteractiveDemo />,
};
