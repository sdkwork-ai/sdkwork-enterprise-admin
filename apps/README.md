# Application Surfaces

`apps/` is a collection of application roots. Each direct child is one selected language/architecture surface, not a generic source directory.

- `pc` — PC: Large-screen browser renderer.
- `h5` — H5: Phone-first React/Vite browser renderer.
- `mini-program` — Native WeChat mini program with TypeScript source packages and generated platform projections.
- `flutter` — Flutter mobile source packages with Android/iOS host contracts and no native runners yet.

## Rules

- Keep each app shell thin: bootstrap, providers, route assembly, layout, and dependency construction only.
- Business screens, services, state, and workflow components belong in packages under the owning app root.
- Each architecture is an independent root. It may share generated SDK contracts and service ports but must not import another architecture's UI or host implementation.
- Browser roots are React/Vite; Flutter and mini-program roots use their platform toolchains.
- Every app root carries `specs/component.spec.json`, `.sdkwork/`, `AGENTS.md`, and `config/components/`.
- Default root `dev`/`build` commands select PC. Use the surface-specific command families for H5, mini-program, and Flutter.
- The Flutter root intentionally has no Android/iOS runners; native packaging commands must fail until those runners are delivered.

See `../sdkwork-specs/APPLICATION_SPEC.md`, `../sdkwork-specs/APP_CLIENT_ARCHITECTURE_ALIGNMENT_SPEC.md`, and `../sdkwork-specs/APP_SDK_INTEGRATION_SPEC.md`.
