import { useState, useRef, useEffect } from "react";

const TYPE_META = {
  api:    { color: "#2563eb", bg: "#dbeafe", border: "#bfdbfe", label: "API / Route" },
  model:  { color: "#16a34a", bg: "#dcfce7", border: "#a7f3d0", label: "Model / DB"  },
  util:   { color: "#d97706", bg: "#fef3c7", border: "#fde68a", label: "Utility"     },
  config: { color: "#6b7280", bg: "#f9fafb", border: "#e5e7eb", label: "Config"      },
  test:   { color: "#db2777", bg: "#fce7f3", border: "#fbcfe8", label: "Tests"       },
};

const DEMO_REPO = {
  name: "expressjs/express",
  fileCount: 89,
  entryPoints: ["index.js", "lib/express.js"],
  nodes: [
    { id:"n1",  label:"index.js",           type:"api",   x:330, y:55,  desc:"Main entry point. Exports the express() factory function — the very first file a new developer should read.", connects:["n2","n3"] },
    { id:"n2",  label:"lib/express.js",      type:"api",   x:165, y:160, desc:"Core app factory. Creates the application object, mixes in prototype methods, and sets up default settings.", connects:["n4","n5"] },
    { id:"n3",  label:"lib/router/index.js", type:"api",   x:495, y:160, desc:"Router layer. Handles route matching, middleware chaining, and dispatching requests through the handler stack.", connects:["n6","n7"] },
    { id:"n4",  label:"lib/application.js",  type:"api",   x:90,  y:275, desc:"Application prototype. Defines app.use(), app.listen(), app.set() and all HTTP verb shorthand methods.", connects:[] },
    { id:"n5",  label:"lib/middleware/",     type:"util",  x:265, y:275, desc:"Built-in middleware — init attaches req/res helpers, query parses query strings. Both run on every request.", connects:[] },
    { id:"n6",  label:"lib/router/route.js", type:"util",  x:430, y:275, desc:"Represents a single route with a stack of layer handlers per path and HTTP method.", connects:[] },
    { id:"n7",  label:"lib/router/layer.js", type:"util",  x:580, y:275, desc:"Wraps a single middleware or route handler. Does path matching via path-to-regexp and propagates errors.", connects:[] },
    { id:"n8",  label:"lib/request.js",      type:"model", x:165, y:390, desc:"Extends Node's IncomingMessage. Adds req.get(), req.is(), req.param() and all request helpers.", connects:[] },
    { id:"n9",  label:"lib/response.js",     type:"model", x:330, y:390, desc:"Extends Node's ServerResponse. Defines res.send(), res.json(), res.redirect() and the full response API.", connects:[] },
    { id:"n10", label:"lib/utils.js",        type:"util",  x:495, y:390, desc:"Internal utilities: content-type parsing, ETag generation, deprecation warnings. Not public API.", connects:[] },
    { id:"n11", label:"test/",               type:"test",  x:330, y:490, desc:"~50 Mocha test files. Great reference for understanding intended behaviour before making changes.", connects:[] },
  ],
};

const trunc = (s, n) => s?.length > n ? s.slice(0, n - 1) + "…" : s;

