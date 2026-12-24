const fs = require('fs');
let content = fs.readFileSync('server.ts', 'utf8');
content = content.replace(
  'const { query, user = "usuario", model = "gemini-3.6-flash" } = req.body;',
  'const { query, user = "usuario", model = "gemini-3.6-flash", customApiKey } = req.body;'
);
content = content.replace(
  'const apiKey = process.env.GEMINI_API_KEY;',
  'const apiKey = customApiKey && customApiKey.trim().length > 0 ? customApiKey.trim() : process.env.GEMINI_API_KEY;'
);
fs.writeFileSync('server.ts', content);
