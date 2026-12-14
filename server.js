const express = require('express');
const app = express();
app.use(express.json({ limit: '20mb' }));
app.use(express.static('.'));

const SUPABASE_URL = "https://annclfjurzofdybikgzm.supabase.co/rest/v1/";
const SUPABASE_KEY = "sb_publishable_OxHdz9fMTERzxll0d6XsBw_p0t3K0eR";
const GROQ_KEY = process.env.GROQ_API_KEY;
const GEMINI_KEY = process.env.GEMINI_API_KEY;

app.post('/.netlify/functions/ai', async (req, res) => {
  try {
    let userMsg = req.body.message || "";
    let lower = userMsg.toLowerCase();
    let isImage = lower.includes("create image") || lower.includes("generate image") || lower.includes("draw") || lower.includes("make image") || lower.includes("image of");
    if (isImage) {
      let r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=" + GEMINI_KEY, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: userMsg }] }] })
      });
      let d = await r.json();
      let img = null;
      let txt = "";
      if (d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) {
        d.candidates[0].content.parts.forEach(function(p) {
          if (p.inlineData) img = "data:image/png;base64," + p.inlineData.data;
          if (p.text) txt = txt + p.text;
        });
      }
      if (!img) return res.json({ reply: "Image Error: " + JSON.stringify(d).slice(0, 300) });
      return res.json({ reply: txt || "Here is your image! 🍌✨", image: img });
    }
    let r2 = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + GROQ_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'openai/gpt-oss-20b', messages: [{ role: 'user', content: userMsg }] })
    });
    let d2 = await r2.json();
    if (!d2.choices) return res.json({ reply: "Groq Error: " + JSON.stringify(d2) });
    return res.json({ reply: d2.choices[0].message.content });
  } catch (e) {
    return res.json({ reply: "Server Error: " + e.message });
  }
});

app.post('/api/image', async (req, res) => {
  try {
    let parts = [{ text: req.body.prompt }];
    if (req.body.imageBase64) {
      parts.push({ inlineData: { mimeType: "image/jpeg", data: req.body.imageBase64 } });
    }
    let r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=" + GEMINI_KEY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: parts }] })
    });
    let d = await r.json();
    let img = null;
    let txt = "";
    if (d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) {
      d.candidates[0].content.parts.forEach(function(p) {
        if (p.inlineData) img = "data:image/png;base64," + p.inlineData.data;
        if (p.text) txt = txt + p.text;
      });
    }
    return res.json({ image: img, text: txt });
  } catch (e) {
    return res.json({ error: e.message });
  }
});

app.get('/api/notes', async (req, res) => { res.json([]); });
app.post('/api/notes', async (req, res) => { res.json({ ok: true }); });
app.get('/api/tasks', async (req, res) => { res.json([]); });
app.post('/api/tasks', async (req, res) => { res.json({ ok: true }); });

app.listen(process.env.PORT || 3000, () => console.log("Running"));