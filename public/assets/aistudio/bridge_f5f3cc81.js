// AXIOMA · cliente de voz local: la instancia del teléfono usa SU ollama
const { io } = require('socket.io-client');
const SERVER = process.env.AX_SERVER || 'http://127.0.0.1:3003';
const TOKEN = process.env.AX_TOKEN || 'axioma-puente';
const MODEL = process.env.AX_MODEL || 'llama3.2:3b';
const socket = io(SERVER, { transports: ['websocket'], auth: { token: TOKEN }, reconnection: true, reconnectionDelay: 2000 });
function log(...a) { console.log(new Date().toLocaleTimeString(), ...a); }
socket.on('connect', () => log('▸ voz conectada al relevo (', SERVER, ')'));
socket.on('disconnect', () => log('▸ voz desconectada; reconectando…'));
socket.on('infer', async (job, ack) => {
  const messages = job.messages || [];
  const model = job.model || MODEL;
  try {
    const r = await fetch('http://127.0.0.1:11434/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: false }),
    });
    const j = await r.json();
    const text = (j && j.message && j.message.content) || '';
    ack && ack({ text });
  } catch (e) {
    ack && ack({ error: 'ollama: ' + e.message });
  }
});
