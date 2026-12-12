import {
	AiChatPanel,
	Banner,
	Button,
	ChatAttachment,
	ChatInput,
	ChatItem,
	ChatMessage,
	ChatProposal,
	Chip,
	CodeBlock,
	CodeBlockContent,
	Icon,
	Input,
	Menu,
	MenuItem,
	MontiPet,
	Popover,
	SegmentedControl,
	ToolApprovalCard,
	Tooltip,
	Trace,
	TraceCollapsible,
	TraceCollapsibleContent,
	TraceCollapsibleTrigger,
	TraceDescription,
	TraceIcon,
	TraceLine,
	TraceTitle,
} from "@monti-cms/ui";
import { useLocation, useNavigate } from "@tanstack/react-router";
import {
	BookOpen,
	Check,
	ChevronDown,
	Copy,
	FileText,
	History,
	Image,
	KeyRound,
	Paperclip,
	PenLine,
	Plus,
	RotateCw,
	Search,
	X,
} from "lucide-react";
import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";
import { useAiDock } from "../entities/ai/api/ai-dock.tsx";
import type { AiTurn, Proposal } from "../entities/ai/model/types.ts";
import { titleOf } from "../entities/entry/model/entry.ts";
import type { ScriptTrace } from "../fixtures/conversation.ts";
import { useFixtures } from "../shared/api/provider.tsx";
import { useMessages } from "../shared/i18n/i18n.tsx";
import type { Messages } from "../shared/i18n/ko.ts";
import { usePref, withRecentModel } from "../shared/settings/prefs.ts";

// 화면 오른쪽 끝의 Monti AI 칸(앱 뿌리에 서서 화면을 오가도 남는다)과, 칸이 닫힌 동안 구석에 서는 Monti 펫.
// 모델·생각 깊이 고르기(`recentModels` 연동), 이전 대화 기록, 메시지 복사·다시 만들기, 맥락 칩 붙이기/빼기를 포함한다.

interface ModelEntry {
	id: string;
	name: string;
	provider: string;
}

const MODELS: readonly ModelEntry[] = [
	{ id: "claude-sonnet-4", name: "Claude Sonnet 4", provider: "Anthropic" },
	{ id: "claude-opus-4", name: "Claude Opus 4", provider: "Anthropic" },
	{ id: "gpt-5", name: "GPT-5", provider: "OpenAI" },
	{ id: "gpt-4.1", name: "GPT-4.1", provider: "OpenAI" },
	{ id: "gemini-2.5-pro", name: "Gemini 2.5 Pro", provider: "Google" },
	{ id: "gemini-2.5-flash", name: "Gemini 2.5 Flash", provider: "Google" },
];

type ThinkingLevel = "low" | "medium" | "high";

const TRACE_ICONS = { read: BookOpen, search: Search, write: PenLine } as const;

function TraceRow({ trace }: { trace: ScriptTrace }) {
	const TraceGlyph = TRACE_ICONS[trace.kind];
	const line = (
		<TraceLine>
			<TraceIcon>
				<TraceGlyph />
			</TraceIcon>
			<TraceTitle>{trace.title}</TraceTitle>
			{trace.description ? <TraceDescription>{trace.description}</TraceDescription> : null}
		</TraceLine>
	);
	if (trace.code === undefined) return line;
	return (
		<TraceCollapsible>
			<TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
			<TraceCollapsibleContent>
				<CodeBlock size="sm">
					<CodeBlockContent wrap maxHeight="sm">
						{trace.code}
					</CodeBlockContent>
				</CodeBlock>
			</TraceCollapsibleContent>
		</TraceCollapsible>
	);
}

/** 제안 한 줄의 아래 줄: 아직이면 본문에 표시했다는 말, 정했으면 받았는지 버렸는지. */
const proposalNote = (m: Messages, proposal: Proposal) =>
	proposal.status === "accepted"
		? m.ai.proposalAccepted
		: proposal.status === "rejected"
			? m.ai.proposalRejected
			: m.ai.proposalPending;