function GraphCanvas({ data, selectedId, onSelect }) {
  const containerRef = useRef(null);
  const [size, setSize] = useState({ w: 660, h: 460 });

  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver(entries => {
      for (const entry of entries) {
        setSize({ w: entry.contentRect.width, h: entry.contentRect.height });
      }
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  const PAD = 70;
  const sx = n => n.x * ((size.w - PAD * 2) / 700) + PAD;
  const sy = n => n.y * ((size.h - PAD * 2) / 560) + PAD;

  const edges = [];
  if (data) {
    data.nodes.forEach(n => {
      (n.connects || []).forEach(tid => {
        const t = data.nodes.find(x => x.id === tid);
        if (t) edges.push({ x1: sx(n), y1: sy(n), x2: sx(t), y2: sy(t), key: `${n.id}-${tid}` });
      });
    });
  }

  return (
    <div ref={containerRef} style={{ position: "absolute", inset: 0 }}>
      {data && (
        <svg width="100%" height="100%">
          <defs>
            <marker id="arr" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
              <path d="M0,0 L0,6 L8,3 z" fill="#cbd5e1" />
            </marker>
          </defs>
          {edges.map(e => (
            <line key={e.key} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2}
              stroke="#cbd5e1" strokeWidth={1.5} strokeDasharray="5 4"
              markerEnd="url(#arr)" />
          ))}
          {data.nodes.map(n => {
            const cx = sx(n), cy = sy(n);
            const m = TYPE_META[n.type] || TYPE_META.util;
            const sel = n.id === selectedId;
            return (
              <g key={n.id} onClick={() => onSelect(n.id)} style={{ cursor: "pointer" }}>
                <rect x={cx - 68} y={cy - 18} width={136} height={36} rx={8}
                  fill={sel ? m.color : m.bg}
                  stroke={sel ? m.color : m.border}
                  strokeWidth={sel ? 2.5 : 1.5}
                  style={{ transition: "all 0.15s", filter: sel ? `drop-shadow(0 0 8px ${m.color}66)` : "none" }} />
                <text x={cx} y={cy + 5} textAnchor="middle"
                  fontSize={11} fontWeight={sel ? 600 : 500}
                  fill={sel ? "#fff" : m.color}
                  fontFamily="'JetBrains Mono','Fira Code',monospace"
                  style={{ userSelect: "none", pointerEvents: "none" }}>
                  {trunc(n.label, 20)}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

function InfoPanel({ node, onClose }) {
  const [copied, setCopied] = useState(null);
  if (!node) return null;
  const m = TYPE_META[node.type] || TYPE_META.util;

  function copy(mode) {
    const prompt = mode === "connections"
      ? `Using IBM Bob with full repository context: Which files or modules directly depend on or are called by "${node.label}"? List each relationship and explain it in plain English for a new developer joining the team.`
      : `Using IBM Bob with full repository context: Explain the role of "${node.label}". Cover: (1) what it does in plain English, (2) how it connects to other modules, (3) the top 3 things a new developer must understand before touching this file.`;
    navigator.clipboard?.writeText(prompt);
    setCopied(mode);
    setTimeout(() => setCopied(null), 2000);
  }

  return (
    <div style={{
      position: "absolute", bottom: 0, left: 0, right: 0,
      background: "#fff", borderTop: `3px solid ${m.color}`,
      padding: "14px 18px", boxShadow: "0 -8px 32px rgba(0,0,0,0.10)",
      zIndex: 10,
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div style={{ flex: 1, marginRight: 12 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
            <span style={{
              fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 99,
              background: m.bg, color: m.color, border: `1px solid ${m.border}`,
              textTransform: "uppercase", letterSpacing: "0.06em",
            }}>{m.label}</span>
            <span style={{ fontSize: 13, fontWeight: 600, color: "#0f172a", fontFamily: "monospace" }}>
              {node.label}
            </span>
          </div>
          <p style={{ fontSize: 12, color: "#475569", lineHeight: 1.7, margin: 0 }}>{node.desc}</p>
        </div>
        <button onClick={onClose} style={{
          background: "none", border: "none", fontSize: 20,
          color: "#94a3b8", cursor: "pointer", flexShrink: 0, lineHeight: 1,
        }}>×</button>
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
        <button onClick={() => copy("explain")} style={{
          fontSize: 12, padding: "6px 14px", border: `1.5px solid ${m.color}`,
          borderRadius: 7, background: m.bg, color: m.color,
          cursor: "pointer", fontWeight: 600,
        }}>
          {copied === "explain" ? "✅ Copied!" : "🤖 Copy Bob prompt — explain this"}
        </button>
        <button onClick={() => copy("connections")} style={{
          fontSize: 12, padding: "6px 14px", border: "1.5px solid #e2e8f0",
          borderRadius: 7, background: "#f8fafc", color: "#64748b",
          cursor: "pointer", fontWeight: 500,
        }}>
          {copied === "connections" ? "✅ Copied!" : "🔗 Copy Bob prompt — what touches this?"}
        </button>
      </div>
    </div>
  );
}

function Sidebar({ data, selectedId, onSelect }) {
  const groups = {};
  if (data) data.nodes.forEach(n => {
    if (!groups[n.type]) groups[n.type] = [];
    groups[n.type].push(n);
  });

  return (
    <div style={{
      width: 210, flexShrink: 0, borderRight: "1px solid #e2e8f0",
      overflowY: "auto", background: "#fafafa",
      display: "flex", flexDirection: "column", height: "100%",
    }}>
      {!data ? (
        <div style={{ padding: 16, fontSize: 12, color: "#94a3b8", lineHeight: 1.6 }}>
          Load a repo to see the module list.
        </div>
      ) : (
        <>
          <div style={{ padding: "12px 14px 6px", fontSize: 10, fontWeight: 700, color: "#94a3b8", letterSpacing: "0.1em", flexShrink: 0 }}>
            MODULES — {data.nodes.length}
          </div>
          <div style={{ flex: 1, overflowY: "auto" }}>
            {["api","model","util","config","test"].map(type => {
              const nodes = groups[type];
              if (!nodes?.length) return null;
              const m = TYPE_META[type];
              return (
                <div key={type} style={{ marginBottom: 4 }}>
                  <div style={{ padding: "4px 14px", fontSize: 9, fontWeight: 800, color: m.color, textTransform: "uppercase", letterSpacing: "0.1em" }}>
                    {m.label}
                  </div>
                  {nodes.map(n => {
                    const sel = selectedId === n.id;
                    return (
                      <div key={n.id} onClick={() => onSelect(n.id)} style={{
                        padding: "6px 14px", cursor: "pointer", fontSize: 11,
                        fontFamily: "'JetBrains Mono',monospace",
                        color: sel ? m.color : "#64748b",
                        background: sel ? m.bg : "transparent",
                        borderLeft: `3px solid ${sel ? m.color : "transparent"}`,
                        fontWeight: sel ? 600 : 400,
                        transition: "all 0.1s",
                        whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                      }}>
                        {trunc(n.label, 24)}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
          <div style={{ padding: "12px 14px", borderTop: "1px solid #e2e8f0", fontSize: 11, color: "#94a3b8", lineHeight: 2.2, flexShrink: 0 }}>
            <div>📁 {data.fileCount} files</div>
            <div>🚀 {data.entryPoints?.length || 0} entry points</div>
            <div>🧩 {data.nodes.length} modules</div>
            {data.entryPoints?.length > 0 && (
              <div style={{ marginTop: 6 }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: "#64748b", marginBottom: 3 }}>START HERE:</div>
                {data.entryPoints.map(ep => (
                  <div key={ep} style={{ fontFamily: "monospace", color: "#2563eb", fontSize: 10 }}>{ep}</div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default function RepoLens() {
  const [url, setUrl] = useState("");
  const [data, setData] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState(null);
  const fileRef = useRef();
  const abortRef = useRef();

  const selectedNode = data?.nodes.find(n => n.id === selectedId) || null;

  async function analyze(repoUrl) {
    if (!repoUrl.trim()) return;
    setLoading(true); setError(null); setData(null); setSelectedId(null);
    setStatusMsg("Connecting to repository…");
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const response = await fetch("http://localhost:3001/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: repoUrl }),
        signal: controller.signal,
      });
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop();
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const msg = JSON.parse(line.slice(6));
          if (msg.type === "status") setStatusMsg(msg.message);
          if (msg.type === "done") setData(msg.data);
          if (msg.type === "error") setError(msg.message);
        }
      }
    } catch (err) {
      if (err.name !== "AbortError")
        setError("Could not reach backend on port 3001. Make sure the server is running.");
    } finally { setLoading(false); }
  }

  function loadDemo() {
    setUrl("github.com/expressjs/express");
    setData(DEMO_REPO);
    setSelectedId(null);
    setError(null);
    setLoading(false);
  }

  function handleFile(e) {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = ev => {
      try { setData(JSON.parse(ev.target.result)); setSelectedId(null); setError(null); }
      catch { setError("Invalid JSON file."); }
    };
    r.readAsText(f);
  }

  const isEmpty = !data && !loading;

  return (
    <div style={{
      fontFamily: "'Inter',system-ui,sans-serif",
      minHeight: "100vh", background: "#f1f5f9",
      display: "flex", alignItems: "flex-start",
      justifyContent: "center", padding: "24px 16px",
    }}>
      <div style={{
        width: "100%", maxWidth: 960,
        background: "#fff", borderRadius: 16,
        boxShadow: "0 8px 48px rgba(0,0,0,0.10)",
        border: "1px solid #e2e8f0",
        overflow: "hidden",
      }}>

        {/* Header */}
        <div style={{ padding: "14px 20px", background: "#0f172a", display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 22 }}>🔭</span>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: "#f8fafc", letterSpacing: "-0.03em" }}>RepoLens</div>
            <div style={{ fontSize: 11, color: "#64748b" }}>Powered by IBM Bob · Codebase onboarding, visualized</div>
          </div>
          <div style={{ flex: 1 }} />
          {data && (
            <div style={{ fontSize: 11, padding: "4px 12px", borderRadius: 99, background: "#1e293b", color: "#7dd3fc", fontFamily: "monospace", border: "1px solid #334155" }}>
              {data.name}
            </div>
          )}
        </div>

        {/* Toolbar */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 16px", borderBottom: "1px solid #e2e8f0", background: "#f8fafc", flexWrap: "wrap" }}>
          <input
            value={url} onChange={e => setUrl(e.target.value)}
            onKeyDown={e => e.key === "Enter" && analyze(url)}
            placeholder="Paste GitHub repo URL (e.g. github.com/expressjs/express)"
            style={{ flex: 1, minWidth: 200, height: 34, fontSize: 13, padding: "0 12px", border: "1px solid #e2e8f0", borderRadius: 8, background: "#fff", color: "#0f172a", outline: "none" }}
          />
          <button onClick={() => analyze(url)} disabled={loading} style={{
            height: 34, padding: "0 18px", fontSize: 13, fontWeight: 600,
            border: "none", borderRadius: 8,
            background: loading ? "#93c5fd" : "#2563eb", color: "#fff",
            cursor: loading ? "wait" : "pointer",
          }}>
            {loading ? "Analyzing…" : "⚡ Analyze"}
          </button>
          <div style={{ width: 1, height: 20, background: "#e2e8f0" }} />
          <button onClick={() => fileRef.current.click()} style={{
            height: 34, padding: "0 14px", fontSize: 12, fontWeight: 500,
            border: "1px solid #e2e8f0", borderRadius: 8, background: "#fff", color: "#475569", cursor: "pointer",
          }}>
            📂 Import Bob JSON
          </button>
          <input ref={fileRef} type="file" accept=".json" onChange={handleFile} style={{ display: "none" }} />
          {isEmpty && (
            <button onClick={loadDemo} style={{
              height: 34, padding: "0 14px", fontSize: 12, fontWeight: 500,
              border: "1px dashed #93c5fd", borderRadius: 8, background: "#eff6ff", color: "#1d4ed8", cursor: "pointer",
            }}>
              Try demo →
            </button>
          )}
        </div>

        {/* Error */}
        {error && (
          <div style={{ margin: "8px 16px 0", padding: "10px 14px", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 8, fontSize: 12, color: "#dc2626" }}>
            ⚠️ {error}
          </div>
        )}

        {/* Main area */}
        <div style={{ display: "flex", height: 460 }}>
          <Sidebar data={data} selectedId={selectedId} onSelect={id => setSelectedId(p => p === id ? null : id)} />

          {/* Canvas */}
          <div style={{ flex: 1, position: "relative", background: "#f8fafc", height: 460, overflow: "hidden" }}>

            {/* Empty state */}
            {isEmpty && (
              <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, color: "#94a3b8" }}>
                <div style={{ fontSize: 48 }}>🗺️</div>
                <p style={{ fontSize: 14, textAlign: "center", maxWidth: 300, lineHeight: 1.6 }}>
                  Enter any GitHub URL to visualize its architecture — or try the demo
                </p>
                <button onClick={loadDemo} style={{
                  marginTop: 4, padding: "8px 22px", fontSize: 13, fontWeight: 600,
                  border: "1.5px solid #93c5fd", borderRadius: 8, background: "#eff6ff", color: "#1d4ed8", cursor: "pointer",
                }}>
                  Load Express.js demo
                </button>
              </div>
            )}

            {/* Loading */}
            {loading && (
              <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14 }}>
                <div style={{ width: 40, height: 40, border: "3px solid #e2e8f0", borderTopColor: "#2563eb", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
                <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
                <p style={{ fontSize: 13, color: "#64748b", fontWeight: 500 }}>{statusMsg}</p>
              </div>
            )}

            {/* Graph */}
            {data && !loading && (
              <GraphCanvas data={data} selectedId={selectedId} onSelect={id => setSelectedId(p => p === id ? null : id)} />
            )}

            {/* Info panel */}
            {selectedNode && (
              <InfoPanel node={selectedNode} onClose={() => setSelectedId(null)} />
            )}
          </div>
        </div>

        {/* Legend */}
        <div style={{ display: "flex", gap: 16, padding: "8px 18px", borderTop: "1px solid #e2e8f0", background: "#f8fafc", flexWrap: "wrap", alignItems: "center" }}>
          {Object.entries(TYPE_META).map(([type, m]) => (
            <div key={type} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "#64748b" }}>
              <span style={{ width: 8, height: 8, borderRadius: "50%", background: m.color, display: "inline-block" }} />
              {m.label}
            </div>
          ))}
          <div style={{ marginLeft: "auto", fontSize: 11, color: "#94a3b8" }}>Click any node to copy Bob prompts</div>
        </div>

        {/* Schema */}
        <details style={{ borderTop: "1px solid #e2e8f0" }}>
          <summary style={{ padding: "8px 18px", fontSize: 11, color: "#94a3b8", cursor: "pointer", userSelect: "none", listStyle: "none" }}>
            📄 Bob JSON schema (for Import JSON)
          </summary>
          <pre style={{ margin: 0, padding: "12px 18px", background: "#0f172a", color: "#7dd3fc", fontSize: 11, overflowX: "auto", lineHeight: 1.7 }}>{`{
  "name": "org/repo",
  "fileCount": 89,
  "entryPoints": ["index.js"],
  "nodes": [
    {
      "id": "n1",
      "label": "index.js",
      "type": "api",        // api | model | util | config | test
      "x": 330, "y": 60,
      "desc": "Bob's explanation for new devs.",
      "connects": ["n2"]
    }
  ]
}`}</pre>
        </details>

      </div>
    </div>
  );
}