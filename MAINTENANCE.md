# Poster generation and saved settings

Keep the Pro tier and the selected image size. Google lists the stable
[Gemini 3 Pro Image](https://ai.google.dev/gemini-api/docs/models/gemini-3-pro-image)
as the preview replacement ($0.134 at 1K/2K and $0.24 at 4K per image).
The [REST image guide](https://ai.google.dev/gemini-api/docs/generate-content/image-generation)
supports generateContent with imageConfig. Scan all parts for visible
inline image data in either naming style.

For prompt generation, migrate known IDs only within their provider.
Flash 1.5, 2.0 and 2.5 move to 3.5 Flash-Lite. Pro 1.5 and 2.5
move to [Gemini Helium](https://ai.google.dev/gemini-api/docs/pricing#gemini-helium)
($1.50/$7.50). This preserves the Pro role and can cost more than
Google's temporary 2.5 Pro redirect. Omit sampling controls for both.
Use [Sol](https://developers.openai.com/api/docs/models/gpt-6.2-sol)
($2/$10) for 4o and 4 Turbo. Sol requires reasoning. Use
[Luna](https://developers.openai.com/api/docs/models/gpt-6-luna)
($0.10/$0.50) for 4o mini and 3.5 Turbo. Sonnet 4 and 3.5 move
to Sonnet 5.5. Haiku 3 moves to Haiku 5.5 ($0.10/$0.50 up to 100K
input tokens, then $0.50/$2.50). Regeneration reuses the confirmed
size, style and cut count. A 2K request stays 2K under a 4K default.

Generation locks before reading a note. Retry is manual even if an old
autoRetryCount is stored. Regeneration pairs the approved prompt with its
source note. Drive scope, storage choice and local fallback remain intact.
Verified with npm ci --ignore-scripts, npm run build, npm run lint and
node regression.mjs against the production bundle with mocked host and HTTP.

## Provider evidence and limits

Checked 2026-12-19 against official documentation. Prices below are standard
USD per million text input/output tokens unless indicated. They do not
predict an invoice. Tokenization, actual output length, account terms and
future vendor prices can vary. No model discovery runs at startup.

- [Google retirement schedule](https://ai.google.dev/gemini-api/docs/deprecations)
  redirects 2.5 Flash to [3.5 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite)
  ($0.30/$2.50). Use that stable ID directly, send x-goog-api-key and
  [omit deprecated sampling options](https://aistudio.google.com/docs/whats-new-gemini-3.6).
- [Claude IDs](https://platform.claude.com/docs/en/about-claude/models/overview)
  and [pricing](https://platform.claude.com/docs/en/about-claude/pricing)
  put Sonnet 5.5 at $2/$10 vs $3/$15 for Sonnet 4 and 4.5.
  Its newer tokenizer can produce more tokens. Use [low effort and between_tools](https://platform.claude.com/docs/en/build-with-claude/effort)
  for text without up-front thinking. Only visible output is used.
- [OpenAI migration dates](https://developers.openai.com/api/docs/deprecations),
  [rates](https://developers.openai.com/api/docs/pricing) and
  [Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create).
  Use max_completion_tokens. Only Luna and Terra request reasoning_effort
  none. Sol uses low effort and a 4,096-token completion cap instead of
  1,000 because reasoning shares the budget with visible text. This can
  increase billed output. Require a stop finish reason and nonempty,
  non-refused text before sending an OpenAI prompt to image generation.
  Long inputs can incur a higher unit price.
- [Grok Fast retirement](https://docs.grok.com/developers/migration/may-15-retirement)
  already redirects Fast variants at [4.3 prices](https://docs.grok.com/developers/models/grok-4.3)
  ($1.25/$2.50). New Grok selections and Fast use low effort. The explicit
  non-reasoning variant retains none across saves. Grok 4.7 and custom IDs
  stay selectable. Chat requests use max_completion_tokens.
  For the older beta and 2-latest options, 4.3 with none is a compatibility
  choice for non-reasoning text, not a documented vendor redirect.

## Build verification

2026-12-19, Node 22.22.3. Public npm registry metadata and packages only.
Direct versions are pinned. TypeScript 6.0.3 matches typescript-eslint 8.76.0
(peer range below 6.1), with bundler resolution and explicit Node 22 types.
The existing noImplicitAny and strictNullChecks checks remain enabled.
The build targets CommonJS ES2018 with Obsidian and Electron external.
No live host, credentials, external service, installation or release was tested.

## BRAT patch 1.1.1

2026-12-19. Synchronized the manifest, package and minimum app mapping.
Reinstalled the checkout from the lock with lifecycle scripts disabled.
Verified direct pins, type checking, lint, production build and offline
regressions. Root main.js matches the reviewed bundle byte for byte.
Checked the non-empty stylesheet and manifest and loaded settings with
a synthetic Obsidian host. GitHub publication is a separate step.
