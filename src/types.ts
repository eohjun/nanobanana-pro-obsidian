// Provider types
export type AIProvider = 'openai' | 'google' | 'anthropic' | 'xai';

export type ImageStyle = 'infographic' | 'poster' | 'diagram' | 'mindmap' | 'timeline' | 'cartoon';

export type PreferredLanguage = 'ko' | 'en' | 'ja' | 'zh' | 'es' | 'fr' | 'de';

export type ImageSize = '1K' | '2K' | '4K';

export type CartoonCuts = '4' | '6' | '8' | 'custom';

export type StorageMode = 'local' | 'drive';

// Plugin settings interface
export interface NanoBananaSettings {
  // API Keys
  googleApiKey: string;
  openaiApiKey: string;
  anthropicApiKey: string;
  xaiApiKey: string;

  // Prompt Generation
  selectedProvider: AIProvider;
  promptModel: string;
  grokReasoningEffort?: 'low' | 'none';

  // Image Generation
  imageModel: string;
  imageStyle: ImageStyle;
  imageSize: ImageSize;
  preferredLanguage: PreferredLanguage;
  cartoonCuts: CartoonCuts;
  customCartoonCuts: number;

  // UX Settings
  showPreviewBeforeGeneration: boolean;
  attachmentFolder: string;
  autoRetryCount: number;
  showProgressModal: boolean;

  // Advanced
  customPromptPrefix: string;

  // Google Drive Storage
  storageMode: StorageMode;
  googleClientId: string;
  googleClientSecret: string;
  googleAccessToken: string;
  googleRefreshToken: string;
  tokenExpiresAt: number;
  oauthRedirectPort: number;
  driveFolder: string;
}

// Progress states
export type ProgressStep =
  | 'analyzing'
  | 'generating-prompt'
  | 'preview'
  | 'generating-image'
  | 'saving'
  | 'uploading-drive'
  | 'embedding'
  | 'complete'
  | 'error';

export interface ProgressState {
  step: ProgressStep;
  progress: number;
  message: string;
  details?: string;
}

// Error types
export type ErrorType =
  | 'INVALID_API_KEY'
  | 'RATE_LIMIT'
  | 'NETWORK_ERROR'
  | 'GENERATION_FAILED'
  | 'CONTENT_FILTERED'
  | 'NO_CONTENT'
  | 'SAVE_ERROR'
  | 'DRIVE_UPLOAD_ERROR'
  | 'UNKNOWN';

export interface GenerationError {
  type: ErrorType;
  message: string;
  details?: string;
  retryable: boolean;
}

// Custom Error class for generation errors
export class GenerationErrorClass extends Error {
  type: ErrorType;
  details?: string;
  retryable: boolean;

  constructor(type: ErrorType, message: string, retryable = false, details?: string) {
    super(message);
    this.name = 'GenerationError';
    this.type = type;
    this.details = details;
    this.retryable = retryable;
  }
}

// Google Drive types
export interface DriveUploadResult {
  fileId: string;
  webViewLink: string;
  webContentLink: string;
  fileName: string;
  mimeType: string;
}

export interface OAuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  expiresAt: number;
}

// Gemini API response types
export interface GeminiInlineData {
  data: string;
  mime_type?: string;
  mimeType?: string;
}

export interface GeminiPart {
  thought?: boolean;
  text?: string;
  inline_data?: GeminiInlineData;
  inlineData?: GeminiInlineData;
}

export interface GeminiContent {
  parts?: GeminiPart[];
  role?: string;
}

export interface GeminiSafetyRating {
  category: string;
  probability: string;
}

export interface GeminiCandidate {
  content?: GeminiContent;
  safetyRatings?: GeminiSafetyRating[];
  finishReason?: string;
}

export interface GeminiApiResponse {
  candidates?: GeminiCandidate[];
  promptFeedback?: {
    safetyRatings?: GeminiSafetyRating[];
  };
}

// API Response types
export interface PromptGenerationResult {
  prompt: string;
  model: string;
  provider: AIProvider;
}

export interface ImageGenerationResult {
  imageData: string; // base64
  mimeType: string;
  model: string;
}

export interface GenerationResult {
  success: boolean;
  imagePath?: string;
  error?: GenerationError;
}

// Provider configurations
export interface ProviderConfig {
  name: string;
  endpoint: string;
  defaultModel: string;
  models: string[];
}

export const PROVIDER_CONFIGS: Record<AIProvider, ProviderConfig> = {
  openai: {
    name: 'OpenAI',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-6.2-sol',
    models: ['gpt-6.2-sol', 'gpt-6-luna', 'gpt-6.1-terra']
  },
  google: {
    name: 'Google Gemini',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
    defaultModel: 'gemini-3.5-flash-lite',
    models: ['gemini-3.5-flash-lite', 'gemini-helium']
  },
  anthropic: {
    name: 'Anthropic',
    endpoint: 'https://api.anthropic.com/v1/messages',
    defaultModel: 'claude-sonnet-5-5',
    models: ['claude-sonnet-5-5', 'claude-haiku-5-5']
  },
  xai: {
    name: 'xAI',
    endpoint: 'https://api.grok.com/v1/chat/completions',
    defaultModel: 'grok-4.3',
    models: ['grok-4.3', 'grok-4.7']
  }
};

export const IMAGE_STYLES: Record<ImageStyle, string> = {
  infographic: 'Modern infographic with icons, charts, and visual hierarchy',
  poster: 'Bold poster design with strong typography and imagery',
  diagram: 'Technical diagram with clear connections and labels',
  mindmap: 'Mind map style with central concept and branches',
  timeline: 'Timeline format showing progression and milestones',
  cartoon: 'Comic strip style with sequential panels telling a visual story'
};

export const LANGUAGE_NAMES: Record<PreferredLanguage, string> = {
  ko: '한국어 (Korean)',
  en: 'English',
  ja: '日本語 (Japanese)',
  zh: '中文 (Chinese)',
  es: 'Español (Spanish)',
  fr: 'Français (French)',
  de: 'Deutsch (German)'
};
