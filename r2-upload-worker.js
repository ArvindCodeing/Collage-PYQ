/**
 * Cloudflare Worker — R2 PDF Storage for College PYQ Portal
 *
 * Bindings required (wrangler.toml):
 *   [[r2_buckets]]
 *   binding = "PDF_BUCKET"
 *   bucket_name = "collegepyq-pdfs"
 *
 * Environment variables:
 *   API_TOKEN — Bearer token for upload / delete auth
 *
 * Routes:
 *   POST   /upload       — upload a PDF (multipart, field "file")
 *   GET    /file/:key    — stream a file from R2
 *   DELETE /file/:key    — delete a file from R2 (auth required)
 */

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100 MB
const ALLOWED_ORIGINS = ['*']; // Tighten this to your portal domain in production

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Generate a random alphanumeric string of given length */
function randomChars(len) {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  for (const byte of arr) {
    result += chars[byte % chars.length];
  }
  return result;
}

/** Build a unique R2 key for a new PDF upload */
function generateKey() {
  const timestamp = Date.now();
  const rand = randomChars(6);
  return `pdfs/pdf_${timestamp}_${rand}.pdf`;
}

/** Standard CORS headers */
function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '*';
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes('*') ? '*' : origin,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
  };
}

/** JSON response helper */
function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
  });
}

/** Validate Bearer token */
function isAuthorized(request, env) {
  const authHeader = request.headers.get('Authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  return token === env.API_TOKEN;
}

// ---------------------------------------------------------------------------
// Route handlers
// ---------------------------------------------------------------------------

/**
 * POST /upload
 * Accepts multipart/form-data with a "file" field containing a PDF.
 */
async function handleUpload(request, env, cors) {
  // --- Auth check ---
  if (!isAuthorized(request, env)) {
    return jsonResponse({ success: false, error: 'Unauthorized' }, 401, cors);
  }

  // --- Parse multipart form data ---
  let formData;
  try {
    formData = await request.formData();
  } catch {
    return jsonResponse({ success: false, error: 'Invalid multipart form data' }, 400, cors);
  }

  const file = formData.get('file');
  if (!file || !(file instanceof File)) {
    return jsonResponse({ success: false, error: 'Missing "file" field in form data' }, 400, cors);
  }

  // --- Validate file type ---
  if (file.type && file.type !== 'application/pdf') {
    return jsonResponse({ success: false, error: 'Only PDF files are allowed' }, 400, cors);
  }

  // --- Validate file size ---
  if (file.size > MAX_FILE_SIZE) {
    return jsonResponse(
      { success: false, error: `File too large. Max size is ${MAX_FILE_SIZE / (1024 * 1024)} MB` },
      413,
      cors,
    );
  }

  // --- Upload to R2 ---
  const key = generateKey();
  try {
    await env.PDF_BUCKET.put(key, file.stream(), {
      httpMetadata: { contentType: 'application/pdf' },
      customMetadata: {
        originalName: file.name || 'unknown.pdf',
        uploadedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    return jsonResponse({ success: false, error: 'Failed to upload to R2: ' + err.message }, 500, cors);
  }

  // Build public URL — adjust the base to your custom domain / worker route
  const url = new URL(request.url);
  const publicUrl = `${url.origin}/file/${key}`;

  return jsonResponse(
    {
      success: true,
      url: publicUrl,
      key,
      size: file.size,
    },
    200,
    cors,
  );
}

/**
 * GET /file/:key
 * Streams the requested object from R2 with correct Content-Type.
 */
async function handleGetFile(key, env, cors) {
  const object = await env.PDF_BUCKET.get(key);
  if (!object) {
    return jsonResponse({ success: false, error: 'File not found' }, 404, cors);
  }

  const headers = new Headers(cors);
  headers.set('Content-Type', object.httpMetadata?.contentType || 'application/pdf');
  headers.set('Content-Disposition', `inline; filename="${key.split('/').pop()}"`);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');

  if (object.size) {
    headers.set('Content-Length', object.size.toString());
  }

  return new Response(object.body, { headers });
}

/**
 * DELETE /file/:key
 * Removes the object from R2. Requires auth.
 */
async function handleDeleteFile(key, request, env, cors) {
  if (!isAuthorized(request, env)) {
    return jsonResponse({ success: false, error: 'Unauthorized' }, 401, cors);
  }

  // Check existence first
  const head = await env.PDF_BUCKET.head(key);
  if (!head) {
    return jsonResponse({ success: false, error: 'File not found' }, 404, cors);
  }

  await env.PDF_BUCKET.delete(key);
  return jsonResponse({ success: true, message: 'File deleted', key }, 200, cors);
}

// ---------------------------------------------------------------------------
// Main fetch handler
// ---------------------------------------------------------------------------
export default {
  async fetch(request, env) {
    const cors = corsHeaders(request);

    // --- Handle CORS preflight ---
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    // --- POST /upload ---
    if (request.method === 'POST' && path === '/upload') {
      const response = await handleUpload(request, env, cors);
      // Merge CORS headers into the response
      for (const [k, v] of Object.entries(cors)) {
        response.headers.set(k, v);
      }
      return response;
    }

    // --- GET /file/<key> ---
    if (request.method === 'GET' && path.startsWith('/file/')) {
      const key = decodeURIComponent(path.slice('/file/'.length));
      if (!key) {
        return jsonResponse({ success: false, error: 'Missing file key' }, 400, cors);
      }
      return handleGetFile(key, env, cors);
    }

    // --- DELETE /file/<key> ---
    if (request.method === 'DELETE' && path.startsWith('/file/')) {
      const key = decodeURIComponent(path.slice('/file/'.length));
      if (!key) {
        return jsonResponse({ success: false, error: 'Missing file key' }, 400, cors);
      }
      const response = await handleDeleteFile(key, request, env, cors);
      for (const [k, v] of Object.entries(cors)) {
        response.headers.set(k, v);
      }
      return response;
    }

    // --- Fallback: 404 ---
    return jsonResponse(
      { success: false, error: 'Not found. Available routes: POST /upload, GET /file/:key, DELETE /file/:key' },
      404,
      cors,
    );
  },
};
