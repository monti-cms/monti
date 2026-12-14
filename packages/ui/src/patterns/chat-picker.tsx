import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import { FileText, Image, Search, Upload } from "lucide-react";
import { type ReactElement, useState } from "react";
import { Icon } from "../foundation.ts";
import { useSheetOverlay } from "../lib/sheet-overlay.tsx";

// 보내기 칸의 `+`로 여는 붙일 것 고르기. 글과 미디어를 한 목록에서 찾고, 맨 아래에서 파일을 올린다.
// 찾기 칸이 떠 있는 판 안에 있는 Combobox(Base UI)다: 메뉴(Menu)는 글자를 치면 항목으로 건너뛰어 찾기 칸과 맞지 않는다.

export interface ChatPickerItem {
	id: string;
	title: string;
	kind: "entry" | "media";
}

export interface ChatPickerProps {
	/** 판을 여는 버튼(`+`). Button 하나를 준다. */
	trigger: ReactElement;
	items: readonly ChatPickerItem[];
	/** 항목을 고르면. 판은 닫힌다. */
	onPick: (item: ChatPickerItem) => void;
	/** 있으면 맨 아래에 `파일 올리기` 줄이 선다. */
	onUpload?: () => void;
	searchPlaceholder?: string;
	emptyLabel?: string;
	uploadLabel?: string;
	kindLabels?: Record<ChatPickerItem["kind"], string>;
}

const ROW =
	"flex h-8.5 w-full shrink-0 cursor-pointer select-none items-center gap-2.5 rounded-control px-2.5 text-left text-ink outline-hidden transition-colors data-highlighted:bg-fill hover:bg-fill [&_svg]:shrink-0";

/** 붙일 글 · 미디어를 찾아 고르는 판. 보내기 칸 위로 열린다. */
export function ChatPicker({
	trigger,
	items,
	onPick,
	onUpload,
	searchPlaceholder = "글 · 미디어 찾기",
	emptyLabel = "찾는 것이 없어요",
	uploadLabel = "파일 올리기",
	kindLabels = { entry: "글", media: "미디어" },
}: ChatPickerProps) {
	const [open, setOpen] = useState(false);
	// 찾던 글자는 판이 닫히면 비운다: 고른 뒤나 닫은 뒤 다시 열 때 목록이 지난 찾기로 걸러져 있지 않게.
	const [query, setQuery] = useState("");
	const sheet = useSheetOverlay();
	return (
		<ComboboxPrimitive.Root
			open={sheet?.open ?? open}
			onOpenChange={(next) => {
				setOpen(next);
				if (!next) setQuery("");
			}}
			items={items}
			value={null}
			inputValue={query}
			onInputValueChange={setQuery}
			itemToStringLabel={(item: ChatPickerItem) => item.title}
			onValueChange={(item: ChatPickerItem | null) => {
				if (item) onPick(item);
				setQuery("");
			}}
		>
			<ComboboxPrimitive.Trigger data-slot="chat-picker-trigger" render={trigger} />
			<ComboboxPrimitive.Portal container={sheet?.container}>
				<ComboboxPrimitive.Positioner side="top" align="start" sideOffset={6} className="isolate z-50">
					<ComboboxPrimitive.Popup
						data-slot="chat-picker"
						data-monti-surface="popover"
						className="data-open:fade-in-0 data-open:zoom-in-95 data-closed:fade-out-0 data-closed:zoom-out-95 flex max-h-[min(22rem,var(--available-height))] w-72 origin-(--transform-origin) flex-col overflow-hidden rounded-around-1.5 bg-popover p-1.5 font-sans text-type-menu shadow-float outline-none duration-100 ease-out data-closed:animate-out data-open:animate-in motion-reduce:animate-none"
					>
						<div className="flex h-8.5 shrink-0 items-center gap-2.5 px-2.5 text-ink-soft">
							<Icon icon={Search} size="sm" />
							<ComboboxPrimitive.Input
								data-slot="chat-picker-input"
								placeholder={searchPlaceholder}
								aria-label={searchPlaceholder}
								className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-soft"
							/>
						</div>
						<div className="mx-1 my-1 h-px shrink-0 bg-line-soft" />
						<ComboboxPrimitive.Empty className="px-2.5 py-2 text-ink-soft text-type-label empty:hidden">
							{emptyLabel}
						</ComboboxPrimitive.Empty>
						<ComboboxPrimitive.List
							data-slot="chat-picker-list"
							className="flex min-h-0 flex-col gap-0.5 overflow-y-auto outline-none empty:hidden"
						>
							{(item: ChatPickerItem) => (
								<ComboboxPrimitive.Item key={item.id} value={item} data-slot="chat-picker-item" className={ROW}>
									<Icon icon={item.kind === "media" ? Image : FileText} size="sm" />
									<span className="min-w-0 flex-1 truncate">{item.title}</span>
									<span className="shrink-0 text-ink-soft text-type-caption">{kindLabels[item.kind]}</span>
								</ComboboxPrimitive.Item>
							)}
						</ComboboxPrimitive.List>
						{onUpload ? (
							<>
								<div className="mx-1 my-1 h-px shrink-0 bg-line-soft" />
								<button
									type="button"
									data-slot="chat-picker-upload"
									className={`${ROW} focus-visible:bg-fill`}
									onClick={() => {
										setOpen(false);
										setQuery("");
										onUpload();
									}}
								>
									<Icon icon={Upload} size="sm" />
									{uploadLabel}
								</button>
							</>
						) : null}
					</ComboboxPrimitive.Popup>
				</ComboboxPrimitive.Positioner>
			</ComboboxPrimitive.Portal>
		</ComboboxPrimitive.Root>
	);
}
