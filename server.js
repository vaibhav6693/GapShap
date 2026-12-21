import { app, start } from "./web.js";
import { openStore } from "./store.js";
import { WebSocketServer } from "ws";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
const db = await openStore("gapshap");
const secret = process.env.JWT_SECRET || crypto.randomUUID();
const rooms = ["lounge", "design", "engineering"];
app.post("/api/:action", async (req, res) => {
  const { name, password } = req.body || {};
  if (
    !["register", "login"].includes(req.params.action) ||
    typeof name !== "string" ||
    !/^\w{3,20}$/.test(name) ||
    typeof password !== "string" ||
    password.length < 8 ||
    Buffer.byteLength(password) > 72
  )
    return res.status(400).json({
      error:
        "Use 3–20 letters, digits or underscores and a password of 8–72 bytes.",
    });
  const user = name.toLowerCase();
  if (req.params.action === "register") {
    if (!(await db.add("accounts", user, await bcrypt.hash(password, 12))))
      return res.status(409).json({ error: "Username taken" });
  } else {
    const hash = await db.get("accounts", user);
    if (!hash || !(await bcrypt.compare(password, hash)))
      return res
        .status(401)
        .json({ error: "Check your username and password" });
  }
  res.json({
    user,
    token: jwt.sign({ sub: user }, secret, { expiresIn: "2h" }),
  });
});
const server = await start("GapShap", 4102);
const wss = new WebSocketServer({ server, path: "/chat", maxPayload: 8192 });
const send = (s, obj) => {
  if (s.readyState === 1) s.send(JSON.stringify(obj));
};
function broadcast(room, event) {
  for (const peer of wss.clients)
    if (peer.room === room && peer.ready) send(peer, event);
}
function presence(room) {
  const users = [
    ...new Set(
      [...wss.clients]
        .filter((p) => p.room === room && p.ready)
        .map((p) => p.user),
    ),
  ];
  broadcast(room, { type: "presence", users });
}
// Serialize joins and durable writes per room so no message falls between history and subscription.
const queues = new Map();
function enqueue(room, task) {
  queues.set(
    room,
    (queues.get(room) || Promise.resolve()).then(task).catch(console.error),
  );
}
wss.on("connection", (s, req) => {
  if (
    req.headers.origin &&
    !["https://" + req.headers.host, "http://" + req.headers.host].includes(
      req.headers.origin,
    )
  )
    return s.close(1008);
  let timeout = setTimeout(() => s.close(4001), 5000);
  s.on("error", () => s.terminate());
  s.on("close", () => {
    clearTimeout(timeout);
    if (s.room) presence(s.room);
  });
  s.on("message", (raw) => {
    if (process.env.PUBLIC_DEMO) {
      const now = Date.now();
      if (!s.windowStart || now - s.windowStart > 10000) {
        s.windowStart = now;
        s.frames = 0;
      }
      if (++s.frames > 160) return s.close(1008);
    }
    let frame;
    try {
      frame = JSON.parse(raw);
    } catch {
      return s.close(1008);
    }
    if (!frame || typeof frame !== "object") return s.close(1008);
    if (!s.user) {
      try {
        const { sub, exp } = jwt.verify(frame.token, secret, {
          algorithms: ["HS256"],
        });
        if (!rooms.includes(frame.room)) throw Error();
        s.user = sub;
        s.room = frame.room;
        clearTimeout(timeout);
        timeout = setTimeout(() => s.close(4001), exp * 1000 - Date.now());
      } catch {
        return s.close(4001);
      }
      enqueue(s.room, async () => {
        const messages = (await db.list(s.room))
          .sort((a, b) => a.time - b.time)
          .slice(-100);
        s.ready = true;
        send(s, { type: "history", messages });
        presence(s.room);
      });
      return;
    }
    if (!s.ready) return;
    if (frame.type === "typing")
      return broadcast(s.room, { type: "typing", user: s.user });
    if (
      typeof frame.text !== "string" ||
      !frame.text.trim() ||
      frame.text.length > 1500
    )
      return send(s, {
        type: "error",
        error: "Message must be 1–1500 characters",
      });
    enqueue(s.room, async () => {
      const msg = {
        type: "message",
        user: s.user,
        text: frame.text.trim(),
        id: crypto.randomUUID(),
        time: Date.now(),
      };
      try {
        await db.put(s.room, msg.id, msg);
        broadcast(s.room, msg);
      } catch {
        send(s, { type: "error", error: "Message not saved" });
      }
    });
  });
});
