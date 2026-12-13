import { SiteError } from '../errors/siteError.js';

export class ImageSourceNotFoundError extends SiteError {
  readonly code = 'IMAGE_SOURCE_NOT_FOUND';
  constructor(source: string) {
    super(`I can't find a picture at ${source}. Please check where the file is saved and give me its full location.`, `Image source missing or not a file: ${source}`);
  }
}

export class NotAnImageError extends SiteError {
  readonly code = 'NOT_AN_IMAGE';
  constructor(source: string) {
    super(
      "That file isn't a picture I can use (JPEG, PNG, WebP, AVIF, GIF, SVG or TIFF), even if its name says so. Please export it as a JPEG or PNG.",
      `Magic bytes of ${source} match no supported image format`,
    );
  }
}

export class ImageTooLargeError extends SiteError {
  readonly code = 'IMAGE_TOO_LARGE';
  constructor(source: string, bytes: number, limitBytes: number, canRetry: boolean) {
    const sizeMb = Math.round(bytes / (1024 * 1024));
    const retry = canRetry ? ' If they would rather I try anyway, call again with tryLargeFile: true.' : '';
    super(
      `That picture is very large (${String(sizeMb)} MB). Please export a smaller copy first: on a Mac, Photos → File → Export; on Windows, open it in Photos and choose Resize.${retry}`,
      `${source} is ${String(bytes)} bytes; limit ${String(limitBytes)}`,
    );
  }
}

export class HeicNotSupportedError extends SiteError {
  readonly code = 'HEIC_NOT_SUPPORTED';
  constructor(source: string) {
    super(
      "That's an iPhone photo in HEIC format, which I can't convert on this computer. Please export it as a JPEG first (in Windows Photos: ... → Save as → JPG). To get JPEGs from the iPhone from now on: Settings → Camera → Formats → Most Compatible.",
      `HEIC input ${source} and no converter on this platform`,
    );
  }
}

export class HeicConversionFailedError extends SiteError {
  readonly code = 'HEIC_CONVERSION_FAILED';
  constructor(source: string, detail: string) {
    super(
      "I couldn't convert that iPhone photo (HEIC). Please export it as a JPEG first (Photos → File → Export → JPEG) and give me that file.",
      `sips could not convert ${source}: ${detail}`,
    );
  }
}

export class ImageUnreadableError extends SiteError {
  readonly code = 'IMAGE_UNREADABLE';
  constructor(source: string, cause: unknown) {
    super(
      'That picture seems to be damaged or incomplete, so I could not process it. Please try exporting it again.',
      `sharp could not process ${source}`,
      { cause },
    );
  }
}

export class UnsafeSvgError extends SiteError {
  readonly code = 'UNSAFE_SVG';
  constructor(source: string) {
    super(
      'That SVG drawing contains code (scripts or links that run something), so I left it out. A PNG export of the same logo works fine.',
      `SVG ${source} still contains active content after sanitizing`,
    );
  }
}

export class ImageToolsMissingError extends SiteError {
  readonly code = 'IMAGE_TOOLS_MISSING';
  constructor(siteFolder: string, cause: unknown) {
    super(
      "The picture tools come with the website's building tools, which aren't installed in this website folder yet. setup_wizard (step install-dependencies) installs them; then try again.",
      `Cannot load sharp from ${siteFolder}/node_modules`,
      { cause },
    );
  }
}
