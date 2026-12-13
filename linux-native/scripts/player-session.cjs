"use strict";
module.exports = function session(fetchPage, userAgent) {
  let current;
  return function load() {
    if (current?.expires > Date.now()) return current;
    let key, visitor;
    const entry = current = {
      expires: Infinity,
      key: new Promise(resolve => { key = resolve; }),
      visitor: new Promise(resolve => { visitor = resolve; })
    };
    void (async () => {
      let reader, foundKey, foundVisitor;
      try {
        const response = await fetchPage("https://www.youtube.com/?hl=en", {
          headers: { "User-Agent": userAgent, "Accept-Language": "en-US,en;q=0.9" },
          signal: AbortSignal.timeout(2200)
        });
        reader = response.body?.getReader();
        if (!response.ok || !reader) return;
        const decoder = new TextDecoder();
        let tail = "";
        while (!foundKey || !foundVisitor) {
          const { done, value } = await reader.read();
          if (done) break;
          tail += decoder.decode(value, { stream: true });
          if (!foundKey && (foundKey = tail.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1])) key(foundKey);
          if (!foundVisitor && (foundVisitor = tail.match(/"VISITOR_DATA":"([A-Za-z0-9_%=-]+)"/)?.[1])) visitor(foundVisitor);
          tail = tail.slice(-4096);
        }
      } catch {
        // Normal playback can continue with the fallback key.
      } finally {
        entry.expires = Date.now() + (foundVisitor ? 1800000 : 3000);
        key(null);
        visitor(null);
        reader?.cancel().catch(() => {});
      }
    })();
    return entry;
  };
};
