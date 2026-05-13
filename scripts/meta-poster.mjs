#!/usr/bin/env node

import { readFile } from "node:fs/promises";

const DEFAULT_GRAPH_VERSION = "v25.0";
const SCRIPT = "meta-poster";

function usage() {
  console.log(`Usage:
  node ${SCRIPT}.mjs --config meta.local.json inspect
  node ${SCRIPT}.mjs --config meta.local.json fb-post --message "Text" --yes
  node ${SCRIPT}.mjs --config meta.local.json fb-photo --url "https://..." [--caption "..."] --yes
  node ${SCRIPT}.mjs --config meta.local.json fb-video --url "https://..." [--title "..."] [--description "..."] --yes
  node ${SCRIPT}.mjs --config meta.local.json fb-story-photo --url "https://..." --yes
  node ${SCRIPT}.mjs --config meta.local.json fb-story-video --url "https://..." --yes
  node ${SCRIPT}.mjs --config meta.local.json ig-image --url "https://..." [--caption "..."] --yes
  node ${SCRIPT}.mjs --config meta.local.json ig-reel --video-url "https://..." [--caption "..."] --yes
  node ${SCRIPT}.mjs --config meta.local.json ig-story (--image-url "https://..." | --video-url "https://...") --yes

Options:
  --config <path>        JSON config with graphVersion and userAccessToken
  --page <id>           Override selected Facebook Page ID
  --ig <id>             Override selected Instagram user ID
  --yes                 Required for publish commands
  --dry-run             Print intended action without publishing
  --help                Show this help
`);
}

function parseArgs(argv) {
  const options = { config: "meta.local.json", yes: false, dryRun: false, rest: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--yes") options.yes = true;
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--config") options.config = argv[++index];
    else if (arg === "--page") options.page = argv[++index];
    else if (arg === "--ig") options.ig = argv[++index];
    else if (arg.startsWith("--")) {
      const key = arg.slice(2).replace(/-([a-z])/g, (_, char) => char.toUpperCase());
      options[key] = argv[++index];
    } else {
      options.rest.push(arg);
    }
  }
  return options;
}

function redact(value) {
  if (!value) return "";
  const text = String(value);
  return text.length <= 12 ? "[redacted]" : `${text.slice(0, 6)}...${text.slice(-4)}`;
}

function requireValue(value, label) {
  if (!value) throw new Error(`Missing required value: ${label}`);
  return value;
}

function assertHttpsUrl(value, label) {
  requireValue(value, label);
  const url = new URL(value);
  if (url.protocol !== "https:") throw new Error(`${label} must be an HTTPS URL`);
  return value;
}

function graphUrl(config, path, params = {}) {
  const version = config.graphVersion || DEFAULT_GRAPH_VERSION;
  const url = new URL(`https://graph.facebook.com/${version}/${path.replace(/^\//, "")}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, value);
  }
  return url;
}

async function graphGet(config, path, params, token) {
  const url = graphUrl(config, path, { ...params, access_token: token });
  const response = await fetch(url);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${path} failed: ${JSON.stringify(body, null, 2)}`);
  return body;
}

async function graphPost(config, path, params, token) {
  const url = graphUrl(config, path);
  const body = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...params, access_token: token })) {
    if (value !== undefined && value !== null && value !== "") body.set(key, value);
  }

  const response = await fetch(url, { method: "POST", body });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${path} failed: ${JSON.stringify(json, null, 2)}`);
  return json;
}

async function loadConfig(path) {
  const config = JSON.parse(await readFile(path, "utf8"));
  config.userAccessToken = String(requireValue(config.userAccessToken, "userAccessToken")).trim();
  config.graphVersion ||= DEFAULT_GRAPH_VERSION;
  return config;
}

async function getPermissions(config) {
  const response = await graphGet(config, "/me/permissions", {}, config.userAccessToken);
  return (response.data ?? [])
    .filter((item) => item.status === "granted")
    .map((item) => item.permission)
    .sort();
}

async function getPages(config) {
  const response = await graphGet(
    config,
    "/me/accounts",
    {
      fields: "id,name,tasks,access_token,instagram_business_account{id,username}",
      limit: "100",
    },
    config.userAccessToken,
  );
  return response.data ?? [];
}

async function resolveTargets(config, options) {
  const pages = await getPages(config);
  const pageId = options.page || config.pageId;
  const selectedPage =
    pages.find((page) => page.id === pageId) ||
    pages.find((page) => page.instagram_business_account) ||
    pages[0];

  if (!selectedPage && !config.pageId) {
    throw new Error("No Facebook Page returned by /me/accounts.");
  }

  const page = selectedPage || {
    id: config.pageId,
    name: config.pageId,
    access_token: config.pageAccessToken,
  };
  const pageAccessToken = config.pageAccessToken || page.access_token;
  const igUserId = options.ig || config.igUserId || page.instagram_business_account?.id;
  return { pages, page, pageAccessToken, igUserId };
}

function requirePublish(options) {
  if (options.dryRun) return false;
  if (!options.yes) {
    throw new Error("Publishing requires --yes. Use --dry-run to preview without publishing.");
  }
  return true;
}

async function pollContainer(config, containerId, token) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const status = await graphGet(config, `/${containerId}`, { fields: "status_code,status" }, token);
    if (status.status_code === "FINISHED") return status;
    if (status.status_code === "ERROR" || status.status_code === "EXPIRED") {
      throw new Error(`Container ${containerId} status ${status.status_code}: ${status.status || ""}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  throw new Error(`Timed out waiting for container ${containerId}`);
}

