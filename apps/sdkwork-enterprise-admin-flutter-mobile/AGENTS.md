# Flutter Mobile Agent Rules

Read `../../../sdkwork-specs/SOUL.md` before work. Global standards are
authoritative; this file only narrows the Flutter application boundary.

## Scope

- Author only inside `apps/sdkwork-enterprise-admin-flutter-mobile`.
- Development stays on `main`; never commit unless explicitly requested.
- Root `lib/` is limited to bootstrap, composition, providers, routing, and the
  authentication gate. Business behavior belongs in `packages/`.
- Core alone constructs generated IAM/Drive clients and synchronizes their
  tokens. Shell imports core public entrypoints, never generated transports.
- File pickers return bytes. Upload orchestration stays in Drive Uploader.
- Keep canonical TLS files byte-identical. `SdkworkTlsTrust.installForApp()` is
  the first executable statement of `main()`.
- Do not create Android/iOS runners, fabricate public tokens, or mark an
  undelivered platform as published.
- Never hand-edit `lib/l10n/generated`; change JSON fragments and run the
  generator. Never commit private session tokens.

## Required Standards

Load only task-relevant files from `../../../sdkwork-specs`:
`CODE_STYLE_SPEC.md`, `NAMING_SPEC.md`, `DART_CODE_SPEC.md`,
`FLUTTER_APP_MOBILE_ARCHITECTURE_SPEC.md`, `APP_FLUTTER_UI_SPEC.md`,
`I18N_SPEC.md`, `APP_COMPOSITION_SPEC.md`, `APP_MANIFEST_SPEC.md`,
`APP_SDK_INTEGRATION_SPEC.md`, `APP_ACCESS_TOKEN_SPEC.md`,
`SOURCE_CONFIG_SPEC.md`, `CONFIG_SPEC.md`, `ENVIRONMENT_SPEC.md`,
`DEPLOYMENT_SPEC.md`, `IAM_LOGIN_INTEGRATION_SPEC.md`, `SECURITY_SPEC.md`,
`PRIVACY_SPEC.md`, `DRIVE_SPEC.md`, and `TEST_SPEC.md`.

## Verification

```bash
flutter pub get
node scripts/generate-i18n.mjs
dart format --output=none --set-exit-if-changed lib packages test
flutter analyze
flutter test
```

Report exact commands and outcomes. A source-only package does not claim a
platform build or release verification.
