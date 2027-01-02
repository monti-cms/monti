import { ArrowLeftRight, File as FileIcon, Plus, X } from "lucide-react";
import { Button } from "../components/ui/button.tsx";
import { DiffRemoved } from "../components/ui/proposal.tsx";
import { Tooltip } from "../components/ui/tooltip.tsx";
import { useUiMessages } from "../lib/i18n.tsx";
import { cn, fieldInvalid, focusRing } from "../lib/utils.ts";
import { Icon } from "./icon.tsx";

export interface FileRowProps {
	name: string;
	/** 이미지면 그림 주소. 없으면 파일 아이콘이 선다. */
	image?: string;
	/** Monti가 더하자고 하거나(`added`) 빼자고 한(`removed`) 파일. 버튼은 서지 않는다. */
	change?: "added" | "removed";
	/** 있으면 지우기 앞에 다른 파일로 바꾸는 버튼이 선다. */
	onReplace?: () => void;
	replaceLabel?: string;
	/** 있으면 끝에 지우기 버튼이 선다. */
	onRemove?: () => void;
	removeLabel?: string;
}

/** 파일 줄과 빈 칸이 함께 쓰는 틀. 테두리 1px과 안쪽 7px로, 파일을 골라도 칸의 높이(56px)와 모서리가 그대로다. */
const FRAME = "flex items-center gap-2.5 rounded-around-2 border border-transparent p-1.75 text-type-menu";
/** 맨 앞의 40px 상자. */
const BOX = "flex size-10 flex-none items-center justify-center overflow-hidden rounded-control";

const LOOK = {
	none: "bg-fill text-ink",
	added: "bg-ai-fill text-ai-text",
	removed: "bg-fill/50 text-line-strong",
};

/** 칸에 넣은 파일 한 줄: 40px 그림 상자 · 이름 · 바꾸기 · 지우기. 상자 바탕은 줄 글자색의 10%라 어느 줄 위에서도 보인다. */
export function FileRow(inputProps: FileRowProps) {
	const uiText = useUiMessages();
	const {
		name,
		image,
		change,
		onReplace,
		replaceLabel = uiText.replace,
		onRemove,
		removeLabel = uiText.removeItem,
	} = inputProps;

	return (
		<div data-slot="file-row" data-change={change} className={`${FRAME} ${LOOK[change ?? "none"]}`}>
			<span className={`${BOX} ${image ? "" : "bg-current/10"}`}>
				{image ? (
					<img
						src={image}
						alt={name}
						className={`size-full object-cover ${change === "removed" ? "opacity-40" : ""}`}
					/>
				) : (
					<Icon icon={FileIcon} size="sm" />
				)}
			</span>
			<span className="flex min-w-0 flex-1 items-center gap-1">
				{change === "added" ? <Icon icon={Plus} size="sm" /> : null}
				<span className="min-w-0 truncate">{change === "removed" ? <DiffRemoved>{name}</DiffRemoved> : name}</span>
			</span>
			{change || !(onReplace || onRemove) ? null : (
				<span className="flex flex-none items-center">
					{onReplace ? (
						<Tooltip label={replaceLabel}>
							<Button variant="quiet" size="sm" iconOnly aria-label={replaceLabel} onClick={onReplace}>
								<Icon icon={ArrowLeftRight} size="sm" />
							</Button>
						</Tooltip>
					) : null}
					{onRemove ? (
						<Button variant="quiet" size="sm" iconOnly aria-label={removeLabel} onClick={onRemove}>
							<Icon icon={X} size="sm" />
						</Button>
					) : null}
				</span>
			)}
		</div>
	);
}

export interface FileSlotProps {
	/** `미디어 선택`이나 `선택된 미디어가 없어요`. */
	label: string;
	/** 칸을 눌러 파일을 고른다. 없으면 누를 수 없는 빈 칸이다. */
	onPick?: () => void;
	/** 꼭 골라야 하는데 비었다. 다른 입력칸과 같은 오류 모양이 선다. */
	invalid?: boolean;
}

/** 아직 파일이 없는 칸. `FileRow`와 크기와 바탕이 같아, 파일을 고르면 그 자리에 줄이 그대로 들어선다. */
export function FileSlot({ label, onPick, invalid = false }: FileSlotProps) {
	const inside = (
		<>
			<span className={`${BOX} bg-current/10`}>
				<Icon icon={onPick ? Plus : FileIcon} size="sm" />
			</span>
			<span className="min-w-0 truncate">{label}</span>
		</>
	);
	const look = `${FRAME} w-full bg-fill text-left text-ink-soft`;
	if (!onPick) {
		return (
			<div data-slot="file-slot" aria-disabled="true" className={`${look} cursor-not-allowed opacity-40`}>
				{inside}
			</div>
		);
	}
	return (
		<button
			type="button"
			data-slot="file-slot"
			aria-invalid={invalid || undefined}
			onClick={onPick}
			className={cn(look, "state-layer cursor-pointer font-sans", focusRing, fieldInvalid)}
		>
			{inside}
		</button>
	);
}
