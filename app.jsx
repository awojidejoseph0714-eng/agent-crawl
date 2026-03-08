import { useState, useRef, useEffect } from "react";

const MODEL = "claude-sonnet-4-20250514";

const SYSTEM_PROMPT = `You are a document-hunting agent. When the user describes what they're looking for, you search the web thoroughly and return a list of direct, downloadable file links (PDFs, DOCX, XLSX, PPT, ZIP, etc.).

For each result, return a JSON array like:
[
  {
    "title": "Document title",
    "url": "https://direct-link-to-file.pdf",
    "type": "PDF",
    "source": "source website name",
    "description": "brief one-line description"
  }
]

Rules:
- Only include direct file links (ending in .pdf, .docx, .xlsx, .ppt, .zip, .csv, etc.) when possible, or clearly labeled download pages
- Aim for 3\u20138 results
- Be concise in descriptions
- Return ONLY the JSON array, no preamble or markdown fences
- If no downloadable files are found, return: {"error": "No downloadable files found. Try rephrasing your search."}`;

function FileTypeTag({ type }) {
  const colors = {
    PDF: "#ff6b6b",
    DOCX: "#4dabf7",
    XLSX: "#69db7c",
    PPTX: "#ffa94d",
    ZIP: "#da77f2",
    CSV: "#63e6be",
    DEFAULT: "#adb5bd",
  };
  const color = colors[type?.toUpperCase()] || colors.DEFAULT;
  return (
    <span style={{
      background: color + "22",
      color,
      border: `1px solid ${color}44`,
      borderRadius: "4px",
      padding: "2px 7px",
      fontSize: "10px",
      fontWeight: 700,
      letterSpacing: "0.08em",
      textTransform: "uppercase",
      fontFamily: "'DM Mono', monospace",
    }}>{type || "FILE"}</span>
  );
}

