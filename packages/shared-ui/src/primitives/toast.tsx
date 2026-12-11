import { type ReactNode, useEffect, useSyncExternalStore } from "react";

export interface ToastOptions {
	action?: { label: string; onClick: () => void };
	duration?: number;
	id?: string | number;
}

type ToastItem = {
	id: string | number;
	message: ReactNode;
	action?: ToastOptions["action"];
	tone: "default" | "error";
	duration: number;
};
const listeners = new Set<() => void>();
let items: ToastItem[] = [];
let serial = 0;
let defaultDuration = 4000;
const timers = new Map<string | number, ReturnType<typeof setTimeout>>();
const notify = () =>
	listeners.forEach((listener) => {
		listener();
	});
const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => listeners.delete(listener);
};
const snapshot = () => items;

function schedule(item: ToastItem) {
	if (item.duration === Number.POSITIVE_INFINITY || item.duration <= 0) return;
	const old = timers.get(item.id);
	if (old) clearTimeout(old);
	timers.set(
		item.id,
		setTimeout(() => dismiss(item.id), item.duration),
	);
}

function pause(id: string | number) {
	const timer = timers.get(id);
	if (timer) clearTimeout(timer);
	timers.delete(id);
}

function dismiss(id?: string | number) {
	if (id === undefined) {
		for (const timer of timers.values()) clearTimeout(timer);
		timers.clear();
		items = [];
	} else {
		const timer = timers.get(id);
		if (timer) clearTimeout(timer);
		timers.delete(id);
		items = items.filter((item) => item.id !== id);
	}
	notify();
}

function show(message: ReactNode, options: ToastOptions = {}, tone: ToastItem["tone"] = "default") {
	const id = options.id ?? `toast-${++serial}`;
	const old = timers.get(id);
	if (old) clearTimeout(old);
	const duration = options.duration ?? defaultDuration;
	const item = { id, message, action: options.action, tone, duration };
	items = [...items.filter((entry) => entry.id !== id), item].slice(-3);
	schedule(item);
	notify();
	return id;
}

function error(message: ReactNode, options?: ToastOptions) {
	return show(message, options, "error");
}
function dropHint(message: ReactNode, options: Omit<ToastOptions, "duration"> & { duration?: number } = {}) {
	return show(message, { duration: Number.POSITIVE_INFINITY, ...options });
}

export const toast = Object.assign(show, { error, dropHint, dismiss });

export function Toaster({ duration = 4000 }: { duration?: number }) {
	const current = useSyncExternalStore(subscribe, snapshot, snapshot);
	useEffect(() => {
		defaultDuration = duration;
	}, [duration]);
	return (
		<div className="mt-toaster" aria-live="polite" aria-relevant="additions text">
			{current.map((item) => (
				<div className="mt-toast-row" key={item.id}>
					{/* 포인터가 토스트에 머무는 동안은 자동으로 닫지 않는다. */}
					{/* biome-ignore lint/a11y/noStaticElementInteractions: 토스트에 포인터가 머물면 닫힘 시간을 멈춘다. */}
					<div
						className="mt-toast"
						data-tone={item.tone}
						role={item.tone === "error" ? "alert" : "status"}
						onPointerEnter={() => pause(item.id)}
						onPointerLeave={() => schedule(item)}
						onFocus={() => pause(item.id)}
						onBlur={() => schedule(item)}
					>
						<span className="mt-toast-message">{item.message}</span>
						{item.action && (
							<button
								className="mt-toast-action"
								type="button"
								onClick={() => {
									try {
										item.action?.onClick();
									} finally {
										dismiss(item.id);
									}
								}}
							>
								{item.action.label}
							</button>
						)}
					</div>
				</div>
			))}
		</div>
	);
}
