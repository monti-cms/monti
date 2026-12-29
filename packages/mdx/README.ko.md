# `@monti-cms/mdx`

[English](README.md) | 한국어

Monti의 Markdown · MDX 패키지입니다. Markdown/MDX와 Monti 문서를 서로 바꾸고(`readMarkdown`, `toMdx`), [`@monti-cms/transfer`](../transfer)가 쓸 `.mdx` 파일 형식(`mdxFormat`)과 편집기의 `MDX로 보기` 화면(`./admin`)을 제공합니다.

Monti는 본문을 JSON 문서로 저장합니다. MDX는 들여오고 내보내는 형식이지, 저장되는 형식이 아닙니다.

## 변환

```ts
import { readMarkdown, toMdx } from "@monti-cms/mdx";

const { doc, frontmatter, kept } = readMarkdown(source, { blocks, marks });
const mdx = toMdx(doc, { frontmatter });
```

`blocks`와 `marks`는 `monti.config.ts`에 적은 것입니다. 커스텀 블록과 마크는 두 문법 모두로 읽습니다.

| | JSX | 지시자 |
|---|---|---|
| 블록 `callout` | `<Callout tone="info">…</Callout>` | `:::callout{tone="info"}` … `:::` |
| 아무것도 담지 않는 블록 `embed` | `<Embed url="…" />` | `::embed{url="…"}` |
| 마크 `color` | `<Color tone="red">글</Color>` | `:color[글]{tone="red"}` |

`toMdx`는 속성의 타입이 모두 남는 JSX로 씁니다. `syntax: "directive"`를 주면 지시자로 쓰는데, 지시자의 속성은 늘 문자열이라 `2`는 `"2"`로 돌아옵니다. 지시자의 `[…]` 안에서는 짝이 없는 대괄호가 든 인라인 코드를 `\[` · `\]`로 쓰고, 읽을 때도 그렇게 풉니다. 줄 맨 앞의 각주 참조에 바로 붙은 마크는 `[^1]:`이 각주의 정의가 되므로 JSX로 씁니다.

### 읽을 수 없는 것

모르는 컴포넌트(`<Tweet id="1" />`), 표현식, `import` · `export`, 모르는 지시자, HTML 덩어리는 쓴 그대로 코드 블록에 남습니다. 이 블록의 `attrs`는 `{ language: KEPT, kept: true }`이고, HTML이면 `KEPT_HTML`입니다. 계산하는 속성(`tone={fn()}`)이나 스프레드가 든 컴포넌트도 똑같이 남습니다. `toMdx`는 원문을 그대로 되돌려 씁니다. `kept`가 이 블록들의 목록이고, `findKeptBlocks(doc)`로 어느 문서에서나 찾을 수 있습니다.

### 다시 읽으면 달라지는 것

- 블록 id는 읽을 때마다 새로 붙습니다. 각주는 참조와 잇는 id를 유지합니다.
- `colWidths`, `header: false`, `align`, `widthPercent`는 Markdown에 없는 표현이라 사라지고, 빈 문단도 사라집니다. 글 안의 줄바꿈 문자는 띄어쓰기가 됩니다.
- 링크 · 이미지 · 파일에는 `http(s):`, `mailto:`, `#…`, `/…` 주소와 미디어 라이브러리의 `media:<uuid>`만 남습니다. `javascript:`나 `./a.png` 같은 다른 주소는 버리고 글만 남깁니다.

## 파일

```ts
import { mdxFormat } from "@monti-cms/mdx";
import { dirSource, dirTarget, exportTo, importFrom } from "@monti-cms/transfer";

await exportTo(monti, dirTarget("./content"), { format: mdxFormat() });
await importFrom(monti, dirSource("./content"), { format: mdxFormat() });
```

```text
manifest.json
folders.json  media.json  templates.json
entries/<컬렉션>/<글 id>/draft/<언어>.mdx
entries/<컬렉션>/<글 id>/published/<언어>.mdx   작업본과 다를 때만
media/…
```

