// 사이트의 틀이 쓰는 글. 글의 내용은 Monti에 있고, 여기에는 목록의 제목이나 안내만 있다.

const ko = {
	posts: "글",
	allPosts: "모든 글",
	noPosts: "아직 글이 없습니다.",
	untitled: "제목 없음",
	draft: "초안",
	toc: "목차",
	languages: "언어",
	footnoteBack: "본문으로 돌아가기",
	notFound: "페이지를 찾을 수 없습니다",
	preview: "초안 미리보기",
	exitPreview: "미리보기 끝내기",
};

export type Words = typeof ko;

const translations: Record<string, Words> = {
	en: {
		posts: "Posts",
		allPosts: "All posts",
		noPosts: "No posts yet.",
		untitled: "Untitled",
		draft: "Draft",
		toc: "Contents",
		languages: "Languages",
		footnoteBack: "Back to text",
		notFound: "Page not found",
		preview: "Draft preview",
		exitPreview: "Exit preview",
	},
	ja: {
		posts: "記事",
		allPosts: "すべての記事",
		noPosts: "まだ記事がありません。",
		untitled: "無題",
		draft: "下書き",
		toc: "目次",
		languages: "言語",
		footnoteBack: "本文に戻る",
		notFound: "ページが見つかりません",
		preview: "下書きのプレビュー",
		exitPreview: "プレビューを終了",
	},
};

/** `locale`의 글. 번역이 없는 언어는 한국어다. */
export function wordsOf(locale: string): Words {
	return translations[locale] ?? ko;
}
