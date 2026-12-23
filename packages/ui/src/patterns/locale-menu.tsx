import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { Check, ChevronDown } from "lucide-react";
import { buttonVariants } from "../components/ui/button.tsx";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, MENU_ITEM } from "../components/ui/dropdown-menu.tsx";
import { Icon, MenuItem, MenuSeparator, type PublishStatus, Submenu } from "../foundation.ts";
import { countLabel } from "../lib/translation.ts";
import { cn } from "../lib/utils.ts";
import { STATUS_LABELS, StatusGlyph } from "../primitives/status-dot.tsx";

// 이 글의 언어를 바꾸고, 없는 언어를 더하고, 지금 언어를 관리하는 메뉴 단추. 편집 화면 하단 상태 줄과 목록 머리에 같은 것을 둔다.
// 확인 창(원문 언어로 바꾸기 · 이 언어 지우기)은 부르는 쪽이 띄운다. 단일 언어 사이트에서는 부르는 쪽이 그리지 않는다.

export interface LocaleMenuItem {
	code: string;
	/** 관리자 표시 언어로 쓴 이름(`English`). */
	name: string;
	/** 이 글의 그 언어 발행 상태. 없으면 아직 이 글에 없는 언어다(추가 후보). */
	status?: PublishStatus;
	/** 원문이 바뀐 곳의 수. 0이나 없으면 표시하지 않는다. */
	outdated?: number;
}

export interface LocaleMenuLabels {
	/** 단추의 접근성 이름 앞말. 기본 `언어`(`언어: English`). */
	trigger: string;
	source: string;
	add: string;
	setSource: string;
	remove: string;
}

export interface LocaleMenuProps {
	/** 사이트의 모든 언어. 이 글에 있는 언어와 없는 언어를 함께 준다. */
	locales: readonly LocaleMenuItem[];
	/** 지금 보는 언어. 미번역으로 열었다면 이 글에 없는 언어일 수 있다. */
	value: string;
	/** 이 글의 원문 언어(`entry`에서만 쓴다). */
	sourceLocale?: string;
	onValueChange: (code: string) => void;
	/** 없는 언어를 고르면 부른다. 없으면 `언어 추가`를 두지 않는다(휴지통 글). */
	onAdd?: (code: string) => void;
	/** 지금 언어가 원문이 아니고 이 글에 있을 때만 선다. */
	onSetSource?: () => void;
	/** 조건은 위와 같다. 빨간 항목이다. */
	onRemove?: () => void;
	/**
	 * 무엇의 언어인지. `entry`(기본)는 이 글의 언어: 글에 있는 언어만 발행 상태 점과 함께 고르는 줄로 선다.
	 * `site`는 목록이 볼 언어: 사이트의 모든 언어가 상태 점 없이 고르는 줄로 서고 관리 항목은 없다.
	 */
	scope?: "entry" | "site";
	/** `quiet`(기본)는 상태 줄의 진한 글자 단추, `secondary`는 채운 단추다. */
	variant?: "quiet" | "secondary";
	size?: "sm" | "md";
	disabled?: boolean;
	labels?: Partial<LocaleMenuLabels>;
}

