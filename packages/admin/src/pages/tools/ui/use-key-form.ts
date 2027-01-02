import { type RefObject, useEffect, useRef, useState } from "react";
import type { ApiKey, KeyServiceInfo } from "../../../data/types.ts";
import { AdminClientError } from "../../../shared/api/client.ts";
import { errorMessage, useMessages } from "../../../shared/i18n/i18n.tsx";
import type { Messages } from "../../../shared/i18n/ko.ts";
import { type KeyFormErrors, type KeyFormInput, validateKeyCheck, validateKeyForm } from "../model/key-form.ts";
import { findService } from "../model/key-groups.ts";

export type OpenKeyDialog =
	/**
	 * `title`은 플러그인을 부르는 이름이고, `services`는 그 플러그인이 등록한 서비스들이다. `opener`는 창을 연 버튼으로, 첫 키를
	 * 등록해 `키 등록`이 사라지면 그 자리를 잇는 `키 추가`를 가리킨다.
	 */
	| {
			kind: "create";
			title: string;
			services: readonly KeyServiceInfo[];
			opener: RefObject<HTMLButtonElement | null>;
	  }
	/** `service`는 키의 서비스를 등록한 플러그인이 있을 때만 있다. 없으면 연결을 확인할 수 없고 주소도 고칠 수 없다. */
	| { kind: "edit"; item: ApiKey; service: KeyServiceInfo | undefined };

type NewKey = { service: string; name: string; secret: string; base_url?: string };
type KeyCheckInput = { service: string; secret: string; base_url?: string } | { id: string };

export interface KeyFormOptions {
	/** 열린 대화창. `null`이면 닫혀 있다. */
	openState: OpenKeyDialog | null;
	pending: boolean;
	onCreate: (input: NewKey) => Promise<void>;
	onUpdate: (input: { id: string; name: string; secret?: string; base_url?: string }) => Promise<void>;
	onCheck: (input: KeyCheckInput) => Promise<void>;
}

interface Draft {
	service: string;
	name: string;
	baseUrl: string;
	secret: string;
}

function draftOf(state: OpenKeyDialog | null): Draft {
	if (state?.kind === "edit") {
		const { service, name, base_url } = state.item;
		return { service, name, baseUrl: base_url ?? "", secret: "" };
	}
	return { service: state?.services[0]?.service ?? "", name: "", baseUrl: "", secret: "" };
}

function checkErrorMessage(m: Messages, error: unknown, stored: boolean): string {
	if (error instanceof AdminClientError) {
		if (error.code === "BAD_REQUEST") return m.keys.checkBadRequest;
		if (error.code === "NOT_FOUND") return stored ? m.keys.checkStoredNotFound : m.keys.checkNotFound;
	}
	return m.keys.checkError;
}

type FocusTarget = keyof KeyFormErrors | "check" | "submit";

/** 잘못된 칸 가운데 화면에서 가장 위에 있는 것. */
function firstInvalid(errors: KeyFormErrors): FocusTarget {
	if (errors.name) return "name";
	return errors.baseUrl === undefined ? "secret" : "baseUrl";
}

/**
 * 요청하는 동안 꺼진 칸과 버튼은 초점을 잃는다. 돌려주는 `setTarget`에 초점을 둘 곳을 정하면, `busy`가 풀려 다시 켜진 뒤
 * 그곳으로 초점을 옮긴다.
 */
function useFocusWhenIdle(busy: boolean) {
	const [target, setTarget] = useState<FocusTarget | null>(null);
	const controls = {
		name: useRef<HTMLInputElement>(null),
		baseUrl: useRef<HTMLInputElement>(null),
		secret: useRef<HTMLInputElement>(null),
		check: useRef<HTMLButtonElement>(null),
		submit: useRef<HTMLButtonElement>(null),
	};
	const control: RefObject<HTMLElement | null> | null = target === null ? null : controls[target];
	useEffect(() => {
		if (busy || control === null) return;
		control.current?.focus();
		setTarget(null);
	}, [busy, control]);
	return { controls, setTarget };
}

