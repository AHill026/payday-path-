# Plaid Sandbox credential transfer

This runbook is for the manually triggered workflow
`.github/workflows/transfer-plaid-sandbox-secrets.yml`.

## Scope and safety

- Target Cloudflare Worker: `payday-path-api-sandbox-test`
- Cloudflare account: `4e8578f8abd627002f4e280bde955080`
- Plaid environment: Sandbox credentials only
- The workflow does not modify the production Worker, application source, branches, or the existing security workflow.
- Secret values are sent directly from GitHub Actions runner memory to Cloudflare's Worker Secrets API. They are not written to repository files, artifacts, or workflow logs.
- The workflow verifies secret binding names only; it never reads secret values back.

## One-time GitHub setup

In the repository, open **Settings → Environments** and create an environment named:

`payday-path-sandbox-transfer`

Add these three environment secrets (not ordinary variables):

| Secret name | Value |
|---|---|
| `PLAID_CLIENT_ID` | Plaid Dashboard Sandbox Client ID |
| `PLAID_SECRET` | Plaid Dashboard Sandbox Secret |
| `CLOUDFLARE_API_TOKEN` | Cloudflare API token scoped to this account with **Account → Workers Scripts → Write** |

Do not put any of these values in source files, commits, issues, chat messages, or workflow inputs. Use only the Plaid Sandbox keys. Do not use a production Plaid secret.

## Run

1. Open **Actions → Transfer Plaid Sandbox credentials to Cloudflare**.
2. Choose **Run workflow** on branch `payday-path-iphone-test`.
3. Check the confirmation box for transfer to `payday-path-api-sandbox-test` only.
4. Start the workflow and inspect its result.

The workflow exits without transferring anything if the confirmation is not checked or any required environment secret is missing.

## Expected successful verification

The run should report that Cloudflare accepted both secret bindings and verified the names:

- `PLAID_CLIENT_ID`
- `PLAID_SECRET`

No secret values should appear in the logs.

Afterward, verify the isolated Worker health endpoint separately. A successful binding-name check does not prove that Plaid accepts the credential values; an actual Sandbox Link-token test is a separate validation step.

## Cleanup

After successful transfer and verification, remove the three temporary GitHub Environment secrets and revoke the temporary Cloudflare API token. Cloudflare Worker Secrets remain configured on the isolated Sandbox Worker. Do not delete those Worker secrets unless intentionally rotating or disabling Sandbox integration.