function CopyAction({ text }: { text: string }) {
	const m = useMessages();
	const [done, setDone] = useState(false);
	const copy = () => {
		navigator.clipboard?.writeText(text).catch(() => {});
		setDone(true);
		setTimeout(() => setDone(false), 1400);
	};
	return (
		<Tooltip label={done ? m.ai.copied : m.ai.copy}>
			<Button variant="quiet" size="sm" iconOnly aria-label={done ? m.ai.copied : m.ai.copy} onClick={copy}>
				<Icon icon={done ? Check : Copy} size="sm" />
			</Button>
		</Tooltip>
	);
}

function Turn({ turn }: { turn: AiTurn }) {
	const ai = useAiDock();
	const m = useMessages();
	const fixtures = useFixtures();
	const navigate = useNavigate();
	if (turn.from === "user") {
		return (
			<ChatItem messageId={turn.id}>
				<ChatMessage from="user" footer={<CopyAction text={turn.text} />}>
					{turn.text}
				</ChatMessage>
			</ChatItem>
		);
	}
	const proposals = (turn.proposals ?? []).flatMap((id) => ai.proposals.filter((proposal) => proposal.id === id));
	const open = (proposal: Proposal) => {
		const entry = fixtures.entries.find((item) => item.slug === proposal.slug);
		if (entry === undefined) return;
		ai.focus(proposal.id);
		navigate({ to: "/c/$collection/$id", params: { collection: entry.collection, id: entry.id } });
	};
	return (
		<ChatItem messageId={turn.id}>
			<ChatMessage
				from="assistant"
				footer={
					<span className="flex items-center gap-0.5">
						<CopyAction text={turn.text} />
						<Tooltip label={m.ai.regenerate}>
							<Button
								variant="quiet"
								size="sm"
								iconOnly
								aria-label={m.ai.regenerate}
								onClick={() => ai.regenerate(turn.id)}
							>
								<Icon icon={RotateCw} size="sm" />
							</Button>
						</Tooltip>
					</span>
				}
			>
				{turn.traces?.length ? (
					<Trace>
						{turn.traces.map((trace) => (
							<TraceRow key={trace.title} trace={trace} />
						))}
					</Trace>
				) : null}
				<p className="m-0">{turn.text}</p>
				{proposals.length > 0 ? (
					<div className="flex flex-col gap-2">
						{proposals.map((proposal) => (
							<ChatProposal
								key={proposal.id}
								number={proposal.number}
								label={proposal.label}
								description={proposalNote(m, proposal)}
								settled={proposal.status !== "pending"}
								onOpen={() => open(proposal)}
							/>
						))}
					</div>
				) : null}
				{turn.approvals?.length ? (
					<div className="flex flex-col gap-1.5">
						<ToolApprovalCard
							items={turn.approvals}
							status={turn.answer}
							approvedIds={turn.approvedIds}
							onApprove={(chosen) => ai.answer(turn.id, "approved", chosen)}
							onReject={() => ai.answer(turn.id, "rejected")}
						/>
						{turn.answer === "approved" &&
						turn.approvedIds &&
						turn.approvedIds.length > 0 &&
						turn.approvedIds.length < turn.approvals.length ? (
							<p className="m-0 text-muted text-type-caption">
								{m.ai.approvedPartial(turn.approvedIds.length, turn.approvals.length)}
							</p>
						) : null}
					</div>
				) : null}
			</ChatMessage>
		</ChatItem>
	);
}

/** 지금 열린 글(편집 화면이면). 입력칸의 맥락 줄과 첫 질문 제안이 이것을 따른다. */
function useOpenEntry() {
	const { pathname } = useLocation();
	const fixtures = useFixtures();
	const [first, , id] = pathname.split("/").filter(Boolean);
	if (first !== "c" || id === undefined) return undefined;
	return fixtures.entries.find((entry) => entry.id === id);
}

