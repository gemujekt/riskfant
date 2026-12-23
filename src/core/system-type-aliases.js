// One table of stored system type spellings. Normalisation on load
// (analysis-state-adapter.js normalizeSystemTypeValue) and display (system-data.js displaySystemType)
// both resolve through canonicalSystemType, so a spelling known to one is known to the other.
// The canonical values are the stored project file values and stay contract-stable.
// Pure module without imports: safe for the shared core, the exporters and both interfaces.

export const CANONICAL_SYSTEM_TYPES = Object.freeze({
  ragInternal: 'RAG Chatbot (Internal)',
  ragPublic: 'RAG Chatbot (Public)',
  llmApi: 'LLM API Integration',
  agentic: 'Agentic AI System',
  mlClassification: 'ML Classification Model',
  genImage: 'Generative Image Model',
  other: 'Other',
});

/** Token rule: case, diacritics, brackets, dashes, underscores and slashes never decide. */
export function systemTypeToken(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[‐-―]/g, '-')
    .replace(/[()[\]]/g, ' ')
    .replace(/[_/]+/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Known spellings per canonical value: German and English labels, threat profile ids and labels,
// older export spellings. Matching uses systemTypeToken on both sides.
const SPELLINGS = Object.freeze({
  ragInternal: [
    'RAG Chatbot (Internal)',
    'RAG Chatbot (intern)',
    'rag chatbot internal',
    'rag internal',
    'rag intern',
    'internal rag',
    'interner rag chatbot',
    'rag-internal',
  ],
  ragPublic: [
    'RAG Chatbot (Public)',
    'RAG Chatbot (öffentlich)',
    'rag chatbot public',
    'rag chatbot publich',
    'rag public',
    'public rag',
    'rag-public',
  ],
  llmApi: ['LLM API Integration', 'llm api', 'llm-api', 'api integration', 'llm-api-integration'],
  agentic: [
    'Agentic AI System',
    'Agentic KI-System',
    'agentic ai',
    'agentic-ai',
    'agentic',
    'agent',
  ],
  mlClassification: [
    'ML Classification Model',
    'ML-Klassifizierungsmodell',
    'ml classification',
    'ml-classification',
    'ml-class',
    'classification model',
    'classifier',
  ],
  genImage: [
    'Generative Image Model',
    'Generatives Bildmodell',
    'generative-image',
    'generative-image-model',
    'image generation model',
    'gen-image',
  ],
  other: ['Other', 'Sonstige', 'Sonstiges'],
});

const BY_TOKEN = new Map();
for (const [id, list] of Object.entries(SPELLINGS))
  for (const s of list) BY_TOKEN.set(systemTypeToken(s), CANONICAL_SYSTEM_TYPES[id]);

/** Canonical stored value of a system type spelling, or '' when the spelling is unknown. */
export function canonicalSystemType(value) {
  return BY_TOKEN.get(systemTypeToken(value)) || '';
}

/** All known spellings (for tests). */
export const SYSTEM_TYPE_SPELLINGS = SPELLINGS;
