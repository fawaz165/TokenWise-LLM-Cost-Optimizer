# TokenWise — Development Log (`DEVLOG.md`)

Technical development journal recording actual commands, dependency decisions, technical issues, and verification outputs.

---

## 2026-12-17 — Day 1, Milestone 1: Project Initialization & Tooling

### Goal
Initialize the Next.js App Router repository with strict TypeScript, Tailwind CSS v4, ESLint, Vitest, `.gitignore`, `.env.example`, and Git on the `main` branch using package name `tokenwise` without renaming the `TokenWise-LLM Cost Optimizer` workspace folder.

### Environment Observed
- OS: Windows
- Node.js: `v22.16.0`
- npm: `10.9.2`
- Git: `2.49.0.windows.1` (global `init.defaultbranch=main`)
- GitHub CLI (`gh`): Not installed; no connected GitHub plugin account.

### Decisions & Rationale
1. **Manual `package.json` initialization (`"name": "tokenwise"`):**
   - `create-next-app` derives package names from the target directory name (`TokenWise-LLM Cost Optimizer`), which violates npm naming rules (spaces and uppercase). Writing `package.json` directly kept the workspace folder intact while setting `"name": "tokenwise"`.
2. **Dependency pinning based on peer dependency inspection:**
   - Querying npm showed `typescript@7.0.2` and `eslint@10.17.0` as latest, whereas `eslint-config-next@16.5.3` declares `peerDependencies: { eslint: ">=9.0.0", typescript: ">=4.8.4 <6.1.0" }` and depends on `typescript-eslint@^8.56.0`.
   - Pinned `typescript@^5.9.3` (resolved `5.9.3`), `eslint@^9.39.5` (resolved `9.39.5`), and `@types/node@^22.15.0` (resolved `22.20.8`, matching Node 22 LTS) to avoid `ERESOLVE` peer conflicts.
   - Verified `@hookform/resolvers@7.0.22` natively supports `zod: "^3.25.0 || ^4.0.0"` and `react-hook-form: "^7.55.0"`, so `zod@4.6.7` and `react-hook-form@7.93.0` work together without downgrading Zod to v3.
3. **ESLint flat config (`eslint.config.mjs`):**
   - Next.js 16 removes legacy `next lint`; `eslint-config-next@16.5.3` exports flat config arrays at `eslint-config-next/core-web-vitals` and `eslint-config-next/typescript`. Configured `npm run lint` as `eslint .`.
4. **Strict TypeScript (`tsconfig.json`):**
   - Enabled `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`, and `noFallthroughCasesInSwitch: true`, with `@/*` mapped to `./src/*`.
5. **Schedule boundary clarification:**
   - Day 1 runs with zero external API credentials.
   - Cost calculation engine is planned for Day 2; natural-language LLM workload intake (`GEMINI_API_KEY`) is scheduled for **Day 3** (not Day 2), as reflected in `.env.example`.

### Actual Issues Encountered & Resolutions
1. **Offline sandbox blocked `npm view` / `npm install` (`ENOTFOUND registry.npmjs.org`):**
   - Resolved by running registry lookups and `npm install` outside the restricted network sandbox. Installed 392 packages (`0` vulnerabilities reported by `npm audit`).
2. **Vitest ESM config warning (`vitest.config.ts`):**
   - Initial `npm run test` logged a warning: `ESM syntax in a file loaded as CommonJS (vitest.config.ts:1:1)`.
   - Resolved by switching to `vitest.config.mts` using `fileURLToPath(import.meta.url)` so Vitest loads the configuration natively as ESM without forcing `"type": "module"` on `package.json`. Re-running `npm run test` eliminated the warning.
3. **`next/font/google` build failure in offline sandbox:**
   - `next build` in the offline sandbox failed to fetch `Inter` from `https://fonts.googleapis.com/css2?family=Inter:wght@100..900&display=swap`.
   - Verified `npm run build` outside the offline sandbox, where `next/font/google` fetched and self-hosted `Inter` cleanly (`✓ Generating static pages using 4 workers (3/3)`).
4. **PowerShell `Invoke-WebRequest` console buffer error (`0x5`):**
   - Probing `http://localhost:3000` in non-interactive PowerShell failed with `Access is denied 0x5 occurred while reading the console output buffer`.
   - Resolved by setting `$ProgressPreference = 'SilentlyContinue'` before calling `Invoke-WebRequest`, returning `HTTP 200 - Contains TokenWise: True`.

### Verification Executed (Milestone 1)
- `npm run lint` (`eslint .`): Passed (0 errors, 0 warnings).
- `npm run test` (`vitest run`): Passed (`tests/smoke.test.ts`, 1/1 test passed in 273ms).
- `npx next typegen` + `npm run typecheck` (`tsc --noEmit`): Passed (0 errors).
- `npm run build` (`next build`): Passed (Turbopack compiled in 1096ms; static routes `/` and `/_not-found`).
- Local server check (`npm run start` on `http://localhost:3000`): Returned `HTTP 200` with `TokenWise` rendered.
