import { Slider as SliderPrimitive } from "@base-ui/react/slider";
import { ChevronDown, Search } from "lucide-react";
import { type KeyboardEvent, useState } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "../components/ui/dropdown-menu.tsx";
import { Button, Icon, MenuRadioGroup, MenuRadioItem, MenuSeparator, Submenu } from "../foundation.ts";
import { useUiMessages } from "../lib/i18n.tsx";

// Monti 보내기 칸의 모델 고르기. 보내기 버튼 바로 왼쪽의 칩(`Sonnet 5.5 ⌄`)을 누르면 위로 열리고 칩 오른쪽 끝에 맞춘다.
// 맨 위 찾기 칸, 기본값 줄, 회사마다 하위 메뉴 한 줄, 맨 아래 생각 깊이 막대. 찾기 칸에 글자를 치면 회사 구분 없이 맞는 모델만 늘어선다.

export interface ModelMenuModel {
	id: string;
	label: string;
}

export interface ModelMenuProvider {
	name: string;
	models: readonly ModelMenuModel[];
}

export interface ModelMenuThinking {
	/** 지금 고른 단계(0부터). */
	value: number;
	/** 단계 이름(`가장 짧게` … `가장 깊게`). 막대 칸 수가 된다. */
	levels: readonly string[];
	onValueChange: (value: number) => void;
}

export interface ModelMenuProps {
	/** 지금 고른 모델의 id. 칩에 그 이름이 선다. */
	value: string;
	onValueChange: (id: string) => void;
	/** 기본값 줄이 가리키는 모델. */
	defaultModel: ModelMenuModel;
	providers: readonly ModelMenuProvider[];
	/** 있으면 맨 아래에 생각 깊이 막대가 선다. */
	thinking?: ModelMenuThinking;
	searchPlaceholder?: string;
	defaultLabel?: string;
	thinkingLabel?: string;
	emptyLabel?: string;
}

/** 생각 깊이 막대의 키는 메뉴로 넘기지 않는다(화살표는 막대를 움직인다). 닫기(Escape)만 넘긴다. */
function keepKeys(event: KeyboardEvent) {
	if (event.key !== "Escape") event.stopPropagation();
}

/** 찾기 칸에서 친 글자는 메뉴로 넘기지 않는다: 메뉴는 글자를 치면 그 글자로 시작하는 줄로 건너뛴다. 닫기와 위아래 화살표(찾은 줄로 내려가기)만 넘긴다. */
function keepTyping(event: KeyboardEvent) {
	if (event.key !== "Escape" && event.key !== "ArrowDown" && event.key !== "ArrowUp") event.stopPropagation();
}

