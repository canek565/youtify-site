const assert = require("node:assert/strict");
const session = require("./player-session.cjs");
(async () => {
  let count = 0, cancelled = false;
  const load = session(async () => {
    count++;
    return new Response(new ReadableStream({
      start(c) {
        for (const part of ['"VISITOR_', 'DATA":"visitor"','"INNERTUBE_API_', 'KEY":"key"']) c.enqueue(Buffer.from(part));
      },
      cancel() { cancelled = true; }
    }));
  });
  const deadline = setTimeout(() => { throw Error("Waited for the full page"); }, 1000);
  assert.deepEqual(await Promise.all([load().key, load().visitor]), ["key","visitor"]);
  assert.equal(count, 1);
  assert.ok(cancelled);
  const failed = session(async () => { throw Error("offline"); });
  assert.deepEqual(await Promise.all([failed().key, failed().visitor]), [null,null]);
  clearTimeout(deadline);
  console.log("One streaming request, early close, fallback OK");
})();
