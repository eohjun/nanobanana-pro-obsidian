import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const mod = {};
const calls = [];
let reply;
const obsidian = new Proxy({
  requestUrl: async req => {
    calls.push(req);
    return { status: 200, json: reply };
  }
}, { get: (target, name) => target[name] ?? class {} });
new Function('module', 'require', readFileSync('main.js', 'utf8'))(mod, name => {
  if (name === 'obsidian') return obsidian;
  if (name === 'electron') return {};
  return createRequire(import.meta.url)(name);
});
const plugin = new mod.exports.default();
let saved = { promptModel: 'gemini-2.5-flash', imageModel: 'gemini-3-pro-image-preview', imageSize: '2K', storageMode: 'drive' };
plugin.loadData = async () => saved;
plugin.addCommand = plugin.addSettingTab = () => {};
await plugin.onload();
assert.equal(plugin.settings.imageModel, 'gemini-3-pro-image');
assert.equal(plugin.settings.promptModel, 'gemini-3.5-flash-lite');
assert.equal(plugin.settings.imageSize, '2K');
assert.equal(plugin.settings.storageMode, 'drive');
for (const [selectedProvider, promptModel, expected] of [
  ['openai', 'gpt-4o-mini', 'gpt-6-luna'], ['openai', 'gpt-4-turbo', 'gpt-6.1-terra'],
  ['anthropic', 'claude-sonnet-4-20250514', 'claude-sonnet-5-5'],
  ['anthropic', 'claude-3-haiku-20240307', 'claude-haiku-5-5'],
  ['xai', 'grok-4-1-fast', 'grok-4-1-fast'], ['google', 'custom', 'custom']
]) {
  saved = { selectedProvider, promptModel, imageModel: 'custom-image' };
  await plugin.loadSettings();
  assert.equal(plugin.settings.promptModel, expected);
  assert.equal(plugin.settings.imageModel, 'custom-image');
  assert.equal(saved.promptModel, promptModel);
}
const prompt = (provider, model, note = 'note') => plugin.promptService.generatePrompt(note, provider, model, 'test');
await assert.rejects(prompt('xai', 'grok-4-1-fast-reasoning'));
await assert.rejects(prompt('anthropic', 'claude-haiku-5-5', 'x'.repeat(100000)));
await assert.rejects(prompt('openai', 'gpt-6-luna', 'x'.repeat(270000)));
await assert.rejects(prompt('google', 'gemini-2.5-pro'));
assert.equal(calls.length, 0);
const body = () => JSON.parse(calls.at(-1).body);
reply = { choices: [{ message: { content: 'done' } }] };
await prompt('openai', 'gpt-6-luna');
assert.equal(body().max_completion_tokens, 1000);
assert.equal(body().reasoning_effort, 'none');
assert.ok(!('temperature' in body()) && !('max_tokens' in body()));
await prompt('xai', 'grok-4.7');
assert.equal(calls.at(-1).url, 'https://api.grok.com/v1/chat/completions');
reply = { content: [{ type: 'thinking' }, { type: 'text', text: 'out' }] };
assert.equal((await prompt('anthropic', 'claude-sonnet-5-5')).prompt, 'out');
assert.equal(body().thinking.type, 'between_tools');
const parts = [{ thought: true, text: 'hidden' }, { text: 'one' }, { text: 'two' }];
reply = { candidates: [{ content: { parts } }] };
assert.equal((await prompt('google', 'gemini-3.5-flash-lite')).prompt, 'onetwo');
assert.equal(calls.at(-1).headers['x-goog-api-key'], 'test');
assert.ok(!calls.at(-1).url.includes('?'));
assert.ok(!('temperature' in body().generationConfig));
const image = () => plugin.imageService.generateImage('$&', 'test', 'gemini-3-pro-image', 'poster', 'ko', '2K');
await assert.rejects(image());
parts.push({ thought: true, inlineData: { data: 'skip' } }, { inlineData: { data: 'aGk=', mimeType: 'image/webp' } });
assert.equal((await image()).mimeType, 'image/webp');
assert.equal(body().generationConfig.imageConfig.imageSize, '2K');
assert.ok(body().contents[0].parts[0].text.includes('$&'));
parts.splice(-1, 1, { inline_data: { data: 'aGk=', mime_type: 'image/png' } });
assert.equal((await image()).imageData, 'aGk=');
let reads = 0;
plugin.app = { workspace: { getActiveViewOfType: () => ({ file: {} }) },
  vault: { read: async () => { reads++; return 'note'; } } };
plugin.settings.googleApiKey = 'test';
plugin.showQuickOptionsModal = async () => ({ confirmed: false });
const count = calls.length;
await Promise.all([plugin.generatePoster(), plugin.generatePoster(), plugin.generatePromptOnly()]);
assert.equal(reads, 1);
assert.equal(calls.length, count);
assert.equal(plugin.isGenerating, false);
