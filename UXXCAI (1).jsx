import { useState, useRef, useEffect, useCallback } from "react";
import {
  BarChart, Bar, LineChart, Line, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from "recharts";

/* ══════════════════════════════════════════════════════
   THEME — BLACK & GOLD
══════════════════════════════════════════════════════ */
const G = {
  bg:        "#080600",
  surface:   "#0E0B00",
  card:      "#141000",
  card2:     "#1A1500",
  border:    "#2A2000",
  borderGlow:"#B8860B",
  gold:      "#D4A017",
  goldLight: "#F0C040",
  goldDim:   "rgba(212,160,23,0.13)",
  goldGlow:  "rgba(212,160,23,0.25)",
  red:       "#E05252",
  green:     "#4CAF82",
  blue:      "#5B9BD5",
  text:      "#F5E8C0",
  sub:       "#8A7A50",
  muted:     "#4A3F25",
  white:     "#FFF8E7",
};
const PALETTE = ["#D4A017","#F0C040","#B8860B","#8B6914","#FFD700","#C8960C","#A07820"];

/* ══════════════════════════════════════════════════════
   UTILITIES
══════════════════════════════════════════════════════ */
const toBase64 = (file) =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result.split(",")[1]);
    r.onerror = rej;
    r.readAsDataURL(file);
  });

const inr = (n) => {
  const num = Number(n);
  if (isNaN(num)) return String(n);
  return "₹" + num.toLocaleString("en-IN");
};

function downloadCSV(rows, name = "UXXCAI_export.csv") {
  if (!rows?.length) return;
  const keys = Object.keys(rows[0]);
  const csv = [
    keys.join(","),
    ...rows.map((r) => keys.map((k) => `"${r[k] ?? ""}"`).join(","))
  ].join("\n");
  const a = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })),
    download: name,
  });
  a.click();
}

/* ══════════════════════════════════════════════════════
   ANTHROPIC API
══════════════════════════════════════════════════════ */
const SYSTEM_PROMPT = `You are UXXCAI — an ultra-premium AI Chartered Accountant. You operate in three modes: Invoice/Bill Analysis, Meeting Analysis, and General Chat. You are expert in Indian finance: GST, TDS, P&L, Balance Sheet, tally ledgers, depreciation, tax slabs, invoicing standards.

ALWAYS respond with ONLY a raw JSON object — no markdown, no backticks, no explanation outside JSON.

Schema:
{
  "reply": "Your detailed CA professional response as plain text. Be precise, insightful, use Indian financial terms.",
  "mode": "invoice|meeting|chat",
  "metrics": [{"label":"string","value":"string","trend":"up|down|neutral"}],
  "charts": [
    {"type":"bar|line|area|pie|histogram","title":"string","data":[{"label":"string","value":number}]}
  ],
  "tally": {
    "show": true|false,
    "title": "string",
    "entries": [{"date":"string","particulars":"string","voucherNo":"string","debit":number|null,"credit":number|null}]
  },
  "summary": "string (for invoices/meetings: one-line summary)",
  "exportRows": [{"Column":"value"}],
  "suggestions": ["follow-up question 1","follow-up question 2","follow-up question 3"]
}

Rules:
- For Invoice/Bill mode: extract ALL line items, taxes, totals; create tally entries; generate bar chart of line items and pie chart of tax breakdown
- For Meeting mode: extract all financial figures discussed; identify decisions, action items, risks; create charts from numbers mentioned; build tally if transactions discussed
- For Chat mode: answer any financial question; generate charts/tally only when numerical data is present
- metrics: always surface the 3-5 most important numbers
- exportRows: structured table rows for CSV/Excel export
- suggestions: 3 smart follow-up questions the user might want to ask
- Use ₹ and Indian number system (lakhs, crores)`;

async function callUXXCAI(messages) {
  const resp = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 3000,
      system: SYSTEM_PROMPT,
      messages,
    }),
  });
  const data = await resp.json();
  const raw = data.content?.map((c) => c.text || "").join("") || "{}";
  try {
    return JSON.parse(raw.replace(/```json|```/g, "").trim());
  } catch {
    return {
      reply: raw,
      mode: "chat",
      metrics: [], charts: [],
      tally: { show: false, entries: [] },
      exportRows: [], suggestions: [],
    };
  }
}

