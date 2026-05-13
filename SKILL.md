---
name: meta-poster
description: Manage Facebook Pages and Instagram Professional accounts through Meta Graph API. Use when Codex needs to inspect Meta tokens, list Facebook Pages, find linked Instagram business accounts, publish Facebook Page text/image/video/story content, publish Instagram image posts, reels, and stories, debug Meta permissions, or build automation around Meta social publishing.
---

# Meta Poster

Meta Poster is a Meta Graph API operating skill for Facebook Page and Instagram Professional publishing.

Use the bundled CLI first for live API work:

```bash
node /Users/msirprism/.codex/skills/meta-poster/scripts/meta-poster.mjs --config meta.local.json inspect
```

Never print full access tokens. Never ask for or use app secrets for publishing operations. Prefer project-local config files ignored by Git.

## Workflow

1. Confirm the config file exists and is ignored by Git.
2. Run `inspect` before publishing. Confirm the selected Page, Page token, linked Instagram ID, and granted permissions.
3. For publishing, require an explicit user request and use `--yes`. Keep destructive or public actions out of dry-run mode.
4. Use HTTPS media URLs accessible by Meta. Local files and private URLs will fail.
5. After publishing, report the object ID and the selected Page/IG account. Do not echo secrets.

## Config

Use a local JSON file such as `meta.local.json`:

```json
{
  "graphVersion": "v25.0",
  "userAccessToken": "EAA...",
  "pageId": "",
  "pageAccessToken": "",
  "igUserId": ""
}
```

`pageId`, `pageAccessToken`, and `igUserId` are optional when `/me/accounts` can discover them. If several Pages exist, set `pageId` to avoid publishing to the wrong Page.

Required token type: Facebook User Access Token from Facebook Login / Graph API Explorer, not an Instagram-only `IGA...` token.

## Commands

Run help:

```bash
node /Users/msirprism/.codex/skills/meta-poster/scripts/meta-poster.mjs --help
```

Inspect access:

```bash
node /Users/msirprism/.codex/skills/meta-poster/scripts/meta-poster.mjs --config meta.local.json inspect
```

Publish Facebook Page text:

```bash
node /Users/msirprism/.codex/skills/meta-poster/scripts/meta-poster.mjs --config meta.local.json fb-post --message "Test API" --yes
```

Publish Facebook Page image or video:

```bash
node /Users/msirprism/.codex/skills/meta-poster/scripts/meta-poster.mjs --config meta.local.json fb-photo --url "https://example.com/image.jpg" --caption "Caption" --yes
node /Users/msirprism/.codex/skills/meta-poster/scripts/meta-poster.mjs --config meta.local.json fb-video --url "https://example.com/video.mp4" --description "Description" --yes
```

Publish Instagram content:

```bash
node /Users/msirprism/.codex/skills/meta-poster/scripts/meta-poster.mjs --config meta.local.json ig-image --url "https://example.com/image.jpg" --caption "Caption" --yes
node /Users/msirprism/.codex/skills/meta-poster/scripts/meta-poster.mjs --config meta.local.json ig-reel --video-url "https://example.com/reel.mp4" --caption "Caption" --yes
node /Users/msirprism/.codex/skills/meta-poster/scripts/meta-poster.mjs --config meta.local.json ig-story --image-url "https://example.com/story.jpg" --yes
node /Users/msirprism/.codex/skills/meta-poster/scripts/meta-poster.mjs --config meta.local.json ig-story --video-url "https://example.com/story.mp4" --yes
```

Facebook Page Story support is included as experimental commands because Meta has changed Page Stories behavior over time:

```bash
node /Users/msirprism/.codex/skills/meta-poster/scripts/meta-poster.mjs --config meta.local.json fb-story-photo --url "https://example.com/story.jpg" --yes
node /Users/msirprism/.codex/skills/meta-poster/scripts/meta-poster.mjs --config meta.local.json fb-story-video --url "https://example.com/story.mp4" --yes
```

If a Facebook Story command fails, read `references/meta-graph.md` and verify the current Page Stories API docs before changing code.

## Permissions

Common minimums:

- Read Pages: `pages_show_list`, `pages_read_engagement`
- Publish Facebook Page: `pages_manage_posts`
- Read linked Instagram account: `instagram_basic`
- Publish Instagram feed/reels/stories: `instagram_content_publish`
- Some Business flows: `business_management`

The Facebook user behind the token must have Page tasks such as `CREATE_CONTENT` and usually `MANAGE`.

## References

Read `references/meta-graph.md` when debugging permissions, token type, endpoint choice, media URL requirements, or Page Story behavior.