/** 언어 이름(`secondary`만 뒤에 흐린 `∨`). 메뉴는 이 글에 있는 언어, `언어 추가 ›`, 지금 언어의 관리 순으로 선다. */
export function LocaleMenu({
	locales,
	value,
	sourceLocale,
	onValueChange,
	onAdd,
	onSetSource,
	onRemove,
	scope = "entry",
	variant = "quiet",
	size = "sm",
	disabled = false,
	labels,
}: LocaleMenuProps) {
	const {
		trigger = "언어",
		source = "원문",
		add = "언어 추가",
		setSource = "원문 언어로 바꾸기",
		remove = "이 언어 지우기",
	} = labels ?? {};
	const site = scope === "site";
	const present = site ? locales : locales.filter((locale) => locale.status !== undefined);
	const missing = site ? [] : locales.filter((locale) => locale.status === undefined);
	const current = locales.find((locale) => locale.code === value);
	const name = current?.name ?? value;
	const manageable =
		!site && value !== sourceLocale && current?.status !== undefined && Boolean(onSetSource || onRemove);
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<ButtonPrimitive
						type="button"
						data-slot="locale-menu"
						aria-label={`${trigger}: ${name}`}
						disabled={disabled}
						className={cn(buttonVariants({ variant, size }), variant === "quiet" && "h-8 text-ink text-type-label")}
					>
						{name}
						{variant === "secondary" ? <Icon icon={ChevronDown} soft /> : null}
					</ButtonPrimitive>
				}
			/>
			<DropdownMenuContent align="start">
				<MenuPrimitive.RadioGroup value={value} onValueChange={(code: string) => onValueChange(code)}>
					{present.map((locale) => (
						<LocaleRow
							key={locale.code}
							locale={locale}
							sourceLabel={!site && locale.code === sourceLocale ? source : null}
							statusSlot={!site}
						/>
					))}
				</MenuPrimitive.RadioGroup>
				{onAdd && missing.length > 0 ? (
					<>
						<MenuSeparator />
						<Submenu label={add}>
							{missing.map((locale) => (
								<MenuItem key={locale.code} onClick={() => onAdd(locale.code)}>
									<span className="min-w-0 truncate">{locale.name}</span>
								</MenuItem>
							))}
						</Submenu>
					</>
				) : null}
				{manageable ? (
					<>
						<MenuSeparator />
						{onSetSource ? <MenuItem onClick={onSetSource}>{setSource}</MenuItem> : null}
						{onRemove ? (
							<MenuItem danger onClick={onRemove}>
								{remove}
							</MenuItem>
						) : null}
					</>
				) : null}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/**
 * 언어 한 줄: 앞의 발행 상태 점(12px), 이름, 이름 뒤의 원문 표시나 원문 바뀜 개수, 오른쪽 끝의 지금 언어 체크.
 * 오른쪽 끝에는 체크만 단독으로 서서 다른 메뉴(`Select` · `ModelMenu`)와 같은 자리 규칙을 따른다. 상태 이름은 화면 읽기용으로만 붙는다.
 */
function LocaleRow({
	locale,
	sourceLabel,
	statusSlot,
}: {
	locale: LocaleMenuItem;
	sourceLabel: string | null;
	/** 앞의 발행 상태 점 자리. 사이트 언어(`site`)에는 없다. */
	statusSlot: boolean;
}) {
	const outdated = locale.outdated ?? 0;
	return (
		<MenuPrimitive.RadioItem value={locale.code} closeOnClick data-slot="locale-menu-item" className={MENU_ITEM}>
			{statusSlot ? (
				<span data-slot="locale-menu-status" className="flex w-3 flex-none items-center justify-center">
					{locale.status ? (
						<>
							<StatusGlyph status={locale.status} />
							<span className="sr-only">{STATUS_LABELS[locale.status]}</span>
						</>
					) : null}
				</span>
			) : null}
			<span data-slot="locale-menu-name" className="min-w-0 truncate">
				{locale.name}
			</span>
			{sourceLabel ? <span className="flex-none text-ink-soft text-type-caption">{sourceLabel}</span> : null}
			{outdated > 0 ? (
				<span
					data-slot="locale-menu-outdated"
					className="flex-none font-semibold text-status-changed text-type-caption tabular-nums"
				>
					{countLabel(outdated)}
				</span>
			) : null}
			<MenuPrimitive.RadioItemIndicator className="ms-auto flex size-4 flex-none items-center justify-center">
				<Check className="size-4" strokeWidth={1.75} aria-hidden="true" />
			</MenuPrimitive.RadioItemIndicator>
		</MenuPrimitive.RadioItem>
	);
}
