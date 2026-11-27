# @sdkwork/enterprise-admin-mp-host

WeChat platform adapters for the Enterprise Admin native mini program.

This is the only authored package permitted to access `wx.*`. It implements core's framework-neutral ports and keeps platform calls out of pages and services.

## Public Exports

- `.` and `./weixin` — aggregate adapters.
- `./weixin/fetch` — `wx.request` fetch and AbortController adaptation for generated SDK transports.
- `./weixin/storage` — `MpSessionStorage` over WeChat synchronous storage.
- `./weixin/media` — image selection and bounded host-byte range reads.
- `./weixin/navigation` — page navigation and WeChat login-code acquisition.

The host owns no business SDK construction, IAM orchestration, authorization policy, upload lifecycle, presigning, object keys, provider sessions, or business routes. Its storage adapter does not claim encryption beyond the WeChat platform facilities it uses.

## Verification

```bash
pnpm --dir apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-host typecheck
pnpm --dir apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-host test
```
