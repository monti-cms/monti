import { Check, Copy, Eraser, ExternalLink, FileText, FileX, type LucideIcon, Pencil, Unlink } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Tooltip } from "../components/ui/tooltip.tsx";
import { Icon } from "../foundation.ts";
import { cn, focusRing } from "../lib/utils.ts";
import { EDITOR_TRANSITION } from "./editor-button.tsx";
import { BAR_BUTTON, FloatingBar, FloatingBarButton } from "./floating-bar.tsx";

export interface FileBlockCardProps {
	/** 파일 이름. 길면 끝을 줄이고, 가리키면 다 보인다. */
	name: string;
	/** 종류와 크기(`PDF · 2.3 MB`)나 쓸 수 없는 까닭. 줄이지 않는다. */
	meta: ReactNode;
	/** 파일 종류 아이콘(`<Icon icon={ImageOff} />`). 감싸지 않고 바로 준다. 없으면 문서 아이콘. */
	icon?: ReactNode;
	/** 파일을 찾을 수 없거나 올리지 못했으면 `danger`. */
	tone?: "danger";
	/** 끝에 서는 작은 버튼(올리지 못한 파일의 `다시 시도` · `빼기`, 올리는 중의 `올리기 취소`). `Button size="sm"`. */
	action?: ReactNode;
	/** 읽기 전용 본문에서 카드를 눌러 받을 파일 주소. 주면 카드 전체가 새 탭으로 여는 받기 링크가 된다. 안전한 주소인지는 쓰는 쪽이 먼저 검사한다. */
	href?: string;
	/** 받을 때의 파일 이름. 없으면 주소의 이름을 쓴다. */
	downloadName?: string;
}

/** 본문 속 파일 한 줄. 고르기와 막대는 `BlockBox corner="control"`이 맡는다. */
export function FileBlockCard({ href, downloadName, ...card }: FileBlockCardProps) {
	if (!href) return <FileCardFace {...card} />;
	return (
		<a
			href={href}
			target="_blank"
			rel="noopener noreferrer"
			download={downloadName ?? true}
			data-slot="file-block-link"
			className={cn("not-prose block rounded-control text-inherit no-underline outline-none", focusRing)}
		>
			<FileCardFace {...card} />
		</a>
	);
}

function FileCardFace({ name, meta, icon, tone, action }: Omit<FileBlockCardProps, "href" | "downloadName">) {
	const danger = tone === "danger";
	return (
		<div
			data-slot="file-block-card"
			data-tone={tone}
			// 오류 면은 틀(frame)과 같은 밝기라, 그 위의 버튼도 틀 위의 버튼처럼 선다.
			data-monti-surface={danger ? "frame" : "block"}
			className={cn(
				"flex h-12 w-full min-w-0 items-center rounded-control border px-label-4/2.5 font-sans text-ink has-[button]:pe-2.5 [&>svg]:shrink-0",
				danger ? "border-danger-line bg-danger-soft [&>svg]:text-danger" : "border-line bg-block [&>svg]:text-ink-soft",
			)}
		>
			{icon ?? <Icon icon={danger ? FileX : FileText} />}
			<span title={name} className="min-w-0 flex-1 truncate text-type-body">
				{name}
			</span>
			<span
				data-slot="file-block-meta"
				className={cn(
					"shrink-0 whitespace-nowrap text-type-caption tabular-nums",
					danger ? "text-danger" : "text-ink-soft",
				)}
			>
				{meta}
			</span>
			{action}
		</div>
	);
}

export interface LinkCardLabels {
	card: string;
	open: string;
	copy: string;
	copied: string;
	edit: string;
	unlink: string;
}

const LINK_LABELS: LinkCardLabels = {
	card: "링크",
	open: "열기",
	copy: "복사",
	copied: "복사했어요",
	edit: "수정",
	unlink: "링크 빼기",
};

export interface LinkCardProps {
	/** 링크 주소. 안전한 주소인지는 쓰는 쪽이 먼저 검사한다. */
	href: string;
	onEdit?: () => void;
	onUnlink?: () => void;
	/** 읽기 전용이면 수정 · 빼기만 감추고 열기 · 복사는 그대로 둔다. */
	readOnly?: boolean;
	labels?: Partial<LinkCardLabels>;
}

export interface FloatingCardProps {
	/** 판의 이름. 주면 이 이름의 창(`dialog`)이 되고, 안에 초점을 받을 것이 없을 때 판이 초점을 받을 수 있다. */
	label?: string;
	children: ReactNode;
}

/** 본문 위에 떠서 서는 작은 판(링크 고치기 입력 등). `Anchored` 안에 담는다. 떠 있는 판의 바탕 · 그림자에 8px 안쪽 여백. */
export function FloatingCard({ label, children }: FloatingCardProps) {
	return (
		<div
			data-slot="floating-card"
			data-monti-surface="popover"
			{...(label ? { role: "dialog", "aria-label": label, tabIndex: -1 } : null)}
			className="rounded-around-2 bg-popover p-2 shadow-float outline-hidden"
		>
			{children}
		</div>
	);
}

