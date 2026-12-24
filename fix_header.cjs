const fs = require('fs');
let content = fs.readFileSync('src/components/Header.tsx', 'utf8');

content = content.replace(
  'onGeminiModelChange: (model: string) => void;',
  `onGeminiModelChange: (model: string) => void;
  geminiCustomKey?: string;
  onGeminiCustomKeyChange?: (key: string) => void;`
);

content = content.replace(
  'onGeminiModelChange,',
  `onGeminiModelChange,
  geminiCustomKey,
  onGeminiCustomKeyChange,`
);

content = content.replace(
  'onGeminiModelChange={onGeminiModelChange}',
  `onGeminiModelChange={onGeminiModelChange}
                geminiCustomKey={geminiCustomKey}
                onGeminiCustomKeyChange={onGeminiCustomKeyChange}`
);

fs.writeFileSync('src/components/Header.tsx', content);
