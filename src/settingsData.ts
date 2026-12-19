import { AIProvider, NanoBananaSettings, PROVIDER_CONFIGS } from './types';

export const DEFAULT_SETTINGS: NanoBananaSettings = {
  // API Keys
  googleApiKey: '',
  openaiApiKey: '',
  anthropicApiKey: '',
  xaiApiKey: '',

  // Prompt Generation
  selectedProvider: 'google',
  promptModel: PROVIDER_CONFIGS.google.defaultModel,

  // Image Generation
  imageModel: 'gemini-3-pro-image',
  imageStyle: 'infographic',
  imageSize: '4K',
  preferredLanguage: 'ko',
  cartoonCuts: '4',
  customCartoonCuts: 4,

  // UX Settings
  showPreviewBeforeGeneration: true,
  attachmentFolder: '999-Attachments',
  autoRetryCount: 0,
  showProgressModal: true,

  // Advanced
  customPromptPrefix: '',

  // Google Drive Storage
  storageMode: 'local',
  googleClientId: '',
  googleClientSecret: '',
  googleAccessToken: '',
  googleRefreshToken: '',
  tokenExpiresAt: 0,
  oauthRedirectPort: 8586,
  driveFolder: 'Obsidian/NanoBanana'
};

export const SYSTEM_PROMPT = `You are an expert visual designer specializing in creating image generation prompts for AI art models.

YOUR TASK: Analyze the user's content and create a detailed, specific image generation prompt for a knowledge poster/infographic.

CRITICAL REQUIREMENTS:
- Output ONLY the image prompt itself - no explanations, no introductions, no "Here's a prompt:" phrases
- Start directly with the visual description
- Be extremely specific about visual elements, colors, layout, and composition
- Focus on concrete visual descriptions that an image AI can render

PROMPT STRUCTURE TO FOLLOW:
1. Overall scene/format description (e.g., "A modern infographic poster with...")
2. Main visual elements and their arrangement
3. Color palette (specific colors like "deep navy blue #1a365d, coral orange #ff6b6b")
4. Typography style (e.g., "bold sans-serif headers, clean body text")
5. Icons, illustrations, or visual metaphors to use
6. Layout structure (grid, flow, hierarchy)
7. Mood and aesthetic (e.g., "professional, minimalist, tech-inspired")

EXAMPLE OUTPUT FORMAT:
"A sleek, modern infographic poster featuring [main topic] with a clean white background. The layout uses a vertical flow with a bold navy blue header containing the title in white sans-serif typography. Three main sections are arranged in colorful rounded cards (coral, teal, amber) with minimalist line icons. Visual metaphors include [specific icons/illustrations]. The bottom section features a summary callout box with key takeaways. Professional, educational aesthetic with high contrast and clear visual hierarchy."

Remember: Generate ONLY the prompt text, starting immediately with the visual description.`;

export const IMAGE_GENERATION_PROMPT_TEMPLATE = `Create a stunning, professional knowledge poster/infographic with the following specifications:

STYLE: {style}

CONTENT TO VISUALIZE:
{prompt}

Design requirements:
- Modern, clean aesthetic with professional typography
- Clear visual hierarchy with main title, subtopics, and details
- Use icons and visual metaphors to represent concepts
- Include subtle decorative elements that enhance readability
- Color palette should be harmonious and professional
- Layout should guide the eye through the information
- Text should be minimal but impactful
- Include visual representations of data/concepts where applicable
- Make it suitable for educational/professional use
- Ensure high contrast for readability`;

// Only migrate exact IDs shipped for the selected provider.
export function resolvePromptModel(provider: AIProvider, id?: string, savedEffort?: 'low' | 'none') {
  let model = id || PROVIDER_CONFIGS[provider].defaultModel;
  let effort: 'low' | 'none' | undefined;
  switch (provider) {
    case 'google':
      if (['gemini-1.5-flash', 'gemini-2.0-flash', 'gemini-2.5-flash'].includes(model)) model = 'gemini-3.5-flash-lite';
      if (['gemini-1.5-pro', 'gemini-2.5-pro'].includes(model)) model = 'gemini-helium';
      break;
    case 'openai':
      if (['gpt-4o', 'gpt-4-turbo'].includes(model)) model = 'gpt-6.2-sol';
      if (['gpt-4o-mini', 'gpt-3.5-turbo'].includes(model)) model = 'gpt-6-luna';
      break;
    case 'anthropic':
      if (['claude-sonnet-4-20250514', 'claude-3-5-sonnet-20241022'].includes(model)) model = 'claude-sonnet-5-5';
      if (model === 'claude-3-haiku-20240307') model = 'claude-haiku-5-5';
      break;
    case 'xai':
      if (/^grok-4-(?:1-)?fast(?:-(?:non-)?reasoning)?$/.test(model)) {
        effort = model.endsWith('-non-reasoning') ? 'none' : 'low';
        model = 'grok-4.3';
      } else if (model === 'grok-beta' || model === 'grok-2-latest') {
        model = 'grok-4.3';
        effort = 'none';
      } else if (model === 'grok-4.3') {
        effort = savedEffort === 'none' ? 'none' : 'low';
      }
      break;
  }
  return { model, effort };
}

export function loadModelSettings(saved: Partial<NanoBananaSettings> | null): NanoBananaSettings {
  const settings = { ...DEFAULT_SETTINGS, ...saved };
  const selection = resolvePromptModel(settings.selectedProvider, saved?.promptModel, saved?.grokReasoningEffort);
  settings.promptModel = selection.model;
  settings.grokReasoningEffort = selection.effort;
  if (!saved?.imageModel || saved.imageModel === 'gemini-3-pro-image-preview') {
    settings.imageModel = DEFAULT_SETTINGS.imageModel;
  }
  return settings;
}