function ResultCard({ item, index }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(item.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <div style={{
      background: "rgba(255,255,255,0.03)",
      border: "1px solid rgba(255,255,255,0.09)",
      borderRadius: "12px",
      padding: "18px 20px",
      display: "flex",
      flexDirection: "column",
      gap: "8px",
      animation: `fadeUp 0.35s ease both`,
      animationDelay: `${index * 0.07}s`,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
        <FileTypeTag type={item.type} />
        <span style={{ color: "#e9ecef", fontWeight: 600, fontSize: "14px", flex: 1, fontFamily: "'Sora', sans-serif" }}>
          {item.title}
        </span>
      </div>
      {item.description && (
        <p style={{ color: "#868e96", fontSize: "12.5px", margin: 0, lineHeight: 1.6, fontFamily: "'DM Sans', sans-serif" }}>
          {item.description}
        </p>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "4px", flexWrap: "wrap" }}>
        <span style={{ color: "#495057", fontSize: "11px", fontFamily: "'DM Mono', monospace", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {item.source || new URL(item.url).hostname}
        </span>
        <div style={{ display: "flex", gap: "6px" }}>
          <button onClick={handleCopy} style={{
            background: "rgba(255,255,255,0.06)",
            border: "1px solid rgba(255,255,255,0.1)",
            color: copied ? "#69db7c" : "#adb5bd",
            borderRadius: "6px",
            padding: "5px 12px",
            fontSize: "11px",
            cursor: "pointer",
            fontFamily: "'DM Mono', monospace",
            transition: "all 0.2s",
          }}>{copied ? "\u2713 Copied" : "Copy URL"}</button>
          <a href={item.url} target="_blank" rel="noopener noreferrer" style={{
            background: "rgba(99,230,190,0.1)",
            border: "1px solid rgba(99,230,190,0.25)",
            color: "#63e6be",
            borderRadius: "6px",
            padding: "5px 14px",
            fontSize: "11px",
            cursor: "pointer",
            fontFamily: "'DM Mono', monospace",
            textDecoration: "none",
            transition: "all 0.2s",
          }}>\u2193 Download</a>
        </div>
      </div>
    </div>
  );
}

export default function DocAgent() {
  const [query, setQuery] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);
  const [statusText, setStatusText] = useState("");
  const textareaRef = useRef(null);

  const statusPhrases = [
    "Scanning the web\u2026",
    "Hunting for files\u2026",
    "Checking sources\u2026",
    "Fetching results\u2026",
    "Almost there\u2026",
  ];

  useEffect(() => {
    if (!loading) return;
    let i = 0;
    setStatusText(statusPhrases[0]);
    const interval = setInterval(() => {
      i = (i + 1) % statusPhrases.length;
      setStatusText(statusPhrases[i]);
    }, 1800);
    return () => clearInterval(interval);
  }, [loading]);

  const handleSearch = async () => {
    if (!query.trim() || loading) return;
    setLoading(true);
    setResults(null);
    setError(null);

    const userMessage = { role: "user", content: query };
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);

    try {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: MODEL,
          max_tokens: 1000,
          system: SYSTEM_PROMPT,
          tools: [{ type: "web_search_20250305", name: "web_search" }],
          messages: newMessages,
        }),
      });

      const data = await response.json();
      const fullText = data.content
        .map(b => b.type === "text" ? b.text : "")
        .filter(Boolean)
        .join("\n");

      const assistantMessage = { role: "assistant", content: data.content };
      setMessages([...newMessages, assistantMessage]);

      try {
        const clean = fullText.replace(/```json|```/g, "").trim();
        const parsed = JSON.parse(clean);
        if (parsed.error) {
          setError(parsed.error);
        } else if (Array.isArray(parsed)) {
          setResults(parsed);
        } else {
          setError("Unexpected response format. Please try again.");
        }
      } catch {
        setError("Could not parse results. Please try rephrasing your search.");
      }
    } catch (err) {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
      setQuery("");
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSearch();
    }
  };

  const handleReset = () => {
    setResults(null);
    setError(null);
    setMessages([]);
    setQuery("");
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700&family=DM+Sans:wght@400;500&family=DM+Mono:wght@400;500&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { background: #0a0a0f; }
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; } 50% { opacity: 0.4; }
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
        textarea:focus { outline: none; }
        textarea { resize: none; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #2c2c3a; border-radius: 4px; }
      `}</style>
      <div style={{
        minHeight: "100vh",
        background: "linear-gradient(135deg, #0a0a0f 0%, #0d0d18 50%, #0a0f0d 100%)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "48px 20px",
        fontFamily: "'DM Sans', sans-serif",
      }}>
        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: "44px", animation: "fadeUp 0.5s ease both" }}>
          <div style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            background: "rgba(99,230,190,0.08)",
            border: "1px solid rgba(99,230,190,0.2)",
            borderRadius: "100px",
            padding: "5px 14px",
            marginBottom: "20px",
          }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#63e6be", animation: "pulse 2s infinite" }} />
            <span style={{ color: "#63e6be", fontSize: "11px", fontFamily: "'DM Mono', monospace", letterSpacing: "0.1em" }}>AGENT ONLINE</span>
          </div>
          <h1 style={{
            fontFamily: "'Sora', sans-serif",
            fontSize: "clamp(28px, 5vw, 42px)",
            fontWeight: 700,
            color: "#f1f3f5",
            letterSpacing: "-0.03em",
            lineHeight: 1.15,
          }}>
            Document<br />
            <span style={{ color: "#63e6be" }}>Hunter</span>
          </h1>
          <p style={{ color: "#495057", fontSize: "13.5px", marginTop: "12px", maxWidth: "340px", lineHeight: 1.7 }}>
            Describe what you're looking for \u2014 the agent searches the web and surfaces direct download links.
          </p>
        </div>

        {/* Search Box */}
        <div style={{
          width: "100%",
          maxWidth: "640px",
          background: "rgba(255,255,255,0.03)",
          border: `1px solid ${loading ? "rgba(99,230,190,0.3)" : "rgba(255,255,255,0.09)"}`,
          borderRadius: "16px",
          padding: "16px 18px",
          transition: "border-color 0.3s",
          animation: "fadeUp 0.5s 0.1s ease both",
          marginBottom: "10px",
        }}>
          <textarea
            ref={textareaRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="e.g. WHO annual report 2023 PDF, Python cheat sheet, IFRS standards XLSX..."
            rows={3}
            disabled={loading}
            style={{
              width: "100%",
              background: "transparent",
              border: "none",
              color: "#e9ecef",
              fontSize: "14px",
              lineHeight: 1.7,
              fontFamily: "'DM Sans', sans-serif",
              caretColor: "#63e6be",
            }}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "10px", gap: "8px", alignItems: "center" }}>
            {(results || error) && (
              <button onClick={handleReset} style={{
                background: "transparent",
                border: "1px solid rgba(255,255,255,0.1)",
                color: "#868e96",
                borderRadius: "8px",
                padding: "8px 16px",
                fontSize: "12px",
                cursor: "pointer",
                fontFamily: "'DM Mono', monospace",
              }}>Clear</button>
            )}
            <button
              onClick={handleSearch}
              disabled={loading || !query.trim()}
              style={{
                background: loading || !query.trim() ? "rgba(99,230,190,0.15)" : "#63e6be",
                border: "none",
                color: loading || !query.trim() ? "#63e6be" : "#0a2e25",
                borderRadius: "8px",
                padding: "8px 22px",
                fontSize: "13px",
                fontWeight: 600,
                cursor: loading || !query.trim() ? "not-allowed" : "pointer",
                fontFamily: "'Sora', sans-serif",
                transition: "all 0.2s",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              {loading ? (
                <>
                  <span style={{ width: 12, height: 12, border: "2px solid #63e6be", borderTopColor: "transparent", borderRadius: "50%", display: "inline-block", animation: "spin 0.7s linear infinite" }} />
                  Searching
                </>
              ) : "Search \u2192"}
            </button>
          </div>
        </div>

        {/* Status */}
        {loading && (
          <div style={{ color: "#495057", fontSize: "12px", fontFamily: "'DM Mono', monospace", marginBottom: "24px", animation: "pulse 1.5s infinite" }}>
            {statusText}
          </div>
        )}

        {/* Results */}
        {results && (
          <div style={{ width: "100%", maxWidth: "640px", marginTop: "24px", display: "flex", flexDirection: "column", gap: "10px" }}>
            <div style={{ color: "#495057", fontSize: "11px", fontFamily: "'DM Mono', monospace", marginBottom: "4px" }}>
              {results.length} file{results.length !== 1 ? "s" : ""} found
            </div>
            {results.map((item, i) => <ResultCard key={i} item={item} index={i} />)}
          </div>
        )}

        {/* Error */}
        {error && (
          <div style={{
            width: "100%",
            maxWidth: "640px",
            marginTop: "24px",
            background: "rgba(255,107,107,0.07)",
            border: "1px solid rgba(255,107,107,0.2)",
            borderRadius: "12px",
            padding: "16px 20px",
            color: "#ff6b6b",
            fontSize
