// 모음 시트(Overview의 Foundations · Components · Editor · AI)가 같이 쓰는 틀. 부품 코드는 이 파일을 가져오지 않는다.
// 시트는 바뀐 곳을 갈래마다 한 장으로 견주려고 만든다: 각 부품의 스토리를 그대로 불러와 늘어놓고, 떠 있는 판은 열린 채로 둔다.
// 스토리를 불러오므로 예시 데이터는 스토리 한 곳에만 있다. play는 돌리지 않는다(한 장에서 수십 개가 초점을 다툰다).

import { composeStories, type Meta } from "@storybook/react-vite";
import { type ComponentType, type ReactNode, useState } from "react";
import { OverlayHostProvider } from "../lib/overlay-host.tsx";

export function SheetPage({ title, note, children }: { title: string; note: string; children: ReactNode }) {
	return (
		<div className="max-w-300 text-ink">
			<h1 className="text-type-title">{title}</h1>
			<p className="mt-1 mb-6 text-ink-soft">{note}</p>
			{children}
		</div>
	);
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section data-sheet-section="" className="mb-10">
			<h2 className="mt-6 mb-3 font-semibold text-ink text-type-body">{title}</h2>
			{children}
		</section>
	);
}

/** 이름표 붙은 한 칸. 부품 하나의 상태 하나를 담는다. */
function Cell({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
	return (
		<div className={`flex min-w-0 flex-col gap-1.5 ${wide ? "col-span-full" : ""}`}>
			<span className="text-ink-soft text-type-caption">{label}</span>
			<div className="min-w-0">{children}</div>
		</div>
	);
}

export const grid3 = "grid grid-cols-3 gap-x-8 gap-y-5";

const SURFACES = [
	{ surface: "frame", look: "bg-frame", name: "frame 위" },
	{ surface: "block", look: "bg-block", name: "block 위" },
	{ surface: "popover", look: "bg-popover shadow-float", name: "popover 위" },
] as const;

/** 같은 부품을 세 바탕(frame · block · popover) 위에 나란히 그린다. 바탕마다 칸 색이 바뀌므로 묻힘을 여기서 본다. */
function OnSurfaces({ children }: { children: ReactNode }) {
	return (
		<div className="grid grid-cols-3 gap-4">
			{SURFACES.map(({ surface, look, name }) => (
				<div key={surface} data-monti-surface={surface} className={`flex flex-col gap-3 rounded-block p-4 ${look}`}>
					<span className="text-ink-soft text-type-caption">{name}</span>
					{children}
				</div>
			))}
		</div>
	);
}

/**
 * 떠 있는 판을 열린 채로 담는 상자. `contain-paint`가 고정 위치의 기준이 되어 메뉴 · 대화상자가 이 상자 안에 선다.
 * 높이는 열린 판이 다 보이도록 칸마다 준다.
 */
function OverlayBox({ label, height, children }: { label: string; height: string; children: ReactNode }) {
	const [box, setBox] = useState<HTMLDivElement | null>(null);
	return (
		<Cell label={label}>
			<div ref={setBox} data-overlay-box="" className={`relative rounded-block bg-frame p-4 contain-paint ${height}`}>
				{box ? (
					<OverlayHostProvider open container={box}>
						{children}
					</OverlayHostProvider>
				) : null}
			</div>
		</Cell>
	);
}

/**
 * 스토리 파일 하나를 시트에 그리는 방식.
 * - plain: 스토리마다 한 칸, 옆으로 늘어놓는다. stack: 넓은 부품(표)이라 한 줄에 하나씩.
 * - surfaces: 세 바탕(frame · block · popover) 위에 모두 그린다. 칸 색이 바탕을 따라 바뀌는 부품.
 * - overlay: 스토리마다 상자 하나에 떠 있는 판을 열린 채로 그린다. `height`는 열린 판이 다 들어가는 상자 높이,
 *   `wide`는 판이 넓어 한 줄에 상자 하나.
 * - both: surfaces로 닫힌 모습을, `open`에 적은 스토리만 overlay로 열린 모습을 함께 그린다(한 상자에 판 여럿이 겹치지 않게).
 *   `stack`이면 닫힌 모습을 stack으로 그리고, `open`에 적은 스토리는 열린 모습으로만 그린다(처음부터 열린 판이 시트 위로 뜨지 않게).
 * - page: 화면 높이(h-dvh)를 쓰는 부품. 스토리마다 `height` 상자에 잘라 담는다.
 */
export type SheetMode =
	| { kind: "plain" }
	| { kind: "stack" }
	| { kind: "surfaces" }
	| { kind: "overlay"; height: string; wide?: boolean }
	| { kind: "both"; height: string; open: string[]; stack?: boolean }
	| { kind: "page"; height: string };

export type StoryModule = { default: Meta; __namedExportsOrder?: string[] } & Record<string, unknown>;
type SheetStory = { key: string; label: string; Story: ComponentType };

type StoryExport = { name?: string; args?: object; render?: unknown; play?: unknown };

/**
 * 파일 안 스토리를 내보낸 순서대로, 스토리의 한국어 이름(`name`)을 붙여 꺼낸다.
 * 앞 스토리와 같은 args에 play만 더한 스토리(누르고 고르는 동작 시험)는 시트에서 play를 돌리지 않아 앞 스토리와 똑같이 그려지므로 뺀다.
 */
function storiesOf(module: StoryModule): SheetStory[] {
	const composed = composeStories(module as never) as Record<string, ComponentType>;
	const order = module.__namedExportsOrder ?? Object.keys(composed);
	const seenArgs = new Set<object | undefined>();
	return order
		.filter((key) => key in composed)
		.filter((key) => {
			const story = module[key] as StoryExport;
			const sameLook = Boolean(story.play) && !story.render && seenArgs.has(story.args);
			seenArgs.add(story.args);
			return !sameLook;
		})
		.map((key) => ({
			key,
			label: (module[key] as StoryExport).name ?? key,
			Story: composed[key] as ComponentType,
		}));
}

/** 제목에서 갈래 다음 마디가 `order`의 몇 번째인지. 적히지 않은 마디는 맨 뒤다. */
function rankOf(title: string, prefix: string, order: readonly string[]): number {
	const rank = order.indexOf(title.slice(prefix.length).split("/")[0] ?? "");
	return rank === -1 ? order.length : rank;
}

/**
 * 제목이 `prefix`로 시작하는 스토리 파일만 한 장에 늘어놓는다. 차례는 `order`(사이드바 차례), 같은 자리 안에서는 제목 순.
 * `modes`에 없는 파일은 plain.
 */
export function StorySheet({
	modules,
	modes,
	prefix,
	order,
}: {
	modules: Record<string, StoryModule>;
	modes: Record<string, SheetMode>;
	prefix: string;
	order: readonly string[];
}) {
	const files = Object.entries(modules)
		.map(([path, module]) => ({
			name: path.split("/").at(-1)?.replace(".stories.tsx", "") ?? path,
			title: module.default.title ?? "",
			module,
		}))
		.filter(({ title }) => title.startsWith(prefix))
		.sort((a, b) => rankOf(a.title, prefix, order) - rankOf(b.title, prefix, order) || a.title.localeCompare(b.title));
	return (
		<>
			{files.map((file) => (
				<Section key={file.name} title={file.title}>
					<StoryFile stories={storiesOf(file.module)} mode={modes[file.name] ?? { kind: "plain" }} />
				</Section>
			))}
		</>
	);
}

function StoryFile({ stories, mode }: { stories: SheetStory[]; mode: SheetMode }) {
	const cells = (wrap: (Story: ComponentType) => ReactNode, shown = stories) =>
		shown.map(({ key, label, Story }) => (
			<Cell key={key} label={label}>
				{wrap(Story)}
			</Cell>
		));
	if (mode.kind === "plain")
		return (
			<div className="flex flex-wrap items-start gap-x-8 gap-y-5">
				{cells((Story) => (
					<Story />
				))}
			</div>
		);
	if (mode.kind === "stack")
		return (
			<div className="flex flex-col gap-5">
				{cells((Story) => (
					<Story />
				))}
			</div>
		);
	if (mode.kind === "page") {
		const height = mode.height;
		return (
			<div className="flex flex-col gap-5">
				{cells((Story) => (
					<div className={`flex flex-col overflow-hidden rounded-block contain-paint *:max-h-full ${height}`}>
						<Story />
					</div>
				))}
			</div>
		);
	}
	const surfaces = (
		<OnSurfaces>
			{cells((Story) => (
				<Story />
			))}
		</OnSurfaces>
	);
	if (mode.kind === "surfaces") return surfaces;
	const open = mode.kind === "both" ? stories.filter(({ key }) => mode.open.includes(key)) : stories;
	const overlays = (
		<div className={`grid gap-x-8 gap-y-5 ${mode.kind === "overlay" && mode.wide ? "grid-cols-1" : "grid-cols-2"}`}>
			{open.map(({ key, label, Story }) => (
				<OverlayBox key={key} label={`${label} · 열림`} height={mode.height}>
					<Story />
				</OverlayBox>
			))}
		</div>
	);
	if (mode.kind === "overlay") return overlays;
	const closed = mode.stack ? (
		<div className="flex flex-col gap-5">
			{cells(
				(Story) => (
					<Story />
				),
				stories.filter(({ key }) => !mode.open.includes(key)),
			)}
		</div>
	) : (
		surfaces
	);
	return (
		<div className="flex flex-col gap-5">
			{closed}
			{overlays}
		</div>
	);
}
