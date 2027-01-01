# `@monti-cms/admin`

Monti 관리자 화면. `@monti-cms/ui`로 그리고, 사이트의 HTTP API(`@monti-cms/http`)에 붙는다. 화면이 받는 값의 타입은 모두 `@monti-cms/core`에서 뽑는다(`src/data/types.ts`: core의 `Monti`에서 뽑은 `Entry`, `MediaDetail`, `TrashItem`, `ApiKey` 등. 복사하지 않는다). 그래서 core가 바뀌면 화면과 데모 데이터(fixture)에서 컴파일 오류가 난다.

```sh
pnpm --filter @monti-cms/admin dev               # 서버 없이 데모 데이터로 도는 앱: http://localhost:5174/?scenario=default#/c/posts
pnpm --filter @monti-cms/admin storybook         # 스토리, 밝게 · 어둡게
pnpm --filter @monti-cms/admin test
```

사이트는 `<MontiAdmin />`(`@monti-cms/admin`)과 `@monti-cms/admin/styles.css`를 놓는다. `@monti-cms/admin/screen-mode`는 첫 그림 전에 화면 모드를 거는 스크립트를 준다.

## 서버에 연결하기

`<MontiAdmin />`은 따로 정하지 않으면 `/api`의 HTTP API와 통신하고, 파일은 발급받은 업로드 주소로 `PUT`해서 보낸다.

```tsx
import { MontiAdmin } from "@monti-cms/admin";
import "@monti-cms/admin/styles.css";

export const Admin = () => <MontiAdmin baseUrl="/cms/api" />;
```

| Prop | 기본값 | |
|---|---|---|
| `baseUrl` | `"/api"` | API의 주소. `?`와 `#`는 넣을 수 없다 |
| `basePath` | `"/admin"` | 관리자 화면이 마운트되는 브라우저 경로 접두사(`"/"`이면 사이트 루트) |
| `credentials` | `"same-origin"` | 모든 요청의 쿠키 정책 |
| `headers` | 없음 | 모든 요청에 붙일 헤더, 또는 헤더를 만드는 함수(비동기 가능) |
| `fetch` | 브라우저의 `fetch` | 요청을 보내는 방법을 바꾼다 |
| `transport` | `putFile` | 업로드 주소로 파일 바이트를 보내는 방법을 바꾼다 |
| `plugins` | 없음 | 화면 확장 플러그인(`defineAdminPlugin`) |
| `blocks` | 없음 | 사이트의 맞춤 블록 정의. `monti.config.ts`의 `blocks`와 같은 목록이다 |
| `marks` | 없음 | 사이트의 맞춤 마크 정의. `monti.config.ts`의 `marks`와 같은 목록이다 |
| `components` | 없음 | 그것들을 그리는 컴포넌트. `<MontiDoc />`의 `components`와 같은 맵이다 |
| `editorComponents` | 없음 | 편집기 본문에서만 `components` 대신 쓰는 블록 컴포넌트 |
| `editorMarks` | 없음 | 맞춤 마크마다의 아이콘, 이름, 속성 편집 UI |
| `codeEditor` | 없음 | 기본 편집 칸 대신 쓰는 코드 블록 편집기 |

`fetch`, `headers`, `transport`, `plugins`, `blocks`, `marks`, `components`, `editorComponents`, `editorMarks`, `codeEditor`를 새로 넘기면 다시 로그인하거나 화면을 초기화하지 않고 다음 요청부터 쓴다. `baseUrl`, `basePath`, `credentials`가 바뀌면 이전 세션과 라우터를 격리하고, 이전 화면과 캐시를 버린 뒤 세션부터 다시 확인한다.

`createHttpAdminClient(options)`는 같은 클라이언트를 화면 밖에서 쓰게 해 준다. 실패하면 `AdminClientError`로 거절하고, 예상하지 못한 오류의 원문은 메시지에 싣지 않는다. `AbortSignal`로 취소한 호출은 `AdminClientError`로 감싸지 않고 원래 취소 사유 그대로 거절한다.

### 맞춤 블록

사이트가 쓰는 `blocks`, `marks`, `components`를 그대로 넘기면 편집기가 맞춤 블록을 블로그의 컴포넌트로 그린다.

```tsx
<MontiAdmin blocks={blocks} marks={marks} components={components} />
```