/** 붙일 파일을 고르는 메뉴(사진 · 파일 · 떼어 둔 이 글 다시 붙이기). */
function AttachMenu({
	onPick,
	canReattachEntry,
	onReattachEntry,
}: {
	onPick: (files: File[]) => void;
	canReattachEntry: boolean;
	onReattachEntry: () => void;
}) {
	const m = useMessages();
	const input = useRef<HTMLInputElement>(null);
	const [accept, setAccept] = useState("");
	const pick = (kind: string) => {
		setAccept(kind);
		requestAnimationFrame(() => input.current?.click());
	};
	return (
		<>
			<Menu
				trigger={
					<Button variant="quiet" size="sm" iconOnly aria-label={m.ai.attach}>
						<Icon icon={Paperclip} />
					</Button>
				}
			>
				{canReattachEntry ? (
					<MenuItem onClick={onReattachEntry}>
						<Icon icon={FileText} />
						{m.ai.attachEntry}
					</MenuItem>
				) : null}
				<MenuItem onClick={() => pick("image/*")}>
					<Icon icon={Image} />
					{m.ai.attachImage}
				</MenuItem>
				<MenuItem onClick={() => pick("")}>
					<Icon icon={FileText} />
					{m.ai.attachFile}
				</MenuItem>
			</Menu>
			<input
				ref={input}
				type="file"
				hidden
				multiple
				accept={accept}
				onChange={(event) => {
					onPick([...(event.target.files ?? [])]);
					event.target.value = "";
				}}
			/>
		</>
	);
}

/** 모델 · 생각 깊이 고르기 팝오버(`chat7-model.png`). 고른 모델은 `recentModels`에 쌓인다. */
function ModelPicker({
	modelId,
	onSelectModel,
	thinkingLevel,
	onThinkingLevel,
}: {
	modelId: string;
	onSelectModel: (id: string) => void;
	thinkingLevel: ThinkingLevel;
	onThinkingLevel: (level: ThinkingLevel) => void;
}) {
	const m = useMessages();
	const navigate = useNavigate();
	const [recent, setRecent] = usePref("recentModels");
	const [query, setQuery] = useState("");
	const [open, setOpen] = useState(false);

	const current = MODELS.find((item) => item.id === modelId) ?? MODELS[0];
	const needle = query.trim().toLowerCase();
	const filtered = MODELS.filter(
		(item) => needle === "" || item.name.toLowerCase().includes(needle) || item.provider.toLowerCase().includes(needle),
	);
	const recentEntries =
		needle === ""
			? recent.flatMap((id) => {
					const found = MODELS.find((item) => item.id === id);
					return found ? [found] : [];
				})
			: [];
	const providers = [...new Set(filtered.map((item) => item.provider))];

	const pick = (id: string) => {
		onSelectModel(id);
		setRecent(withRecentModel(recent, id));
		setOpen(false);
		setQuery("");
	};

	const renderRow = (item: ModelEntry, showProvider: boolean) => (
		<button
			key={`${showProvider ? "r" : "p"}-${item.id}`}
			type="button"
			onClick={() => pick(item.id)}
			className="flex h-7 w-full cursor-pointer items-center justify-between gap-2 rounded-sm border-0 bg-transparent px-2 text-start font-sans text-ink text-type-menu hover:bg-hover"
		>
			<span className="flex min-w-0 items-center gap-1.5">
				{item.id === modelId ? <Icon icon={Check} size="sm" /> : <span className="size-3.5" />}
				<span className="truncate">{item.name}</span>
			</span>
			{showProvider ? <span className="text-muted text-type-caption">{item.provider}</span> : null}
		</button>
	);

	return (
		<Popover
			open={open}
			onOpenChange={setOpen}
			align="start"
			trigger={
				<Button variant="quiet" size="sm">
					<span className="max-w-36 truncate">
						{current?.name} · {m.ai.thinkingLevels[thinkingLevel]}
					</span>
					<Icon icon={ChevronDown} size="sm" />
				</Button>
			}
		>
			<div className="flex w-64 flex-col gap-2">
				<Input
					size="sm"
					value={query}
					placeholder={m.ai.modelSearch}
					aria-label={m.ai.modelSearch}
					onChange={(event) => setQuery(event.target.value)}
				/>
				<div className="flex max-h-56 flex-col gap-2 overflow-y-auto">
					{recentEntries.length > 0 ? (
						<div className="flex flex-col gap-0.5">
							<span className="px-2 text-muted text-type-caption">{m.ai.recentModels}</span>
							{recentEntries.map((item) => renderRow(item, true))}
						</div>
					) : null}
					{providers.map((provider) => (
						<div key={provider} className="flex flex-col gap-0.5">
							<span className="px-2 text-muted text-type-caption">{provider}</span>
							{filtered.filter((item) => item.provider === provider).map((item) => renderRow(item, false))}
						</div>
					))}
				</div>
				<div className="flex items-center justify-between gap-2 border-divider border-t pt-2">
					<span className="text-label text-type-caption">{m.ai.thinkingLevel}</span>
					<SegmentedControl
						aria-label={m.ai.thinkingLevel}
						value={thinkingLevel}
						onValueChange={(next) => onThinkingLevel(next as ThinkingLevel)}
						options={[
							{ value: "low", label: m.ai.thinkingLevels.low },
							{ value: "medium", label: m.ai.thinkingLevels.medium },
							{ value: "high", label: m.ai.thinkingLevels.high },
						]}
					/>
				</div>
				<div className="border-divider border-t pt-1.5">
					<Button
						variant="quiet"
						size="sm"
						onClick={() => {
							setOpen(false);
							navigate({ to: "/tools/$tab", params: { tab: "keys" } });
						}}
					>
						<Icon icon={KeyRound} size="sm" />
						{m.ai.manageKeys}
					</Button>
				</div>
			</div>
		</Popover>
	);
}

