import { requestUrl } from 'obsidian';
import {
  AIProvider,
  GeminiPart,
  PromptGenerationResult,
  GenerationError,
  GenerationErrorClass,
  PROVIDER_CONFIGS
} from '../types';
import { SYSTEM_PROMPT } from '../settingsData';

export class PromptService {
  private static readonly REQUEST_TIMEOUT_MS = 30000;

  /**
   * Wrap a promise with a timeout
   */
  private async withTimeout<T>(promise: Promise<T>, timeoutMs = PromptService.REQUEST_TIMEOUT_MS): Promise<T> {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => reject(new Error(`Request timed out after ${timeoutMs}ms`)), timeoutMs);
    });
    try {
      return await Promise.race([promise, timeoutPromise]);
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    }
  }

  /**
   * Generate an image prompt from note content using the specified AI provider
   */
  async generatePrompt(
    noteContent: string,
    provider: AIProvider,
    model: string,
    apiKey: string
  ): Promise<PromptGenerationResult> {
    if (!apiKey) {
      throw this.createError('INVALID_API_KEY', `${PROVIDER_CONFIGS[provider].name} API key is not configured`);
    }

    if (!noteContent.trim()) {
      throw this.createError('NO_CONTENT', 'Note content is empty');
    }

    try {
      const prompt = await this.callProvider(provider, model, apiKey, noteContent);
      return {
        prompt,
        model,
        provider
      };
    } catch (error) {
      if (error instanceof GenerationErrorClass) {
        throw error;
      }
      throw this.handleApiError(error, provider);
    }
  }

  private async callProvider(
    provider: AIProvider,
    model: string,
    apiKey: string,
    content: string
  ): Promise<string> {
    switch (provider) {
      case 'openai':
        return this.callOpenAI(model, apiKey, content);
      case 'google':
        return this.callGoogle(model, apiKey, content);
      case 'anthropic':
        return this.callAnthropic(model, apiKey, content);
      case 'xai':
        return this.callXAI(model, apiKey, content);
      default: {
        const unknownProvider: never = provider;
        throw this.createError('UNKNOWN', `Unknown provider: ${String(unknownProvider)}`);
      }
    }
  }

  private async callOpenAI(model: string, apiKey: string, content: string): Promise<string> {
    if (model === 'gpt-6-luna' && new TextEncoder().encode(SYSTEM_PROMPT + content).length > 260000) {
      throw this.createError('GENERATION_FAILED', 'Shorten this note to avoid long-context pricing.');
    }
    let response;
    try {
      response = await this.withTimeout(requestUrl({
        url: 'https://api.openai.com/v1/chat/completions',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: model,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: `Create an image prompt for the following content:\n\n${content}` }
          ],
          ...(/^gpt-[56](?:[.-]|$)/.test(model)
            ? { max_completion_tokens: 1000, ...(/^gpt-6/.test(model) && { reasoning_effort: 'none' }) }
            : { max_tokens: 1000, temperature: 0.7 })
        })
      }));
    } catch (reqError: unknown) {
      const msg = reqError instanceof Error ? reqError.message : String(reqError);
      const statusMatch = msg.match(/status\s+(\d+)/);
      const status = statusMatch ? parseInt(statusMatch[1]) : 0;
      console.error(`[NanoBanana] OpenAI API error (status ${status}):`, msg);
      throw this.handleHttpError(status, msg, 'openai');
    }

    if (response.status !== 200) {
      throw this.handleHttpError(response.status, response.text, 'openai');
    }

    const data = response.json;
    const result = data.choices?.[0]?.message?.content?.trim() || '';
    if (!result) {
      throw this.createError('GENERATION_FAILED', 'OpenAI returned empty response');
    }
    return result;
  }

  private async callGoogle(model: string, apiKey: string, content: string): Promise<string> {
    if (['gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-2.0-flash', 'gemini-2.5-pro'].includes(model.trim())) {
      throw this.createError('GENERATION_FAILED', 'Legacy Gemini model. Review current pricing and choose a replacement in settings.');
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    let response;
    try {
      response = await this.withTimeout(requestUrl({
        url,
        method: 'POST',
        headers: {
          'x-goog-api-key': apiKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          // System instruction - REST API uses snake_case
          system_instruction: {
            parts: [{ text: SYSTEM_PROMPT }]
          },
          contents: [{
            role: 'user',
            parts: [{
              text: `Create an image prompt for the following content:\n\n${content}`
            }]
          }],
          generationConfig: {
            ...(!model.startsWith('gemini-3') && { temperature: 0.7 }),
            maxOutputTokens: 8192
          },
          safetySettings: [
            { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
            { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
            { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
            { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' }
          ]
        })
      }));
    } catch (reqError: unknown) {
      const msg = reqError instanceof Error ? reqError.message : String(reqError);
      const statusMatch = msg.match(/status\s+(\d+)/);
      const status = statusMatch ? parseInt(statusMatch[1]) : 0;
      console.error(`[NanoBanana] Google API error (status ${status}):`, msg);
      throw this.handleHttpError(status, msg, 'google');
    }

    if (response.status !== 200) {
      throw this.handleHttpError(response.status, response.text, 'google');
    }

    const data = response.json;

    const parts: GeminiPart[] = data.candidates?.[0]?.content?.parts ?? [];
    const generatedText = parts.filter(part => !part.thought).map(part => part.text).join('').trim();
    if (!generatedText) throw this.createError('GENERATION_FAILED', 'Gemini returned no visible text.');
    return generatedText;
  }

  private async callAnthropic(model: string, apiKey: string, content: string): Promise<string> {
    if (model === 'claude-haiku-5-5' && new TextEncoder().encode(SYSTEM_PROMPT + content).length > 95000) {
      throw this.createError('GENERATION_FAILED', 'Shorten this note to avoid long-context pricing.');
    }
    let response;
    try {
      response = await this.withTimeout(requestUrl({
        url: 'https://api.anthropic.com/v1/messages',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
          model: model,
          max_tokens: 1000,
          ...(model === 'claude-sonnet-5-5' && { thinking: { type: 'between_tools' }, output_config: { effort: 'low' } }),
          ...(model === 'claude-haiku-5-5' && { thinking: { type: 'disabled' } }),
          system: SYSTEM_PROMPT,
          messages: [
            { role: 'user', content: `Create an image prompt for the following content:\n\n${content}` }
          ]
        })
      }));
    } catch (reqError: unknown) {
      const msg = reqError instanceof Error ? reqError.message : String(reqError);
      const statusMatch = msg.match(/status\s+(\d+)/);
      const status = statusMatch ? parseInt(statusMatch[1]) : 0;
      console.error(`[NanoBanana] Anthropic API error (status ${status}):`, msg);
      throw this.handleHttpError(status, msg, 'anthropic');
    }

    if (response.status !== 200) {
      throw this.handleHttpError(response.status, response.text, 'anthropic');
    }

    const data = response.json;
    const blocks: { type: string; text?: string }[] = data.content ?? [];
    const text = blocks.filter(block => block.type === 'text').map(block => block.text).join('').trim();
    if (!text) throw this.createError('GENERATION_FAILED', 'Claude returned no visible text.');
    return text;
  }

  private async callXAI(model: string, apiKey: string, content: string): Promise<string> {
    if (!model.trim() || /^grok-(?:4-(?:1-)?fast|beta|2-latest)/i.test(model.trim())) {
      throw this.createError('GENERATION_FAILED', 'Grok Fast retired. Review pricing and enter a current model in settings.');
    }
    const response = await this.withTimeout(requestUrl({
      url: PROVIDER_CONFIGS.xai.endpoint,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: `Create an image prompt for the following content:\n\n${content}` }
        ],
        max_tokens: 1000
      })
    }));
    if (response.status !== 200) throw this.handleHttpError(response.status, response.text, 'xai');
    const result = response.json.choices?.[0]?.message?.content?.trim();
    if (!result) throw this.createError('GENERATION_FAILED', 'xAI returned empty response');
    return result;
  }

  private handleHttpError(status: number, responseText: string, provider: AIProvider): GenerationErrorClass {
    if (status === 401 || status === 403) {
      return this.createError('INVALID_API_KEY', `Invalid ${PROVIDER_CONFIGS[provider].name} API key. Please check your API key in settings.`);
    }
    if (status === 400) {
      if (responseText.includes('API_KEY_INVALID') || responseText.includes('API key not valid')) {
        return this.createError('INVALID_API_KEY', `Invalid ${PROVIDER_CONFIGS[provider].name} API key. Please check your API key in settings.`);
      }
    }
    if (status === 429) {
      // Rate limit errors should NOT be retried - retrying makes it worse
      return this.createError('RATE_LIMIT', 'API rate limit exceeded. Please wait a few minutes and try again.', false);
    }
    if (status >= 500) {
      return this.createError('NETWORK_ERROR', 'Server error. Please try again later.');
    }
    return this.createError('GENERATION_FAILED', `API error: ${responseText}`);
  }

  private handleApiError(error: unknown, provider: AIProvider): GenerationErrorClass {
    const errorMessage = error instanceof Error ? error.message : String(error);

    // Detect 429 rate limit from Obsidian's requestUrl exception message
    if (errorMessage.includes('status 429') || errorMessage.includes('429')) {
      console.warn(`${PROVIDER_CONFIGS[provider].name} rate limit detected from exception`);
      return this.createError('RATE_LIMIT', 'API rate limit exceeded. Please wait a few minutes and try again.', false);
    }

    // Detect 401/403 authentication errors
    if (errorMessage.includes('status 401') || errorMessage.includes('status 403')) {
      return this.createError('INVALID_API_KEY', `Invalid ${PROVIDER_CONFIGS[provider].name} API key. Please check your API key in settings.`);
    }

    // Detect 400 with API key invalid (Google returns 400 for bad keys)
    if (errorMessage.includes('API_KEY_INVALID') || errorMessage.includes('API key not valid')) {
      return this.createError('INVALID_API_KEY', `Invalid ${PROVIDER_CONFIGS[provider].name} API key. Please check your API key in settings.`);
    }

    if (errorMessage.includes('net::') || errorMessage.includes('network')) {
      return this.createError('NETWORK_ERROR', 'Network connection error. Check your internet connection.');
    }

    return this.createError('GENERATION_FAILED', `${PROVIDER_CONFIGS[provider].name} error: ${errorMessage}`);
  }

  private createError(type: GenerationError['type'], message: string, retryable = false): GenerationErrorClass {
    return new GenerationErrorClass(type, message, retryable);
  }
}
