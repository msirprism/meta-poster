# Meta Graph API Notes

## Core Endpoints

- User check: `GET /me?fields=id,name`
- Permissions: `GET /me/permissions`
- Pages: `GET /me/accounts?fields=id,name,tasks,access_token,instagram_business_account{id,username}`
- Page check: `GET /{page-id}?fields=id,name,instagram_business_account{id,username}`

## Facebook Page Publishing

- Text/link feed post: `POST /{page-id}/feed`
- Photo: `POST /{page-id}/photos` with `url` and optional `caption`
- Video: `POST /{page-id}/videos` with `file_url` and optional `description`/`title`
- Photo Story, when available: upload unpublished photo, then `POST /{page-id}/photo_stories` with `photo_id`
- Video Story, when available: `POST /{page-id}/video_stories` with `file_url`

Page Story endpoints are more likely to vary by Graph version, app status, and account eligibility. Confirm current official docs when they fail.

## Instagram Publishing

All Instagram publishing uses the linked Instagram Professional account ID from the Page:

1. Create a media container with `POST /{ig-user-id}/media`.
2. For videos/reels/stories, poll `GET /{container-id}?fields=status_code,status` until `FINISHED`.
3. Publish with `POST /{ig-user-id}/media_publish` and `creation_id`.

Common container params:

- Image feed post: `image_url`, optional `caption`
- Reel: `media_type=REELS`, `video_url`, optional `caption`
- Story image: `media_type=STORIES`, `image_url`
- Story video: `media_type=STORIES`, `video_url`

Stories do not use captions in the same way feed posts do.

## Media URLs

Meta fetches media by URL. The URL must be public HTTPS, directly reachable, and return an appropriate `Content-Type`. Avoid signed URLs that expire quickly, redirects requiring cookies, Google Drive share pages, private S3 objects, localhost, and HTML placeholder pages.

Before publishing, validate media with:

```bash
curl -I "https://example.com/media.jpg"
```

Expect `200` and a media content type such as `image/jpeg`, `image/png`, or `video/mp4`.

## Token Troubleshooting

- `Invalid OAuth access token - Cannot parse access token`: often an Instagram-only `IGA...` token was used against `graph.facebook.com`.
- `/me/accounts` returns empty: the user did not select Pages during OAuth, lacks Page access, or token scopes are missing.
- Missing `instagram_business_account`: the Page is not linked to an Instagram Professional account, or `instagram_basic` was not granted.
- `(#100) Tried accessing nonexisting field`: remove the field or check the endpoint reference for the Graph version.

## Official Docs

- Graph API Explorer: https://developers.facebook.com/docs/graph-api/guides/explorer/
- Access Tokens: https://developers.facebook.com/docs/facebook-login/guides/access-tokens/
- Pages API Posts: https://developers.facebook.com/docs/pages-api/posts/
- Instagram Content Publishing: https://developers.facebook.com/docs/instagram-platform/content-publishing/
- IG User Media: https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media/
- IG Media Publish: https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media_publish/