/* ══════════════════════════════════════════════════════
   MINI COMPONENTS
══════════════════════════════════════════════════════ */
function GoldDivider() {
  return (
    <div style={{ height: 1, background: `linear-gradient(90deg, transparent, ${G.gold}, transparent)`, margin: "16px 0", opacity: 0.4 }} />
  );
}

function MetricCard({ label, value, trend }) {
  const arrow = trend === "up" ? "↑" : trend === "down" ? "↓" : "→";
  const col = trend === "up" ? G.green : trend === "down" ? G.red : G.gold;
  return (
    <div style={{
      background: `linear-gradient(135deg, ${G.card}, ${G.card2})`,
      border: `1px solid ${G.border}`,
      borderRadius: 12, padding: "14px 20px", minWidth: 140,
      position: "relative", overflow: "hidden"
    }}>
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg,${G.gold},${G.goldLight})` }} />
      <div style={{ color: G.sub, fontSize: 10, textTransform: "uppercase", letterSpacing: 2, marginBottom: 6 }}>{label}</div>
      <div style={{ color: G.goldLight, fontSize: 20, fontWeight: 700, fontFamily: "'JetBrains Mono', monospace" }}>{value}</div>
      <div style={{ color: col, fontSize: 12, marginTop: 4, fontWeight: 600 }}>{arrow} {trend}</div>
    </div>
  );
}

function SmartChart({ chart }) {
  const { type, title, data } = chart;
  if (!data?.length) return null;
  const tt = { contentStyle: { background: G.card, border: `1px solid ${G.border}`, borderRadius: 8, color: G.text }, formatter: (v) => inr(v) };

  return (
    <div style={{
      background: G.card, border: `1px solid ${G.border}`, borderRadius: 14,
      padding: "18px 18px 10px", marginBottom: 12, position: "relative", overflow: "hidden"
    }}>
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg,${G.gold},${G.goldLight},${G.gold})` }} />
      <div style={{ color: G.sub, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1.5, marginBottom: 14 }}>{title}</div>
      <ResponsiveContainer width="100%" height={210}>
        {type === "pie" ? (
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="label" cx="50%" cy="50%" outerRadius={80}
              label={({ label, percent }) => `${label} ${(percent * 100).toFixed(0)}%`}
              labelLine={{ stroke: G.muted }}>
              {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
            </Pie>
            <Tooltip {...tt} />
            <Legend wrapperStyle={{ color: G.sub, fontSize: 12 }} />
          </PieChart>
        ) : type === "line" ? (
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke={G.border} />
            <XAxis dataKey="label" stroke={G.muted} tick={{ fill: G.sub, fontSize: 11 }} />
            <YAxis stroke={G.muted} tick={{ fill: G.sub, fontSize: 11 }} tickFormatter={(v) => `₹${Number(v).toLocaleString("en-IN")}`} />
            <Tooltip {...tt} />
            <Line type="monotone" dataKey="value" stroke={G.gold} strokeWidth={2.5} dot={{ fill: G.goldLight, r: 4 }} activeDot={{ r: 7, fill: G.goldLight }} />
          </LineChart>
        ) : type === "area" ? (
          <AreaChart data={data}>
            <defs>
              <linearGradient id="goldGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={G.gold} stopOpacity={0.35} />
                <stop offset="95%" stopColor={G.gold} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={G.border} />
            <XAxis dataKey="label" stroke={G.muted} tick={{ fill: G.sub, fontSize: 11 }} />
            <YAxis stroke={G.muted} tick={{ fill: G.sub, fontSize: 11 }} tickFormatter={(v) => `₹${Number(v).toLocaleString("en-IN")}`} />
            <Tooltip {...tt} />
            <Area type="monotone" dataKey="value" stroke={G.gold} fill="url(#goldGrad)" strokeWidth={2.5} />
          </AreaChart>
        ) : (
          /* bar & histogram both render as BarChart */
          <BarChart data={data} barCategoryGap={type === "histogram" ? "2%" : "20%"}>
            <CartesianGrid strokeDasharray="3 3" stroke={G.border} />
            <XAxis dataKey="label" stroke={G.muted} tick={{ fill: G.sub, fontSize: 11 }} />
            <YAxis stroke={G.muted} tick={{ fill: G.sub, fontSize: 11 }} tickFormatter={(v) => `₹${Number(v).toLocaleString("en-IN")}`} />
            <Tooltip {...tt} />
            <Bar dataKey="value" radius={type === "histogram" ? [0,0,0,0] : [5,5,0,0]}>
              {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
            </Bar>
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

function TallyLedger({ tally }) {
  if (!tally?.show || !tally.entries?.length) return null;
  let running = 0;
  const rows = tally.entries.map((e) => {
    const dr = Number(e.debit) || 0;
    const cr = Number(e.credit) || 0;
    running += cr - dr;
    return { ...e, balance: running };
  });
  return (
    <div style={{ background: G.card, border: `1px solid ${G.border}`, borderRadius: 14, overflow: "hidden", marginBottom: 12 }}>
      <div style={{ height: 2, background: `linear-gradient(90deg,${G.gold},${G.goldLight},${G.gold})` }} />
      <div style={{ padding: "12px 20px", borderBottom: `1px solid ${G.border}`, display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ color: G.gold, fontSize: 16 }}>⬡</span>
        <span style={{ color: G.gold, fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: 2 }}>
          {tally.title || "Tally Ledger"}
        </span>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ background: G.surface }}>
              {["Date","Particulars","Voucher No.","Debit (Dr)","Credit (Cr)","Balance"].map((h) => (
                <th key={h} style={{ padding: "10px 16px", textAlign: "left", color: G.gold, fontWeight: 700, fontSize: 11, textTransform: "uppercase", letterSpacing: 1, borderBottom: `1px solid ${G.border}` }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} style={{ background: i % 2 === 0 ? G.card : G.surface }}>
                <td style={{ padding: "9px 16px", color: G.sub, borderBottom: `1px solid ${G.border}`, whiteSpace: "nowrap" }}>{r.date || "—"}</td>
                <td style={{ padding: "9px 16px", color: G.text, borderBottom: `1px solid ${G.border}` }}>{r.particulars}</td>
                <td style={{ padding: "9px 16px", color: G.sub, borderBottom: `1px solid ${G.border}` }}>{r.voucherNo || "—"}</td>
                <td style={{ padding: "9px 16px", color: G.red, fontFamily: "monospace", borderBottom: `1px solid ${G.border}` }}>{r.debit ? inr(r.debit) : "—"}</td>
                <td style={{ padding: "9px 16px", color: G.green, fontFamily: "monospace", borderBottom: `1px solid ${G.border}` }}>{r.credit ? inr(r.credit) : "—"}</td>
                <td style={{ padding: "9px 16px", fontFamily: "monospace", fontWeight: 700, borderBottom: `1px solid ${G.border}`, color: r.balance >= 0 ? G.gold : G.red }}>
                  {inr(Math.abs(r.balance))} <span style={{ fontSize: 10 }}>{r.balance >= 0 ? "Cr" : "Dr"}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   MESSAGE BUBBLES
══════════════════════════════════════════════════════ */
function AIBubble({ msg }) {
  const r = msg.content;
  if (!r) return null;
  const hasExtra = r.metrics?.length || r.charts?.length || r.tally?.show;

  return (
    <div style={{ display: "flex", gap: 14, marginBottom: 28, alignItems: "flex-start" }}>
      {/* avatar */}
      <div style={{
        width: 38, height: 38, borderRadius: 10, flexShrink: 0,
        background: `linear-gradient(135deg, ${G.gold}, #8B6914)`,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 15, fontWeight: 900, color: "#080600", fontFamily: "'JetBrains Mono', monospace",
        boxShadow: `0 0 14px ${G.goldGlow}`, marginTop: 2
      }}>U</div>

      <div style={{ flex: 1, minWidth: 0 }}>
        {/* main reply */}
        <div style={{
          background: `linear-gradient(135deg, ${G.card}, ${G.card2})`,
          border: `1px solid ${G.border}`,
          borderRadius: "4px 16px 16px 16px",
          padding: "16px 20px", color: G.text, fontSize: 14.5, lineHeight: 1.85,
          marginBottom: hasExtra ? 14 : 0, whiteSpace: "pre-wrap",
          position: "relative", overflow: "hidden"
        }}>
          <div style={{ position: "absolute", top: 0, left: 0, bottom: 0, width: 3, background: `linear-gradient(180deg,${G.gold},${G.goldLight})` }} />
          {r.summary && (
            <div style={{ background: G.goldDim, border: `1px solid ${G.border}`, borderRadius: 8, padding: "8px 14px", marginBottom: 12, color: G.goldLight, fontSize: 13, fontWeight: 600 }}>
              ◆ {r.summary}
            </div>
          )}
          <div style={{ paddingLeft: 8 }}>{r.reply}</div>
        </div>

        {/* metrics */}
        {r.metrics?.length > 0 && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
            {r.metrics.map((m, i) => <MetricCard key={i} {...m} />)}
          </div>
        )}

        {/* charts */}
        {r.charts?.map((ch, i) => <SmartChart key={i} chart={ch} />)}

        {/* tally */}
        <TallyLedger tally={r.tally} />

        {/* export */}
        {r.exportRows?.length > 0 && (
          <button onClick={() => downloadCSV(r.exportRows)}
            style={{
              padding: "9px 20px", background: G.goldDim, border: `1px solid ${G.gold}`,
              borderRadius: 9, color: G.gold, fontSize: 12, fontWeight: 700,
              cursor: "pointer", fontFamily: "inherit", letterSpacing: 0.5,
              display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 10,
              transition: "all 0.2s"
            }}>
            ⬇ Export to Excel / CSV
          </button>
        )}

        {/* suggestions */}
        {r.suggestions?.length > 0 && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
            {r.suggestions.map((s, i) => (
              <button key={i} onClick={() => window.__uxxcai_suggest?.(s)}
                style={{
                  background: "none", border: `1px solid ${G.border}`, borderRadius: 20,
                  padding: "5px 14px", color: G.sub, fontSize: 12, cursor: "pointer",
                  fontFamily: "inherit", transition: "all 0.2s"
                }}
                onMouseOver={(e) => { e.currentTarget.style.borderColor = G.gold; e.currentTarget.style.color = G.gold; }}
                onMouseOut={(e) => { e.currentTarget.style.borderColor = G.border; e.currentTarget.style.color = G.sub; }}>
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function UserBubble({ msg }) {
  return (
    <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 20, gap: 12, alignItems: "flex-end" }}>
      <div style={{ maxWidth: "72%" }}>
        {msg.files?.map((f, i) => (
          <div key={i} style={{
            background: G.card, border: `1px solid ${G.border}`,
            borderRadius: 10, padding: "7px 14px", marginBottom: 6,
            display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: G.sub
          }}>
            <span style={{ color: G.gold }}>{f.type?.startsWith("image") ? "🖼" : "📄"}</span>
            {f.name}
          </div>
        ))}
        {msg.text && (
          <div style={{
            background: `linear-gradient(135deg, #1F1500, #2A1C00)`,
            border: `1px solid #3A2800`,
            borderRadius: "16px 16px 4px 16px",
            padding: "14px 18px", color: G.white, fontSize: 14.5, lineHeight: 1.7
          }}>
            {msg.text}
          </div>
        )}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   MODE PANELS (Invoice / Meeting / Chat)
══════════════════════════════════════════════════════ */
function ModeSelector({ mode, setMode }) {
  const modes = [
    { id: "invoice", icon: "📄", label: "Invoice & Bill", desc: "Upload or describe invoices, bills, receipts" },
    { id: "meeting", icon: "🎙", label: "Meeting Mode", desc: "Analyze financial meetings & discussions" },
    { id: "chat",    icon: "💬", label: "Chat Mode",    desc: "Ask any financial question to your CA" },
  ];
  return (
    <div style={{ display: "flex", gap: 10, padding: "0 0 20px" }}>
      {modes.map((m) => (
        <button key={m.id} onClick={() => setMode(m.id)}
          style={{
            flex: 1, padding: "14px 12px", borderRadius: 14, border: `1px solid ${mode === m.id ? G.gold : G.border}`,
            background: mode === m.id ? G.goldDim : G.card,
            cursor: "pointer", fontFamily: "inherit", textAlign: "left", transition: "all 0.25s",
            boxShadow: mode === m.id ? `0 0 18px ${G.goldGlow}` : "none"
          }}>
          <div style={{ fontSize: 20, marginBottom: 6 }}>{m.icon}</div>
          <div style={{ color: mode === m.id ? G.goldLight : G.text, fontWeight: 700, fontSize: 13 }}>{m.label}</div>
          <div style={{ color: G.sub, fontSize: 11, marginTop: 3, lineHeight: 1.4 }}>{m.desc}</div>
        </button>
      ))}
    </div>
  );
}

/* ══════════════════════════════════════════════════════
   MAIN APP
══════════════════════════════════════════════════════ */
export default function UXXCAI() {
  const [mode, setMode] = useState("chat");
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef();
  const textRef = useRef();
  const bottomRef = useRef();

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, loading]);

  // expose suggest callback for suggestion pills
  useEffect(() => {
    window.__uxxcai_suggest = (s) => { setInput(s); textRef.current?.focus(); };
    return () => { delete window.__uxxcai_suggest; };
  }, []);

  /* build Anthropic message array */
  const buildMsgs = useCallback(async (history, newText, newFiles) => {
    const api = [];
    for (const m of history) {
      if (m.role === "user") {
        const parts = [];
        for (const f of (m.files || [])) {
          if (!f.b64) continue;
          if (f.type === "application/pdf")
            parts.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: f.b64 } });
          else if (f.type?.startsWith("image/"))
            parts.push({ type: "image", source: { type: "base64", media_type: f.type, data: f.b64 } });
        }
        if (m.text) parts.push({ type: "text", text: m.text });
        api.push({ role: "user", content: parts });
      } else {
        api.push({ role: "assistant", content: JSON.stringify(m.content) });
      }
    }
    // new user turn
    const parts = [];
    const enrichedFiles = [];
    for (const f of newFiles) {
      const b64 = await toBase64(f);
      enrichedFiles.push({ name: f.name, type: f.type, b64 });
      if (f.type === "application/pdf")
        parts.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } });
      else if (f.type?.startsWith("image/"))
        parts.push({ type: "image", source: { type: "base64", media_type: f.type, data: b64 } });
    }
    const modePrefix = mode === "invoice"
      ? "[INVOICE/BILL MODE] "
      : mode === "meeting"
      ? "[MEETING MODE] "
      : "[CHAT MODE] ";
    if (newText) parts.push({ type: "text", text: modePrefix + newText });
    api.push({ role: "user", content: parts });
    return { api, enrichedFiles };
  }, [mode, messages]);

  const send = useCallback(async () => {
    const text = input.trim();
    const attachments = [...files];
    if (!text && !attachments.length) return;
    setInput(""); setFiles([]);

    const userMsg = { role: "user", text, files: attachments.map((f) => ({ name: f.name, type: f.type })) };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const { api, enrichedFiles } = await buildMsgs(messages, text, attachments);
      // patch b64 into the just-added user message
      setMessages((prev) => {
        const upd = [...prev];
        upd[upd.length - 1] = { ...upd[upd.length - 1], files: enrichedFiles };
        return upd;
      });
      const result = await callUXXCAI(api);
      setMessages((prev) => [...prev, { role: "assistant", content: result }]);
    } catch (e) {
      setMessages((prev) => [...prev, {
        role: "assistant", content: {
          reply: "Something went wrong. Please try again.\n" + e.message,
          metrics: [], charts: [], tally: { show: false }, exportRows: [], suggestions: []
        }
      }]);
    } finally { setLoading(false); }
  }, [input, files, messages, buildMsgs]);

  const onKey = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } };
  const addFiles = (fl) => {
    const valid = [...fl].filter((f) => f.type?.startsWith("image/") || f.type === "application/pdf");
    setFiles((p) => [...p, ...valid]);
  };

  /* mode-specific placeholder */
  const placeholder = mode === "invoice"
    ? "Describe your invoice / bill, or attach a PDF / image above…"
    : mode === "meeting"
    ? "Paste meeting notes or describe what was discussed financially…"
    : "Ask UXXCAI anything — taxes, GST, profit, budgeting, TDS…";

  /* welcome suggestions per mode */
  const welcomeSuggestions = {
    invoice: ["Analyse the attached invoice", "Bill has ₹50K + 18% GST — break it down", "Vendor invoice ₹1.2L, TDS applicable?"],
    meeting: ["Q3 revenue was ₹45L, costs ₹28L — summarise", "Meeting discussed 20% profit drop — analyse", "Board meeting: capex ₹2Cr approved — record this"],
    chat: ["What is the GST slab for software services?", "Explain TDS on a ₹5L freelance payment", "How do I compute net profit margin?"],
  };

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", background: G.bg, fontFamily: "'Georgia', serif", color: G.text, overflow: "hidden" }}>
      <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet" />
      <style>{`
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: ${G.border}; border-radius: 4px; }
        body { font-family: 'Inter', sans-serif; }
        @keyframes shimmer { 0%,100%{opacity:1} 50%{opacity:0.3} }
        @keyframes fadeUp { from{opacity:0;transform:translateY(12px)} to{opacity:1;transform:translateY(0)} }
        @keyframes borderPulse { 0%,100%{box-shadow:0 0 0 0 rgba(212,160,23,0)} 50%{box-shadow:0 0 18px 2px rgba(212,160,23,0.18)} }
        .msg { animation: fadeUp 0.35s ease; }
        textarea { font-family: 'Inter', sans-serif; }
      `}</style>

      {/* ── HEADER ── */}
      <div style={{
        height: 66, borderBottom: `1px solid ${G.border}`,
        padding: "0 30px", display: "flex", alignItems: "center", justifyContent: "space-between",
        background: "rgba(8,6,0,0.96)", backdropFilter: "blur(18px)", flexShrink: 0,
        position: "relative"
      }}>
        <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 1, background: `linear-gradient(90deg,transparent,${G.gold},transparent)`, opacity: 0.5 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{
            width: 42, height: 42, borderRadius: 12,
            background: `linear-gradient(135deg, ${G.gold}, #5C4000)`,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: "'Inter', sans-serif", fontWeight: 800, fontSize: 17, color: G.bg,
            boxShadow: `0 0 20px ${G.goldGlow}`
          }}>U</div>
          <div>
            <div style={{ fontFamily: "'Inter', sans-serif", fontWeight: 800, fontSize: 18, letterSpacing: 3, color: G.goldLight }}>UXXCAI</div>
            <div style={{ fontSize: 10, color: G.sub, letterSpacing: 3, textTransform: "uppercase", marginTop: -1 }}>AI Chartered Accountant</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ width: 7, height: 7, borderRadius: "50%", background: G.gold, animation: "shimmer 2.5s infinite" }} />
            <span style={{ fontSize: 11, color: G.sub, letterSpacing: 1 }}>LIVE</span>
          </div>
          <div style={{ fontSize: 11, color: G.muted, borderLeft: `1px solid ${G.border}`, paddingLeft: 16 }}>
            Mode: <span style={{ color: G.gold, fontWeight: 700, textTransform: "uppercase" }}>{mode}</span>
          </div>
        </div>
      </div>

      {/* ── BODY ── */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
        {/* ── SIDEBAR ── */}
        <div style={{ width: 220, borderRight: `1px solid ${G.border}`, padding: "20px 14px", flexShrink: 0, display: "flex", flexDirection: "column", gap: 6, background: G.surface, overflowY: "auto" }}>
          <div style={{ color: G.sub, fontSize: 10, textTransform: "uppercase", letterSpacing: 2, marginBottom: 8, paddingLeft: 4 }}>Mode</div>
          {[
            { id: "chat",    icon: "💬", label: "Chat" },
            { id: "invoice", icon: "📄", label: "Invoice & Bill" },
            { id: "meeting", icon: "🎙", label: "Meeting" },
          ].map((m) => (
            <button key={m.id} onClick={() => { setMode(m.id); setMessages([]); setFiles([]); setInput(""); }}
              style={{
                width: "100%", padding: "11px 14px", borderRadius: 10, border: `1px solid ${mode === m.id ? G.gold : "transparent"}`,
                background: mode === m.id ? G.goldDim : "none",
                cursor: "pointer", fontFamily: "'Inter', sans-serif", textAlign: "left",
                color: mode === m.id ? G.goldLight : G.sub,
                fontWeight: mode === m.id ? 700 : 400, fontSize: 13,
                display: "flex", alignItems: "center", gap: 10, transition: "all 0.2s",
                boxShadow: mode === m.id ? `0 0 12px ${G.goldGlow}` : "none"
              }}
              onMouseOver={(e) => { if (mode !== m.id) { e.currentTarget.style.background = G.card; e.currentTarget.style.color = G.text; }}}
              onMouseOut={(e) => { if (mode !== m.id) { e.currentTarget.style.background = "none"; e.currentTarget.style.color = G.sub; }}}>
              <span style={{ fontSize: 16 }}>{m.icon}</span> {m.label}
            </button>
          ))}

          <GoldDivider />
          <div style={{ color: G.sub, fontSize: 10, textTransform: "uppercase", letterSpacing: 2, marginBottom: 6, paddingLeft: 4 }}>Tools</div>
          {[
            { icon: "📊", label: "Bar Chart" },
            { icon: "📈", label: "Line Chart" },
            { icon: "🥧", label: "Pie Chart" },
            { icon: "📉", label: "Histogram" },
            { icon: "⬡", label: "Tally Ledger" },
            { icon: "📋", label: "Excel Export" },
          ].map((t) => (
            <div key={t.label} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 14px", color: G.muted, fontSize: 12 }}>
              <span>{t.icon}</span> {t.label}
            </div>
          ))}

          <GoldDivider />
          <button onClick={() => { setMessages([]); setFiles([]); setInput(""); }}
            style={{ padding: "9px 14px", background: "none", border: `1px solid ${G.border}`, borderRadius: 9, color: G.sub, fontSize: 12, cursor: "pointer", fontFamily: "inherit", textAlign: "left", display: "flex", alignItems: "center", gap: 8 }}>
            🗑 Clear Chat
          </button>
        </div>

        {/* ── CHAT PANEL ── */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
          {/* chat scroll */}
          <div style={{ flex: 1, overflowY: "auto", padding: "28px 28px 0" }}>
            <div style={{ maxWidth: 860, margin: "0 auto" }}>

              {/* welcome screen */}
              {messages.length === 0 && (
                <div style={{ textAlign: "center", paddingTop: 48, paddingBottom: 32 }}>
                  <div style={{
                    width: 72, height: 72, borderRadius: 20, margin: "0 auto 20px",
                    background: `linear-gradient(135deg,${G.gold},#5C4000)`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontFamily: "'Inter', sans-serif", fontWeight: 800, fontSize: 32, color: G.bg,
                    boxShadow: `0 0 36px ${G.goldGlow}`
                  }}>U</div>
                  <h1 style={{ fontFamily: "'Inter', sans-serif", fontSize: 26, fontWeight: 700, color: G.goldLight, letterSpacing: -0.5, marginBottom: 10 }}>
                    Welcome to UXXCAI
                  </h1>
                  <p style={{ color: G.sub, fontSize: 15, maxWidth: 440, margin: "0 auto 10px", lineHeight: 1.8 }}>
                    Your AI-powered Chartered Accountant. Analyse invoices, decode meetings, make financial decisions with confidence.
                  </p>
                  <div style={{ color: G.muted, fontSize: 12, marginBottom: 36, letterSpacing: 1 }}>
                    Currently in <span style={{ color: G.gold, fontWeight: 700, textTransform: "uppercase" }}>{mode}</span> mode
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, maxWidth: 620, margin: "0 auto", textAlign: "left" }}>
                    {welcomeSuggestions[mode].map((s, i) => (
                      <button key={i} onClick={() => { setInput(s); textRef.current?.focus(); }}
                        style={{
                          background: G.card, border: `1px solid ${G.border}`, borderRadius: 12,
                          padding: "13px 15px", color: G.sub, fontSize: 12.5, cursor: "pointer",
                          fontFamily: "'Inter', sans-serif", textAlign: "left", lineHeight: 1.55, transition: "all 0.2s"
                        }}
                        onMouseOver={(e) => { e.currentTarget.style.borderColor = G.gold; e.currentTarget.style.color = G.goldLight; }}
                        onMouseOut={(e) => { e.currentTarget.style.borderColor = G.border; e.currentTarget.style.color = G.sub; }}>
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* message list */}
              {messages.map((m, i) => (
                <div key={i} className="msg">
                  {m.role === "user" ? <UserBubble msg={m} /> : <AIBubble msg={m} />}
                </div>
              ))}

              {/* typing indicator */}
              {loading && (
                <div style={{ display: "flex", gap: 14, marginBottom: 24 }}>
                  <div style={{ width: 38, height: 38, borderRadius: 10, background: `linear-gradient(135deg,${G.gold},#5C4000)`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Inter', sans-serif", fontWeight: 800, fontSize: 15, color: G.bg, flexShrink: 0 }}>U</div>
                  <div style={{ background: G.card, border: `1px solid ${G.border}`, borderRadius: "4px 16px 16px 16px", padding: "18px 24px", display: "flex", gap: 7, alignItems: "center" }}>
                    {[0,1,2].map((i) => (
                      <div key={i} style={{ width: 7, height: 7, borderRadius: "50%", background: G.gold, animation: `shimmer 1.4s ${i*0.22}s infinite` }} />
                    ))}
                  </div>
                </div>
              )}
              <div ref={bottomRef} style={{ height: 8 }} />
            </div>
          </div>

          {/* ── INPUT BAR ── */}
          <div style={{ borderTop: `1px solid ${G.border}`, padding: "14px 28px 18px", background: G.surface, flexShrink: 0 }}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); addFiles(e.dataTransfer.files); }}>
            <div style={{ maxWidth: 860, margin: "0 auto" }}>

              {/* file chips */}
              {files.length > 0 && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
                  {files.map((f, i) => (
                    <div key={i} style={{ background: G.card, border: `1px solid ${G.border}`, borderRadius: 8, padding: "5px 10px 5px 12px", display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: G.sub }}>
                      <span style={{ color: G.gold }}>{f.type?.startsWith("image") ? "🖼" : "📄"}</span>
                      {f.name}
                      <button onClick={() => setFiles((p) => p.filter((_, j) => j !== i))}
                        style={{ background: "none", border: "none", color: G.muted, cursor: "pointer", fontSize: 16, lineHeight: 1 }}>×</button>
                    </div>
                  ))}
                </div>
              )}

              {/* textarea box */}
              <div style={{
                display: "flex", gap: 10, alignItems: "flex-end",
                background: G.card, border: `1px solid ${dragOver ? G.gold : G.border}`,
                borderRadius: 16, padding: "12px 14px", transition: "border-color 0.2s",
                boxShadow: dragOver ? `0 0 18px ${G.goldGlow}` : "none",
                animation: dragOver ? "borderPulse 1s infinite" : "none"
              }}>
                <button onClick={() => fileRef.current.click()} title="Attach invoice / bill (PDF or image)"
                  style={{ background: "none", border: "none", cursor: "pointer", color: G.muted, fontSize: 20, padding: "2px 4px", flexShrink: 0, transition: "color 0.2s" }}
                  onMouseOver={(e) => e.currentTarget.style.color = G.gold}
                  onMouseOut={(e) => e.currentTarget.style.color = G.muted}>📎</button>
                <input ref={fileRef} type="file" multiple accept="image/*,application/pdf" style={{ display: "none" }} onChange={(e) => addFiles(e.target.files)} />

                <textarea ref={textRef} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKey} rows={1}
                  placeholder={placeholder}
                  style={{ flex: 1, background: "none", border: "none", outline: "none", color: G.white, fontFamily: "'Inter', sans-serif", fontSize: 14.5, lineHeight: 1.65, maxHeight: 160, overflowY: "auto", padding: 0 }}
                  onInput={(e) => { e.target.style.height = "auto"; e.target.style.height = e.target.scrollHeight + "px"; }} />

                <button onClick={send} disabled={loading || (!input.trim() && !files.length)}
                  style={{
                    width: 40, height: 40, borderRadius: 11, border: "none",
                    cursor: loading || (!input.trim() && !files.length) ? "not-allowed" : "pointer",
                    background: loading || (!input.trim() && !files.length)
                      ? G.border
                      : `linear-gradient(135deg, ${G.gold}, #8B6914)`,
                    color: loading || (!input.trim() && !files.length) ? G.muted : G.bg,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 18, flexShrink: 0, transition: "all 0.2s",
                    boxShadow: (!loading && (input.trim() || files.length)) ? `0 0 14px ${G.goldGlow}` : "none"
                  }}>↑</button>
              </div>

              <div style={{ color: G.muted, fontSize: 11, textAlign: "center", marginTop: 8, letterSpacing: 0.5 }}>
                Drag & drop invoices or bills · Enter to send · Shift+Enter for new line
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
