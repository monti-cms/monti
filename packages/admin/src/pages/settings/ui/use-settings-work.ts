import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import { configQueries, schemaQueries } from "../../../entities/schema/api/queries.ts";
import { sessionEpochOf } from "../../../entities/session/api/queries.ts";
import { useAdminClient } from "../../../shared/api/provider.tsx";
import { useMessages } from "../../../shared/i18n/i18n.tsx";
import type { LeaveScope } from "../../../shared/lib/leave-guard.ts";
import { type CollectionsLocation, type NavigateCollections, placeLeft } from "../model/collections-location.ts";
import type { CollectionDraft, FieldDraft } from "../model/schema-draft.ts";
import { type FieldPlace, own, placeId } from "../model/schema-edit.ts";
import { isDeletionWidened } from "../model/schema-merge.ts";
import { type DraftErrors, problemsLeft } from "../model/schema-save.ts";
import { type ChangeTarget, dirtyTabsOf, settingsChangesOf } from "../model/settings-changes.ts";
import {
	type CollectionsEdit,
	collectionsEditOf,
	collectionWrittenAt,
	editLocales,
	editSiteName,
	fieldWrittenAt,
	isDraftDirty,
	type SettingsDraft,
	withCollectionsEdit,
	writeCollection,
	writeField,
} from "../model/settings-draft.ts";
import {
	type Impact,
	impactsOf,
	type PlaceErrors,
	placeToShow,
	type SettledDraft,
	settleSettings,
} from "../model/settings-save.ts";
import type { SettingsActiveTab } from "../model/settings-tab.ts";
import { useSessionState } from "./use-session-state.ts";
import { useSettingsSave } from "./use-settings-save.ts";

/** 초안에 아직 넣지 않은 새 컬렉션 · 새 필드 폼. */
export type CreatingKind = "collection" | "field";

interface WorkState {
	draft: SettingsDraft;
	/** 저장하려다 찾은 자리마다의 문제와, 사이트 이름이 비었는지. */
	errors: PlaceErrors;
	isNameEmpty: boolean;
	/** 화면 위에 띄우는 저장 실패 안내. */
	message: string | null;
	/** 확인 창이 묻고 있는지와, 마지막으로 물은 변경. 창이 닫히는 동안에도 내용이 남는다. */
	isAsking: boolean;
	asking: readonly Impact[];
	/** 지워도 된다고 답한 변경. 충돌 뒤 범위가 넓어지면 다시 묻는다. */
	confirmed: readonly Impact[];
	/** 문제를 찾을 때마다 오르는 수. 잘못된 칸으로 초점을 옮길 때를 안다. */
	attempt: number;
	/** 저장을 마치거나 되돌릴 때마다 오르는 수. 한 번의 편집에만 딸린 화면 상태를 여기에 묶는다. */
	round: number;
}

const START: WorkState = {
	draft: {},
	errors: {},
	isNameEmpty: false,
	message: null,
	isAsking: false,
	asking: [],
	confirmed: [],
	attempt: 0,
	round: 0,
};

const CLEAR = { message: null, isAsking: false, confirmed: [] } as const;

/** 폼의 칸들이 값을 읽고 고치는 곳. */
export interface FormEditor<D extends CollectionDraft | FieldDraft> {
	draft: D;
	errors: DraftErrors;
	pending: boolean;
	attempt: number;
	round: number;
	change: (patch: Partial<D>) => void;
	/** 저장하지 않고 칸 하나의 문제만 알린다. */
	report: (problem: DraftErrors) => void;
}

interface WorkOptions {
	activeTab: SettingsActiveTab;
	location: CollectionsLocation;
	onSelectTab: (next: SettingsActiveTab) => void;
	onNavigate: NavigateCollections;
	onNotify: (message: string) => void;
}

/** 지금 열린 컬렉션이나 필드의 자리 이름. */
function openedId({ collection, field, view, preview }: CollectionsLocation): string | undefined {
	if (collection === undefined) return undefined;
	if (field !== undefined) return placeId({ collection, path: field });
	return view === undefined && preview === undefined ? collection : undefined;
}

