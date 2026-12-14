# Performance module localization audit

The client audit covers the routed pages and shared components: dashboards, personal workspaces, reviews and outcomes, goals, competencies, career paths, meetings, feedback, peer nominations/approvals, letters, analytics, succession, settings, integrations, profile, notifications, and authentication.

All 2,146 English resource keys are present in Spanish, German, French, Portuguese, Hindi, Japanese, Chinese, and Arabic. Static interface copy is translated; saved names, descriptions, messages, tags, identifiers, and API enum values remain unchanged. Additional translations are machine-assisted and have not all received native-speaker editorial review.

Creation forms, detail views, options, confirmations, validation/toast fallbacks, empty states, and loading/error states use the selected language. Language changes preserve open form drafts. Dates and ratings use the selected locale; date-only values retain their calendar day. Arabic uses RTL layout and localized numbers. Locale-specific plural categories prevent counts from falling back to English.

## Regression checks

- `pnpm check:localization`: source key parity, placeholder parity, plural category coverage and actual i18next fallback resolution, registered static source copy, and hardcoded JSX/attribute text.
- `pnpm test:client`: includes date-only/timezone and locale formatting checks.
- `pnpm test:personal`: includes eight-language form switching/draft preservation, translated route smoke checks, localized mutation failures, confirmation dialogs, RTL/mobile checks, and the existing module UI/behavior regressions. APIs are mocked; these tests do not modify saved data.
- `pnpm build`: shared, server, and client production builds.

New static copy should use the existing `useTranslation` resources, or the `moduleUi` source manifest in `src/lib/module-ui-source.json` with `tr`/`useModuleLocale`. Keep every supported locale and any interpolation tokens in sync. Backend enum values and user-entered content must never be passed through automatic translation.
