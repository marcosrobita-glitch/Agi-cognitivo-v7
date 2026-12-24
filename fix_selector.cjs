const fs = require('fs');
let content = fs.readFileSync('src/components/InferenceProviderSelector.tsx', 'utf8');

// 1. Add Custom Gemini Key to interface
content = content.replace(
  'onOpenAiConfigChange: (config: OpenAiConfig) => void;',
  `onOpenAiConfigChange: (config: OpenAiConfig) => void;
  geminiCustomKey?: string;
  onGeminiCustomKeyChange?: (key: string) => void;`
);

// 2. Add to props
content = content.replace(
  '  onAutoConfigure',
  `  onAutoConfigure,
  geminiCustomKey = "",
  onGeminiCustomKeyChange`
);

// 3. Add to state and save functionality
content = content.replace(
  'const [tempConfig, setTempConfig] = useState<OpenAiConfig>(openAiConfig);',
  `const [tempConfig, setTempConfig] = useState<OpenAiConfig>(openAiConfig);
  const [tempGeminiKey, setTempGeminiKey] = useState<string>(geminiCustomKey);
  const [showGeminiSettings, setShowGeminiSettings] = useState(false);`
);

content = content.replace(
  'setTempConfig(openAiConfig);',
  `setTempConfig(openAiConfig);
    setTempGeminiKey(geminiCustomKey);`
);

content = content.replace(
  'const handleSaveConfig = () => {',
  `const handleSaveConfig = () => {
    onOpenAiConfigChange(tempConfig);
    setShowSettings(false);
  };
  
  const handleSaveGeminiConfig = () => {
    if (onGeminiCustomKeyChange) onGeminiCustomKeyChange(tempGeminiKey);
    setShowGeminiSettings(false);`
);
fs.writeFileSync('src/components/InferenceProviderSelector.tsx', content);
