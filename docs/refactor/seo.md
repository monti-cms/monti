# `@monti-cms/seo` 개발 기준

상태: 일반 필드 프리셋·메타데이터·관리자 미리보기 설계 확정 (2026-12-29). 기존 `packages/next`의 `pageMetadata` 책임을 이곳으로 흡수하고, 코어에서 없앤 `Plugin.fields` 슬롯 대신 일반 스키마 필드 프리셋과 `AdminPlugin` 확장으로 단순화한다. `packages/next`와 `examples/showcase`는 후속 PR에서 함께 제거하기로 합의(2026-12-29)했으므로 이 패키지 작업에서는 건드리지 않는다.

## 1. 경계와 원칙

판단 기준은 하나다. **"코어에 별도 SEO 슬롯을 두지 않고, 일반 스키마 필드로 SEO 값을 저장·조회·메타데이터 변환·편집기 미리보기하는 데 필요한가?"**

**`seo`가 하는 일**
- **일반 스키마 필드 프리셋 (`seoFields`)**: `monti.schema.ts`의 컬렉션 `fields`에 펼쳐 넣는 일반 `FieldSchema` 5종(`seo_title`, `seo_description`, `seo_image`, `seo_canonical`, `seo_noindex`)을 생성한다. `seo_image`는 단건 `media`(UUID 문자열 저장), `seo_noindex`는 `boolean` 필드를 사용한다. 권장 길이를 넘는다고 저장을 거절하지 않도록 `max` 상한은 걸지 않고 편집기 진단(`diagnoseEntry`)으로 안내한다.
- **엔트리 SEO 읽기 (`seoOf`)**: 일반 `Entry`(`fields`)에서 SEO 값을 꺼내고, 비어 있으면 `follows`(`title`, `summary`, `cover`)로 폴백하며, 선택적 `media` 조회기/맵으로 공유 이미지를 해석한다. 안전하지 않은 URL과 프로토타입 상속 속성은 걸러낸다.
- **페이지 메타데이터 생성 (`pageMetadata`)**: 기존 `@monti-cms/next`의 `pageMetadata`를 프레임워크 비의존 순수 함수로 옮겨 Next.js `Metadata`에 그대로 대입 가능한 객체(`title`, `description`, `alternates.canonical`·`languages`, `robots`, `openGraph`, `twitter`)를 만든다.
- **서버 마커 플러그인 (`seo`)**: `monti.config.ts`의 `plugins: [seo()]`에 등록하면 `name: "@monti-cms/seo"`를 반환해 `withMonti`와 `monti prepare`가 `@monti-cms/seo/admin`과 `@monti-cms/seo/admin.css`를 자동 연결할 수 있게 한다.
- **관리자 UI 서브패스 (`@monti-cms/seo/admin` · `./admin.css`)**: `defineAdminPlugin({ name: "seo", statusBar, diagnoseEntry })`로 편집기 하단 상태 줄 `SEO` 팝업(실시간 초안 기준 검색 결과·공유 카드 미리보기)과 `확인할 일` 진단(제목/설명 권장 길이 초과, 잘못된 `seo_canonical`, `noindex` 안내)을 제공한다. 기본 내보내기(`export default createSeoAdminPlugin()`)는 `SEO_LIMITS`·`SEO_FOLLOWS`를 쓰며 `monti.config.ts`에 `seo()`만 등록하면 `withMonti`가 자동 연결한다. 커스텀 `limits`·`follows`가 필요하면 `seoFields`·`seoOf`·`createSeoAdminPlugin`에 같은 `SeoPresetOptions`를 넘기고, Next.js 관리자 페이지에서는 `monti.config.ts`의 `seo()` 등록 대신 `"use client"` 래퍼 안에서 `<MontiAdmin plugins={[createSeoAdminPlugin(opts)]} />`를 구성해 `<AdminPage>`의 `children`으로 넘기며, 관리자 CSS에서 `@import "@monti-cms/seo/admin.css";`를 함께 가져온다. `@monti-cms/ui` 부품만 조합한다.

