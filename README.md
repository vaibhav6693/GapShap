# GapShap

Real-time channel chat with React, Express, WebSockets, JWT and bcrypt. Includes an optional Java terminal client for inspecting the same protocol as the browser.

**[Live demo ↗](https://gapshap-production.up.railway.app)** &nbsp; · &nbsp; [Run locally](#run-locally) &nbsp; · &nbsp; [Test runs](https://github.com/vaibhav6693/GapShap/actions/workflows/test.yml)

Open two browser windows with separate test accounts. Send a message in **lounge**, then reload the receiver to check history. Channels are public. Use fictional messages and disposable passwords.

![Two accounts exchanging live messages](preview.jpg)

## How a message reaches the room

```mermaid
sequenceDiagram
    participant A as Sender
    participant S as Express and WebSocket server
    participant DB as Message store
    participant B as Room members
    A->>S: Authenticate with JWT and join
    S->>DB: Read room history
    DB-->>S: Saved messages
    S-->>A: Latest 100 messages
    A->>S: Send text
    S->>DB: Save with server identity and timestamp
    DB-->>S: Write complete
    S-->>B: Broadcast to connected members
```

**Read the code** · [React client](app.jsx) · [Room queue and authentication](server.js) · [Java client](Chat.java) · [Integration tests](api.test.js)

## Run locally

Use Node.js 24. Run `npm ci`, then `npm start`. Open http://127.0.0.1:4102 in two independent browser windows (regular and incognito). Run `npm test` for account uniqueness, rejection of invalid credentials, identity checks, delivery and history replay.

SQLite is the local default. To use MongoDB, set `MONGO_URI=mongodb://127.0.0.1:27017` in .env and restart. Data is separate in each adapter. A random signing secret is generated at startup unless JWT_SECRET is set in .env. Restarting with a new secret signs everyone out.

## Demo walkthrough

1. Create two accounts. Check who is online, type in one window and watch the indicator in the other.
2. Send a message, reload the recipient and search for the text. Switch to design to demonstrate room isolation.
3. With JDK 21, run `java Chat.java your_username` and enter the password for an existing account. Wait for the history frame, send a message to lounge, then enter /quit. The Java client prints raw event JSON.

## Protocol and design

POST /api/register and /api/login accept name and password. The server normalizes usernames, hashes passwords at cost 12 and issues two-hour JWTs. Tokens live in sessionStorage. The first frame on /chat must supply token and room. The server derives identity from the verified token and closes expired sessions.

A per-room promise queue serializes history loading with writes. Each message is persisted before broadcast. Rejoining loads up to 100 recent messages. Typing and presence events are transient. The client reconnects after unexpected disconnects. Delivery of in-flight sends is not guaranteed during a connection loss.

## Scope

Local demo with shared public channels. The Java client targets the default local port. The current adapter reads full channel history before slicing. For a larger service, index room and timestamp, paginate history and add a shared event broker. A production deployment would also need private channel access controls, WebSocket rate limits and durable sessions.

## Hosted demo

The container uses ephemeral storage and shared public channels. Use disposable credentials and fictional messages. Data may reset on redeploy. The hosted React client selects WSS over HTTPS.
