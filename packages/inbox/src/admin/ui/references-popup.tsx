import type { AdminPluginContext } from "@monti-cms/admin";
import { Banner, Button, FloatingPanel, Icon, ScrollArea, Tooltip } from "@monti-cms/ui";
import { ArrowLeft, ChevronDown, ChevronUp, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import type { InboxListItem } from "./client.ts";
import { useInboxUi } from "./inbox-context.tsx";
import { nameOf } from "./item-text.ts";
import { linkedTest, useReferences } from "./queries.ts";
import { FindReferences, LinkedReferences, RetryBanner } from "./reference-lists.tsx";
import { ReferenceReader, ReferenceReaderFooter } from "./reference-reader.tsx";
import { useLinking } from "./use-linking.ts";

/** 1280px 미만 화면에서는 `자료` 패널을 좁은 폭(`sm`, 288px)으로 세워 편집 본문 겹침을 줄인다. */
function useNarrowPanel() {
	const [narrow, setNarrow] = useState(() =>
		typeof window !== "undefined" ? window.matchMedia("(max-width: 1279px)").matches : false,
	);
	useEffect(() => {
		const media = window.matchMedia("(max-width: 1279px)");
		const update = () => setNarrow(media.matches);
		media.addEventListener("change", update);
		return () => media.removeEventListener("change", update);
	}, []);
	return narrow;
}

/** 글을 쓰면서 꺼내 보는 `자료` 패널(`frame: "none"`): 머리 아래 한 종이 위에 연결한 조각의 줄들 · 찾기 · 전문 읽기가 선다. */
export function ReferencesPopup({ context, onClose }: { context: AdminPluginContext; onClose: () => void }) {
	const { api, m, pending } = useInboxUi();
	const narrow = useNarrowPanel();
	const [collapsed, setCollapsed] = useState(false);
	const [finding, setFinding] = useState(false);
	const [reading, setReading] = useState<InboxListItem | null>(null);
	const [usedOpen, setUsedOpen] = useState(true);
	const linking = useLinking(context);
	const { error, setLinked } = linking;
	const references = useReferences(api, pending, context);
	// 접어 둔 사이에 새 글의 자료를 적지 못했으면 안내와 `다시 시도`가 보이게 편다. 그 뒤에 접는 것은 막지 않는다.
	const isSyncFailed = references.failed && !references.syncing;
	useEffect(() => {
		if (isSyncFailed) setCollapsed(false);
	}, [isSyncFailed]);

	const isSubView = !collapsed && (reading !== null || finding);
	// 읽는 사이에 목록을 다시 읽었으면 그 값을 쓴다. 이름 · 사용 표시 · 수정 시각이 낡지 않는다.
	const read = collapsed || !reading ? undefined : (references.items?.find(({ id }) => id === reading.id) ?? reading);
	const readName = read && nameOf(read, m);

	return (
		<FloatingPanel
			surface="floating"
			width={narrow ? "sm" : "md"}
			height={collapsed ? "auto" : "fill"}
			scroll="none"
			body="paper"
			leadingAction={
				isSubView ? (
					<Tooltip label={m.backToRefs}>
						<Button
							variant="quiet"
							size="sm"
							iconOnly
							aria-label={m.backToRefs}
							onClick={() => {
								setReading(null);
								setFinding(false);
							}}
						>
							<Icon icon={ArrowLeft} size="sm" />
						</Button>
					</Tooltip>
				) : undefined
			}
			title={
				readName ? <span title={readName}>{readName}</span> : isSubView ? m.find : m.referencesCount(references.total)
			}
			closeLabel={m.close}
			onClose={onClose}
			headerActions={
				<>
					{!collapsed && !isSubView ? (
						<Button variant="quiet" size="sm" onClick={() => setFinding(true)}>
							<Icon icon={Plus} size="sm" />
							{m.find}
						</Button>
					) : null}
					<Tooltip label={collapsed ? m.expandPanel : m.foldPanel}>
						<Button
							variant="quiet"
							size="sm"
							iconOnly
							aria-label={collapsed ? m.expandPanel : m.foldPanel}
							onClick={() => setCollapsed((was) => !was)}
						>
							<Icon icon={collapsed ? ChevronUp : ChevronDown} size="sm" />
						</Button>
					</Tooltip>
				</>
			}
			footer={
				read ? (
					<ReferenceReaderFooter
						key={read.id}
						item={read}
						linking={linking}
						onUnlink={() =>
							void setLinked(read, false).then((ok) => {
								if (ok) setReading(null);
							})
						}
					/>
				) : undefined
			}
		>
			{/* 목록이나 글을 내려 읽는 중에 실패해도 보이게 스크롤 밖에 세운다. */}
			{!collapsed && (error || references.failed) ? (
				<div className="flex flex-none flex-col gap-2 px-4 pt-4">
					{references.failed ? (
						<RetryBanner
							message={m.syncError}
							retrying={references.syncing}
							onRetry={() => void pending.retry(api, context)}
						/>
					) : null}
					{error ? <Banner tone="error">{error}</Banner> : null}
				</div>
			) : null}
			{collapsed ? null : (
				<ScrollArea key={read?.id ?? (finding ? "find" : "list")} corner="none">
					{read ? (
						<div className="flex flex-col gap-3 p-4">
							<ReferenceReader item={read} />
						</div>
					) : (
						<div className="flex flex-auto flex-col gap-3 p-3">
							{finding ? (
								<FindReferences isLinked={linkedTest(pending, context, references.items)} linking={linking} />
							) : (
								<LinkedReferences
									references={references}
									linking={linking}
									usedOpen={usedOpen}
									onToggleUsed={() => setUsedOpen((was) => !was)}
									onOpen={setReading}
									onFind={() => setFinding(true)}
								/>
							)}
						</div>
					)}
				</ScrollArea>
			)}
		</FloatingPanel>
	);
}
