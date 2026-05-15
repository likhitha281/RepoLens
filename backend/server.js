import { readFileSync } from "fs";
try {
  const env = readFileSync(new URL(".env", import.meta.url), "utf8");
  env.split("\n").forEach(line => {
    const [key, ...val] = line.split("=");
    if (key?.trim()) process.env[key.trim()] = val.join("=").trim();
  });
} catch {}
import express from "express";
import cors from "cors";
import { execSync } from "child_process";
import fs from "fs";
import path from "path";
import os from "os";

const app = express();
app.use(cors());
app.use(express.json());

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

async function callAI(prompt) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 2048 },
      }),
    }
  );
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gemini API error ${res.status}: ${err}`);
  }
  const data = await res.json();
  if (data.error) throw new Error(`Gemini error: ${data.error.message}`);
  return data.candidates[0].content.parts[0].text;
}

const IGNORE = new Set([
  "node_modules", ".git", ".next", "dist", "build", ".cache",
  "coverage", ".nyc_output", "__pycache__", ".pytest_cache",
  "venv", ".venv", "env", "vendor", "bower_components",
]);

function walkTree(dir, base, results = [], depth = 0) {
  if (depth > 4) return results;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return results; }
  for (const entry of entries) {
    if (IGNORE.has(entry.name) || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    const rel = path.relative(base, full);
    if (entry.isDirectory()) {
      results.push({ path: rel + "/", isDir: true });
      walkTree(full, base, results, depth + 1);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name);
      if ([".js",".jsx",".ts",".tsx",".py",".java",".go",".rb",
           ".php",".cs",".cpp",".c",".rs",".swift",".kt",
           ".json",".yaml",".yml",".md",".sql",".sh"].includes(ext)) {
        results.push({ path: rel, isDir: false });
      }
    }
  }
  return results;
}

function countFiles(dir) {
  let count = 0;
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const e of entries) {
      if (IGNORE.has(e.name) || e.name.startsWith(".")) continue;
      if (e.isDirectory()) count += countFiles(path.join(dir, e.name));
      else count++;
    }
  } catch {}
  return count;
}

function readFileSample(filePath, maxLines = 35) {
  try {
    return fs.readFileSync(filePath, "utf8").split("\n").slice(0, maxLines).join("\n");
  } catch { return ""; }
}

function getEntryPoints(files) {
  const candidates = [
    "index.js","index.ts","main.js","main.ts","app.js","app.ts",
    "server.js","server.ts","index.py","main.py","app.py",
    "manage.py","Program.cs","main.go","Main.java",
  ];
  return files
    .filter(f => !f.isDir && candidates.some(c => path.basename(f.path) === c))
    .map(f => f.path)
    .slice(0, 3);
}

function assignLayout(nodes) {
  const byType = {};
  nodes.forEach(n => {
    if (!byType[n.type]) byType[n.type] = [];
    byType[n.type].push(n);
  });
  const order = ["api", "model", "util", "config", "test"];
  let y = 60;
  order.forEach(type => {
    const group = byType[type] || [];
    if (!group.length) return;
    const W = 660;
    const spacing = Math.min(160, W / (group.length + 1));
    const startX = (W - spacing * (group.length - 1)) / 2;
    group.forEach((n, i) => {
      n.x = Math.round(startX + i * spacing);
      n.y = y;
    });
    y += 110;
  });
  return nodes;
}

app.post("/api/analyze", async (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: "No URL provided" });
  if (!GEMINI_API_KEY)
    return res.status(500).json({ error: "GEMINI_API_KEY is not set. Add it to backend/.env" });

  let repoUrl = url.trim();
  if (!repoUrl.startsWith("http")) repoUrl = "https://" + repoUrl;
  repoUrl = repoUrl.replace(/\/$/, "");
  if (!repoUrl.includes("github.com"))
    return res.status(400).json({ error: "Only GitHub URLs are supported" });

  const repoName = repoUrl.replace("https://github.com/", "");
  const tmpDir = path.join(os.tmpdir(), "repolens-" + Date.now());

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const send = (type, data) =>
    res.write(`data: ${JSON.stringify({ type, ...data })}\n\n`);

  try {
    send("status", { message: "Cloning repository…" });
    execSync(`git clone --depth=1 --single-branch "${repoUrl}.git" "${tmpDir}"`, {
      timeout: 60000, stdio: "pipe",
    });

    send("status", { message: "Walking file tree…" });
    const allFiles = walkTree(tmpDir, tmpDir);
    const fileCount = countFiles(tmpDir);
    const entryPoints = getEntryPoints(allFiles);

    const keyFiles = allFiles
      .filter(f => !f.isDir)
      .sort((a, b) => {
        const score = f => {
          const base = path.basename(f.path).toLowerCase().replace(/\.[^.]+$/, "");
          if (["index","main","app","server"].includes(base)) return 0;
          if (["readme"].includes(base)) return 1;
          return 2;
        };
        return score(a) - score(b);
      })
      .slice(0, 15);

    const fileSamples = keyFiles.map(f => ({
      path: f.path,
      content: readFileSample(path.join(tmpDir, f.path)),
    }));

    const fileTree = allFiles.map(f => f.path).slice(0, 80).join("\n");

    send("status", { message: "Gemini is mapping the architecture…" });

    const prompt = `You are analyzing a GitHub repository to help new developers understand its architecture.