- 등록한 블록은 `/` 메뉴에 나오고, 속성은 Zod `attrs` 스키마로 만든 폼에서 고친다. `holds`가 `"blocks"`나 `"text"`인 블록은 컴포넌트 안에서 바로 쓴다.
- 컴포넌트는 `children`을 늘 그려야 한다. 그리지 않는 동안(`{open && children}`)에는 쓸 자리가 없다. CSS나 `<details>`로 접는다.
- 오류를 던지거나 Promise를 돌려주는 컴포넌트는 기본 카드로 대신하고, 안의 글은 그대로 고칠 수 있다.
- 컴포넌트는 마크업만 가져온다. 컴포넌트의 CSS는 관리자 페이지에서도 불러온다.
- 읽기 화면(미리보기, 비교, 플러그인 화면의 `ReadingDoc`)도 같은 컴포넌트를 쓴다. 이미지, 파일, 링크, 표는 관리자의 것을 쓴다.
- 블록이나 마크를 더하거나 빼거나 블록의 `holds`, `children`을 바꾸면 열린 편집기가 저장하지 않은 글을 지닌 채 다시 열리고, 되돌리기 이력은 비워진다.

등록한 `marks`는 서식 막대 끝에 아이콘 단추로 나오고, 이름은 말풍선으로 보인다. 다 들어가지 않는 것은 `더 보기`에 아이콘과 이름으로 모인다. 속성이 없는 마크는 누르면 켜지고 꺼지며, 속성이 있는 마크는 Zod 스키마로 만든 폼을 연다. 속성이 글 하나뿐이면 한 줄 폼이다. 속성이 있는 마크 안에 커서를 두면 이름과 값을 보이는 카드가 떠서, 그 마크를 그 자리에서 고치거나 뺀다(링크와 겹치면 링크 카드가 먼저다). 폼도 `Editor`도 없는 마크의 카드에서는 빼기만 할 수 있다. 폼에서 고칠 수 없는 필수 속성(안쪽 객체, 목록)이 있는 마크는 아래의 `Editor`를 주지 않으면 단추가 없지만, 이미 글에 걸린 것은 그대로 남는다. 컴포넌트가 없거나 오류를 던지거나 Promise를 돌려주는 마크는 글자만 보인다.

따로 정하지 않은 마크는 형광펜 아이콘과 `type` 이름으로 보인다. `editorMarks`로 마크마다 아이콘이나 이름을 바꾼다.

```tsx
import type { EditorMarkConfigsFor } from "@monti-cms/admin";
import { Palette } from "lucide-react";

export const editorMarks: EditorMarkConfigsFor<typeof marks> = {
	color: { icon: Palette, label: "글자색" },
};
```

