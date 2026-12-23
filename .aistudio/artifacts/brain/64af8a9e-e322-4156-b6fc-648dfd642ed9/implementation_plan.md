# Sync Verified Bug Fixes to `gitendavadra/EnglishMasterAi`

Resolve the GitHub sync error caused by a repository name mismatch and push only the 5 verified bug fixes from this workspace to your existing `gitendavadra/EnglishMasterAi` repository without adding new features or touching placeholder modules.

## User Review & Critical Decisions

> [!IMPORTANT]
> Google AI Studio's GitHub panel is currently pointed at `gitendavadra/EnglishMaster`, which does not match your accessible repository `gitendavadra/EnglishMasterAi`. Because external GitHub OAuth/App permissions cannot be changed automatically from inside this workspace, you will need to reconnect or re-authorize the target repository directly in the GitHub panel (or push locally with Git if preferred).

- **Confirmed Decision — Target Repository**: Sync to `gitendavadra/EnglishMasterAi` (`main` branch).
- **Confirmed Decision — Scope**: Push only the 5 verified bug fixes (keep Conversation, Mock Interview, Technical Speaking, and Feedback as existing placeholders).
- **Recommended Safeguard — Exclude Temporary Test Artifacts**: Add the temporary browser-automation output folder (`.playwright-cli/`) to `.gitignore` before pushing so screenshots and session logs are not committed to GitHub.

## 1. Overview & Core Concept

- **What It Does**: Aligns the workspace's GitHub sync target with the real repository name (`gitendavadra/EnglishMasterAi`), prevents temporary verification artifacts from entering git history, and ensures only the 5 verified bug fixes are pushed cleanly to `main`.
- **Target Audience / Persona**: Repository owner (`@gitendavadra`) syncing verified fixes back to the existing AI Studio / GitHub project.
- **Key Value**: Avoids creating a duplicate repo or pushing unrequested changes/screenshots, keeping the existing commit history clean and easy to review.

## 2. User Experience & Sync Workflow

1. **Pre-Push Workspace Hygiene**: Exclude temporary Playwright verification artifacts via ignore rules so the commit diff contains only the intended bug fixes.
2. **Reconnect GitHub Sync Target**: Open the GitHub panel in Google AI Studio, disconnect/change the invalid target (`gitendavadra/EnglishMaster`), verify the Google AI Studio GitHub App has access to `gitendavadra/EnglishMasterAi` in your GitHub installation settings, and select `gitendavadra/EnglishMasterAi`.
3. **Commit & Push**: Review the diff (confirming only the 5 bug fixes are included), commit with a clear message, and push to `main`.
4. **Post-Push Verification**: Confirm the GitHub sync status shows green/synced, check the latest commit diff on GitHub, and verify tests/build remain green.

*Alternative Fallback*: If the AI Studio GitHub panel still caches `EnglishMaster` or blocks switching repositories, you can download/export the workspace and push the 5 changed files directly to `gitendavadra/EnglishMasterAi` from a local terminal using standard Git authentication.

## 3. Key Product Decisions & Trade-Offs

- **Reconnect Existing Repo vs. Creating `EnglishMaster`**
  - *Chosen Approach*: Reconnect sync to `gitendavadra/EnglishMasterAi`.
  - *Why*: Preserves your existing commit history and matches the repository URL you originally provided.
  - *Alternatives Considered*: Creating a new `gitendavadra/EnglishMaster` repository was skipped because it splits your project history across two repos.
- **Bug-Fix-Only Diff**
  - *Chosen Approach*: Push strictly the 5 verified fixes:
    1. Updated default Gemini model to `gemini-helium` with clearer `404`/`401`/`403` error messages (server + client AI service).
    2. Fixed sign-out and account-deletion redirect race so both land on `/` instead of being hijacked back to `/login`.
    3. Preserved pre-registration theme selection (light/dark/system) across account creation and page reloads.
    4. Added `Escape`-key dismissal to the mobile navigation drawer for parity with confirmation dialogs.
    5. Switched weekly progress date keys from UTC to local calendar dates so labels and dates match around midnight.
  - *Why*: Keeps the repository diff minimal, safe, and easy to roll back or review.
- **Clean Ignore Rules Before Sync**
  - *Chosen Approach*: Ignore `.playwright-cli/` so automated browser test screenshots/logs are not pushed.
  - *Why*: Currently `.gitignore` ignores `node_modules/`, `dist/`, `build/`, `coverage/`, `*.log`, and `.env*`, but not `.playwright-cli/`.

## 4. Technical Architecture & Sync Flow

```
┌───────────────────────────┐     ┌──────────────────────────────┐     ┌───────────────────────────────┐
│   AI Studio Workspace     │     │   AI Studio GitHub Panel     │     │  GitHub (gitendavadra)        │
│                           │     │                              │     │                               │
│  5 verified bug fixes     │────▶│  Current (broken):           │     │  gitendavadra/EnglishMaster   │
│  + ignore .playwright-cli │     │    EnglishMaster (not found) │  ✕  │    (missing / no access)      │
│                           │     │                              │     │                               │
│  Tests / Lint / Build OK  │────▶│  Updated target:             │────▶│  gitendavadra/EnglishMasterAi │
│                           │     │    EnglishMasterAi (main)    │  ✓  │    (exists, accessible)       │
└───────────────────────────┘     └──────────────────────────────┘     └───────────────────────────────┘
```

- **State & Verification Baseline**: All 15 unit tests, TypeScript checks, production build, Gemini `/api/ai/ping` check (`200 OK` returning `"ready"`), and end-to-end browser checks already pass in the workspace.
- **External Permission Requirement**: Ensure the Google AI Studio GitHub App is installed on `@gitendavadra` with access enabled for **All repositories** or explicitly including **EnglishMasterAi** under GitHub Settings → Applications → Installed GitHub Apps.
- **Data & Safety**: `.env*` secrets remain excluded by `.gitignore`, and no real credentials or temporary captures will be committed.
