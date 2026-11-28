/**
 * Reusable client-side upload handler with real-time progress.
 *
 * The server decides how the bytes should travel and reports it as a mode:
 *   'direct' — PUT straight to a presigned Cloudflare R2 URL; never touches our server
 *   'stream' — POST straight to our streaming endpoint (GitHub Releases backend)
 *
 * Every mode uses XMLHttpRequest rather than fetch, because fetch still cannot
 * report upload progress.
 */

/**
 * Fire an XHR upload and resolve when it completes, reporting progress along the way.
 *
 * @returns {Promise<XMLHttpRequest>}
 */
function xhrUpload({ method, url, body, headers = {}, onProgress }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);

    for (const [name, value] of Object.entries(headers)) {
      xhr.setRequestHeader(name, value);
    }

    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          // Hold at 99 until the server confirms; the last byte sent is not the
          // same thing as the upload having been accepted.
          onProgress(Math.min(99, Math.round((e.loaded / e.total) * 100)));
        }
      };
    }

    xhr.onload = () => resolve(xhr);
    xhr.onerror = () => reject(new Error('Network error during upload'));
    xhr.onabort = () => reject(new Error('Upload was aborted'));
    xhr.send(body);
  });
}

/** Pull the clearest available error message out of a failed XHR. */
function describeFailure(xhr) {
  let parsed = null;
  try {
    parsed = JSON.parse(xhr.responseText);
  } catch {
    // Non-JSON response, usually an HTML error page from a proxy
  }
  if (parsed?.error) return parsed.error;
  if (xhr.status === 413) return 'File exceeds the server upload size limit.';
  if (xhr.status === 502 || xhr.status === 504) return 'Server timed out while processing the upload.';
  return `Upload failed (${xhr.status}): ${xhr.statusText || 'Unknown server error'}`;
}

/**
 * @param {Object} options
 * @param {File} options.file - The File object to upload
 * @param {string} [options.folder='uploads'] - Target category ('builds', 'icon', 'feature', 'screenshot')
 * @param {string} [options.baseName] - Human-readable stem for the stored file, e.g.
 *   'red-notes-v1-2'. Becomes the name a visitor's browser saves. Omit it when the
 *   caller can't describe the file uniquely; storage falls back to a timestamp.
 * @param {Function} [options.onProgress] - Callback receiving percent (0-100)
 * @returns {Promise<{ url: string, key?: string, fileName: string, size: number }>}
 */
export async function uploadFileWithProgress({ file, folder = 'uploads', baseName, onProgress }) {
  if (!file) throw new Error('No file selected for upload');

  const contentType =
    file.type ||
    (file.name.endsWith('.apk') ? 'application/vnd.android.package-archive' : 'application/octet-stream');

  const res = await fetch('/api/upload/presign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileName: file.name, folder, contentType, fileSize: file.size, baseName }),
  });

  let presignJson = null;
  try {
    presignJson = await res.json();
  } catch {
    // Non-JSON error response
  }

  if (!res.ok || !presignJson?.success) {
    throw new Error(presignJson?.error || `Could not initialize cloud upload (${res.status})`);
  }

  const plan = presignJson.data;

  // Mode 1: direct to R2. The headers are part of the signature, so send them verbatim.
  if (plan?.mode === 'direct' && plan.uploadUrl) {
    const xhr = await xhrUpload({
      method: 'PUT',
      url: plan.uploadUrl,
      body: file,
      headers: plan.headers || { 'Content-Type': contentType },
      onProgress,
    });

    if (xhr.status < 200 || xhr.status >= 300) {
      // R2 answers with XML, not our JSON shape; a status of 0 is almost always CORS.
      throw new Error(
        xhr.status === 0
          ? 'Upload to R2 was blocked. Check the bucket CORS policy allows PUT from this site.'
          : `Upload to R2 failed (${xhr.status}): ${xhr.statusText || 'Unknown error'}`
      );
    }

    if (onProgress) onProgress(100);
    return { url: plan.url, key: plan.key, fileName: file.name, size: file.size };
  }

  // Mode 2: stream through our server to GitHub Releases.
  if (plan?.mode === 'stream' && plan.streamUrl) {
    const xhr = await xhrUpload({
      method: 'POST',
      url: plan.streamUrl,
      body: file,
      headers: { 'Content-Type': contentType },
      onProgress,
    });

    if (xhr.status < 200 || xhr.status >= 300) {
      throw new Error(describeFailure(xhr));
    }

    const parsed = JSON.parse(xhr.responseText);
    if (!parsed.success) throw new Error(parsed.error || 'Upload failed');

    if (onProgress) onProgress(100);
    return {
      url: parsed.data.url,
      key: parsed.data.key,
      fileName: parsed.data.fileName || file.name,
      size: parsed.data.size || file.size,
    };
  }

  throw new Error('Cloud storage is not configured. Configure Cloudflare R2 or GitHub Releases to upload files.');
}
