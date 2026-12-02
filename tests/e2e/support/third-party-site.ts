import http from "node:http";
import type { AddressInfo } from "node:net";

/**
 * A customer's website on its own origin, for pasting the embed snippet into. Optionally
 * sends a Content-Security-Policy, like many real sites do.
 */
export async function thirdPartySite(html: string, csp?: string) {
  const server = http.createServer((_request, response) => {
    response.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      ...(csp ? { "Content-Security-Policy": csp } : {}),
    });
    response.end(html);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
