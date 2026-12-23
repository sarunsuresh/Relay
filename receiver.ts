import express from "express";

const app = express();
const recent: { time: string; id: string; payload: unknown }[] = [];

app.post("/receive", express.json({ strict: false }), (req, res) => {
  const id = req.get("X-Relay-Event-Id") ?? "No event ID";
  recent.unshift({ time: new Date().toISOString(), id, payload: req.body });
  if (recent.length > 10) recent.pop();
  console.log(`[${id}] Received webhook:`, JSON.stringify(req.body));
  res.sendStatus(204);
});

app.get("/recent", (req, res) => {
  res.json(recent);
});

app.get("/", (req, res) => {
  res.send(`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Relay · Sample receiver</title>
<style>
body { max-width: 720px; margin: 6vh auto; padding: 16px; font: 16px system-ui; background: #101821; color: #eef5ff }
small { color: #75e1bd; font: 14px monospace }
pre { padding: 18px; background: #1c2938; border-radius: 10px; white-space: pre-wrap; overflow-wrap: anywhere }
</style>
<small>RELAY / POST /receive</small>
<h1>Received webhooks</h1>
<p id="status">Connecting…</p>
<main></main>
<script>
async function refresh() {
  const status = document.querySelector('#status');
  try {
    const response = await fetch('/recent', { cache: 'no-store' });
    if (!response.ok) throw Error();
    const events = await response.json();
    status.textContent = events.length ? 'Latest 10 or fewer · Newest first · Updates every second' : 'Listening for webhooks…';
    document.querySelector('main').replaceChildren(...events.map(event => {
      const card = document.createElement('pre');
      card.textContent = new Date(event.time).toLocaleString() + '  ·  ' + event.id + '\\n\\n' + JSON.stringify(event.payload, null, 2);
      return card;
    }));
  } catch {
    status.textContent = 'Receiver offline · Reconnecting…';
  }
  setTimeout(refresh, 1000);
}
refresh();
</script>
</html>`);
});

app.listen(4000, "127.0.0.1", () => {
  console.log("Sample receiver at http://127.0.0.1:4000");
});
