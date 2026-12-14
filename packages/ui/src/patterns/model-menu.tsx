import { Slider as SliderPrimitive } from "@base-ui/react/slider";
import { Check, ChevronDown, Search } from "lucide-react";
import { type KeyboardEvent, useState } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "../components/ui/dropdown-menu.tsx";
import { Button, Icon, MenuItem, MenuSeparator, Submenu } from "../foundation.ts";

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

/** 찾기 칸의 키는 메뉴로 넘기지 않는다: 메뉴는 글자를 치면 그 글자로 시작하는 줄로 건너뛴다. 닫기(Escape)만 넘긴다. */
function keepKeys(event: KeyboardEvent) {
	if (event.key !== "Escape") event.stopPropagation();
}

export function ModelMenu({
	value,
	onValueChange,
	defaultModel,
	providers,
	thinking,
	searchPlaceholder = "모델 찾기",
	defaultLabel = "기본값",
	thinkingLabel = "생각 깊이",
	emptyLabel = "찾는 모델이 없어요",
}: ModelMenuProps) {
	const [query, setQuery] = useState("");
	const all = providers.flatMap((provider) => provider.models.map((model) => ({ ...model, provider: provider.name })));
	const current = all.find((model) => model.id === value) ?? defaultModel;
	const needle = query.trim().toLowerCase();
	const found = needle === "" ? [] : all.filter((model) => model.label.toLowerCase().includes(needle));
	const check = (id: string) => (id === value ? <Check className="ml-auto" aria-hidden="true" /> : null);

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
							onKeyDown={keepKeys}
							className="min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-soft"
						/>
					</div>
					<MenuSeparator />
					{needle !== "" ? (
						found.length === 0 ? (
							<div className="px-2.5 py-2 text-ink-soft text-type-label">{emptyLabel}</div>
						) : (
							found.map((model) => (
								<MenuItem key={model.id} onClick={() => onValueChange(model.id)} trail={model.provider}>
									{model.label}
								</MenuItem>
							))
						)
					) : (
						<>
							<MenuItem onClick={() => onValueChange(defaultModel.id)}>
								{defaultLabel}
								<span className="min-w-0 truncate text-ink-soft">{defaultModel.label}</span>
								{check(defaultModel.id)}
							</MenuItem>
							{providers.map((provider) => (
								<Submenu key={provider.name} label={provider.name}>
									{provider.models.map((model) => (
										<MenuItem key={model.id} onClick={() => onValueChange(model.id)}>
											{model.label}
											{check(model.id)}
										</MenuItem>
									))}
								</Submenu>
							))}
						</>
					)}
					{thinking ? (
						<>
							<MenuSeparator />
							<ThinkingDepth {...thinking} label={thinkingLabel} />
						</>
					) : null}
				</div>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/**
 * 생각 깊이: 단계마다 점이 찍힌 둥근 홈 위를 손잡이가 미끄러진다. 끌거나 점을 누르거나 화살표 키로 옮긴다(키는 메뉴로 넘기지 않는다).
 * 손잡이는 홈 안에서만 움직이고(`edge`), 점은 손잡이의 중심이 서는 자리에 찍힌다.
 */
function ThinkingDepth({ value, levels, onValueChange, label }: ModelMenuThinking & { label: string }) {
	return (
		<div data-slot="model-menu-thinking" className="flex flex-col gap-2 px-2.5 pt-1.5 pb-2">
			<div className="flex items-center justify-between text-type-menu">
				<span>{label}</span>
				<span className="text-ink-soft text-type-caption">{levels[value]}</span>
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
				<SliderPrimitive.Control className="flex h-5 w-full cursor-pointer touch-none items-center">
					<SliderPrimitive.Track className="relative h-5 w-full rounded-full bg-fill">
						<span aria-hidden="true" className="absolute inset-x-1.5 inset-y-0 flex items-center justify-between">
							{levels.map((level) => (
								<span key={level} className="size-1 rounded-full bg-ink-soft" />
							))}
						</span>
						<SliderPrimitive.Thumb
							aria-label={label}
							getAriaValueText={(_formatted, next) => levels[next] ?? ""}
							className="size-4 rounded-full bg-block shadow-float outline-none transition-[left] focus-visible:outline-1 focus-visible:outline-focus focus-visible:outline-offset-2"
						/>
					</SliderPrimitive.Track>
				</SliderPrimitive.Control>
			</SliderPrimitive.Root>
		</div>
	);
}
