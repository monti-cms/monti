// 단위 테스트와 스토리가 함께 쓰는 가짜 `XMLHttpRequest`: 무엇을 보냈는지 적고, 진행 · 완료 · 끊김은 시험이 직접 일으킨다.

type ProgressHandler = (event: { lengthComputable: boolean; loaded: number; total: number }) => void;

export class FakeXhr {
	method = "";
	url = "";
	status = 0;
	body: unknown;
	abortCalls = 0;
	readonly headers: Record<string, string> = {};
	readonly upload: { onprogress: ProgressHandler | null } = { onprogress: null };
	onload: (() => void) | null = null;
	onerror: (() => void) | null = null;
	onabort: (() => void) | null = null;

	open(method: string, url: string) {
		this.method = method;
		this.url = url;
	}

	setRequestHeader(name: string, value: string) {
		this.headers[name] = value;
	}

	send(body: unknown) {
		this.body = body;
	}

	abort() {
		this.abortCalls += 1;
		this.onabort?.();
	}

	/** 서버가 이 상태로 답한 것처럼 끝낸다. */
	respond(status: number) {
		this.status = status;
		this.onload?.();
	}
}

/** 전역 `XMLHttpRequest`를 가짜로 바꾼다. 만든 요청은 `sent`에 순서대로 쌓이고, `restore`가 원래 구현을 되돌린다. */
export function installFakeXhr() {
	const sent: FakeXhr[] = [];
	const original = Object.getOwnPropertyDescriptor(globalThis, "XMLHttpRequest");
	class RecordedXhr extends FakeXhr {
		constructor() {
			super();
			sent.push(this);
		}
	}
	Object.defineProperty(globalThis, "XMLHttpRequest", { configurable: true, writable: true, value: RecordedXhr });
	const restore = () => {
		if (original) Object.defineProperty(globalThis, "XMLHttpRequest", original);
		else Reflect.deleteProperty(globalThis, "XMLHttpRequest");
	};
	return { sent, restore };
}
