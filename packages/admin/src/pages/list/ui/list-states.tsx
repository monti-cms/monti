import { Banner, Button, ContextMenu, EmptyState, Icon, Menu, MenuItem, MontiMotion, PageCanvas } from "@monti-cms/ui";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import type { ListingView } from "../../../entities/folder/model/listing.ts";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { CanvasCreateItems, type CanvasMenuActions } from "./list-menus.tsx";

/** 목록을 불러오는 중. */
export function ListLoading() {
	const m = useMessages();
	return (
		<output
			data-slot="list-loading"
			className="flex animate-delayed-reveal items-center justify-center py-20 text-ink-soft text-type-menu"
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
				<PageCanvas>
					<div data-slot="list-empty-canvas" className="flex min-h-60 flex-1 items-center justify-center py-20">
						{children}
					</div>
				</PageCanvas>
			}
		>
			<CanvasCreateItems kind="context" {...canvasActions} />
		</ContextMenu>
	);
}

/** 컬렉션에 항목이 하나도 없을 때. */
export function ListEmptyCollection({
	collectionLabel,
	templates,
	onCreate,
}: {
	collectionLabel: string;
	templates: readonly { id: string; name: string }[];
	onCreate: (templateId?: string) => void;
}) {
	const m = useMessages();
	return (
		<EmptyState
			illustration={<MontiMotion state="empty" size="xl" />}
			title={m.list.empty.title}
			description={m.list.empty.description}
			action={
				<>
					<Button variant="brand" onClick={() => onCreate()}>
						{m.list.createItem(collectionLabel)}
					</Button>
					{templates.length > 0 ? (
						<Menu
							trigger={
								<Button variant="secondary">
									{m.list.startFromTemplate}
									<Icon icon={ChevronDown} size="sm" />
								</Button>
							}
						>
							{templates.map((tpl) => (
								<MenuItem key={tpl.id} onClick={() => onCreate(tpl.id)}>
									{tpl.name}
								</MenuItem>
							))}
						</Menu>
					) : null}
				</>
			}
		/>
	);
}

/** 검색·필터에 맞는 항목이 없을 때. */
function ListNoMatch({ onClear }: { onClear: () => void }) {
	const m = useMessages();
	return (
		<EmptyState
			illustration={<MontiMotion state="search" size="xl" />}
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

/** 하위 폴더 안에 글도 폴더도 없을 때. 표 틀과 상위 폴더로는 그대로 두고 제목만 보인다. */
function ListEmptyFolder() {
	const m = useMessages();
	return <EmptyState title={m.list.empty.title} />;
}

/** 표 틀은 남긴 채 아래에 보일 빈 안내(결과 없음 · 빈 하위 폴더). 그 밖의 화면이면 없다. */
export function listEmptyNotice(view: ListingView, onClear: () => void): ReactNode {
	if (view === "noMatch") return <ListNoMatch onClear={onClear} />;
	return view === "emptyFolder" ? <ListEmptyFolder /> : undefined;
}
