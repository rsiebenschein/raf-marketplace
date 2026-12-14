# 12 — Images & Media

**Tooling: Node only.** `sharp` (npm) does resizing, format conversion and metadata stripping, and ships prebuilt binaries for Windows, macOS (Intel + Apple Silicon) and Linux. It's installed with the MCP, so users install nothing extra. No Python, ImageMagick or uv.

## What happens when someone adds an image

| Step | Rule (web standard / best practice) |
|------|-------------------------------------|
| 1. Accept | JPEG, PNG, WebP, AVIF, GIF, SVG, TIFF. Max **50 MB** input |
| 2. Check | Reject anything that isn't really an image (magic bytes, not just the extension) |
| 3. Strip metadata | Remove EXIF, **including GPS location**, since phone photos often reveal where they were taken. Keep the color profile (convert to sRGB) |
| 4. Auto-orient | Apply EXIF rotation before stripping it, so phone photos aren't sideways |
| 5. Downscale | Longest edge ≤ **2400 px** (covers 2× retina at 1200 px layout width). Never upscale |
| 6. Store | One optimized master in `src/assets/images/<page>/` as WebP, quality ~80, usually 150–400 KB |
| 7. Serve | Astro `<Picture>` builds responsive `srcset` (e.g. 480 / 800 / 1200 / 1600 / 2400 w) in **AVIF + WebP** with JPEG fallback, `width`/`height` set (no layout shift), `loading="lazy"` except the first image on a page |
| 8. Alt text | Claude proposes alt text from the image and page context. Required unless the image is marked decorative |
| 9. Original | The untouched original goes to `BACKUP_DIR/originals/`, **not** into git, to keep the repo small |

Too-large images are **not rejected, just downsized automatically**. The user gets one plain sentence: "Your photo was 6000 px wide and 18 MB; I resized it to 2400 px (320 KB) so the page loads quickly. The original is saved in your backups."

## Edge cases

| Case | Behavior |
|------|----------|
| > 50 MB, or a huge panorama | Explain and suggest exporting a smaller copy (Photos: File → Export; Windows Photos: Resize). The MCP still offers to try |
| **HEIC/HEIF** (iPhone default) | Prebuilt `sharp` can't decode HEIC (patent licensing). First try the OS: macOS `sips -s format jpeg` is built in. On Windows, ask the user to export as JPEG, or set iPhone Settings → Camera → Formats → *Most Compatible*. Optional fallback: if ImageMagick is installed, use it; never require it |
| SVG (logos) | Allowed. Sanitized (scripts and event handlers removed) |
| Animated GIF | Converted to animated WebP if smaller, otherwise kept |
| PDFs (press kit, flyers) | Allowed as downloads, ≤ 20 MB, stored in `public/files/`, linked rather than embedded |
| Video | Not hosted (size, bandwidth). Embed from YouTube/Vimeo via the video block |
| Cloudflare limit | 25 MiB per file and 20,000 files per Worker version. The pipeline above stays far below that |

## Audits

`build_site` warns about images over 500 KB, missing alt text, and pages with more than ~5 MB of images in total. Built in M5 (D63): the audit reads the built HTML, so it also covers pictures added by hand; `upload_draft` reports the same warnings.
