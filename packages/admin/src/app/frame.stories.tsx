import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { conversationOf } from "../fixtures/conversation.ts";
import { fixturesOf, SCENARIOS, type Scenario } from "../fixtures/scenarios.ts";
import { TrashView } from "../screens/trash/view.tsx";
import { AiDockProvider, useAiDock } from "./ai-context.tsx";
import { AiDock, AiLauncher } from "./ai-dock.tsx";
import { collectionRows } from "./demo.tsx";
import { AdminFrameView, type Place, type ScreenMode } from "./frame-view.tsx";

/** 바깥 틀: 왼쪽 작업 칸(사이드바 틀)과, 열려 있으면 오른쪽 끝의 Monti AI 칸. */
function Workspace({ scenario }: { scenario: Scenario }) {
	const fixtures = fixturesOf(scenario);
	const ai = useAiDock();
	const [place, setPlace] = useState<Place>({ kind: "trash" });
	const [mode, setMode] = useState<ScreenMode>("system");
	return (
		<div className="flex h-screen bg-surface-0 font-sans text-ink">
			<div className="flex min-w-0 flex-1 flex-col overflow-hidden">
				<AdminFrameView
					siteName={fixtures.siteName}
					collections={collectionRows(fixtures)}
					mediaCount={fixtures.media.length}
					trashCount={fixtures.trash.length}
					place={place}
					onNavigate={setPlace}
					screenMode={mode}
					onScreenModeChange={setMode}
				>
					<TrashView
						items={fixtures.trash}
						selected={new Set()}
						onSelectedChange={() => {}}
						onRestore={() => {}}
						onDeleteForever={() => {}}
						onEmptyTrash={() => {}}
						headerEnd={<AiLauncher />}
					/>
				</AdminFrameView>
			</div>
			{ai.open ? (
				<div className="h-full flex-none py-3 pe-3">
					<AiDock />
				</div>
			) : null}
		</div>
	);
}

/** 관리자 틀: 시나리오마다 사이드바(컬렉션 · 폴더 · 글 수 · 휴지통 수)와 그 안의 휴지통 화면, 오른쪽 Monti AI 칸. */
function FrameStory({ scenario, aiOpen }: { scenario: Scenario; aiOpen: boolean }) {
	return (
		<AiDockProvider key={`${scenario}:${aiOpen}`} script={conversationOf(scenario)} defaultOpen={aiOpen}>
			<Workspace scenario={scenario} />
		</AiDockProvider>
	);
}

const meta = {
	title: "Screens/Frame",
	component: FrameStory,
	args: { scenario: "default", aiOpen: false },
	argTypes: { scenario: { control: "inline-radio", options: SCENARIOS } },
} satisfies Meta<typeof FrameStory>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { name: "기본" };
export const AiOpen: Story = { name: "Monti AI 열림", args: { aiOpen: true } };
export const Extreme: Story = { name: "극단", args: { scenario: "extreme" } };
export const Empty: Story = { name: "빈 사이트", args: { scenario: "empty", aiOpen: true } };