/** 설정 화면이 쥔 통합 초안: 사이트 이름 · 언어 · 컬렉션의 편집과 한 번의 저장 · 되돌리기. */
export function useSettingsWork({ activeTab, location, onSelectTab, onNavigate, onNotify }: WorkOptions) {
	const client = useAdminClient();
	const queryClient = useQueryClient();
	const m = useMessages().settings;
	const tab = activeTab.kind === "builtin" ? activeTab.tab : undefined;
	const tabRef = useRef(tab);
	tabRef.current = tab;
	const config = useQuery({ ...configQueries.get(client), enabled: tab !== undefined });
	const schema = useQuery({ ...schemaQueries.get(client), enabled: tab === "languages" || tab === "collections" });
	const { epoch, value: state, update } = useSessionState(START);
	const { pending, send } = useSettingsSave(onNotify);
	const [creating, setCreating] = useState<CreatingKind | null>(null);
	const [isCreateBlocking, setCreateBlocking] = useState(false);

	const noteCreating = useCallback((kind: CreatingKind | null) => {
		setCreating(kind);
		if (kind === null) setCreateBlocking(false);
	}, []);

	const isDev = config.data?.dev === true;
	/** 운영 서버로 확인됐는지. 설정을 읽는 동안은 아직 모르고, 다 읽은 설정에 `dev`가 없으면 운영 서버다. */
	const isReadOnly = config.data !== undefined && !isDev;
	const isDirty = isDraftDirty(state.draft);
	const savedCollections = schema.data?.collections ?? {};
	const edit = collectionsEditOf(state.draft, savedCollections);

	const editDraft = (change: (draft: SettingsDraft) => SettingsDraft, rest: Partial<WorkState> = {}) =>
		update((prev) => ({ ...prev, ...CLEAR, draft: change(prev.draft), ...rest }));
	const editCollections = (change: (edit: CollectionsEdit) => CollectionsEdit) =>
		editDraft((draft) => withCollectionsEdit(draft, change(collectionsEditOf(draft, savedCollections))), {
			errors: {},
		});

	/** 자리 하나의 폼. `write`는 고친 값을 편집에 적는다. */
	const editorAt = <D extends CollectionDraft | FieldDraft>(
		id: string,
		draft: D,
		write: (edit: CollectionsEdit, patch: Partial<D>) => CollectionsEdit,
	): FormEditor<D> => ({
		draft,
		errors: own(state.errors, id) ?? {},
		pending,
		attempt: state.attempt,
		round: state.round,
		change: (patch) =>
			update((prev) => ({
				...prev,
				...CLEAR,
				draft: withCollectionsEdit(prev.draft, write(collectionsEditOf(prev.draft, savedCollections), patch)),
				errors: { ...prev.errors, [id]: problemsLeft(own(prev.errors, id) ?? {}, patch) },
			})),
		report: (problem) =>
			update((prev) => ({
				...prev,
				errors: { ...prev.errors, [id]: { ...own(prev.errors, id), ...problem } },
				attempt: prev.attempt + 1,
			})),
	});

	const showProblem = ({ errors, isNameEmpty }: SettledDraft) => {
		const opened = tab === "collections" ? openedId(location) : undefined;
		const place = placeToShow(errors, opened);
		const isShown = tab === "site" ? isNameEmpty : opened !== undefined && own(errors, opened) !== undefined;
		if (isShown) return;
		if (isNameEmpty) onSelectTab({ kind: "builtin", tab: "site" });
		else if (place) {
			const { collection, path } = place;
			const preview = path !== undefined && collection === location.collection ? location.preview : undefined;
			onNavigate({ collection, field: path, preview });
		}
	};

	const submit = (draft: SettingsDraft, impacts: readonly Impact[]) => {
		update((prev) => ({ ...prev, ...CLEAR, draft, errors: {}, isNameEmpty: false }));
		if (!isDraftDirty(draft)) return;
		send(draft, {
			onSchemaSaved: () =>
				update((prev) => ({ ...prev, draft: { siteName: prev.draft.siteName }, round: prev.round + 1 })),
			onNameSaved: () => update((prev) => ({ ...prev, draft: { ...prev.draft, siteName: undefined } })),
			onRebased: ({ draft: rebased, released: [collection] }) => {
				update((prev) => ({ ...prev, draft: rebased, confirmed: impacts }));
				if (collection !== undefined) onNavigate({ collection });
			},
			onError: (message) => {
				update((prev) => ({ ...prev, message }));
				// 플러그인 탭에 가 있으면 화면 위의 안내가 보이지 않는다.
				if (tabRef.current === undefined) onNotify(message);
			},
		});
	};

	const save = () => {
		if (!isDev || pending) return;
		if (creating !== null) return setCreateBlocking(true);
		if (!isDirty) return;
		const settled = settleSettings(state.draft);
		const { errors, isNameEmpty } = settled;
		if (isNameEmpty || Object.keys(errors).length > 0) {
			update((prev) => ({ ...prev, ...CLEAR, errors, isNameEmpty, attempt: prev.attempt + 1 }));
			return showProblem(settled);
		}
		const impacts = impactsOf(settled.draft);
		if (isDeletionWidened(state.confirmed, impacts)) {
			update((prev) => ({ ...prev, errors, isAsking: true, asking: impacts, message: null }));
		} else submit(settled.draft, impacts);
	};

	return {
		config,
		schema,
		isDev,
		isReadOnly,
		isDirty,
		dirtyTabs: dirtyTabsOf(state.draft),
		/** 저장하지 않은 변경들과, 그 하나의 자리로 옮기기. 적던 새 폼이 있으면 여느 이동처럼 먼저 묻는다. */
		changes: settingsChangesOf(state.draft),
		goToChange: (target: ChangeTarget) =>
			target.tab === "collections" ? onNavigate(target.location) : onSelectTab({ kind: "builtin", tab: target.tab }),
		pending,
		/** 로그인 세션마다 다른 수. 새로 만드는 폼을 여기에 묶는다. */
		epoch,
		creating,
		setCreating: noteCreating,
		message: state.message ?? (creating !== null && isCreateBlocking ? m.collections.finishCreate[creating] : null),
		siteName: {
			value: state.draft.siteName?.mine ?? config.data?.name ?? "",
			isEmpty: state.isNameEmpty,
			change: (name: string) =>
				editDraft((draft) => editSiteName(draft, config.data?.name ?? "", name), { isNameEmpty: false }),
		},
		locales: state.draft.locales?.mine ?? schema.data?.locales ?? [],
		changeLocales: (change: (locales: readonly string[]) => readonly string[]) =>
			editDraft((draft) => {
				const saved = schema.data?.locales ?? [];
				return editLocales(draft, saved, change(draft.locales?.mine ?? saved));
			}),
		/** 초안까지 담은 컬렉션들과, 마지막으로 저장된 컬렉션들. */
		collections: edit.mine,
		savedCollections: edit.base,
		editCollections,
		fieldEditor: (place: FieldPlace): FormEditor<FieldDraft> | undefined => {
			const draft = fieldWrittenAt(edit, place);
			return (
				draft &&
				editorAt(placeId(place), draft, (current, patch) =>
					writeField(current, place, { ...(fieldWrittenAt(current, place) ?? draft), ...patch }),
				)
			);
		},
		collectionEditor: (key: string): FormEditor<CollectionDraft> | undefined => {
			const draft = collectionWrittenAt(edit, key);
			return (
				draft &&
				editorAt(key, draft, (current, patch) =>
					writeCollection(current, key, { ...(collectionWrittenAt(current, key) ?? draft), ...patch }),
				)
			);
		},
		save,
		revert: () => {
			if (pending) return;
			update((prev) => ({ ...START, attempt: prev.attempt, round: prev.round + 1 }));
			// 초안에만 있던 곳을 보고 있었으면 적던 새 필드와 함께 떠난다.
			const next = tab === "collections" ? placeLeft(location, schema.data?.collections ?? {}) : undefined;
			if (next) onNavigate(next, { replace: true, force: true });
		},
		isAsking: state.isAsking,
		asking: state.asking,
		answer: (isConfirmed: boolean) => {
			update((prev) => ({ ...prev, isAsking: false }));
			if (isConfirmed && !pending) submit(settleSettings(state.draft).draft, state.asking);
		},
		/** 지금 옮기면 잃는 것이 있는지. 보내 둔 초안은 떠나도 저장된다. */
		losesWork: (scope: LeaveScope): boolean => {
			if (pending || sessionEpochOf(queryClient) !== epoch) return false;
			return creating !== null || (scope === "leave" && isDirty);
		},
	};
}

export type SettingsWork = ReturnType<typeof useSettingsWork>;
