import { Banner, Button, Divider, Field, Icon, Input, Popover, PopoverItem, SearchInput } from "@monti-cms/ui";
import { Plus } from "lucide-react";
import { type FormEvent, type KeyboardEvent, useState } from "react";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import { isComposingKey } from "../../../shared/lib/keyboard.ts";
import { filterLanguageOptions, validateNewLocale } from "../model/language-options.ts";

export interface LanguageAddProps {
	locales: readonly string[];
	uiLocale: string;
	pending: boolean;
	/** 서버가 거절한 이유. 창이 열려 있는 동안은 창 안에서 알린다. */
	serverError: string | null;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** 검사를 마친 표준 코드를 더한다. 저장되면 부르는 쪽이 창을 닫는다. */
	onAdd: (code: string) => void;
}

/** `+ 언어 추가`: 이름이나 코드로 찾아 고르고, 목록에 없으면 코드를 직접 적는다. */
export function LanguageAdd({ open, onOpenChange, serverError, ...props }: LanguageAddProps) {
	const m = useMessages().settings.languages;
	const [typing, setTyping] = useState(false);
	return (
		<Popover
			align="end"
			title={typing ? m.typeCode : m.add}
			open={open}
			onOpenChange={(next) => {
				onOpenChange(next);
				if (next) setTyping(false);
			}}
			trigger={
				// 저장 중에도 끄지 않는다. 창이 닫힐 때 초점이 돌아올 자리이고, 겹친 추가는 창 안의 선택지가 막는다.
				<Button>
					<Icon icon={Plus} size="sm" />
					{m.add}
				</Button>
			}
		>
			<div className="flex w-72 flex-col gap-2">
				{serverError ? <Banner tone="error">{serverError}</Banner> : null}
				{typing ? (
					<CodeForm {...props} onSearch={() => setTyping(false)} />
				) : (
					<LanguageSearch {...props} onType={() => setTyping(true)} />
				)}
			</div>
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

type StepProps = Pick<LanguageAddProps, "locales" | "uiLocale" | "pending" | "onAdd">;

function LanguageSearch({ locales, uiLocale, pending, onAdd, onType }: StepProps & { onType: () => void }) {
	const m = useMessages().settings.languages;
	const [query, setQuery] = useState("");
	const options = filterLanguageOptions(query, locales, uiLocale);
	return (
		<search className="flex flex-col gap-2" onKeyDown={moveWithArrows}>
			<SearchInput autoFocus value={query} onValueChange={setQuery} placeholder={m.search} />
			<div className="flex max-h-60 flex-col overflow-y-auto">
				{options.map(({ code, name }, index) => (
					<div key={code} className="shrink-0">
						{/* Tab은 목록을 한 번에 지나 `직접 코드 입력`으로 간다. 목록 안은 화살표로 옮긴다. */}
						<PopoverItem tabIndex={index === 0 ? undefined : -1} disabled={pending} onClick={() => onAdd(code)}>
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

function CodeForm({ locales, pending, onAdd, onSearch }: StepProps & { onSearch: () => void }) {
	const m = useMessages().settings.languages;
	const [code, setCode] = useState("");
	const [error, setError] = useState<string>();
	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (pending) return;
		const checked = validateNewLocale(code, locales);
		setError(checked.ok ? undefined : m.codeProblems[checked.reason]);
		if (checked.ok) onAdd(checked.code);
	};
	return (
		<form className="flex flex-col gap-3" onSubmit={submit} noValidate>
			<Field label={m.codeLabel} error={error}>
				<Input
					autoFocus
					autoComplete="off"
					spellCheck={false}
					value={code}
					placeholder={m.codePlaceholder}
					disabled={pending}
					onChange={(event) => {
						setCode(event.target.value);
						setError(undefined);
					}}
				/>
			</Field>
			<div className="flex items-center justify-between gap-2">
				<Button variant="quiet" size="sm" disabled={pending} onClick={onSearch}>
					{m.backToSearch}
				</Button>
				<Button type="submit" variant="primary" size="sm" disabled={pending}>
					{m.add}
				</Button>
			</div>
		</form>
	);
}
