import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const mod = {};
const calls = [];
let reply;
const obsidian = new Proxy({
  TFile: class {},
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
  ['openai', 'gpt-4o-mini', 'gpt-6-luna'], ['openai', 'gpt-4-turbo', 'gpt-6.2-sol'],
  ['openai', 'gpt-4o', 'gpt-6.2-sol'], ['openai', '', 'gpt-6.2-sol'],
  ['google', 'gemini-1.5-flash', 'gemini-3.5-flash-lite'], ['google', 'gemini-2.0-flash', 'gemini-3.5-flash-lite'],
  ['google', 'gemini-1.5-pro', 'gemini-helium'], ['google', 'gemini-2.5-pro', 'gemini-helium'],
  ['anthropic', 'claude-sonnet-4-20250514', 'claude-sonnet-5-5'],
  ['anthropic', 'claude-3-haiku-20240307', 'claude-haiku-5-5'],
  ['xai', 'grok-4-1-fast', 'grok-4.3'], ['xai', '', 'grok-4.3'],
  ['xai', 'grok-beta', 'grok-4.3'], ['xai', 'grok-2-latest', 'grok-4.3'],
  ['xai', 'grok-4-1-fast-private', 'grok-4-1-fast-private'], ['google', 'gpt-4o', 'gpt-4o'], ['google', 'custom', 'custom']
]) {
  saved = { selectedProvider, promptModel, imageModel: 'custom-image' };
  await plugin.loadSettings();
  assert.equal(plugin.settings.promptModel, expected);
  assert.equal(plugin.settings.imageModel, 'custom-image');
  assert.equal(saved.promptModel, promptModel);
}
const prompt = (provider, model, note = 'note') => plugin.promptService.generatePrompt(note, provider, model, 'test');
assert.equal(calls.length, 0);
const body = () => JSON.parse(calls.at(-1).body);
reply = { choices: [{ finish_reason: 'stop', message: { content: 'done' } }] };
await prompt('openai', 'gpt-6-luna');
assert.equal(body().max_completion_tokens, 1000);
assert.equal(body().reasoning_effort, 'none');
assert.ok(!('temperature' in body()) && !('max_tokens' in body()));
for (const id of ['gpt-4o', 'gpt-4-turbo', 'gpt-6.2-sol']) {
  await prompt('openai', id);
  assert.equal(body().model, 'gpt-6.2-sol');
  assert.equal(body().max_completion_tokens, 4096);
  assert.equal(body().reasoning_effort, 'low');
  assert.ok(!('max_tokens' in body()) && !('temperature' in body()));
}
for (const [id, effort] of [['grok-4-1-fast', 'low'], ['grok-4-1-fast-reasoning', 'low'],
  ['grok-4-1-fast-non-reasoning', 'none'], ['grok-beta', 'none'], ['grok-2-latest', 'none']]) {
  await prompt('xai', id);
  assert.equal(body().model, 'grok-4.3');
  assert.equal(body().reasoning_effort, effort);
  assert.equal(body().max_completion_tokens, 1000);
  assert.ok(!('max_tokens' in body()));
}
await prompt('xai', 'grok-4.7');
assert.equal(body().model, 'grok-4.7');
assert.ok(!('reasoning_effort' in body()));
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
await prompt('google', 'gemini-2.5-pro');
assert.ok(calls.at(-1).url.endsWith('/gemini-helium:generateContent'));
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

// Exercise both commands through the production bundle, with no host writes.
const source = new obsidian.TFile();
plugin.app.workspace.getActiveViewOfType = () => ({ file: source });
plugin.app.vault.getAbstractFileByPath = () => source;
plugin.fileService = { saveImage: async () => 'test.png', embedImageInNote: async () => {} };
saved = { selectedProvider: 'xai', xaiApiKey: 'test', googleApiKey: 'test',
  promptModel: 'grok-4-1-fast-non-reasoning', imageSize: '4K', showProgressModal: false, showPreviewBeforeGeneration: false };
await plugin.loadSettings();
saved = JSON.parse(JSON.stringify(plugin.settings));
await plugin.loadSettings();
assert.equal(plugin.settings.grokReasoningEffort, 'none');
plugin.showQuickOptionsModal = async () => ({ confirmed: true, imageStyle: 'poster', imageSize: '2K', cartoonCuts: '4' });
reply = { choices: [{ message: { content: 'poster' } }], candidates: [{ content: { parts } }] };
const before = calls.length;
await plugin.generatePoster();
await plugin.regenerateLastPoster();
assert.equal(calls.length, before + 3);
assert.equal(JSON.parse(calls[before].body).reasoning_effort, 'none');
assert.deepEqual(calls.slice(before + 1).map(req => JSON.parse(req.body).generationConfig.imageConfig.imageSize), ['2K','2K']);
assert.equal(plugin.settings.imageSize, '4K');

// With preview off, only a complete OpenAI prompt may start a paid image request.
saved = { ...saved, selectedProvider: 'openai', promptModel: 'gpt-4o', openaiApiKey: 'test' };
await plugin.loadSettings();
for (const choice of [
  { finish_reason: 'length', message: { content: 'partial' } },
  { finish_reason: 'content_filter', message: { content: 'blocked' } },
  { message: { content: 'missing finish reason' } },
  { finish_reason: 'stop', message: { content: '   ' } },
  { finish_reason: 'stop', message: { content: 'text', refusal: 'refused' } }
]) {
  reply.choices = [choice];
  const start = calls.length;
  const logError = console.error;
  const errors = [];
  try {
    console.error = (label, value) => errors.push(value);
    await plugin.generatePoster();
  } finally {
    console.error = logError;
  }
  assert.match(errors[0].message, /complete prompt/);
  assert.equal(calls.length, start + 1);
  assert.equal(body().model, 'gpt-6.2-sol');
  assert.equal(plugin.isGenerating, false);
}
reply.choices = [{ finish_reason: 'stop', message: { content: 'finished poster' } }];
const start = calls.length;
await plugin.generatePoster();
assert.equal(calls.length, start + 2);
assert.equal(JSON.parse(calls[start].body).reasoning_effort, 'low');
assert.ok(calls.at(-1).url.endsWith('/gemini-3-pro-image:generateContent'));
assert.ok(body().contents[0].parts[0].text.includes('finished poster'));