/** 오른쪽 끝 Monti AI 칸. */
export function AiDock() {
	const ai = useAiDock();
	const m = useMessages();
	const fixtures = useFixtures();
	const navigate = useNavigate();
	const entry = useOpenEntry();
	const [recent] = usePref("recentModels");
	const [files, setFiles] = useState<File[]>([]);
	const [modelId, setModelId] = useState<string>(() => recent[0] ?? MODELS[0]?.id ?? "claude-sonnet-4");
	const [thinkingLevel, setThinkingLevel] = useState<ThinkingLevel>("medium");
	const [contextDetachedFor, setContextDetachedFor] = useState<string | null>(null);
	const [historyOpen, setHistoryOpen] = useState(false);

	useEffect(() => {
		if (entry === undefined) setContextDetachedFor(null);
	}, [entry]);

	const entryContextShown = entry !== undefined && contextDetachedFor !== entry.id;
	const firstQuestion = ai.turns.find((turn) => turn.from === "user")?.text;
	const noKeys = fixtures.keys.length === 0;
	const suggestions = noKeys
		? [{ label: m.ai.manageKeys, onSelect: () => navigate({ to: "/tools/$tab", params: { tab: "keys" } }) }]
		: (entry === undefined ? m.ai.suggestions : m.ai.entrySuggestions).map((label) => ({
				label,
				onSelect: () => ai.send(label),
			}));
	const hasContextChips = entryContextShown || ai.selectionContext !== null;

	return (
		<div className="h-full flex-none py-3 pe-3">
			<AiChatPanel
				title={firstQuestion ?? m.ai.newChat}
				onClose={ai.close}
				headerActions={
					<>
						<Popover
							open={historyOpen}
							onOpenChange={setHistoryOpen}
							align="end"
							title={m.ai.history}
							trigger={
								<Button variant="quiet" size="sm" iconOnly aria-label={m.ai.history}>
									<Icon icon={History} />
								</Button>
							}
						>
							<div className="flex w-60 flex-col gap-1">
								{ai.history.length === 0 ? (
									<p className="m-0 px-1 py-2 text-muted text-type-label">{m.ai.historyEmpty}</p>
								) : (
									ai.history.map((item) => (
										<button
											key={item.id}
											type="button"
											onClick={() => {
												ai.openHistory(item.id);
												setHistoryOpen(false);
											}}
											className="flex cursor-pointer flex-col gap-0.5 rounded-sm border-0 bg-transparent px-2 py-1.5 text-start font-sans hover:bg-hover"
										>
											<span className="truncate font-medium text-ink text-type-menu">{item.title}</span>
											<span className="text-muted text-type-caption tabular-nums">
												{m.editor.ago(Date.now() - item.updatedAt)}
											</span>
										</button>
									))
								)}
							</div>
						</Popover>
						<Tooltip label={m.ai.newChat}>
							<Button variant="quiet" size="sm" iconOnly aria-label={m.ai.newChat} onClick={ai.reset}>
								<Icon icon={Plus} />
							</Button>
						</Tooltip>
					</>
				}
				empty={ai.turns.length === 0 && !ai.thinking}
				emptyTitle={noKeys ? m.ai.noKeysTitle : m.ai.emptyTitle}
				emptyDescription={
					noKeys ? m.ai.noKeysDescription : entry === undefined ? m.ai.emptyDescription : m.ai.entryEmptyDescription
				}
				suggestions={suggestions}
				thinking={ai.thinking}
				thinkingLabel={m.ai.thinking}
				footer={
					<div className="flex flex-col gap-2">
						{noKeys && ai.turns.length > 0 ? (
							<Banner>
								<div className="flex w-full items-center justify-between gap-2">
									<span className="truncate text-type-caption">{m.ai.noKeysTitle}</span>
									<Button
										variant="quiet"
										size="sm"
										onClick={() => navigate({ to: "/tools/$tab", params: { tab: "keys" } })}
									>
										{m.ai.manageKeys}
									</Button>
								</div>
							</Banner>
						) : null}
						{ai.queued ? (
							<div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-type-caption">
								<span className="min-w-0 truncate text-label">
									<strong className="font-semibold text-ink">{m.ai.queuedPrefix}:</strong> {ai.queued}
								</span>
								<Button variant="quiet" size="sm" iconOnly aria-label={m.ai.detach} onClick={ai.clearQueued}>
									<Icon icon={X} size="sm" />
								</Button>
							</div>
						) : null}
						<ChatInput
							onSubmit={(text) => {
								ai.send(text);
								setFiles([]);
							}}
							disabled={noKeys}
							streaming={ai.thinking}
							allowQueue
							onStop={ai.stop}
							context={
								hasContextChips ? (
									<span className="flex flex-wrap items-center gap-1.5">
										{entryContextShown ? (
											<Chip onRemove={() => setContextDetachedFor(entry.id)} removeLabel={m.ai.detach}>
												{titleOf(entry) || m.list.untitled}
											</Chip>
										) : null}
										{ai.selectionContext ? (
											<Chip onRemove={() => ai.setSelectionContext(null)} removeLabel={m.ai.detach}>
												{ai.selectionContext.label}
											</Chip>
										) : null}
									</span>
								) : undefined
							}
							placeholder={m.ai.placeholder}
							label={m.ai.input}
							submitLabel={m.ai.send}
							stopLabel={m.ai.stop}
							attachments={
								files.length > 0
									? files.map((file, index) => (
											<ChatAttachment
												key={`${file.name}-${index}`}
												title={file.name}
												state="idle"
												onRemove={() => setFiles((prev) => prev.filter((_, at) => at !== index))}
												removeLabel={m.ai.detach}
											/>
										))
									: undefined
							}
							toolbar={
								<>
									<AttachMenu
										onPick={(picked) => setFiles((prev) => [...prev, ...picked])}
										canReattachEntry={entry !== undefined && !entryContextShown}
										onReattachEntry={() => setContextDetachedFor(null)}
									/>
									<ModelPicker
										modelId={modelId}
										onSelectModel={setModelId}
										thinkingLevel={thinkingLevel}
										onThinkingLevel={setThinkingLevel}
									/>
								</>
							}
						/>
					</div>
				}
			>
				{ai.turns.map((turn) => (
					<Turn key={turn.id} turn={turn} />
				))}
			</AiChatPanel>
		</div>
	);
}

