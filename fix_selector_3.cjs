const fs = require('fs');
let content = fs.readFileSync('src/components/InferenceProviderSelector.tsx', 'utf8');

const target = `  onAutoConfigure,
  geminiCustomKey = "",
  onGeminiCustomKeyChange?: () => void;
}

export const InferenceProviderSelector: React.FC<InferenceProviderSelectorProps> = ({
  currentProvider,
  onProviderChange,
  geminiModel,
  onGeminiModelChange,
  openAiConfig,
  onOpenAiConfigChange,
  onAutoConfigure
}) => {`;

const repl = `  onAutoConfigure?: () => void;
}

export const InferenceProviderSelector: React.FC<InferenceProviderSelectorProps> = ({
  currentProvider,
  onProviderChange,
  geminiModel,
  onGeminiModelChange,
  openAiConfig,
  onOpenAiConfigChange,
  onAutoConfigure,
  geminiCustomKey = "",
  onGeminiCustomKeyChange
}) => {`;

content = content.replace(target, repl);
fs.writeFileSync('src/components/InferenceProviderSelector.tsx', content);
