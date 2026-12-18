import { EmptyState, MontiMotion, PageHeader, PageShell, StatusBar } from "@monti-cms/ui";
import { useFrameControls } from "./admin-frame.tsx";

// 아직 만들지 않은 화면의 자리 표시.

export function PagePlaceholder({ title }: { title: string }) {
	const frame = useFrameControls();
	return (
		<PageShell statusBar={<StatusBar assistant={frame.aiLauncher} />} header={<PageHeader title={title} />}>
			<div className="flex flex-1 items-center justify-center py-20">
				<EmptyState
					illustration={<MontiMotion state="puddle" size="xl" />}
					title="준비 중"
					description="곧 만나볼 수 있어요."
				/>
			</div>
		</PageShell>
	);
}

export function StandalonePlaceholder({ title }: { title: string }) {
	return (
		<div className="flex flex-1 items-center justify-center py-20">
			<EmptyState
				illustration={<MontiMotion state="puddle" size="xl" />}
				title={title}
				description="곧 만나볼 수 있어요."
			/>
		</div>
	);
}