/** 키 대화창의 입력값과 오류, 저장 전 연결 확인과 저장. */
export function useKeyForm({ openState, pending, onCreate, onUpdate, onCheck }: KeyFormOptions) {
	const m = useMessages();
	// 닫히는 동안에도 마지막 제목과 값을 그대로 보인다.
	const [state, setState] = useState(openState);
	const [draft, setDraft] = useState(() => draftOf(openState));
	const [errors, setErrors] = useState<KeyFormErrors>({});
	const [duplicateError, setDuplicateError] = useState<string | null>(null);
	const [submitError, setSubmitError] = useState<string | null>(null);
	const [checking, setChecking] = useState(false);
	const [feedback, setFeedback] = useState<{ tone: "info" | "error"; message: string } | null>(null);
	if (openState !== null && openState !== state) {
		setState(openState);
		setDraft(draftOf(openState));
		setErrors({});
		setDuplicateError(null);
		setSubmitError(null);
		setFeedback(null);
	}

	const busy = pending || checking;
	const { controls, setTarget: focusWhenIdle } = useFocusWhenIdle(busy);
	const info = state?.kind === "create" ? findService(state.services, draft.service) : state?.service;
	const editing = state?.kind === "edit" ? state.item : null;
	const input: KeyFormInput = {
		...draft,
		baseUrl: info?.baseUrl === true ? draft.baseUrl : undefined,
		storedBaseUrl: editing?.base_url,
	};

	/**
	 * 한 칸을 고치고 그 칸의 오류를 지운다. 주소를 바꿔서 난 비밀 키 오류는 주소를 고쳐도 지운다. 연결 확인 결과는 확인한 값이 바뀌면
	 * 사라진다.
	 */
	function change(field: Exclude<keyof Draft, "service">, value: string): void {
		setDraft((prev) => ({ ...prev, [field]: value }));
		setErrors((prev) => ({
			...prev,
			...(field === "baseUrl" && prev.secret === "baseUrlChanged" ? { secret: undefined } : {}),
			[field]: undefined,
		}));
		if (field === "name") setDuplicateError(null);
		else setFeedback(null);
	}

	/** 등록할 공급자를 바꾼다. 앞 공급자의 비밀 키가 새 공급자로 나가지 않도록 이름만 남기고 비운다. */
	function changeService(service: string): void {
		if (service === draft.service) return;
		setDraft({ service, name: draft.name, baseUrl: "", secret: "" });
		setErrors({});
		setDuplicateError(null);
		setSubmitError(null);
		setFeedback(null);
	}

	async function check(): Promise<void> {
		if (busy || openState === null) return;
		const validated = validateKeyCheck(editing !== null, input);
		const invalid = validated.ok ? {} : validated.errors;
		// 이름은 연결 확인에 쓰지 않으므로, 이름 칸의 오류는 그대로 둔다.
		setErrors(({ name }) => ({ ...invalid, name }));
		if (!validated.ok) return focusWhenIdle(firstInvalid(invalid));
		const { secret, ...address } = validated.data;
		const stored = secret === undefined && editing !== null;
		setFeedback(null);
		setChecking(true);
		try {
			await onCheck(stored ? { id: editing.id } : { service: draft.service, secret: secret ?? "", ...address });
			setFeedback({ tone: "info", message: m.keys.checkOk });
		} catch (error) {
			setFeedback({ tone: "error", message: checkErrorMessage(m, error, stored) });
		} finally {
			setChecking(false);
			focusWhenIdle("check");
		}
	}

	async function submit(): Promise<void> {
		if (busy || openState === null) return;
		setDuplicateError(null);
		setSubmitError(null);
		const validated = validateKeyForm(openState.kind, input);
		setErrors(validated.ok ? {} : validated.errors);
		if (!validated.ok) return focusWhenIdle(firstInvalid(validated.errors));
		try {
			if (validated.mode === "create") await onCreate({ service: draft.service, ...validated.data });
			else if (editing !== null) await onUpdate({ id: editing.id, ...validated.data });
		} catch (error) {
			if (error instanceof AdminClientError && error.code === "CONFLICT") {
				setDuplicateError(m.keys.duplicateError);
				focusWhenIdle("name");
			} else {
				setSubmitError(errorMessage(m, error));
				focusWhenIdle("submit");
			}
		}
	}

	return {
		state,
		draft,
		info,
		errors,
		duplicateError,
		submitError,
		feedback,
		checking,
		busy,
		controls,
		change,
		changeService,
		check,
		submit,
	};
}