`icon`은 [Lucide](https://lucide.dev) 아이콘 컴포넌트다. 가져오려면 사이트에 `lucide-react`를 설치한다. `marks`가 `type`의 글자를 그대로 지니면(`as const satisfies readonly MarkDefinition[]`) `EditorMarkConfigsFor`는 그 마크 이름만 받는다.

`Editor`는 서식 막대와 카드에서 폼 대신 선다. `attrs`가 없는 마크는 `Editor`가 있어도 켜지고 꺼지기만 한다.

```tsx
export const editorMarks: EditorMarkConfigsFor<typeof marks> = {
	color: {
		icon: Palette,
		label: "글자색",
		Editor: ({ attrs, apply, remove, close }) => (
			<div>
				{(["red", "yellow"] as const).map((color) => (
					<button key={color} type="button" aria-pressed={attrs.color === color} onClick={() => apply({ color })}>
						{color}
					</button>
				))}
				<button type="button" onClick={remove}>빼기</button>
				<button type="button" onClick={close}>닫기</button>
			</div>
		),
	},
};
```

| prop (`EditorMarkEditorProps`) | |
|---|---|
| `type`, `attrs` | 마크와 그 속성. 아직 걸지 않았으면 필수 속성은 빈 값이고, 안쪽 객체와 목록은 빠져 있다. 저장된 속성이 스키마에 맞지 않으면 그 속성도 빠져 있다. 그래서 속성은 모두 없을 수 있는 타입(`Partial`)이므로 `attrs.target?.id`처럼 확인하고 읽는다 |
| `active` | 고치는 글자 전체에 마크가 걸려 있는지 |
| `apply(patch, options?)` | 마크를 걸거나 `patch`에 있는 속성만 바꾼다(`undefined`면 뺀다). 글자 조각 하나라도 스키마에 맞지 않으면 아무것도 바꾸지 않고 `false`를 돌려준다. 창은 열린 채이고, 한 번 부를 때마다 되돌리기 한 번이다.<br>`{ removeEmpty: true }`를 주고 `patch`로 비우기만 하면(값이 모두 `undefined`), 스키마에 맞지 않게 된 조각 가운데 스키마의 속성이 하나도 남지 않은 조각에서는 마크를 뺀다. 스키마에 없는 속성은 남은 것으로 치지 않는다 |
| `remove()` | 마크를 빼고 창을 닫는다 |
| `close()` | 창을 닫고 본문으로 돌아간다 |

창이 닫히는 순간부터 이 함수들은 아무 일도 하지 않고 `apply`는 `false`를 돌려준다. 오류를 던지거나 Promise를 돌려주는 `Editor`는 폼으로 대신하고, 폼을 만들 수 없으면 짧은 안내를 보인다.

`scope`는 마크를 걸 수 있는 곳이다. `"prose"`(기본값), 코드 블록의 글자에만 거는 `"code"`, 둘 다인 `"both"`가 있다. 코드에만 거는 마크는 서식 막대에 나오지 않고, 아래의 `codeEditor`가 건다.

### 본문에서 블록 바로 고치기 (`editorComponents`)

속성이나 자식을 본문 안에서 고치려면 블록에 편집기 전용 컴포넌트를 준다. 읽기 화면에서는 쓰지 않는다.

```tsx
import type { EditorBlockComponentsFor } from "@monti-cms/admin";

export const editorComponents: EditorBlockComponentsFor<typeof blocks> = {
	callout: ({ attrs, children, readOnly, setAttrs }) => (
		<aside data-tone={attrs.tone}>
			{readOnly ? null : (
				<select
					value={attrs.tone}
					onChange={(event) => setAttrs({ tone: event.target.value as typeof attrs.tone })}
				>
					<option>info</option>
					<option>warning</option>
				</select>
			)}
			{children}
		</aside>
	),
	tabs: ({ children, addChild }) => (
		<section>
			{children}
			{addChild ? <button type="button" onClick={() => addChild()}>+ 탭</button> : null}
		</section>
	),
};
```

블로그 컴포넌트의 props(`attrs`, `children`, `block`, `media`, `mediaList`)에 다음을 더 받는다.

| Prop | |
|---|---|
| `setAttrs(patch)` | `patch`에 적은 속성만 바꾼다(`undefined`면 뺀다). 결과가 스키마에 맞지 않거나 읽기 전용이면 아무것도 바꾸지 않고 `false`를 돌려준다 |
| `childAt` | 커서나 고른 것이 든 직계 자식의 차례. 없으면 `null`이다 |
| `focusChild?(index)` | 직계 자식 안으로 커서와 초점을 옮긴다 |
| `addChild?(type?, attrs?, ownPatch?)` | 끝에 자식을 더한다. `type`이 없으면 더할 수 있는 첫 종류다. `attrs`가 없으면 필수 속성을 먼저 묻고 `true`를 돌려준다. `attrs`를 주면(맞춤 블록과 내장 `codeBlock`) 묻지 않고 바로 넣는다. 폼으로 물을 수 없는 필수 속성이 있는데 `attrs`를 주지 않은 때나 중첩할 수 있는 깊이를 넘는 때처럼 더할 수 없으면 `false`를 돌려준다. 정의에 `children`이 없으면 이 함수도 없다 |
| `setChildAttrs?(index, patch, ownPatch?)` | `setAttrs`처럼 직계 자식의 속성을 바꾼다. 맞춤 블록과 내장 `codeBlock`(`language`, `title`과 그 밖의 JSON 값)에 된다 |
| `removeChild?(index, ownPatch?)` | 직계 자식을 지운다 |
| `remove()` | 블록을 지운다 |
| `selectOuter?()` | 바로 바깥의 맞춤 블록을 고른다. 바깥에 없거나 읽기 전용이면 이 함수도 없다 |
| `readOnly`, `selected` | 본문이 읽기 전용인지(발행본 보기), 이 블록을 골랐는지 |

`ownPatch`는 이 블록의 속성을 함께 바꾼다. 탭 이름을 바꾸면서 기본 탭도 맞출 때 쓴다. 이 함수들은 자식과 이 블록을 모두 검사하고 되돌리기 한 번이며, 어느 하나라도 스키마에 맞지 않거나 차례가 범위 밖이면 아무것도 바꾸지 않고 `false`를 돌려준다. `focusChild`, `setChildAttrs`, `removeChild`는 블록을 담는 블록에만 있다.

본문은 이벤트가 끝난 뒤에 다시 그려진다. 그래서 글자를 치는 칸은 제 상태를 따로 두고 거기서(또는 초점이 떠날 때) `setAttrs`를 부른다. 그러지 않으면 글자를 칠 때 커서가 칸 끝으로 튄다.

발행본 보기(`readOnly`)에서는 위처럼 고치는 단추와 칸을 숨긴다. 거기서는 `setAttrs`와 `remove`를 불러도 아무 일도 하지 않고, `childAt`은 `null`이며, 나머지 함수는 없다.

편집기의 속성 폼과 지우기 단추는 그 곁에 그대로 있다. 기본 `+ 추가`는 없으므로, `children`이 있는 블록은 `addChild`를 부르는 단추를 직접 그린다. 컴포넌트를 그리지 못한 동안에는 기본 카드와 함께 `+ 추가`가 다시 나온다. `children`과, 오류를 던지거나 Promise를 돌려주는 컴포넌트의 규칙은 위와 같다.

### 코드 블록 고치기 (`codeEditor`)

`codeEditor`는 초안과 발행본 보기에서 기본 코드 편집 칸을 대신한다. 만들어 둔 것은 [`@monti-cms/blocks`](../blocks)에 있다. 직접 만들려면 코드를 쓰는 자리인 `children`을 한 번 그린다.

```tsx
import type { EditorCodeBlockConfig } from "@monti-cms/admin";

export const codeEditor: EditorCodeBlockConfig = {
	Editor: ({ block, readOnly, setAttrs, children }) => (
		<figure>
			{readOnly ? null : (
				<button type="button" onClick={() => setAttrs({ lineNumbers: !block.attrs?.lineNumbers })}>
					줄 번호
				</button>
			)}
			<pre>{children}</pre>
		</figure>
	),
};
```

| Prop | |
|---|---|
| `block`, `code` | 코드 블록과 그 글 |
| `selection`, `activeMarks` | 코드에서 고른 자리(밖이면 `null`)와 거기에 걸린 마크 |
| `allowedCodeMarks` | 여기서 코드에 걸 수 있는 마크 |
| `setAttrs(patch)` | `patch`에 든 속성만 바꾼다 |
| `setCodeMark(type, attrs?)` | 고른 글자에 마크를 건다. `null`이면 뺀다 |
| `materialize({ content, attrs })` | 글과 속성을 되돌리기 한 번으로 함께 바꾼다 |
| `setDecorations(decorations, expected?)` | 코드를 바꾸지 않고 색칠한다. 코드나 언어가 `expected`와 달라졌으면 버린다 |
| `renderMark(mark, children)` | `components[mark.type]`으로 `children`을 감싼다. 읽기 전용에서 코드를 직접 그리는 편집기가 쓴다. 컴포넌트가 없거나 그리지 못하면 `children`만 남는다 |
| `parentType`, `readOnly`, `selected` | 바로 바깥 블록의 종류(없으면 `null`), 본문이 읽기 전용인지, 블록을 골랐는지 |

고치는 함수들은 저장할 수 없는 값이거나 본문이 읽기 전용이면 아무것도 바꾸지 않고 `false`를 돌려준다. `Editor` 옆에 함수를 둘 더 둘 수 있고, 돌려준 것은 그 편집과 함께 되돌아온다.

- `onTextEdit({ before, from, to, inserted, attrs })`: 코드의 글자가 바뀔 때마다 부른다. 옮겨 간 줄 번호처럼 바꿀 속성이나 `null`을 돌려준다.
- `onFirstMark({ block, allowedCodeMarks })`: 마크가 없던 코드 블록에 처음 마크를 걸 때 부른다. 대신 적을 `content`와 `attrs`나 `null`을 돌려준다.

오류를 던지거나 Promise를 돌려주는 `Editor`는 기본 편집 칸으로 대신한다.

데모 앱(`pnpm dev`)과 카탈로그 스토리는 서버 대신 메모리의 데모 데이터로 돈다(`MontiAdminDemo`). 데모 앱에 `?api=<경로>`를 붙이면 같은 출처의 서버에 연결한다. 그 밖의 값은 무시한다.

## Next.js (`@monti-cms/admin/next`)

App Router 사이트의 서버 쪽 연결. Next.js 16.4.6 이상(`>=16.4.6`)이 필요하다. 16.0은 아래의 두 번 재검증이 한 요청에서 일어나면 두 번째를 빠뜨린다. 서버 파일에서만 가져온다.

```tsx
// next.config.ts
import { withMonti } from "@monti-cms/admin/next/config";
export default withMonti({ /* 사이트의 Next.js 설정 */ });

// lib/monti.ts: `monti`는 `startMonti`가 돌려준 것
import { attachNextRevalidation } from "@monti-cms/admin/next";
attachNextRevalidation(monti);

// app/admin/api/[...path]/route.ts
import { adminRoute } from "@monti-cms/admin/next";
export const { GET, POST, PATCH, DELETE } = adminRoute(monti, { basePath: "/admin/api" });

// app/admin/layout.tsx: `import "@monti-cms/admin/styles.css"`는 여기에 두어 공개 페이지에 관리자의 스타일이 섞이지 않게 한다

// app/admin/[[...path]]/page.tsx
import { AdminPage } from "@monti-cms/admin/next";
export default function Page() {
	return <AdminPage baseUrl="/admin/api" basePath="/admin" />;
}

// app/layout.tsx
import { PreviewBar } from "@monti-cms/admin/next";
export default function Layout({ children }: { children: React.ReactNode }) {
	return (
		<html lang="ko" suppressHydrationWarning>
			<body>
				{children}
				<PreviewBar apiPath="/admin/api" />
			</body>
		</html>
	);
}

// 공개 페이지
const entry = await monti.entries.get({ id, locale, draft: await isDraftPreview(monti) });
```

루트 레이아웃의 `<html>`에는 `suppressHydrationWarning`을 둔다. `<AdminPage>`의 화면 모드 스크립트가 하이드레이션 전에 `<html>`의 `data-theme`과 `color-scheme`을 바꾸므로, 없으면 React가 서버의 HTML과 다르다고 경고한다. 이 설정은 그 요소 하나의 속성에만 적용된다.

| 내보내는 것 | |
|---|---|
| `adminRoute(monti, { basePath?, cookie? })` | HTTP API(`@monti-cms/http`, 옵션도 같다)에 두 주소를 더한다. `GET <basePath>/preview?path=/posts/a`는 로그인된 관리자에게 초안 모드를 켜고 `path`로 보내고, `?id=<id>&locale=<locale>`이면 `monti.config.ts`의 `preview`가 정한 그 글의 주소로 보내고(아래 참고), `GET <basePath>/preview/exit`는 끈다. 사이트를 떠나는 경로와 다른 사이트에서 온 요청은 거절한다 |
| `isDraftPreview(monti, { cookieName? })` | 이 요청에 초안을 보여도 되는지. 초안 모드가 켜져 있고 **관리자 세션도** 유효해야 한다. 초안 모드가 꺼져 있으면 쿠키를 읽지 않아 페이지가 정적으로 남는다. `adminRoute`에 `cookie.name`을 줬으면 같은 이름을 준다 |
| `<PreviewBar apiPath? labels? />` | 초안 모드가 켜져 있는 동안 종료 링크가 있는 막대와 `noindex`를 그린다. `apiPath`(기본 `"/api"`)는 `adminRoute`가 놓인 경로다 |
| `attachNextRevalidation(monti, { refresh?, settleMs?, onError? })` | 방문자에게 보이는 쓰기 뒤에 사이트 전체를 바로 한 번, `settleMs`(기본 `2000`, `0`이면 한 번만) 뒤에 한 번 더 재검증한다. `refresh(event)`를 주면 그것이 대신하고 모든 이벤트를 받는다. 실패는 `onError`로만 알리므로, 주지 않으면 조용히 지나간다. 구독을 해제하는 함수를 돌려준다 |
| `refreshSite({ settleMs? })` | 같은 두 번의 재검증을 직접 부른다 |
| `<AdminPage baseUrl? basePath? credentials? />` | `noindex`와 화면 모드 스크립트를 붙인 관리자. `/admin/...` 직접 요청을 받도록 `app/admin/[[...path]]/page.tsx`에 놓는다(`app/admin/api/[...path]/route.ts` 같은 정적 라우트가 먼저 매칭된다). 스타일은 가져오지 않는다. `@monti-cms/admin/styles.css`(Tailwind CSS v4 소스라 사이트에 `@tailwindcss/postcss`가 있어야 한다)를 관리자의 레이아웃에서만 가져온다. 플러그인과 맞춤 블록은 `withMonti`가 찾은 것이다(`withMonti`가 없으면 비어 있다) |

### 미리보기 단추

`monti.config.ts`의 `preview`는 컬렉션마다 초안이 사이트의 어디에 있는지 정한다. 편집기는 그 컬렉션에 미리보기 단추를 보여 주고, `<MontiAdmin />`에는 아무것도 넘기지 않아도 된다. 누르면 새 탭을 먼저 열고, 초안을 저장한 뒤 그 탭을 `<baseUrl>/preview?id=<id>&locale=<locale>`로 보낸다. 저장하지 못하면 탭을 닫는다. `baseUrl`은 `adminRoute`가 맡고 있어야 한다.

```ts
// monti.config.ts
export default {
	name: "내 사이트",
	preview: {
		post: "/:locale/posts/:slug",
		memo: (entry) => (entry.slug === null ? null : `/notes/${entry.slug}`),
	},
} satisfies MontiConfig;
```

문자열에서는 `:slug`, `:locale`, `:id`를 글의 값으로 인코딩해 바꾼다. 함수는 초안을 받아 경로를 돌려준다. 아직 주소가 없는 초안(슬러그가 없거나 함수가 아무것도 돌려주지 않음)과 사이트를 떠나는 경로는 거절한다. `monti` 명령은 이 파일을 Next.js 밖에서 불러오므로 여기서 `next/…`를 가져오지 않는다.

### 플러그인 (`@monti-cms/admin/next/config`)

플러그인은 `monti.config.ts`에 한 번만 등록한다. `withMonti`가 그 패키지들 가운데 관리자 화면(`./admin`)과 그 스타일(`./admin.css`)을 내보내는 것을 찾아 `<AdminPage>`와 `@monti-cms/admin/styles.css`에 잇는다. 클라이언트 컴포넌트, 스타일 파일, `transpilePackages` 목록을 손으로 적지 않는다.

`withMonti(config?, { cwd? })`는 `next.config`가 내보낼 수 있는 것, 곧 객체나 함수(비동기도 된다)를 받는다. 사이트의 설정은 그대로 두고 다음을 한다.

- `.monti/admin-plugins.ts`와 `.monti/admin.css`를 만든다. 생성 파일이므로 `.gitignore`에 `.monti`를 넣는다. 내용이 그대로면 다시 쓰지 않는다
- Turbopack과 webpack 모두에서 `@monti-cms/admin/plugins`와 `@monti-cms/admin/styles.css`를 이 파일로 잇는다. 두 이름은 예약되어 있어, 사이트가 건 별칭이 있어도 바꾼다
- Monti의 패키지와 설치된 플러그인을 `transpilePackages`에 더한다. `serverExternalPackages`에 있는 것은 뺀다

`cwd`(기본: 작업 폴더)는 `monti.config.ts`가 있는 폴더이고 Next.js 프로젝트의 폴더여야 한다. 설정은 Next.js가 뜰 때 읽으므로 플러그인을 더하거나 빼면 개발 서버를 다시 띄운다. `next start`는 `monti.config.ts`도 `.monti`도 읽지 않는다.

플러그인의 `name`이 설치된 패키지의 npm 이름이고, 그 패키지의 `exports`에 `./admin`이 그 이름 그대로 있거나(조건 `import`, `default`. `"./*"` 같은 패턴은 보지 않는다), `./admin.css`를 Tailwind가 찾을 수 있게 내보내야(조건 `style`, `default`. `"./*.css"` 같은 패턴도 된다) 찾는다. `./admin`은 플러그인(`defineAdminPlugin`)을 default로 내보낸다.

`monti prepare`([`@monti-cms/cli`](../cli))는 Next.js 없이 같은 파일을 만든다. 코드에서는 `prepareAdminPlugins({ cwd?, configFile?, outDir?, loader? })`가 만들고 `{ outDir, plugins, css }`를 돌려준다. 타입에 `next`가 필요 없는 `@monti-cms/admin/next/prepare`에서도 가져올 수 있다. `@monti-cms/admin/base.css`는 관리자 자신의 스타일이고 별칭이 걸리지 않는다.

### 맞춤 블록 (`monti.blocks.tsx`)

`monti.config.ts` 옆에 `monti.blocks.tsx`(또는 `monti.blocks.ts`. 둘 다 있으면 `.tsx`를 쓴다)를 두면 `withMonti`가 `<AdminPage>`에 넘긴다. 페이지는 고치지 않는다.

```tsx
// monti.blocks.tsx
export const blocks = [callout];
export const marks = [color];
export const components = { callout: Callout, color: Color };
export const editorComponents = { callout: CalloutEditor };
export const editorMarks = { color: { icon: Palette, label: "글자색" } };
```

[`@monti-cms/blocks`](../blocks)의 만들어 둔 블록은 두 줄이면 된다. 사이트의 페이지는 대신 `@monti-cms/blocks/react`에서 `components`를 가져온다:

```tsx
// monti.blocks.tsx
import "@monti-cms/blocks/styles.css";
export * from "@monti-cms/blocks/admin";
```

여섯 항목(위의 다섯과 `codeEditor`)은 모두 없어도 된다. `export default { blocks, marks, components, editorComponents, editorMarks, codeEditor }` 하나로 적어도 되고, 같은 항목이면 이름 붙인 내보내기가 앞선다. 이 파일이 있으면 `withMonti`와 `monti prepare`가 `.monti/admin-blocks.ts`도 만든다. `withMonti`는 예약된 이름 `@monti-cms/admin/blocks`를 그 파일로 잇고 `@monti-cms/blocks`를 `transpilePackages`에 더하며, `prepareAdminPlugins`는 파일 이름을 `blocks`로 돌려준다. 파일이 없으면 이 일을 모두 하지 않고, 전에 만든 파일이 남아 있으면 지운다. 파일을 더하거나 지우면 개발 서버를 다시 띄운다. 프로젝트 밖의 파일을 가리키는 심볼릭 링크는 거절한다.

### 손으로 잇기

패키지가 아니거나 옵션을 받는 플러그인처럼 손으로 이어야 하면 클라이언트 컴포넌트를 만들어 `children`으로 넣는다(서버 컴포넌트는 함수를 넘길 수 없다). 기본 앱을 대신하므로 쓸 플러그인을 모두 적고 맞춤 블록도 넘긴다.

```tsx
// app/admin/admin.tsx
"use client";
import { MontiAdmin } from "@monti-cms/admin";
export const Admin = () => <MontiAdmin baseUrl="/admin/api" basePath="/admin" plugins={plugins} />;

// app/admin/[[...path]]/page.tsx
<AdminPage><Admin /></AdminPage>
```

플러그인 화면은 `api`(사이드바 페이지에서는 현재 주소의 쿼리 문자열 `search` 포함)를 받는다. 관리자의 다른 화면으로 가는 링크는 `api.href("/tools/keys")`로 만들고, 바로 옮길 때는 `api.navigate("/tools/keys", { replace? })`를 부른다. 둘 다 `basePath`를 뺀 화면 경로를 받는다. 관리자 밖의 주소를 주면 `href`는 관리자의 첫 화면을 돌려주고 `navigate`는 아무것도 하지 않는다.

플러그인은 호스트의 본문 편집기, 파일 업로드 전송기, 이탈 보호, 미디어 사용처 표시도 그대로 재사용할 수 있다.

- `ReadingDoc`(`{ doc, media?, compact?, … }`): 관리자의 읽기 타이포를 입힌 읽기 전용 본문이다. `compact`는 좁은 패널(288~340px)에 맞춰 글자를 14px로 줄이고 한글 낱말을 중간에서 끊지 않는다.
- `DocEditor`(`{ doc, readOnly?, onChange?, uploadFolderId? }`): `MediaWorkspace`와 미디어 피커가 포함된 본문 리치 텍스트 편집기다. `uploadFolderId`에 폴더 ID나 비동기 조회 함수를 주면 붙여넣기·드롭 파일을 해당 폴더로 올린다.
- `api.uploadMedia(file, { folderId?, onProgress?, signal? })`: 호스트의 `UploadTransport`로 파일을 올리고 미디어를 등록한 뒤 `["media"]` 쿼리 캐시를 무효화한다.
- `useUnsavedGuard(dirty)`: `dirty`가 참인 동안 라우트 이동과 창 닫기를 호스트 이탈 확인 창으로 막고, 페이지 내부 확인용 `confirmDiscard()`를 함께 제공한다. 확인 창이 열린 사이 저장이 끝나 남은 변경이 없으면 창이 닫히고 하려던 이동을 이어 간다.
- `AdminPlugin.mediaUses`: 미디어 라이브러리 상세 패널의 `쓰는 곳`에서 `"entry"`·`"template"` 외 플러그인 `source_kind` 항목의 제목과 안전한 이동 링크를 표시한다.
- `AdminPlugin.onEntryCreated(api, { collection, entryId, editorSessionId })`: 편집 화면의 첫 저장으로 글이 생기면 한 번 부른다. 이미 화면을 떠났어도 부른다. 저장하지 않은 새 글(`context.entryId === "new"`)에 딸린 것은 `context.editorSessionId`로 담아 두었다가 여기서 새 글에 적는다. 이 이름은 첫 저장을 지나도 같고 다시 쓰이지 않아, 저장하지 않고 떠난 새 글의 것이 다음 새 글에 섞이지 않는다.
- `AdminPlugin.onEditorSessionEnd(api, { editorSessionId })`: 편집 화면을 떠나고 그 화면이 보내던 저장까지 끝나면 한 번 부른다. 이 뒤로 그 이름의 `onEntryCreated`는 오지 않으므로, 그 이름으로 담아 둔 것을 여기서 버린다.
- `api.insertBodyBlocks(blocks, { editorSessionId? })`: 열린 초안의 커서 자리에 블록들을 넣는다. 서버 답을 기다린 뒤에 넣는다면 기다리기 전의 `context.editorSessionId`를 함께 넘긴다. 그사이 다른 글을 열었으면 넣지 않고 `false`를 돌려준다.

## 구성

- `src/app/`: `basePath` 아래에서 도는 라우터(`/c/:collection?folder&q&page`, `/c/:collection/:id?locale&template`, `/media?folder&file`, `/trash`, `/tools/:tab`, `/settings/:tab`, `/sign-in`. 검색 값은 zod로 검사하고 틀린 값은 버린다), React Query 기반 최소 사이드바 틀(`AdminFrame`), 그리고 HTTP 클라이언트 · 쿼리 캐시 · 말 · 툴팁을 잇는 `MontiAdmin`. `MontiAdminDemo`는 메모리 클라이언트와 해시 주소(`#/c/posts`)를 대신 잇는다(`?scenario=`, `?delay=<ms>`, `?signedOut=1`, `?dev=0`). 공개 진입점은 데모와 fixture에 닿지 않는다(`.dependency-cruiser.cjs`의 `public-entry-no-demo-code`).
- `src/pages/`: `docs/acceptance/admin/pages/<name>.md` 승인 후 백지에서 차례로 구현하는 화면 슬라이스(레거시 `src/screens/`는 제거 완료).
- `src/fixtures/`: 시나리오(`default`, `extreme`, `empty`, 데모 앱은 `?scenario=`)별 데모 데이터와 도우미(`query.ts`, `docs.ts`).
- `src/shared/`: 도메인을 모르는 0층. `api/`는 비동기 `AdminClient` 계약(core의 `Monti`에서 뽑는다), HTTP 어댑터(`createHttpAdminClient`), 파일 전송기(`putFile`), 메모리 픽스처 클라이언트(`createMemoryClient`, `scenario` · `delayMs` · `failOn`), 그리고 `AdminClientProvider`다. `i18n/`은 한국어 · 영어 말, 서식(`format.ts`, `localeName`), core 실패 코드 메시지다. `settings/`는 `localStorage`의 `monti.admin.` 아래 개인 UI 설정이고 읽고 쓸 때 검사한다. `ui/`는 `ReadingDoc`(`@monti-cms/render`로 본문을 그리고 읽기 타이포를 입힌다)이다.
- `src/entities/`: 1층 도메인 슬라이스(`entry`, `field`, `folder`, `media`, `plugin`, `schema`, `session`, `trash`). `model/`은 순수 TypeScript(글 제목 · 상태 · 발행 검증, 블록 트리 편집, 폴더 트리, 미디어 사용처)이고, `api/`는 `@tanstack/react-query` 키 · `queryOptions`다.

## 인수 조건

`docs/acceptance/admin/`이 `packages/admin/src/`의 FSD 슬라이스와 1:1로 매핑된다(`agent-guard/fence.mjs`). AC 문서가 있는 슬라이스마다 `[unit]`(`*.test.ts`)과 `[story]`(`*.stories.tsx`)의 1:1 매칭 및 억제 주석 금지를 기계적으로 검사한다.
