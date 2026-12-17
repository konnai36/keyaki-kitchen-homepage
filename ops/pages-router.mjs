// Attach as a Worker Route, NOT a Custom Domain. Keep the existing Tunnel DNS.
const siteHost = "kitchen.keyakigaoka.jp";
const pagesOrigin = "https://keyaki-kitchen-homepage.pages.dev";
export function isBusinessPath(pathname) {
  return /^\/(?:pos|reserve|account)(?:\/|$)/.test(pathname) || pathname.startsWith("/ohsho");
}
export default {
  async fetch(request) {
    const incoming = new URL(request.url);
    if (incoming.hostname !== siteHost) return new Response("Not found", {status:404});
    // Preserve original host, cookies, method, body, query and LINE callback.
    if (isBusinessPath(incoming.pathname)) return fetch(request);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", {status:405,headers:{Allow:"GET, HEAD"}});
    }
    const target = new URL(pagesOrigin);
    target.pathname = incoming.pathname;
    target.search = incoming.search;
    // Do not forward business session cookies, Authorization or other sensitive headers.
    const headers = new Headers();
    for (const name of ["accept","accept-language","if-none-match","if-modified-since","range"]) {
      if (request.headers.has(name)) headers.set(name,request.headers.get(name));
    }
    const response = await fetch(target.href,{method:request.method,headers,redirect:"manual"});
    const result = new Response(response.body,response);
    if (result.headers.has("location")) {
      const location = new URL(result.headers.get("location"),target);
      if (location.origin === pagesOrigin) {
        location.protocol = incoming.protocol;
        location.host = incoming.host;
        result.headers.set("location",location.href);
      }
    }
    result.headers.delete("set-cookie");
    result.headers.set("X-Keyaki-Source","cloudflare-pages");
    return result;
  }
};