- `.mdx` 파일 하나에 글 하나의 언어 하나가 들어갑니다. 필드는 프런트매터에, 본문은 그 아래에 있습니다.
- `a-z`, `0-9`, `_`, `-`가 아닌 글자가 든 컬렉션 · 언어 이름은 경로에서 해시가 됩니다. 진짜 이름은 프런트매터에 있습니다.
- `manifest.json`에 적힌 파일만 읽습니다. 지난 내보내기에서 남은 파일은 무시하고, 직접 더한 파일은 거기에도 적어야 합니다.
- `mdxFormat().write`는 매니페스트를 미완료로 먼저 쓰고 마지막에 완성하므로, 쓰기가 중간에 멈추면 읽기를 거절하는 매니페스트가 남습니다. 같은 폴더에 내보내기 두 개를 동시에 하는 것은 막지 않습니다.
- `mdxFormat().write`는 `importFrom`으로 다시 읽을 수 없는 번들을 아무것도 쓰기 전에 거절합니다. `maxBytes`보다 큰 글도 마찬가지입니다.
- `exportTo`는 `write`를 부르기 전에 미디어 파일부터 복사합니다. 내보내기가 거절되거나 미디어를 복사하다 멈추면 `media/`에 새 파일이 남을 수 있고, 그곳에 있던 지난 내보내기의 매니페스트는 그대로입니다.

## 편집기

```ts
// monti.config.ts
import type { MontiConfig } from "@monti-cms/core";
import { mdx } from "@monti-cms/mdx";

export default {
	name: "My Blog",
	plugins: [mdx()],
} satisfies MontiConfig;
```

`withMonti`(`@monti-cms/admin/next/config`)와 `monti prepare`가 이 등록을 보고 `@monti-cms/mdx/admin`과 `@monti-cms/mdx/admin.css`를 찾아 연결합니다.

- 초안 편집기 우상단의 `MDX로 보기` 단추는 저장하지 않은 변경까지 담은 지금 초안의 본문을 글 제목 아래에 MDX로 보여 주고, 복사 단추를 둡니다. 필드는 편집기에 있으므로 화면과 복사한 글에 프런트매터를 넣지 않습니다.
- `확인할 일`은 원문 그대로 남은 블록을 하나씩 알립니다. 발행을 막지는 않습니다. 이 말과 단추 이름은 한국어로만 나옵니다.

JSX 대신 지시자로 보이려면 `@monti-cms/mdx/admin`의 `createMdxAdminPlugin({ syntax: "directive" })`를 직접 등록합니다. 방법은 [`@monti-cms/seo`](../seo/README.ko.md)와 같습니다.

## API

- `readMarkdown(source, { mdx?, blocks?, marks?, maxBytes? })`: `{ doc, frontmatter, kept }`. `mdx: false`면 JSX · 표현식 · ESM이 없는 일반 Markdown으로 읽습니다. `maxBytes`의 기본값은 1 MiB입니다.
- `toMdx(doc, { frontmatter?, mediaUrl?, syntax? })`: 문서를 쓴 MDX. `null`이나 빈 문서면 `""`입니다. `mediaUrl`은 미디어 id를 주소로 바꾸며, 없으면 `media:<uuid>`로 씁니다.
- `findKeptBlocks(doc)`: 문서 순서대로 `{ blockId, kind, name, raw }[]`.
- `mdxFormat({ maxBytes?, syntax? })`: `TransferFormat`. `maxBytes`는 읽는 파일 하나의 상한이고, 기본값은 JSON 파일 50 MiB, `.mdx` 파일 1 MiB입니다.
- `mdx()`: `monti.config.ts`에 넣는 표시 플러그인. 서버에는 아무것도 더하지 않습니다.
- `KEPT`, `KEPT_HTML`: 보존한 블록의 언어 이름.
- `@monti-cms/mdx/admin`: `createMdxAdminPlugin({ syntax? })`와, 기본값으로 만든 기본 내보내기. 선택 peer인 `@monti-cms/admin`, `@monti-cms/ui`, `lucide-react`, `react`, `react-dom`이 필요합니다.

너무 크거나 깨졌거나 너무 깊은(블록과 지시자 32단계, 값 64단계) 입력, 짧은 행을 채운 표의 칸이 모두 1,000,000개를 넘는 입력, NUL 문자나 `__proto__` 키가 든 입력은 `MontiError("BAD_REQUEST")`로 거절합니다. 오류에는 입력 내용을 적지 않습니다. 크기 상한이 걸리는 시간까지 묶지는 않습니다. 목록이나 인용, 지시자를 한 파일에 수천 겹 겹치면 수십 초가 걸릴 수 있으니, 모르는 사람의 파일을 요청 안에서 읽지 마세요.

## 개발

```sh
pnpm --filter @monti-cms/mdx test
pnpm --filter @monti-cms/mdx test:stories
pnpm --filter @monti-cms/mdx typecheck
```

`test`에는 `@monti-cms/transfer`처럼 PostgreSQL이 필요합니다.
