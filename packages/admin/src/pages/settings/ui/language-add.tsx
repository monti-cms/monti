import { Button, Divider, Field, Icon, Input, Popover, PopoverItem, SearchInput } from "@monti-cms/ui";
import { Plus } from "lucide-react";
import { type FormEvent, type KeyboardEvent, useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { isComposingKey } from "../../../shared/lib/keyboard.ts";
import { filterLanguageOptions, validateNewLocale } from "../model/language-options.ts";

export interface LanguageAddProps {
	locales: readonly string[];
	uiLocale: string;
	/** 저장하는 동안 열지 못하게 막는다. */
	disabled: boolean;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** 검사를 마친 표준 코드를 더한다. 부르는 쪽이 창을 닫는다. */
	onAdd: (code: string) => void;
}

/** `+ 언어 추가`: 이름이나 코드로 찾아 고르고, 목록에 없으면 코드를 직접 적는다. */
export function LanguageAdd({ open, onOpenChange, disabled, ...props }: LanguageAddProps) {
	const m = useMessages().settings.languages;
	const [typing, setTyping] = useState(false);
	return (
		<Popover
			align="start"
			// 찾는 동안은 버튼이 이미 말한 `언어 추가`를 되풀이하지 않는다.
			title={typing ? m.typeCode : undefined}
			label={m.add}
			open={open}
			onOpenChange={(next) => {
				onOpenChange(next);
				if (next) setTyping(false);
			}}
			trigger={
				<Button variant="quiet" disabled={disabled}>
					<Icon icon={Plus} size="sm" />
					{m.add}
				</Button>
			}
		>
			{typing ? (
				<CodeForm {...props} onSearch={() => setTyping(false)} />
			) : (
				<LanguageSearch {...props} onType={() => setTyping(true)} />
			)}
		</Popover>
	);
}

/** 위아래 화살표로 검색칸 · 언어들 · `직접 코드 입력` 사이를 옮긴다. 끝에서 더 가면 반대쪽 끝으로 돌아온다. */
function moveWithArrows(event: KeyboardEvent<HTMLElement>) {
	if ((event.key !== "ArrowDown" && event.key !== "ArrowUp") || isComposingKey(event)) return;
	const stops = [
		...event.currentTarget.querySelectorAll<HTMLElement>('input, [data-slot="popover-item"]:not(:disabled)'),
	];
	const next = stops.indexOf(event.target as HTMLElement) + (event.key === "ArrowDown" ? 1 : -1);
	event.preventDefault();
	stops.at(next % stops.length)?.focus();
}

type StepProps = Pick<LanguageAddProps, "locales" | "uiLocale" | "onAdd">;

function LanguageSearch({ locales, uiLocale, onAdd, onType }: StepProps & { onType: () => void }) {
	const m = useMessages().settings.languages;
	const [query, setQuery] = useState("");
	const options = filterLanguageOptions(query, locales, uiLocale);
	const addFirst = (event: KeyboardEvent<HTMLElement>) => {
		const [first] = options;
		const isSearching = event.target instanceof HTMLInputElement && query.trim() !== "";
		if (event.key !== "Enter" || isComposingKey(event) || !isSearching || first === undefined) return;
		// 창이 닫히며 초점을 돌려받은 `+ 언어 추가`가 같은 Enter로 다시 눌리지 않게 한다.
		event.preventDefault();
		onAdd(first.code);
	};
	return (
		<search
			className="flex w-72 flex-col gap-2"
			onKeyDown={(event) => {
				moveWithArrows(event);
				addFirst(event);
			}}
		>
			<SearchInput size="sm" autoFocus value={query} onValueChange={setQuery} placeholder={m.search} />
			<div className="flex max-h-52 flex-col overflow-y-auto">
				{options.map(({ code, name }, index) => (
					<div key={code} className="shrink-0">
						{/* Tab은 목록을 한 번에 지나 `직접 코드 입력`으로 간다. 목록 안은 화살표로 옮긴다. */}
						<PopoverItem tabIndex={index === 0 ? undefined : -1} onClick={() => onAdd(code)}>
							<span className="min-w-0 flex-1 truncate">{name}</span>
							<span className="font-mono text-ink-soft text-type-caption">{code}</span>
						</PopoverItem>
					</div>
				))}
				{options.length === 0 ? (
					<p role="status" className="m-0 px-2.5 py-2 text-ink-soft text-type-control">
						{m.searchEmpty}
					</p>
				) : null}
			</div>
			<Divider />
			<PopoverItem onClick={onType}>{m.typeCode}</PopoverItem>
		</search>
	);
}

function CodeForm({ locales, onAdd, onSearch }: StepProps & { onSearch: () => void }) {
	const m = useMessages().settings.languages;
	const [code, setCode] = useState("");
	const [error, setError] = useState<string>();
	const submit = (event: FormEvent) => {
		event.preventDefault();
		const checked = validateNewLocale(code, locales);
		setError(checked.ok ? undefined : m.codeProblems[checked.reason]);
		if (checked.ok) onAdd(checked.code);
	};
	return (
		<form className="flex w-72 flex-col gap-3" onSubmit={submit} noValidate>
			<Field label={m.codeLabel} error={error}>
				<Input
					autoFocus
					autoComplete="off"
					spellCheck={false}
					value={code}
					placeholder={m.codePlaceholder}
					onChange={(event) => {
						setCode(event.target.value);
						setError(undefined);
					}}
				/>
			</Field>
			<div className="flex items-center justify-between gap-2">
				<Button variant="quiet" size="sm" onClick={onSearch}>
					{m.backToSearch}
				</Button>
				<Button type="submit" variant="primary" size="sm">
					{m.add}
				</Button>
			</div>
		</form>
	);
}