/** 카드에 적는 한 줄. 최대 256px에서 말줄임하고, 가리키면 다 보인다. */
function CardText({ slot, soft = false, children }: { slot: string; soft?: boolean; children: string }) {
	return (
		<span
			data-slot={slot}
			title={children}
			className={cn("max-w-64 truncate text-type-label", soft && "text-ink-soft")}
		>
			{children}
		</span>
	);
}

interface CardEditsProps {
	/** 수정 버튼의 이름. 없으면 버튼을 두지 않는다. */
	edit?: string;
	remove: string;
	removeIcon: LucideIcon;
	onEdit?: () => void;
	onRemove?: () => void;
}

/** 카드 끝의 수정 · 빼기 버튼. */
function CardEdits({ edit, remove, removeIcon, onEdit, onRemove }: CardEditsProps) {
	return (
		<>
			{edit ? (
				<FloatingBarButton label={edit} onClick={onEdit}>
					<Icon icon={Pencil} />
				</FloatingBarButton>
			) : null}
			<FloatingBarButton label={remove} onClick={onRemove}>
				<Icon icon={removeIcon} />
			</FloatingBarButton>
		</>
	);
}

/** 커서가 링크 위에 있을 때 뜨는 작은 카드. `Anchored place="below-start"`에 담는다. */
export function LinkCard({ href, onEdit, onUnlink, readOnly = false, labels }: LinkCardProps) {
	const text = { ...LINK_LABELS, ...labels };
	const [copied, setCopied] = useState(false);
	useEffect(() => {
		if (!copied) return;
		const timeout = setTimeout(() => setCopied(false), 2000);
		return () => clearTimeout(timeout);
	}, [copied]);
	return (
		<FloatingBar label={text.card}>
			<span className="flex min-w-0 items-center ps-2.5 pe-1.5">
				<CardText slot="link-card-href">{href}</CardText>
			</span>
			<Tooltip label={text.open}>
				<a
					href={href}
					target="_blank"
					rel="noopener noreferrer"
					aria-label={text.open}
					onMouseDown={(event) => event.preventDefault()}
					className={cn(
						"inline-flex flex-none items-center justify-center outline-none",
						EDITOR_TRANSITION,
						focusRing,
						BAR_BUTTON,
					)}
				>
					<Icon icon={ExternalLink} />
				</a>
			</Tooltip>
			<FloatingBarButton
				label={copied ? text.copied : text.copy}
				onClick={() => {
					navigator.clipboard
						.writeText(href)
						.then(() => setCopied(true))
						.catch(() => {});
				}}
			>
				<Icon icon={copied ? Check : Copy} />
			</FloatingBarButton>
			{readOnly ? null : (
				<CardEdits edit={text.edit} remove={text.unlink} removeIcon={Unlink} onEdit={onEdit} onRemove={onUnlink} />
			)}
			<span aria-live="polite" className="sr-only">
				{copied ? text.copied : ""}
			</span>
		</FloatingBar>
	);
}

export interface MarkCardLabels {
	edit: string;
	remove: string;
}

const MARK_LABELS: MarkCardLabels = { edit: "수정", remove: "제거" };

export interface MarkCardProps {
	/** 마크의 아이콘(`Highlighter`). */
	icon: LucideIcon;
	/** 마크의 이름. 카드의 이름이기도 하다. */
	name: string;
	/** 지금 속성 값. 보일 값이 없으면 비운다. */
	value?: string;
	/** 속성을 고치기. 없으면 수정 버튼을 두지 않는다. */
	onEdit?: () => void;
	onRemove: () => void;
	labels?: Partial<MarkCardLabels>;
}

/** 커서가 속성 있는 맞춤 마크 안에 있을 때 뜨는 작은 카드. `LinkCard`와 같은 막대에 아이콘 · 이름 · 값과 수정 · 제거가 선다. */
export function MarkCard({ icon, name, value, onEdit, onRemove, labels }: MarkCardProps) {
	const text = { ...MARK_LABELS, ...labels };
	return (
		<FloatingBar label={name}>
			<span className="flex min-w-0 items-center gap-1.5 ps-2 pe-1.5">
				<Icon icon={icon} />
				<CardText slot="mark-card-name">{name}</CardText>
				{value ? (
					<CardText slot="mark-card-value" soft>
						{value}
					</CardText>
				) : null}
			</span>
			<CardEdits
				edit={onEdit && text.edit}
				remove={text.remove}
				removeIcon={Eraser}
				onEdit={onEdit}
				onRemove={onRemove}
			/>
		</FloatingBar>
	);
}