async function inspect(config, options) {
  const me = await graphGet(config, "/me", { fields: "id,name" }, config.userAccessToken);
  const permissions = await getPermissions(config);
  const { pages, page, pageAccessToken, igUserId } = await resolveTargets(config, options);

  console.log(`Graph version: ${config.graphVersion}`);
  console.log(`User token: ${redact(config.userAccessToken)}`);
  console.log(`Facebook user: ${me.name ?? "(unknown)"} (${me.id})`);
  console.log(`Granted permissions: ${permissions.join(", ") || "(none)"}`);
  console.log(`Pages found: ${pages.length}`);
  for (const item of pages) {
    const ig = item.instagram_business_account;
    console.log(`- ${item.name} (${item.id})${ig ? ` -> IG @${ig.username ?? ig.id} (${ig.id})` : ""}`);
  }

  if (page) {
    console.log(`Selected Page: ${page.name ?? page.id} (${page.id})`);
    console.log(`Page token: ${redact(pageAccessToken)}`);
  }
  if (igUserId) {
    const ig = await graphGet(config, `/${igUserId}`, { fields: "id,username,name,media_count" }, pageAccessToken);
    console.log(`Instagram: @${ig.username ?? "(unknown)"} (${ig.id}), media_count=${ig.media_count ?? "unknown"}`);
  }
}

async function publishInstagramContainer(config, pageAccessToken, igUserId, params, shouldPoll = false) {
  const container = await graphPost(config, `/${igUserId}/media`, params, pageAccessToken);
  console.log(`Created Instagram container: ${container.id}`);
  if (shouldPoll) await pollContainer(config, container.id, pageAccessToken);
  const published = await graphPost(config, `/${igUserId}/media_publish`, { creation_id: container.id }, pageAccessToken);
  console.log(`Published Instagram media: ${published.id}`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const command = options.rest[0];
  if (options.help || !command) {
    usage();
    return;
  }

  const config = await loadConfig(options.config);

  if (command === "inspect") {
    await inspect(config, options);
    return;
  }

  const { page, pageAccessToken, igUserId } = await resolveTargets(config, options);
  const willPublish = requirePublish(options);
  requireValue(page?.id, "pageId");
  requireValue(pageAccessToken, "pageAccessToken");

  if (options.dryRun) {
    console.log(`Dry run: ${command} on Page ${page.name ?? page.id} (${page.id})`);
    return;
  }

  if (command === "fb-post") {
    const result = await graphPost(config, `/${page.id}/feed`, { message: requireValue(options.message, "message") }, pageAccessToken);
    console.log(`Published Facebook Page post: ${result.id}`);
  } else if (command === "fb-photo") {
    const result = await graphPost(
      config,
      `/${page.id}/photos`,
      { url: assertHttpsUrl(options.url, "url"), caption: options.caption },
      pageAccessToken,
    );
    console.log(`Published Facebook Page photo: ${result.post_id ?? result.id}`);
  } else if (command === "fb-video") {
    const result = await graphPost(
      config,
      `/${page.id}/videos`,
      {
        file_url: assertHttpsUrl(options.url, "url"),
        title: options.title,
        description: options.description,
      },
      pageAccessToken,
    );
    console.log(`Published Facebook Page video: ${result.id}`);
  } else if (command === "fb-story-photo") {
    const photo = await graphPost(
      config,
      `/${page.id}/photos`,
      { url: assertHttpsUrl(options.url, "url"), published: "false" },
      pageAccessToken,
    );
    console.log(`Created unpublished Facebook photo: ${photo.id}`);
    const story = await graphPost(config, `/${page.id}/photo_stories`, { photo_id: photo.id }, pageAccessToken);
    console.log(`Published Facebook Page photo story: ${story.id ?? story.post_id ?? JSON.stringify(story)}`);
  } else if (command === "fb-story-video") {
    const story = await graphPost(
      config,
      `/${page.id}/video_stories`,
      { file_url: assertHttpsUrl(options.url, "url") },
      pageAccessToken,
    );
    console.log(`Published Facebook Page video story: ${story.id ?? JSON.stringify(story)}`);
  } else if (command === "ig-image") {
    requireValue(igUserId, "igUserId");
    await publishInstagramContainer(
      config,
      pageAccessToken,
      igUserId,
      { image_url: assertHttpsUrl(options.url, "url"), caption: options.caption },
    );
  } else if (command === "ig-reel") {
    requireValue(igUserId, "igUserId");
    await publishInstagramContainer(
      config,
      pageAccessToken,
      igUserId,
      {
        media_type: "REELS",
        video_url: assertHttpsUrl(options.videoUrl, "video-url"),
        caption: options.caption,
      },
      true,
    );
  } else if (command === "ig-story") {
    requireValue(igUserId, "igUserId");
    const hasVideo = Boolean(options.videoUrl);
    const params = hasVideo
      ? { media_type: "STORIES", video_url: assertHttpsUrl(options.videoUrl, "video-url") }
      : { media_type: "STORIES", image_url: assertHttpsUrl(options.imageUrl, "image-url") };
    await publishInstagramContainer(config, pageAccessToken, igUserId, params, hasVideo);
  } else {
    throw new Error(`Unknown command: ${command}`);
  }

  if (!willPublish) console.log("No publish action was performed.");
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
