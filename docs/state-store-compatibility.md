# Existing Cloudflare state store

This repository connects to the existing shared store. It never bootstraps,
redeploys, migrates, downgrades, or upgrades that Worker.

Alchemy beta.88 expects state protocol v9; the shared endpoint serves v8.
The v9 change adds a version fence for optional client-side `StateEncryption`.
The server API schema and Durable Object storage implementation are unchanged
between beta.87 and beta.88. The blog does not provide `StateEncryption`, so its
HTTP client uses the same state encoding as before.

`connectExistingStateStore` accepts v8 only when the installed client expects
v9 and no client-side encryption service is present. It rejects v7, newer
unknown versions, and v8 with any encryption service. It still checks the
endpoint, stack, nonempty production state, readable records, and output.
The compatibility rule is not permission to enable encryption against v8.

Real HTTP tests verify v8 resource/output writes use the legacy encoding, and
that the encryption case stops after the version request. No production data
or shared-store deployment is needed for these tests.

Reviewed upstream sources:

- [beta.88 version fence](https://github.com/alchemy-run/alchemy/blob/v2.0.0-beta.88/packages/cloudflare/src/StateStore/Api.ts)
- [beta.87 API schema](https://github.com/alchemy-run/alchemy/blob/v2.0.0-beta.87/packages/alchemy/src/State/HttpStateApi.ts) and [beta.88 API schema](https://github.com/alchemy-run/alchemy/blob/v2.0.0-beta.88/packages/alchemy/src/State/HttpStateApi.ts), identical.
- [beta.87 storage](https://github.com/alchemy-run/alchemy/blob/v2.0.0-beta.87/packages/cloudflare/src/StateStore/Store.ts) and [beta.88 storage](https://github.com/alchemy-run/alchemy/blob/v2.0.0-beta.88/packages/cloudflare/src/StateStore/Store.ts), identical.
- [beta.88 client codec](https://github.com/alchemy-run/alchemy/blob/v2.0.0-beta.88/packages/alchemy/src/State/StateEncryption.ts), no encryption unless a service is supplied.
