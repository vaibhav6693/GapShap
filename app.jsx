import { createRoot } from "react-dom/client";
import { useEffect, useState, useRef } from "react";
import "./style.css";
createRoot(document.getElementById("root")).render(<App />);
import {
  MessagesSquare,
  Send,
  Hash,
  LogOut,
  Search,
  Users,
} from "lucide-react";
const rooms = {
  lounge: "Daily check-ins and conversations",
  design: "Share ideas and design feedback",
  engineering: "Discuss code and releases",
};
function App() {
  const [session, setSession] = useState(
      JSON.parse(sessionStorage.getItem("session")),
    ),
    [register, setRegister] = useState(true),
    [error, setError] = useState(""),
    [room, setRoom] = useState("lounge"),
    [messages, setMessages] = useState([]),
    [users, setUsers] = useState([]),
    [typing, setTyping] = useState(""),
    [live, setLive] = useState(false),
    [q, setQuery] = useState(""),
    [draft, setDraft] = useState("");
  const socket = useRef(),
    end = useRef();
  function logout() {
    setSession(null);
    sessionStorage.clear();
    setDraft("");
    setQuery("");
  }
  async function login(e) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    try {
      const res = await fetch("/api/" + (register ? "register" : "login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) return setError(data.error);
      sessionStorage.setItem("session", JSON.stringify(data));
      setSession(data);
      setError("");
    } catch {
      setError("Server unavailable");
    }
  }
  useEffect(() => {
    if (!session) return;
    let stopped = false,
      retry,
      timer;
    function connect() {
      const ws = new WebSocket(
        (location.protocol === "https:" ? "wss://" : "ws://") +
          location.host +
          "/chat",
      );
      socket.current = ws;
      ws.onopen = () => ws.send(JSON.stringify({ token: session.token, room }));
      ws.onclose = (e) => {
        if (stopped) return;
        setLive(false);
        setUsers([]);
        if (e.code === 4001) {
          logout();
          setError("Session expired. Sign in again.");
          setRegister(false);
        } else retry = setTimeout(connect, 1500);
      };
      ws.onmessage = (e) => {
        if (stopped) return;
        const f = JSON.parse(e.data);
        switch (f.type) {
          case "history":
            setMessages(f.messages);
            setLive(true);
            break;
          case "presence":
            setUsers(f.users);
            break;
          case "message":
            setMessages((prev) => [...prev, f].slice(-100));
            setTyping("");
            break;
          case "typing":
            if (f.user !== session.user) {
              setTyping(f.user);
              clearTimeout(timer);
              timer = setTimeout(() => setTyping(""), 1700);
            }
            break;
          case "error":
            setError(f.error);
        }
      };
    }
    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      clearTimeout(timer);
      socket.current.close();
      setLive(false);
      setMessages([]);
      setUsers([]);
      setTyping("");
    };
  }, [session, room]);
  useEffect(() => {
    end.current?.scrollIntoView();
  }, [messages, q]);
  const logo = (
    <div className="logo">
      <MessagesSquare />
      GapShap
    </div>
  );
  if (!session)
    return (
      <main className="welcome">
        <div>
          {logo}
          <h1>
            One space.
            <br />
            Many conversations.
          </h1>
          <p>Jump into a channel and chat in real time.</p>
          <div className="sample">Where should we share the new designs?</div>
          <div className="sample reply">Drop them in #design 👋</div>
        </div>
        <section>
          <form onSubmit={login}>
            {PUBLIC_DEMO && (
              <small>
                Public demo · Use a throwaway password. Everyone in a channel
                can read its history. Data can reset.
              </small>
            )}
            <h2>{register ? "Create your account" : "Welcome back"}</h2>
            <label>
              Username
              <input
                name="name"
                required
                placeholder="e.g. vaibhav"
                autoComplete="username"
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                required
                minLength="8"
                placeholder="At least 8 characters"
                autoComplete={register ? "new-password" : "current-password"}
              />
            </label>
            <p className="error">{error}</p>
            <button className="primary">
              {register ? "Create account" : "Sign in"}
            </button>
            <button
              type="button"
              onClick={() => {
                setRegister(!register);
                setError("");
              }}
            >
              {register ? "Already registered? Sign in" : "Create an account"}
            </button>
          </form>
        </section>
      </main>
    );
  return (
    <main className="chat">
      <aside>
        {logo}
        <h4>CHANNELS</h4>
        <nav>
          {Object.keys(rooms).map((r) => (
            <button
              key={r}
              className={r === room ? "selected" : ""}
              onClick={() => {
                setRoom(r);
                setQuery("");
                setDraft("");
              }}
            >
              <Hash />
              {r}
            </button>
          ))}
        </nav>
        <div className="people">
          <h4>IN THIS ROOM · {users.length}</h4>
          {users.map((u) => (
            <div key={u}>🟢 {u}</div>
          ))}
        </div>
        <button onClick={logout}>
          <LogOut />
          {session.user}
        </button>
      </aside>
      <section>
        <header>
          <div>
            <h2># {room}</h2>
            <small>{rooms[room]}</small>
          </div>
          <div className="group">
            <Users size={18} />
            {users.length}
            <input
              value={q}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search messages"
            />
          </div>
        </header>
        <div className="stream">
          {!messages.length && (
            <center>
              <MessagesSquare size={44} />
              <h2>Welcome to #{room}</h2>
              <p>Start the conversation.</p>
            </center>
          )}
          {messages
            .filter((m) =>
              (m.text + " " + m.user).toLowerCase().includes(q.toLowerCase()),
            )
            .map((m) => (
              <article
                key={m.id}
                className={m.user === session.user ? "mine" : ""}
              >
                <small>
                  {m.user} ·{" "}
                  {new Date(m.time).toLocaleString([], {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </small>
                <div>{m.text}</div>
              </article>
            ))}
          <div ref={end} />
        </div>
        <small>
          {error ||
            (live
              ? typing
                ? typing + " is typing…"
                : "● Connected"
              : "Reconnecting…")}
        </small>
        <form
          className="compose"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim() && socket.current.readyState === 1) {
              socket.current.send(JSON.stringify({ text: draft }));
              setDraft("");
              setQuery("");
              setError("");
            }
          }}
        >
          <input
            placeholder={"Message #" + room}
            value={draft}
            maxLength="1500"
            onChange={(e) => {
              setDraft(e.target.value);
              if (socket.current.readyState === 1)
                socket.current.send(JSON.stringify({ type: "typing" }));
            }}
          />
          <button disabled={!live} className="primary" aria-label="Send">
            <Send />
          </button>
        </form>
      </section>
    </main>
  );
}
