// 읽기 전용 코드 블록이 화면에 그려진 횟수. 코드 연결은 그려진 줄을 찾으므로 늦게 그려진 코드를 이것으로 안다.

let drawn = 0;
const listeners = new Set<() => void>();

export const readerCount = (): number => drawn;

export function watchReaders(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

/** 코드 블록을 새로 그렸다고 알린다. */
export function announceReader(): void {
	drawn += 1;
	for (const listener of listeners) listener();
}