/** 펫 크기를 기준으로 화면 안쪽으로 좌표를 제한한다. */
const PET_SIZE = 92;
const PET_MARGIN = 12;

function clampPetPos(x: number, y: number): { x: number; y: number } {
	const maxX = Math.max(PET_MARGIN, window.innerWidth - PET_SIZE - PET_MARGIN);
	const maxY = Math.max(PET_MARGIN, window.innerHeight - PET_SIZE - PET_MARGIN);
	return {
		x: Math.min(Math.max(PET_MARGIN, Math.round(x)), maxX),
		y: Math.min(Math.max(PET_MARGIN, Math.round(y)), maxY),
	};
}

/** 칸이 닫힌 동안 화면 위 원하는 자리에 두고 쓰는 Monti 펫(드래그로 이동, 누르면 AI 열기). */
export function AiPet() {
	const ai = useAiDock();
	const m = useMessages();
	const [showPet] = usePref("showPet");
	const [savedPos, setSavedPos] = usePref("petPosition");
	const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
	const draggedRef = useRef(false);
	const dragRef = useRef<{
		pointerId: number;
		startX: number;
		startY: number;
		originX: number;
		originY: number;
		moved: boolean;
	} | null>(null);
	const wrapperRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!savedPos) return;
		const onResize = () => {
			const clamped = clampPetPos(savedPos.x, savedPos.y);
			if (clamped.x !== savedPos.x || clamped.y !== savedPos.y) setSavedPos(clamped);
		};
		window.addEventListener("resize", onResize);
		return () => window.removeEventListener("resize", onResize);
	}, [savedPos, setSavedPos]);

	if (!showPet || ai.open) return null;

	const pos = dragPos ?? savedPos;

	const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
		if (event.button !== 0) return;
		const rect = wrapperRef.current?.getBoundingClientRect();
		if (!rect) return;
		draggedRef.current = false;
		dragRef.current = {
			pointerId: event.pointerId,
			startX: event.clientX,
			startY: event.clientY,
			originX: rect.left,
			originY: rect.top,
			moved: false,
		};
	};

	const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
		const drag = dragRef.current;
		if (!drag || drag.pointerId !== event.pointerId) return;
		const dx = event.clientX - drag.startX;
		const dy = event.clientY - drag.startY;
		if (!drag.moved) {
			if (Math.hypot(dx, dy) < 6) return;
			drag.moved = true;
			draggedRef.current = true;
			if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
				event.currentTarget.setPointerCapture(event.pointerId);
			}
		}
		setDragPos(clampPetPos(drag.originX + dx, drag.originY + dy));
	};

	const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
		const drag = dragRef.current;
		if (!drag || drag.pointerId !== event.pointerId) return;
		dragRef.current = null;
		if (event.currentTarget.hasPointerCapture(event.pointerId)) {
			event.currentTarget.releasePointerCapture(event.pointerId);
		}
		if (drag.moved) {
			if (dragPos) setSavedPos(dragPos);
			setTimeout(() => {
				draggedRef.current = false;
			}, 0);
		}
		setDragPos(null);
	};

	return (
		<div
			ref={wrapperRef}
			onPointerDown={onPointerDown}
			onPointerMove={onPointerMove}
			onPointerUp={onPointerUp}
			onPointerCancel={onPointerUp}
			style={pos ? { left: pos.x, top: pos.y } : undefined}
			className={`fixed z-40 touch-none ${pos ? "" : "end-6 bottom-6"} ${dragPos ? "cursor-grabbing" : "cursor-grab"}`}
		>
			<MontiPet
				ariaLabel={m.ai.open}
				state={ai.thinking ? "thinking" : "idle"}
				badgeCount={ai.pending || undefined}
				onClick={() => {
					if (draggedRef.current) {
						draggedRef.current = false;
						return;
					}
					ai.toggle();
				}}
			/>
		</div>
	);
}
