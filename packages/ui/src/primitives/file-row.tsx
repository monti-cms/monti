import { ArrowLeftRight, File as FileIcon, Plus, X } from "lucide-react";
import { Button } from "../components/ui/button.tsx";
import { DiffRemoved } from "../components/ui/proposal.tsx";
import { Tooltip } from "../components/ui/tooltip.tsx";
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

const LOOK = {
	none: "bg-fill text-ink",
	added: "bg-ai-fill text-ai-text",
	removed: "bg-fill/50 text-line-strong",
};

/** 칸에 넣은 파일 한 줄: 40px 그림 상자 · 이름 · 바꾸기 · 지우기. 상자 바탕은 줄 글자색의 10%라 어느 줄 위에서도 보인다. */
export function FileRow({
	name,
	image,
	change,
	onReplace,
	replaceLabel = "바꾸기",
	onRemove,
	removeLabel = "지우기",
}: FileRowProps) {
	return (
		<div
			data-slot="file-row"
			data-change={change}
			className={`flex items-center gap-2.5 rounded-around-2 p-2 text-type-menu ${LOOK[change ?? "none"]}`}
		>
			<span
				className={`flex size-10 flex-none items-center justify-center overflow-hidden rounded-control ${image ? "" : "bg-current/10"}`}
			>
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
