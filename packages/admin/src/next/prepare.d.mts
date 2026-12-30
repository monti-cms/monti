// `next`의 타입을 가져오지 않는다. 가져오면 이 파일을 쓰는 `@monti-cms/cli`의 타입 검사에 Next.js의 전역 타입이 섞인다.

/** `prepareAdminPlugins`에 넘기는 것. 상대 경로는 `cwd`에서 본다. */
export interface PrepareAdminPluginsOptions {
	/** 프로젝트 폴더(기본: 지금 작업 폴더). */
	cwd?: string;
	/** 설정 파일(기본: `monti.config.ts`). */
	configFile?: string;
	/** 파일을 만들 폴더(기본: `.monti`). 프로젝트 안이어야 하고 심볼릭 링크를 거칠 수 없다. */
	outDir?: string;
	/** 설정 파일을 불러오는 함수(기본: jiti). */
	loader?: (file: string) => Promise<Record<string, unknown>>;
}

/** 만든 파일의 폴더(절대 경로)와, 파일에 들어간 패키지 이름을 등록 순서대로. */
export interface PreparedAdminPlugins {
	outDir: string;
	/** `./admin`이 있는 패키지. */
	plugins: string[];
	/** `./admin.css`가 있는 패키지. */
	css: string[];
	/** 이은 맞춤 블록 파일(`monti.blocks.tsx`나 `monti.blocks.ts`). 프로젝트에 없으면 이 키도 없다. */
	blocks?: string;
}

export function prepareAdminPlugins(options?: PrepareAdminPluginsOptions): Promise<PreparedAdminPlugins>;
