import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
async function launch(t) {
  const proc = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, PORT: "0", DB_FILE: ":memory:", MONGO_URI: "" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(() => proc.kill());
  return String((await once(proc.stdout, "data"))[0]).trim();
}
import WebSocket from "ws";
test(
  "unique accounts, authenticated delivery and replay",
  { timeout: 20000 },
  async (t) => {
    const url = await launch(t);
    const auth = (name, action = "register", password = "sample-only") =>
      fetch(url + "/api/" + action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, password }),
      });
    const a = await (await auth("alice")).json(),
      b = await (await auth("bobby")).json();
    assert.equal((await auth("ALICE")).status, 409);
    assert.equal((await auth("alice", "login", "wrong-password")).status, 401);
    async function connect(token) {
      const ws = new WebSocket(url.replace("http", "ws") + "/chat");
      t.after(() => ws.terminate());
      await once(ws, "open");
      ws.send(JSON.stringify({ token, room: "lounge" }));
      return ws;
    }
    const bad = await connect("invalid");
    assert.equal((await once(bad, "close"))[0], 4001);
    const sender = await connect(a.token);
    await once(sender, "message");
    const peer = await connect(b.token);
    await once(peer, "message");
    function nextMessage(ws) {
      return new Promise((resolve) =>
        ws.on("message", (raw) => {
          const msg = JSON.parse(raw);
          if (msg.type === "message") resolve(msg);
        }),
      );
    }
    const incoming = nextMessage(peer);
    sender.send(JSON.stringify({ user: "spoof", text: "Hi" }));
    const message = await incoming;
    assert.equal(message.user, "alice");
    const rejoined = await connect(b.token);
    assert.deepEqual(
      JSON.parse((await once(rejoined, "message"))[0]).messages,
      [message],
    );
  },
);
