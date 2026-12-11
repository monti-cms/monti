import { Box, type ScreenMode } from "@monti-cms/shared-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { fixturesOf, SCENARIOS, type Scenario } from "../fixtures/scenarios.ts";
import { PlaceholderView } from "../screens/placeholder/view.tsx";
import { collectionRows } from "./demo.tsx";
import { AdminFrameView } from "./frame-view.tsx";

/** 관리자 틀: 시나리오마다 사이드바(컬렉션 · 글 수 · 휴지통 수)와 아직 그리지 않은 화면의 자리. */
function FrameStory({ scenario, rail: startRail }: { scenario: Scenario; rail: boolean }) {
	const fixtures = fixturesOf(scenario);
	const [rail, setRail] = useState(startRail);
	const [mode, setMode] = useState<ScreenMode>("system");
	return (
		<Box height="screen">
			<AdminFrameView
				siteName={fixtures.siteName}
				collections={collectionRows(fixtures)}
				trashCount={fixtures.trash.length}
				place={{ kind: "collection", collection: "posts" }}
				rail={rail}
				onRailChange={setRail}
				screenMode={mode}
				onScreenModeChange={setMode}
			>
				<PlaceholderView title="글" note="이 화면은 아직 그리지 않았습니다." />
			</AdminFrameView>
		</Box>
	);
}

const meta = {
	title: "Screens/Frame",
	component: FrameStory,
	args: { scenario: "default", rail: false },
	argTypes: { scenario: { control: "inline-radio", options: SCENARIOS } },
} satisfies Meta<typeof FrameStory>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Extreme: Story = { args: { scenario: "extreme" } };
export const Empty: Story = { args: { scenario: "empty" } };
export const Rail: Story = { args: { rail: true } };
