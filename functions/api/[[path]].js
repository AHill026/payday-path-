const SANDBOX_API_ORIGIN = "https://payday-path-api-sandbox-test.hillaaron895.workers.dev";

export async function onRequest({ request }) {
  const incomingUrl = new URL(request.url);
  const upstreamUrl = new URL(incomingUrl.pathname + incomingUrl.search, SANDBOX_API_ORIGIN);

  // Forward only to the fixed Sandbox Worker. Preserve the method, body,
  // Authorization header, and Origin header; never route to production.
  const upstreamRequest = new Request(upstreamUrl.toString(), request);
  const upstreamResponse = await fetch(upstreamRequest);

  const headers = new Headers(upstreamResponse.headers);
  headers.set("Cache-Control", "no-store");

  return new Response(upstreamResponse.body, {
    status: upstreamResponse.status,
    statusText: upstreamResponse.statusText,
    headers
  });
}
