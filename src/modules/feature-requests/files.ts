// Plain module: where request screenshots live and which types they may be.

export const FEATURE_REQUEST_BUCKET = "feature-requests" as const;

export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export const imageExtensions = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
} as const;

export const extensionTypes: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
};
