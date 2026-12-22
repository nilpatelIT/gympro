import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import api, { errMsg } from "../services/api";
import "../styles/assistant.css";
import ChatHistory from "./ChatHistory";
import "../styles/chathistory.css";

// The whole chat (messages, example chips, follow-ups, input). Used by the assistant pages and by the floating panel.
//   examples     starter question chips shown on an empty chat
//   compact      true inside the side panel (no card border, fills its container)
//   focusSignal  change this number to move the cursor into the input
//   autoSend     { text, n }: when n changes, text is sent as a question
//   history      true: conversations are saved and previous chats can be reopened
export default function AssistantChat({ endpoint = "/assistant/chat", examples = [], placeholder = "Ask a question…", footer = "", compact = false, focusSignal = 0, autoSend = null, maxLength = 2000, typing = "Looking at your data…", history = false }) {
  const [messages, setMessages] = useState([]); // { role, content, sources?, usage?, followUps? }
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [threadId, setThreadId] = useState(null); // saved conversation this chat belongs to (history mode)
  const [threads, setThreads] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const state = useRef({ messages, busy });
  state.current = { messages, busy, threadId };

  const loadThreads = () => history && api.get("/chats").then((r) => setThreads(r.data)).catch(() => {});
  useEffect(() => { loadThreads(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Saves the conversation after each answer. A failure here never breaks the chat.
  const persist = async (all) => {
    if (!history) return;
    try {
      const id = state.current.threadId;
      if (id) await api.put(`/chats/${id}`, { messages: all });
      else {
        const r = await api.post("/chats", { messages: all });
        setThreadId(r.data._id);
        state.current.threadId = r.data._id;
      }
      loadThreads();
    } catch { /* history is a convenience, ignore */ }
  };

  const openThread = async (id) => {
    if (state.current.busy) return;
    try {
      const r = await api.get(`/chats/${id}`);
      setMessages(r.data.messages);
      setThreadId(id);
      setShowHistory(false);
      setError("");
    } catch (err) {
      setError(errMsg(err));
    }
  };

  const deleteThread = async (id) => {
    try {
      await api.delete(`/chats/${id}`);
      if (id === state.current.threadId) { setMessages([]); setThreadId(null); }
      loadThreads();
    } catch (err) {
      setError(errMsg(err));
    }
  };

  const newChat = () => { setMessages([]); setThreadId(null); setError(""); setShowHistory(false); };

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  useEffect(() => {
    if (focusSignal) inputRef.current?.focus();
  }, [focusSignal]);

  const send = async (text) => {
    const question = text.trim();
    const { messages: before, busy: working } = state.current;
    if (!question || working) return;
    const next = [...before, { role: "user", content: question }];
    setMessages(next);
    setInput("");
    setError("");
    setBusy(true);
    try {
      // only the plain text of each turn goes to the server
      const turns = next.map((m) => ({ role: m.role, content: m.content }));
      const res = await api.post(endpoint, { messages: turns }, { timeout: 90000 });
      const done = [...next, { role: "assistant", content: res.data.answer, sources: res.data.sources, usage: res.data.usage, cached: res.data.cached, followUps: res.data.followUps || [] }];
      setMessages(done);
      persist(done);
    } catch (err) {
      setError(errMsg(err));
    }
    setBusy(false);
  };

  // a question sent from outside (for example the member drawer's "Ask assistant" button)
  useEffect(() => {
    if (autoSend?.n) send(autoSend.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSend?.n]);

  const onKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send(input);
    }
  };

  const closeAnd = (fn) => (...a) => { setShowHistory(false); return fn(...a); };
  const historyList = (
    <ChatHistory
      threads={threads}
      activeId={threadId}
      busy={busy}
      onOpen={openThread}
      onDelete={deleteThread}
      onNew={closeAnd(newChat)}
      onClose={compact || showHistory ? () => setShowHistory(false) : null}
    />
  );
  const split = history && !compact; // full pages get a sidebar, the floating panel gets an overlay

  const chat = (
    <>
      {!split && (messages.length > 0 || history) && (
        <div className="ask-tools">
          {history && (
            <button type="button" className="link-btn" onClick={() => { setShowHistory(true); loadThreads(); }}>
              History{threads.length ? ` (${threads.length})` : ""}
            </button>
          )}
          {messages.length > 0 && (
            <button type="button" className="link-btn" onClick={newChat} disabled={busy}>
              New chat
            </button>
          )}
        </div>
      )}
      {split && (
        <div className="ask-main-bar">
          <button type="button" className="link-btn" onClick={() => { setShowHistory(true); loadThreads(); }}>
            History{threads.length ? ` (${threads.length})` : ""}
          </button>
        </div>
      )}

      <div className="ask-log" role="log" aria-live="polite" aria-label="Conversation">
        {messages.length === 0 && (
          <div className="ask-empty">
            <p>Try one of these, or type your own question.</p>
            <div className="ask-chips">
              {examples.map((q) => (
                <button key={q} type="button" onClick={() => send(q)} disabled={busy}>
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} style={{ display: "contents" }}>
            {m.role === "assistant" ? (
              <div className="ask-msg assistant">
                <ReactMarkdown remarkPlugins={[remarkGfm]} disallowedElements={["img"]}>
                  {m.content}
                </ReactMarkdown>
              </div>
            ) : (
              <div className="ask-msg user">{m.content}</div>
            )}

            {m.role === "assistant" && m.sources?.length > 0 && (
              <details className="ask-src">
                <summary>
                  Data used ({m.sources.length})
                  {m.cached ? " · saved answer, no AI quota used" : m.usage ? ` · ${(m.usage.inputTokens + m.usage.outputTokens).toLocaleString("en-IN")} tokens` : ""}
                </summary>
                <ul>
                  {m.sources.map((s, j) => (
                    <li key={j} className={s.ok ? "" : "bad"}>
                      {s.label}
                      {s.ok ? "" : " (failed)"}
                    </li>
                  ))}
                </ul>
              </details>
            )}

            {m.role === "assistant" && i === messages.length - 1 && m.followUps?.length > 0 && !busy && (
              <div className="ask-follow" aria-label="Suggested follow-up questions">
                <span>Ask next</span>
                {m.followUps.map((q) => (
                  <button key={q} type="button" onClick={() => send(q)}>
                    {q}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

        {busy && <div className="ask-typing">{typing}</div>}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="form-error" role="alert" style={{ margin: "0 20px 12px" }}>
          {error}
        </div>
      )}

      <div className="ask-form">
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKey}
          placeholder={placeholder}
          maxLength={maxLength}
          aria-label="Your question"
          disabled={busy}
        />
        <button className="btn" onClick={() => send(input)} disabled={busy || !input.trim()}>
          {busy ? "Working…" : "Ask"}
        </button>
      </div>
      {footer && <p className="ask-foot">{footer}</p>}
    </>
  );

  return (
    <section className={`ask-wrap${compact ? " compact" : " panel"}`}>
      {split ? (
        <div className="ask-split">
          <aside className={`ask-side${showHistory ? " open" : ""}`} aria-label="Chat history">{historyList}</aside>
          <div className="ask-main">{chat}</div>
        </div>
      ) : (
        <>
          {chat}
          {history && showHistory && <div className="ask-overlay">{historyList}</div>}
        </>
      )}
    </section>
  );
}