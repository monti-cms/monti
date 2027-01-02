type GroupTerm =
	| "cancelLink"
	| "changed"
	| "close"
	| "confirm"
	| "connect"
	| "copied"
	| "copy"
	| "copySource"
	| "disconnect"
	| "draft"
	| "edit"
	| "entry"
	| "excluded"
	| "include"
	| "link"
	| "media"
	| "open"
	| "outdated"
	| "published"
	| "removeMark"
	| "seen"
	| "sourceChanged"
	| "unlink"
	| "unseen"
	| "untranslated";

/** 부품의 여러 라벨 묶음은 같은 언어의 기본 문구를 한곳에서 조립한다. */
export function messagesOf<T extends Record<GroupTerm, string>>(terms: T) {
	return {
		...terms,
		status: {
			draft: terms.draft,
			changed: terms.changed,
			published: terms.published,
			untranslated: terms.untranslated,
		},
		kindLabels: {
			entry: terms.entry,
			media: terms.media,
		},
		linkCard: {
			card: terms.link,
			open: terms.open,
			copy: terms.copy,
			copied: terms.copied,
			edit: terms.edit,
			unlink: terms.unlink,
		},
		markCard: {
			edit: terms.edit,
			remove: terms.removeMark,
		},
		sourceMargin: {
			unseen: terms.unseen,
			seen: terms.seen,
			outdated: terms.outdated,
			excluded: terms.excluded,
			link: terms.connect,
			unlink: terms.disconnect,
			include: terms.include,
			confirm: terms.confirm,
			linking: terms.cancelLink,
			copy: terms.copySource,
			changed: terms.changed,
			changedTitle: terms.sourceChanged,
			close: terms.close,
		},
	};
}
