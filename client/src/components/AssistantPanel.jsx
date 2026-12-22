import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import AssistantChat from "./AssistantChat";

const GENERAL = ["How is the gym doing overall?", "Which memberships end this week?", "How much did we earn and spend this month?"];
const MONEY = ["How much did we earn and spend this month?", "How is the gym doing overall?", "Which memberships end this week?"];

// First match wins, so more specific paths come first.
const BY_PAGE = [
  ["/admin/churn", ["Who is most likely to leave, and how much money is at risk?", "Did contacting at-risk members work?", "Which memberships end this week?"]],
  ["/admin/peak-hours", ["When is the gym quietest on Saturdays?", "When is the gym busiest on Mondays?", "How is the gym doing overall?"]],
  ["/admin/enquiries", ["How is the enquiry pipeline doing?", "How many follow-ups are due?", "How is the gym doing overall?"]],
  ["/admin/payments", MONEY],
  ["/admin/expenses", MONEY],
  ["/admin/finance", MONEY],
  ["/admin/reports", MONEY],
  ["/admin/members", ["Which memberships end this week?", "Who is most likely to leave, and how much money is at risk?", "How is the gym doing overall?"]],
];

// A floating "Ask" button on every admin page. It opens the assistant in a side panel that keeps its conversation while you move between pages.
// Admin uses the defaults. Members pass a different title, endpoint and examples (see pulseConfig.js).
export default function AssistantPanel({
  items,
  title = "Ask your gym",
  endpoint = "/assistant/chat",
  idleText = "Live data, read only",
  placeholder = "Ask about members, money, renewals…",
  label = "Ask",
  hideOn = "/admin/assistant",
  byPage = BY_PAGE,
  fallback = GENERAL,
  icon = "spark",
  footer = "",
  maxLength = 2000,
  typing = "Looking at your data…",
}) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState(0);
  const [ask, setAsk] = useState(null);
  const fab = useRef(null);
  const wasOpen = useRef(false);

  const show = () => {
    setOpen(true);
    setFocus((n) => n + 1);
  };

  // Esc closes
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // give focus back to the button when the panel closes
  useEffect(() => {
    if (wasOpen.current && !open) fab.current?.focus();
    wasOpen.current = open;
  }, [open]);

  // other parts of the app can open it with a question: window.dispatchEvent(new CustomEvent("gympro:ask", { detail: { text } }))
  useEffect(() => {
    const onAsk = (e) => {
      if (!e.detail?.text) return;
      setAsk((a) => ({ text: e.detail.text, n: (a?.n || 0) + 1 }));
      show();
    };
    window.addEventListener("gympro:ask", onAsk);
    return () => window.removeEventListener("gympro:ask", onAsk);
  }, []);

  const onAssistantPage = pathname.startsWith(hideOn);
  const page = items.filter((i) => pathname === i.to || (!i.end && pathname.startsWith(`${i.to}/`))).sort((a, b) => b.to.length - a.to.length)[0];
  const examples = (byPage.find(([p]) => pathname.startsWith(p)) || [null, fallback])[1];

  return (
    <>
      <button ref={fab} type="button" className={`fab${open || onAssistantPage ? " hide" : ""}`} onClick={show} aria-label={`Open ${title}`}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {icon === "pulse" ? <path d="M3 12h4l2.5-6 4 12 2.5-6H21" /> : <path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />}
        </svg>
        <span>{label}</span>
      </button>

      {open && <div className="apanel-scrim" onClick={() => setOpen(false)} />}

      <aside className={`apanel${open ? " open" : ""}`} role="dialog" aria-label="Assistant" aria-hidden={!open}>
        <header className="apanel-head">
          <div>
            <strong>{title}</strong>
            <span>{page && !page.end ? `You are on: ${page.label}` : idleText}</span>
          </div>
          <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Close the assistant">
            ✕
          </button>
        </header>
        <AssistantChat compact  history endpoint={endpoint} examples={examples} placeholder={placeholder} footer={footer} maxLength={maxLength} typing={typing} focusSignal={focus} autoSend={ask} />
      </aside>
    </>
  );
}