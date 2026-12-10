# Payday Path — Plaid Sandbox OAuth protocol

## Scope
This protocol applies only to the isolated Payday Path Sandbox preview and the Plaid Sandbox environment. It does not authorize production Plaid credentials, production deployment, paid services, or domain purchases.

## Registered redirect URI
The Worker sends this exact `redirect_uri` value when creating a Plaid Link token:

https://payday-path-iphone-test.payday-path-sandbox-preview.pages.dev/

Register that exact URI in the Plaid Dashboard under the application's OAuth redirect URI settings. Do not append query parameters to the registered URI. The Plaid OAuth return URL will append its own `oauth_state_id` parameter.

## Link-token protocol
1. The signed-in user requests a Link token through `/api/create_link_token`.
2. The Worker validates the Supabase access token and uses the authenticated user UUID as `user.client_user_id`.
3. The Worker creates a token against `https://sandbox.plaid.com` with `redirect_uri` set to the registered Sandbox preview URI.
4. The browser stores the short-lived Link token under a key scoped to the signed-in Supabase user, then opens Plaid Link.

## OAuth return and resume
1. Plaid returns the browser to the registered URI with `oauth_state_id`.
2. Payday Path detects that parameter and opens the Bank Connections view.
3. The browser retrieves the pending Link token for the signed-in user.
4. Plaid Link is reinitialized with the same token and `receivedRedirectUri: window.location.href`.
5. The normal `onSuccess` callback sends the one-time public token to the authenticated Worker endpoint.
6. The Worker exchanges the public token, encrypts the access token, and stores it in the Sandbox D1 database associated with the authenticated user.
7. The browser clears the pending Link token and OAuth query parameter after completion or exit.

## Required manual Plaid Dashboard step
The redirect URI must be registered in Plaid before OAuth-required Sandbox institutions can complete the flow. Code deployment alone does not register it. Verify the exact URI above in the Plaid Dashboard before testing an OAuth institution.

## Security constraints
- Plaid Client ID and Secret remain Cloudflare Worker secrets; never put them in browser code or repository files.
- Only Supabase-authenticated users may request Link tokens or exchange public tokens.
- The access token remains encrypted at rest in the Sandbox D1 binding.
- Only synthetic Plaid Sandbox institutions and data are used.
- Never enter real bank credentials into Plaid Sandbox.
- Link tokens are short-lived and removed from browser storage after completion or exit.

## Verification checklist
- [ ] Plaid Dashboard contains the exact redirect URI above.
- [ ] Sandbox Worker returns a Link token without exposing credentials.
- [ ] Standard Sandbox Link completes and exchanges the public token.
- [ ] OAuth Sandbox institution returns to the preview with `oauth_state_id`.
- [ ] Link resumes using `receivedRedirectUri` and the original Link token.
- [ ] A successful OAuth completion is associated with the signed-in user.
- [ ] Transaction sync works after the connection is saved.
- [ ] No production Worker, production branch, or paid service is changed.