Repository: ${repoName}
Total files: ${fileCount}
Entry points: ${entryPoints.join(", ") || "unknown"}

File tree:
${fileTree}

Key file samples:
${fileSamples.map(f => `=== ${f.path} ===\n${f.content}`).join("\n\n")}

Produce a JSON architecture map. Follow these rules exactly:
- Pick the 8 to 12 most important modules, files, or folders
- Each node: id (n1, n2...), label (short file/folder path), type (api|model|util|config|test), desc (2-3 plain English sentences for a new developer), connects (array of node ids this node imports or depends on)
- type guide: api=routes/controllers/entry points, model=database/data schemas, util=helpers/services/middleware, config=config files, test=test files
- x between 50 and 650, y between 50 and 500. Entry points near top (y around 60). Tests near bottom (y around 480). Spread other nodes between.
- Output ONLY raw JSON. No markdown. No code fences. No explanation. Start with { and end with }

Use this exact shape:
{"name":"${repoName}","fileCount":${fileCount},"entryPoints":${JSON.stringify(entryPoints)},"nodes":[{"id":"n1","label":"index.js","type":"api","x":330,"y":60,"desc":"Plain English description for a new developer.","connects":["n2","n3"]},{"id":"n2","label":"lib/router.js","type":"api","x":165,"y":180,"desc":"What this file does and why it matters.","connects":[]}]}`;

    const raw = (await callAI(prompt)).trim();
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    const jsonStart = cleaned.indexOf("{");
    const jsonEnd = cleaned.lastIndexOf("}");
    if (jsonStart === -1 || jsonEnd === -1)
      throw new Error("Could not parse architecture map from AI response. Please try again.");

    const repoMap = JSON.parse(cleaned.slice(jsonStart, jsonEnd + 1));
    if (!repoMap.nodes || !Array.isArray(repoMap.nodes))
      throw new Error("Invalid map structure returned by AI.");

    assignLayout(repoMap.nodes);
    send("status", { message: "Building visual map…" });
    send("done", { data: repoMap });
    res.end();

  } catch (err) {
    console.error(err);
    try {
      res.write(`data: ${JSON.stringify({ type: "error", message: err.message })}\n\n`);
      res.end();
    } catch {}
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`✅ RepoLens backend running on http://localhost:${PORT}`);
  if (!GEMINI_API_KEY) {
    console.warn("⚠️  GEMINI_API_KEY not set! Create backend/.env with your key.");
  }
});