export function ModelMenu(inputProps: ModelMenuProps) {
	const uiText = useUiMessages();
	const {
		value,
		onValueChange,
		defaultModel,
		providers,
		thinking,
		searchPlaceholder = uiText.findModel,
		defaultLabel = uiText.defaultValue,
		thinkingLabel = uiText.thinkingDepth,
		emptyLabel = uiText.noModels,
	} = inputProps;

	const [query, setQuery] = useState("");
	const all = providers.flatMap((provider) => provider.models.map((model) => ({ ...model, provider: provider.name })));
	const current = all.find((model) => model.id === value) ?? defaultModel;
	const needle = query.trim().toLowerCase();
	const found = needle === "" ? [] : all.filter((model) => model.label.toLowerCase().includes(needle));

	return (
		<DropdownMenu onOpenChange={(open) => (open ? null : setQuery(""))}>
			<DropdownMenuTrigger
				render={
					<Button variant="quiet" size="sm">
						{current.label}
						<Icon icon={ChevronDown} size="sm" />
					</Button>
				}
			/>
			<DropdownMenuContent side="top" align="end">
				<div data-slot="model-menu" className="flex w-60 flex-col">
					<div className="flex h-8.5 items-center gap-2 px-2.5 text-ink-soft">
						<Icon icon={Search} size="sm" />
						<input
							data-slot="model-menu-search"
							aria-label={searchPlaceholder}
							placeholder={searchPlaceholder}
							value={query}
							onChange={(event) => setQuery(event.target.value)}
							onKeyDown={keepTyping}
							className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-soft"
						/>
					</div>
					<MenuSeparator />
					{needle !== "" ? (
						found.length === 0 ? (
							<div className="px-2.5 py-2 text-ink-soft text-type-label">{emptyLabel}</div>
						) : (
							<MenuRadioGroup value={value} onValueChange={onValueChange}>
								{found.map((model) => (
									<MenuRadioItem key={model.id} value={model.id} trail={model.provider}>
										<span className="min-w-0 truncate">{model.label}</span>
									</MenuRadioItem>
								))}
							</MenuRadioGroup>
						)
					) : (
						<>
							<MenuRadioGroup value={value} onValueChange={onValueChange}>
								<MenuRadioItem value={defaultModel.id}>
									<span className="shrink-0">{defaultLabel}</span>
									<span className="min-w-0 truncate text-ink-soft">{defaultModel.label}</span>
								</MenuRadioItem>
							</MenuRadioGroup>
							{providers.map((provider) => (
								<Submenu key={provider.name} label={provider.name}>
									<MenuRadioGroup value={value} onValueChange={onValueChange}>
										{provider.models.map((model) => (
											<MenuRadioItem key={model.id} value={model.id}>
												<span className="min-w-0 truncate">{model.label}</span>
											</MenuRadioItem>
										))}
									</MenuRadioGroup>
								</Submenu>
							))}
						</>
					)}
					{thinking ? (
						<>
							<MenuSeparator />
							<ThinkingDepth {...thinking} label={thinkingLabel} model={current.label} />
						</>
					) : null}
				</div>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/**
 * 생각 깊이: 단계마다 점이 찍힌 둥근 홈. 고른 단계까지 홈이 먹색(ink: 주 버튼 · 내 말풍선과 같은 색)으로 차고, 고른 점은 그 위에 크게 판 색(block)으로 뚫린다.
 * 홈은 떠 있는 판 위에서도 보이도록 칸보다 한 단계 짙은 면(fill-hover)을 쓴다.
 * 홈 어디든 누르거나 끌거나 화살표 키로 옮긴다(키는 메뉴로 넘기지 않는다). 위 줄은 왼쪽에 모델 이름, 오른쪽에 고른 단계.
 */
function ThinkingDepth({
	value,
	levels,
	onValueChange,
	label,
	model,
}: ModelMenuThinking & { label: string; model: string }) {
	const last = Math.max(levels.length - 1, 1);
	return (
		<div data-slot="model-menu-thinking" className="flex flex-col gap-2 px-2.5 pt-1.5 pb-2">
			<div className="flex items-center justify-between gap-2 text-type-menu">
				<span className="min-w-0 truncate text-ink-soft">{model}</span>
				<span className="shrink-0">{levels[value]}</span>
			</div>
			<SliderPrimitive.Root
				value={value}
				min={0}
				max={levels.length - 1}
				step={1}
				thumbAlignment="edge"
				onKeyDown={keepKeys}
				onValueChange={(next) => onValueChange(Array.isArray(next) ? (next[0] ?? 0) : next)}
			>
				<SliderPrimitive.Control className="relative flex h-5 w-full cursor-pointer touch-none items-center after:absolute after:inset-x-0 after:-inset-y-0.5">
					<SliderPrimitive.Track className="relative h-5 w-full rounded-full bg-fill-hover">
						{/* 고른 점까지 찬 홈. 점의 중심은 양 끝에서 8px 안쪽이라, 찬 홈은 고른 점 너머 8px까지 덮는다. */}
						<span
							aria-hidden="true"
							className="absolute inset-y-0 start-0 rounded-full bg-tonal transition-[width]"
							style={{ width: `calc((100% - 16px) * ${value / last} + 16px)` }}
						/>
						<span aria-hidden="true" className="absolute inset-x-1.5 inset-y-0 flex items-center justify-between">
							{/* 단계 점은 찬 홈 위나 빈 홈 위나 같은 색이다. */}
							{levels.map((level) => (
								<span key={level} className="size-1 rounded-full bg-on-tonal-soft" />
							))}
						</span>
						<SliderPrimitive.Thumb
							aria-label={label}
							getAriaValueText={(_formatted, next) => levels[next] ?? ""}
							className="flex size-4 items-center justify-center rounded-full outline-none focus-visible:outline-1 focus-visible:outline-focus"
						>
							<span aria-hidden="true" className="size-2 rounded-full bg-on-tonal" />
						</SliderPrimitive.Thumb>
					</SliderPrimitive.Track>
				</SliderPrimitive.Control>
			</SliderPrimitive.Root>
		</div>
	);
}
