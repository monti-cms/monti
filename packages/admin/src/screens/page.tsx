import { MontiMotion, SegmentedControl } from "@monti-cms/shared-ui";
import { EmptyState, Toast } from "@monti-cms/ui";
import { type ReactNode, useState } from "react";

// 사이드바 틀 안의 화면들이 함께 쓰는 자리: 페이지 머리, 빈 상태, 개수가 붙은 빠른 거르기, 바닥의 토스트.
// 화면(view)마다 같은 모양을 따로 그리지 않고 여기서 가져간다.

export interface ScreenPageProps {
	title: ReactNode;
	/** 제목 옆의 흐린 개수(`26편`). */
	count?: ReactNode;
	/** 머리 오른쪽의 찾기 · 보기 · 주요 버튼. */
	actions?: ReactNode;
	/** 머리 끝 칸: Monti AI 알약. 앞에 버튼이 있으면 세로 선 뒤에 선다. */
	headerEnd?: ReactNode;
	/** 오른쪽에 붙는 떠 있는 패널(파일 상세). 페이지 칸과 나란히 높이를 다 쓴다. */
	aside?: ReactNode;
	/** 바닥 가운데 잠깐 뜨는 완료 알림. */
	toast?: ReactNode;
	children: ReactNode;
}

/** 페이지 한 장: 제 안에서 스크롤하는 칸(머리와 본문)과, 있으면 오른쪽 패널 · 바닥 토스트. */
export function ScreenPage({ title, count, actions, headerEnd, aside, toast, children }: ScreenPageProps) {
	return (
		<div className="relative flex h-full min-h-0 gap-3">
			<div className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto px-8 pt-6">
				<header className="flex items-center justify-between gap-4">
					<h1 className="m-0 flex min-w-0 items-baseline gap-3 text-type-title">
						<span className="truncate">{title}</span>
						{count === undefined ? null : (
							<span className="flex-none text-muted text-type-body tabular-nums">{count}</span>
						)}
					</h1>
					<div className="flex flex-none items-center gap-3">
						{actions}
						{actions && headerEnd ? <span aria-hidden="true" className="h-4.5 w-px flex-none bg-border" /> : null}
						{headerEnd}
					</div>
				</header>
				{children}
			</div>
			{aside}
			{toast ? (
				<div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center">
					<Toast>{toast}</Toast>
				</div>
			) : null}
		</div>
	);
}

/** 비었을 때: 기다리는 Monti와 무엇이 여기에 모이는지, 처음 할 일 하나. */
export function MontiEmpty({
	title,
	description,
	action,
}: {
	title: string;
	description?: string;
	action?: ReactNode;
}) {
	return (
		<div className="flex flex-col items-center gap-4 py-16">
			<MontiMotion variant="logo" state="waiting" size="md" />
			<EmptyState title={title} description={description} action={action} />
		</div>
	);
}

export interface ChoiceProps<V extends string> {
	label: string;
	value: V;
	options: readonly { value: V; label: ReactNode }[];
	onValueChange: (value: V) => void;
}

/** 서로 배타적인 보기 전환. 고른 값을 보기 목록에서 다시 찾아 타입을 지킨다. */
export function Choice<V extends string>({ label, value, options, onValueChange }: ChoiceProps<V>) {
	return (
		<SegmentedControl
			aria-label={label}
			value={value}
			onValueChange={(next) => {
				const found = options.find((option) => option.value === next);
				if (found !== undefined) onValueChange(found.value);
			}}
			options={options}
		/>
	);
}

export interface CountFilterProps<V extends string> extends Omit<ChoiceProps<V>, "options"> {
	options: readonly { value: V; label: string; count: number }[];
}

/** 빠른 거르기: 보기마다 이름 옆에 흐린 개수가 붙는다(`전체 26 · 발행됨 9`). */
export function CountFilter<V extends string>({ options, ...props }: CountFilterProps<V>) {
	return (
		<Choice
			{...props}
			options={options.map((option) => ({
				value: option.value,
				label: (
					<span className="inline-flex items-center gap-1.5">
						{option.label}
						<span className="text-muted tabular-nums">{option.count}</span>
					</span>
				),
			}))}
		/>
	);
}

/** 고른 것 모음에 `id`를 넣거나 뺀 새 모음. */
export function withPicked(picked: ReadonlySet<string>, id: string, on: boolean): ReadonlySet<string> {
	const next = new Set(picked);
	if (on) next.add(id);
	else next.delete(id);
	return next;
}

/**
 * 확인 창이 묻는 것: 무엇을 묻는지(`subject`)와 열림. 닫혀도 `subject`는 남겨, 창이 사라지는 동안 글자가 비지 않게 한다.
 */
export function useAsk<T>() {
	const [state, setState] = useState<{ subject?: T; open: boolean }>({ open: false });
	return {
		subject: state.subject,
		open: state.open,
		ask: (subject: T) => setState({ subject, open: true }),
		close: () => setState((prev) => ({ ...prev, open: false })),
	};
}