**`seo`가 하지 않는 일**
- 코어에 `Plugin.fields`·`withPluginFields`·별도 DB 테이블 추가.
- `next`, `kysely`, `pg` 런타임 의존성 추가(루트 `@monti-cms/seo`는 React·UI 의존성도 0개).
- `sitemap.xml`·`robots.txt` 라우트 생성이나 사이트별 라우팅 규칙 강제.

## 2. 공개 API

```ts
// @monti-cms/seo (순수 TS, 프레임워크·React·DB 비의존)
export const SEO_FIELDS = {
	title: "seo_title",
	description: "seo_description",
	image: "seo_image",
	canonical: "seo_canonical",
	noindex: "seo_noindex",
} as const;

export const SEO_FOLLOWS = { title: "title", description: "summary", image: "cover" } as const;
export const SEO_LIMITS = { title: 60, description: 160 } as const;

export interface SeoPresetOptions {
	limits?: Partial<SeoLimits>;
	follows?: Partial<SeoFollows>;
}

export function seoFields(options?: SeoFieldsOptions): Record<string, FieldSchema>;
export function seoOf(entry: Pick<Entry, "fields">, options?: SeoOfOptions): SeoValues;
export function pageMetadata(page: PageMeta): PageMetadata;
export function seo(): Plugin;

// @monti-cms/seo/admin (브라우저 관리자 UI 플러그인)
export function createSeoAdminPlugin(options?: SeoPresetOptions): AdminPlugin;
export default createSeoAdminPlugin();
```

## 3. 폴더 구조 · 의존 규칙 · 저장소 가드 연결

`@monti-cms/revisions`와 같은 단방향 층 구조와 린트·가드 규칙(함수 30줄 상한, 파일 300줄 상한, `agent-guard/design-lint.mjs`, `dependency-cruiser`, `knip`, `jscpd`, Vitest `unit` + `browser`)을 적용한다.

```text
packages/seo/src/
├── index.ts                공개 출구 (`@monti-cms/seo`)
├── types.ts                층 0: 공개 타입 (내부 import 금지)
├── constants.ts            층 0: 상수·권장 길이 검증·안전한 URL/로케일·프로토타입 안전 조회
├── fields.ts               층 1: seoFields (core FieldSchema 프리셋 + limits 검증)
├── read.ts                 층 1: seoOf (폴백·안전 URL·이미지 해석)
├── metadata.ts             층 1: pageMetadata (canonical·hreflang·robots·OG·Twitter)
├── plugin.ts               층 1: seo() 서버 마커 플러그인
└── admin/                  브라우저 UI 서브패스 (`@monti-cms/seo/admin` · `./admin.css`)
    ├── index.ts            공개 출구 (`createSeoAdminPlugin`, `default`)
    ├── styles.css          `@source ".";`
    ├── plugin.tsx          `defineAdminPlugin({ name: "seo", statusBar, diagnoseEntry })`
    ├── model/              순수 TS (React·UI·DOM 금지): diagnose.ts, preview.ts
    └── ui/                 얇은 React 뷰 (`@monti-cms/ui` 부품만 사용): seo-preview.tsx, messages.ts
```

- 루트 코드(`src/` 중 `src/admin/` 제외)는 `react`, `next`, `@monti-cms/admin`, `@monti-cms/ui`를 import하지 않는다.
- `src/admin/`은 서버 런타임 파일 중 `plugin.ts`·`fields.ts`·`metadata.ts`·`index.ts`를 import하지 않고 순수 상수/타입(`types.ts`, `constants.ts`)과 `admin/model/`만 사용한다.
- `src/admin/model/`은 React·DOM·UI 패키지를 import하지 않는 순수 TS로 유지하고 Node `unit` 테스트로 검증한다.
- `src/admin/ui/`는 Playwright Chromium 브라우저 테스트(`*.browser.test.tsx`)로 검증한다.
- **저장소 가드 및 CI 연결**: 이 패키지는 루트 `package.json`(`test`, `test:stories`, `typecheck`, `lint:deps`, `lint:unused`, `lint:dup`), `.github/workflows/ci.yml`(억제 주석 검사·`changes`·`stories` 매트릭스), `agent-guard/design-lint.mjs`(`packages/seo/src/admin` 검사 및 `styles.css` 허용 목록)에 함께 등록한다.
