const express = require('express');
const app = express();
app.use(express.json({ limit: '20mb' }));
app.use(express.static('.'));

const SUPABASE_URL = "https://annclfjurzofdybikgzm.supabase.co/rest/v1/";
const SUPABASE_KEY = "sb_publishable_OxHdz9fMTERzxll0d6XsBw_p0t3K0eR";
const GROQ_KEY = process.env.GROQ_API_KEY;
const GEMINI_KEY = process.env.GEMINI_API_KEY;

function hasSupabase() {
  return SUPABASE_URL && SUPABASE_URL.startsWith("http") && SUPABASE_KEY && !SUPABASE_KEY.includes("PASTE");
}

async function makeImage(prompt, imageBase64) {
  const enhanced = prompt + ", photorealistic, real animal, animal only, four legs, no human, no human face, no human body, no person, no text, no watermark, no logo, high quality, clear photo";

  if (imageBase64 && GEMINI_KEY) {
    try {
      const url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=" + GEMINI_KEY;
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inlineData: { mimeType: "image/jpeg", data: imageBase64 } }] }] })
      });
      const d = await r.json();
      if (!d.error && d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) {
        for (const p of d.candidates[0].content.parts) {
          if (p.inlineData) return { image: "data:image/png;base64," + p.inlineData.data, text: "Edited with Nano Banana 🍌✨" };
        }
      }
      console.log("Gemini edit fail, go to Pollinations");
    } catch (e) {
      console.log("Gemini edit fail:", e.message.slice(0, 100));
    }
  }

  console.log("Using Pollinations - steady free");
  const safe = encodeURIComponent(enhanced);
  const url2 = "https://image.pollinations.ai/prompt/" + safe + "?width=1024&height=1024&model=flux&enhance=true&nologo=true&seed=" + Math.floor(Math.random() * 99999);
  const br = await fetch(url2, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!br.ok) throw new Error("Image service busy, try again in 30 seconds");
  const buf2 = await br.arrayBuffer();
  const base64_2 = Buffer.from(buf2).toString("base64");
  return { image: "data:image/jpeg;base64," + base64_2, text: "Generated ✨" };
}

app.post("/.netlify/functions/ai", async (req, res) => {
  try {
    const userMsg = req.body.message || "";
    if (!userMsg) return res.json({ reply: "Type something first" });
    const lower = userMsg.toLowerCase();
    const isImage = lower.includes("create image") || lower.includes("generate image") || lower.includes("draw") || lower.includes("make image") || lower.includes("image of") || lower.includes("make me") || lower.includes("picture of");
    if (isImage) {
      try {
        const result = await makeImage(userMsg, null);
        return res.json({ reply: result.text || "Here is your image! ✨", image: result.image });
      } catch (e) {
        return res.json({ reply: "Image Error: " + e.message });
      }
    }
    if (!GROQ_KEY) return res.json({ reply: "GROQ_API_KEY missing. Run: set GROQ_API_KEY=gsk_your-key" });
    let history = [];
    if (hasSupabase()) {
      try {
        const hr = await fetch(SUPABASE_URL + "/rest/v1/chats?order=created_at.desc&limit=8", { headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY } });
        const hd = await hr.json();
        if (Array.isArray(hd)) history = hd.reverse();
      } catch (e) { history = []; }
    }
    const messages = [{ role: "system", content: "You are Nimi's AI, fun bestie AI. Use emojis. Hype user, speak cool Nigerian friend + small Pidgin. Help with notes, tasks, calendar, images." }];
    for (const h of history) {
      if (h.content) messages.push({ role: h.role === "ai" ? "assistant" : "user", content: h.content });
    }
    messages.push({ role: "user", content: userMsg });
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + GROQ_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "openai/gpt-oss-20b", messages: messages })
    });
    const d = await r.json();
    if (!d.choices) return res.json({ reply: "Groq Error: " + JSON.stringify(d).slice(0, 300) });
    const reply = d.choices[0].message.content;
    if (hasSupabase()) {
      try {
        await fetch(SUPABASE_URL + "/rest/v1/chats", { method: "POST", headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ role: "user", content: userMsg }) });
        await fetch(SUPABASE_URL + "/rest/v1/chats", { method: "POST", headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ role: "ai", content: reply }) });
      } catch (e) {}
    }
    return res.json({ reply: reply });
  } catch (e) {
    return res.json({ reply: "Server Error: " + e.message });
  }
});

app.get("/api/notes", async (req, res) => {
  if (!hasSupabase()) return res.json([]);
  try {
    const r = await fetch(SUPABASE_URL + "/rest/v1/notes?order=created_at.desc", { headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY } });
    const d = await r.json();
    return res.json(Array.isArray(d) ? d : []);
  } catch (e) { return res.json([]); }
});

app.post("/api/notes", async (req, res) => {
  if (!hasSupabase()) return res.json({ ok: false, error: "Supabase not set" });
  await fetch(SUPABASE_URL + "/rest/v1/notes", { method: "POST", headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ title: req.body.title, content: req.body.content }) });
  return res.json({ ok: true });
});

app.get("/api/tasks", async (req, res) => {
  if (!hasSupabase()) return res.json([]);
  try {
    const r = await fetch(SUPABASE_URL + "/rest/v1/tasks?order=created_at.desc", { headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY } });
    const d = await r.json();
    return res.json(Array.isArray(d) ? d : []);
  } catch (e) { return res.json([]); }
});

app.post("/api/tasks", async (req, res) => {
  if (!hasSupabase()) return res.json({ ok: false, error: "Supabase not set" });
  await fetch(SUPABASE_URL + "/rest/v1/tasks", { method: "POST", headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ title: req.body.title, due_date: req.body.due_date }) });
  return res.json({ ok: true });
});

app.post("/api/image", async (req, res) => {
  try {
    const result = await makeImage(req.body.prompt, req.body.imageBase64 || null);
    return res.json({ image: result.image, text: result.text });
  } catch (e) {
    return res.json({ error: e.message });
  }
});

app.listen(3000, () => console.log("Running on http://localhost:3000"));