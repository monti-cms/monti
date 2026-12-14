import { Banner, Button, ContextMenu, EmptyState, MontiActor } from "@monti-cms/ui";
import type { ReactNode } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { CanvasContextItems, type CanvasMenuActions } from "./list-menus.tsx";

/** 목록을 불러오는 중. */
export function ListLoading() {
	const m = useMessages();
	return (
		<output
			data-slot="list-loading"
			className="flex animate-delayed-reveal items-center justify-center py-20 text-label text-type-menu"
		>
			{m.list.loading}
		</output>
	);
}

/** 목록을 불러오지 못했을 때의 오류 띠와 다시 시도 버튼. */
export function ListLoadError({ onRetry }: { onRetry: () => void }) {
	const m = useMessages();
	return (
		<div className="py-6">
			<Banner tone="error">
				<div className="flex items-center justify-between gap-3">
					<span>{m.list.loadErrorTitle}</span>
					<Button variant="secondary" size="sm" onClick={onRetry}>
						{m.list.retry}
					</Button>
				</div>
			</Banner>
		</div>
	);
}

/** 빈 화면 캔버스. 우클릭하면 새 항목·새 폴더 메뉴가 열린다. */
export function ListEmptyCanvas({
	canvasActions,
	children,
}: {
	canvasActions: CanvasMenuActions;
	children: ReactNode;
}) {
	return (
		<ContextMenu
			trigger={
				<div data-slot="list-empty-canvas" className="flex min-h-60 flex-1 items-center justify-center py-20">
					{children}
				</div>
			}
		>
			<CanvasContextItems {...canvasActions} />
		</ContextMenu>
	);
}

/** 컬렉션에 항목이 하나도 없을 때. */
export function ListEmptyCollection({ collectionLabel, onCreate }: { collectionLabel: string; onCreate: () => void }) {
	const m = useMessages();
	return (
		<EmptyState
			illustration={<MontiActor pose="melted" size="xl" />}
			ground={false}
			title={m.list.empty.title}
			description={m.list.empty.description}
			action={
				<Button variant="primary" size="lg" onClick={onCreate}>
					{m.list.createItem(collectionLabel)}
				</Button>
			}
		/>
	);
}

/** 검색·필터에 맞는 항목이 없을 때. */
export function ListNoMatch({ onClear }: { onClear: () => void }) {
	const m = useMessages();
	return (
		<EmptyState
			illustration={<MontiActor pose="melted" size="xl" />}
			ground={false}
			title={m.list.noMatch.title}
			description={m.list.noMatch.description}
			action={
				<Button variant="secondary" onClick={onClear}>
					{m.list.noMatch.clear}
				</Button>
			}
		/>
	);
}
