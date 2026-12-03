// script.js

// ── Security: Block right-click, keyboard shortcuts for saving/printing inside PDF viewer ──
document.addEventListener('contextmenu', function(e) {
  if (e.target.closest && e.target.closest('#pdfViewerModal')) {
    e.preventDefault();
    showProtectionToast('Right-click is disabled for protected documents.');
  }
});
document.addEventListener('keydown', function(e) {
  const inViewer = document.getElementById('pdfViewerModal')?.classList.contains('show');
  if (!inViewer) return;
  // Block Ctrl+S, Ctrl+P, Ctrl+Shift+S, PrintScreen
  if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'p' || e.key === 'S' || e.key === 'P')) {
    e.preventDefault();
    showProtectionToast('Saving & Printing is disabled for this document.');
  }
  if (e.key === 'PrintScreen') {
    e.preventDefault();
    showProtectionToast('Screenshots are disabled for this document.');
  }
});

// ── Security: Sanitize any URL set via hash/query to prevent open-redirect ──
(function() {
  try {
    const params = new URLSearchParams(window.location.search);
    const redirect = params.get('redirect');
    if (redirect) {
      // Strip query param silently — no redirect from user input
      const clean = window.location.pathname;
      window.history.replaceState({}, '', clean);
    }
  } catch (e) {}
})();

// Data structure
const defaultData = {
  jut: {
    CSE: {
      2024: {
        "semester 1": {
          "All subject": "https://drive.google.com/file/d/17pB8OX1IvU2j2o469omUiTVmhZ7eVEs8/view?usp=drivesdk",
          "Physics": "https://drive.google.com/file/d/17pB8OX1IvU2j2o469omUiTVmhZ7eVEs8/view?usp=drivesdk"
        },
        "semester 2": {
          "Programming": "https://drive.google.com/link3"
        }
      },
      2023: {
        "semester 1": {
          "Mathematics": "https://drive.google.com/file/d/1Ao9gvwFXeB5fsp1huf-APdnQhAD5dytd/view?usp=drivesdk",
          "Physics": "https://drive.google.com/file/d/1Ao9gvwFXeB5fsp1huf-APdnQhAD5dytd/view?usp=drivesdk"
        },
        "semester 2": {
          "Programming": "https://drive.google.com/link3"
        }
      },
      2022: {
        "semester 1": {
          "Mathematics": "https://drive.google.com/link1",
          "Physics": "https://drive.google.com/link2"
        },
        "semester 2": {
          "Programming": "https://drive.google.com/link3"
        }
      },
      2021: {
        "semester 1": {
          "Mathematics": "https://drive.google.com/link1",
          "Physics": "https://drive.google.com/link2"
        },
        "semester 2": {
          "Programming": "https://drive.google.com/link3"
        }
      }
    },
    ECE: {
      2024: {
        "semester 1": {
          "Mathematics": "https://drive.google.com/file/d/17pB8OX1IvU2j2o469omUiTVmhZ7eVEs8/view?usp=drivesdk",
          "Physics": "https://drive.google.com/file/d/17pB8OX1IvU2j2o469omUiTVmhZ7eVEs8/view?usp=drivesdk"
        },
        "semester 2": {
          "Programming": "https://drive.google.com/link3"
        }
      },
      2023: {
        "semester 1": {
          "Mathematics": "https://drive.google.com/file/d/1Ao9gvwFXeB5fsp1huf-APdnQhAD5dytd/view?usp=drivesdk",
          "Physics": "https://drive.google.com/file/d/1Ao9gvwFXeB5fsp1huf-APdnQhAD5dytd/view?usp=drivesdk"
        },
        "semester 2": {
          "Programming": "https://drive.google.com/link3"
        }
      }
    },
    EE: {
      2024: {
        "semester 1": {
          "Mathematics": "https://drive.google.com/file/d/17pB8OX1IvU2j2o469omUiTVmhZ7eVEs8/view?usp=drivesdk",
          "Physics": "https://drive.google.com/file/d/17pB8OX1IvU2j2o469omUiTVmhZ7eVEs8/view?usp=drivesdk"
        },
        "semester 2": {
          "Programming": "https://drive.google.com/link3"
        }
      },
      2023: {
        "semester 1": {
          "Mathematics": "https://drive.google.com/file/d/1Ao9gvwFXeB5fsp1huf-APdnQhAD5dytd/view?usp=drivesdk",
          "Physics": "https://drive.google.com/file/d/1Ao9gvwFXeB5fsp1huf-APdnQhAD5dytd/view?usp=drivesdk"
        },
        "semester 2": {
          "Programming": "https://drive.google.com/link3"
        }
      }
    },
    ME: {
      2024: {
        "semester 1": {
          "Mathematics": "https://drive.google.com/file/d/17pB8OX1IvU2j2o469omUiTVmhZ7eVEs8/view?usp=drivesdk",
          "Physics": "https://drive.google.com/file/d/17pB8OX1IvU2j2o469omUiTVmhZ7eVEs8/view?usp=drivesdk"
        },
        "semester 2": {
          "Programming": "https://drive.google.com/link3"
        }
      },
      2023: {
        "semester 1": {
          "Mathematics": "https://drive.google.com/file/d/1Ao9gvwFXeB5fsp1huf-APdnQhAD5dytd/view?usp=drivesdk",
          "Physics": "https://drive.google.com/file/d/1Ao9gvwFXeB5fsp1huf-APdnQhAD5dytd/view?usp=drivesdk"
        },
        "semester 2": {
          "Programming": "https://drive.google.com/link3"
        }
      }
    },
    Civil: {
      2024: {
        "semester 1": {
          "Mathematics": "https://drive.google.com/file/d/17pB8OX1IvU2j2o469omUiTVmhZ7eVEs8/view?usp=drivesdk",
          "Physics": "https://drive.google.com/file/d/17pB8OX1IvU2j2o469omUiTVmhZ7eVEs8/view?usp=drivesdk"
        },
        "semester 2": {
          "Programming": "https://drive.google.com/link3"
        }
      },
      2023: {
        "semester 1": {
          "Mathematics": "https://drive.google.com/file/d/1Ao9gvwFXeB5fsp1huf-APdnQhAD5dytd/view?usp=drivesdk",
          "Physics": "https://drive.google.com/file/d/1Ao9gvwFXeB5fsp1huf-APdnQhAD5dytd/view?usp=drivesdk"
        },
        "semester 2": {
          "Programming": "https://drive.google.com/link3"
        }
      }
    }
  },
  chaibasa: {
    CSE: {
      2024: {
        "semester 1": {
          "Basic Electronics": "https://drive.google.com/file/d/1ALPsKqNAdbiPuGEgDzwWst-L_wCtzA97/view?usp=drivesdk"
        },
        "semester 2": {
          "Basic Electronics": "https://drive.google.com"
        }
      },
      2023: {
        "semester 1": {
          "Basic Electronics": "https://drive.google.com/file/d/1ALPsKqNAdbiPuGEgDzwWst-L_wCtzA97/view?usp=drivesdk"
        },
        "semester 2": {
          "Basic Electronics": "https://drive.google.com/file"
        }
      }
    },
    ECE: {
      2024: {
        "semester 1": {
          "Basic Electronics": "https://drive.google.com/file/d/1ALPsKqNAdbiPuGEgDzwWst-L_wCtzA97/view?usp=drivesdk"
        },
        "semester 2": {
          "Basic Electronics": "https://drive.google.com/file"
        }
      }
    },
    EE: {
      2024: {
        "semester 1": {
          "Basic Electronics": "https://drive.google.com/file/d/1ALPsKqNAdbiPuGEgDzwWst-L_wCtzA97/view?usp=drivesdk"
        },
        "semester 2": {
          "Basic Electronics": "https://drive.google.com/file"
        }
      }
    },
    ME: {
      2024: {
        "semester 1": {
          "Basic Electronics": "https://drive.google.com/file/d/1ALPsKqNAdbiPuGEgDzwWst-L_wCtzA97/view?usp=drivesdk"
        },
        "semester 2": {
          "Basic Electronics": "https://drive.google.com/file"
        }
      }
    },
    Civil: {
      2024: {
        "semester 1": {
          "Basic Electronics": "https://drive.google.com/file/d/1ALPsKqNAdbiPuGEgDzwWst-L_wCtzA97/view?usp=drivesdk"
        },
        "semester 2": {
          "Basic Electronics": "https://drive.google.com/file"
        }
      },
      2023: {
        "semester 1": {
          "Basic Electronics": "https://drive.google.com/file/d/1ALPsKqNAdbiPuGEgDzwWst-L_wCtzA97/view?usp=drivesdk"
        },
        "semester 2": {
          "coming soon": "https://drive.google.com/file"
        }
      }
    }
  }
};

let data = null;

// Theme helpers: persist user's theme preference and apply on load
function applyTheme(theme){
  if(theme === 'dark') document.documentElement.setAttribute('data-theme','dark');
  else document.documentElement.removeAttribute('data-theme');
}

function toggleTheme(enabled){
  const theme = enabled ? 'dark' : 'light';
  applyTheme(theme);
  try { localStorage.setItem('pyqTheme', theme); } catch (e) {}
  const lbl = document.querySelector('.theme-toggle .label');
  if (lbl) lbl.textContent = enabled ? 'Dark mode: On' : 'Dark mode: Off';
}

function applyThemeOnLoad(){
  try{
    let theme = localStorage.getItem('pyqTheme');
    if(!theme){
      // respect system preference when no explicit choice
      const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      theme = prefersDark ? 'dark' : 'light';
    }
    applyTheme(theme);
    const cb = document.getElementById('themeToggle');
    if(cb) cb.checked = (theme === 'dark');
    const lbl = document.querySelector('.theme-toggle .label');
    if (lbl) lbl.textContent = (theme === 'dark') ? 'Dark mode: On' : 'Dark mode: Off';
  }catch(e){console.error(e)}
}


function initData() {
  return new Promise((resolve) => {
    // Use cached RTDB data immediately if available so Notes don't flash empty
    const stored = localStorage.getItem('pyqData');
    let cached = null;
    if (stored) {
      try { cached = JSON.parse(stored); } catch (e) { cached = null; }
    }
    if (cached && typeof cached === 'object' && Object.keys(cached).length > 0) {
      data = cached;
      resolve();
      return;
    }

    // Fallback to project JSON with cache-busting query param
    const url = 'pyq-data.json?_=' + Date.now();
    fetch(url).then(r => {
      if (!r.ok) throw new Error('no-file');
      return r.json();
    }).then(json => {
      data = json;
      try { localStorage.setItem('pyqData', JSON.stringify(data)); } catch (e) {}
    }).catch(() => {
      data = defaultData;
    }).finally(() => resolve());
  });
}

// Capture & restore open accordion paths so realtime updates don't collapse user's view
function captureOpenPaths(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return [];
  const paths = [];
  container.querySelectorAll('.open').forEach(el => {
    const parts = [];
    let cur = el;
    while (cur && cur !== container) {
      if (cur.dataset && cur.dataset.name) parts.unshift(cur.dataset.name);
      cur = cur.parentElement;
    }
    if (parts.length > 0) paths.push(parts.join(' > '));
  });
  return paths;
}

function restoreOpenPaths(containerId, paths) {
  if (!paths || paths.length === 0) return;
  const container = document.getElementById(containerId);
  if (!container) return;
  const set = new Set(paths);
  container.querySelectorAll('.branch, .year, .semester, .subject-folder').forEach(el => {
    const parts = [];
    let cur = el;
    while (cur && cur !== container) {
      if (cur.dataset && cur.dataset.name) parts.unshift(cur.dataset.name);
      cur = cur.parentElement;
    }
    if (set.has(parts.join(' > '))) el.classList.add('open');
  });
}

// Function to render all sections
function renderAllSections() {
  const jutOpen = captureOpenPaths('jutBranches');
  const chaiOpen = captureOpenPaths('chaiBranches');
  const notesOpen = captureOpenPaths('notesBranches');

  if (data && data.jut) buildSection('jutBranches', data.jut);
  if (data && data.chaibasa) buildSection('chaiBranches', data.chaibasa);
  buildNotesSection('notesBranches', (data && data.notes) ? data.notes : {});

  restoreOpenPaths('jutBranches', jutOpen);
  restoreOpenPaths('chaiBranches', chaiOpen);
  restoreOpenPaths('notesBranches', notesOpen);
}

// Smooth scroll to Notes section from menu drawer
function scrollToNotes() {
  const el = document.getElementById('notes-panel');
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

// Function to attach Realtime Database listener for live updates
function setupRealtimeListener() {
  if (window.firebase && firebase.database) {
    try {
      const dbRef = firebase.database().ref('pyqData');
      dbRef.on('value', (snapshot) => {
        const val = snapshot.val();
        if (val && typeof val === 'object' && Object.keys(val).length > 0) {
          data = val;
          try { localStorage.setItem('pyqData', JSON.stringify(data)); } catch (e) {}
          renderAllSections();
        }
      }, (err) => {
        console.warn('Realtime Database notice (read):', err);
      });
    } catch (e) {
      console.warn('Realtime DB init error:', e);
    }
  }
}

// Force reload latest JSON and rebuild the UI
function refreshData() {
  try { localStorage.removeItem('pyqData'); } catch (e) {}
  initData().then(() => {
    renderAllSections();
  });
}

// Function to save data
function saveData() {
  localStorage.setItem('pyqData', JSON.stringify(data));
}

// Security helpers: HTML & JS-attribute escaping + URL protocol validation
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeStr(str) {
  return String(str ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r/g, '\\r').replace(/\n/g, '\\n');
}

function escapeJsAttr(str) {
  return escapeHtml(escapeStr(str));
}

function isSafeUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed === '#') return false;
  if (trimmed.startsWith('rtdb-pdf://') || trimmed.startsWith('rtdb-apk://')) return true;
  if (/^data:application\/pdf(?:;base64)?,/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed, window.location.origin);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch (e) {
    return false;
  }
}

function isSafeImageUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch (e) {
    return false;
  }
}

// ============================================
// Secure In-Website PDF Viewer & Protection
// ============================================

let currentPdfDoc = null;
let currentPdfPage = 1;
let currentPdfScale = 1.0;
let totalPdfPages = 0;

// Configure PDF.js Worker
if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

function showProtectionToast(message) {
  const toast = document.getElementById('pdfProtectToast');
  if (!toast) return;
  if (message) {
    const span = toast.querySelector('span');
    if (span) span.textContent = message;
  }
  toast.classList.add('show');
  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => {
    toast.classList.remove('show');
  }, 2500);
}

function isPdfViewerOpen() {
  const modal = document.getElementById('pdfViewerModal');
  return modal && modal.classList.contains('show');
}

function closePdfViewer() {
  pdfRenderSession++;
  const modal = document.getElementById('pdfViewerModal');
  if (modal) {
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
  }
  const embedFrame = document.getElementById('pdfEmbedFrame');
  if (embedFrame) {
    embedFrame.src = 'about:blank';
    embedFrame.style.display = 'none';
  }
  const container = document.getElementById('pdfCanvasContainer');
  if (container) container.innerHTML = '';
  currentPdfDoc = null;
}

// Fast base64 data URL -> Uint8Array converter (avoids slow fetch() on multi-MB data URLs)
function dataUrlToUint8Array(dataUrl) {
  const commaIdx = dataUrl.indexOf(',');
  const b64 = (commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl).replace(/\s+/g, '');
  const binStr = atob(b64);
  const len = binStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes;
}

// Open In-Website Viewer for any subject (PDF or Google Drive)
async function openPdfViewer(title, link) {
  if (!isSafeUrl(link)) {
    showProtectionToast('Invalid or unsafe document link blocked.');
    return;
  }
  const modal = document.getElementById('pdfViewerModal');
  const titleEl = document.getElementById('pdfViewerTitle');
  const spinner = document.getElementById('pdfLoadingSpinner');
  const canvasContainer = document.getElementById('pdfCanvasContainer');
  const embedFrame = document.getElementById('pdfEmbedFrame');
  const navControls = document.getElementById('pdfNavControls');
  const zoomControls = document.getElementById('pdfZoomControls');

  if (!modal) return;
  modal.classList.add('show');
  modal.setAttribute('aria-hidden', 'false');
  trackPdfViewAnalytics();

  if (titleEl) titleEl.textContent = title || 'Document Viewer';
  if (spinner) spinner.style.display = 'flex';
  if (canvasContainer) {
    canvasContainer.style.display = 'none';
    canvasContainer.innerHTML = '';
  }
  if (embedFrame) {
    embedFrame.style.display = 'none';
    embedFrame.src = 'about:blank';
  }

  currentPdfPage = 1;
  currentPdfScale = 1.0;
  updateZoomLabel();

  // 1. Direct PDF (Base64 data URL, rtdb-pdf chunked URL, direct .pdf URL, or Firebase Storage URL)
  const isDirectPdf = link.startsWith('data:application/pdf') || link.startsWith('rtdb-pdf://') || link.includes('.pdf') || link.includes('firebasestorage.googleapis.com');

  if (isDirectPdf && window.pdfjsLib) {
    if (navControls) navControls.style.display = 'flex';
    if (zoomControls) zoomControls.style.display = 'flex';

    try {
      let resolvedLink = link;
      const spinnerText = spinner ? spinner.querySelector('p') : null;
      if (spinnerText) spinnerText.textContent = 'Loading document securely...';
      const sessionId = ++pdfRenderSession;
      let previewShownCount = 0;

      if (link.startsWith('rtdb-pdf://')) {
        const fileId = link.replace('rtdb-pdf://', '').split('?')[0];

        // Step A: Check document cache first to avoid re-downloading
        if (pdfDocCache.has(fileId)) {
          currentPdfDoc = pdfDocCache.get(fileId);
          if (spinnerText) spinnerText.textContent = 'Opening cached document...';
        } else {
          // Step B: Fetch preview and metadata in parallel for minimum latency
          const previewPromise = firebase.database().ref(`pdfChunks/${fileId}/preview`).once('value').catch(() => null);
          const metaPromise = firebase.database().ref(`pdfChunks/${fileId}/meta`).once('value');

          try {
            const previewSnap = await previewPromise;
            const preview = previewSnap ? previewSnap.val() : null;
            if (preview && preview.pages && preview.pages.length > 0 && sessionId === pdfRenderSession) {
              previewShownCount = preview.pages.length;
              totalPdfPages = preview.totalPages || previewShownCount;
              const totalEl = document.getElementById('pdfTotalPages');
              const curEl = document.getElementById('pdfCurrentPage');
              if (totalEl) totalEl.textContent = totalPdfPages;
              if (curEl) curEl.textContent = 1;

              if (spinner) spinner.style.display = 'none';
              if (canvasContainer) {
                canvasContainer.style.display = 'flex';
                canvasContainer.innerHTML = '';
                preview.pages.forEach((imgUrl, idx) => {
                  if (!isSafeImageUrl(imgUrl)) return;
                  const pageCard = document.createElement('div');
                  pageCard.className = 'pdf-page-card';
                  pageCard.id = `pdf-page-${idx + 1}`;
                  pageCard.dataset.pageNum = String(idx + 1);
                  pageCard.dataset.rendered = 'preview';
                  pageCard.innerHTML = `<img src="${escapeHtml(imgUrl)}" decoding="async" style="display:block;width:100%;max-width:720px;height:auto;pointer-events:none;" alt="Page ${idx + 1}"><div class="pdf-shield-overlay" title="Protected Document"></div>`;
                  canvasContainer.appendChild(pageCard);
                });
                for (let p = previewShownCount + 1; p <= totalPdfPages; p++) {
                  const pageCard = document.createElement('div');
                  pageCard.className = 'pdf-page-card is-placeholder';
                  pageCard.id = `pdf-page-${p}`;
                  pageCard.dataset.pageNum = String(p);
                  pageCard.innerHTML = `<div class="pdf-page-loading">Downloading remaining pages (${p} / ${totalPdfPages})...</div>`;
                  canvasContainer.appendChild(pageCard);
                }
              }
            }
          } catch (prevErr) {
            console.warn('Preview fetch skipped:', prevErr);
          }

          // Step C: Download full chunks in parallel in the background
          const metaSnap = await metaPromise;
          if (sessionId !== pdfRenderSession) return;
          const meta = metaSnap.val();
          if (meta && meta.totalChunks) {
            let loadedChunks = 0;
            const chunkPromises = [];
            for (let i = 0; i < meta.totalChunks; i++) {
              chunkPromises.push(
                firebase.database().ref(`pdfChunks/${fileId}/chunks/${i}`).once('value').then(s => {
                  loadedChunks++;
                  if (spinnerText && previewShownCount === 0) {
                    spinnerText.textContent = `Loading PDF (${loadedChunks}/${meta.totalChunks})...`;
                  }
                  return s.val() || '';
                })
              );
            }
            const parts = await Promise.all(chunkPromises);
            resolvedLink = parts.join('');
          } else {
            const snap = await firebase.database().ref(`pdfChunks/${fileId}/chunks`).once('value');
            const chunksVal = snap.val();
            if (!chunksVal) throw new Error('PDF data not found in database.');
            const ordered = Array.isArray(chunksVal)
              ? chunksVal
              : Object.keys(chunksVal).sort((a, b) => Number(a) - Number(b)).map(k => chunksVal[k]);
            resolvedLink = ordered.join('');
          }
        }

        if (sessionId !== pdfRenderSession) return;
        if (spinnerText && previewShownCount === 0) spinnerText.textContent = 'Opening pages...';

        if (!currentPdfDoc || !pdfDocCache.has(fileId)) {
          let docInit = null;
          if (resolvedLink.startsWith('data:application/pdf')) {
            docInit = { data: dataUrlToUint8Array(resolvedLink) };
          } else {
            docInit = { data: new Uint8Array(await (await fetch(resolvedLink)).arrayBuffer()) };
          }
          const loadingTask = pdfjsLib.getDocument(docInit);
          currentPdfDoc = await loadingTask.promise;
          if (sessionId !== pdfRenderSession) return;
          if (pdfDocCache.size >= 5) {
            const oldestKey = pdfDocCache.keys().next().value;
            pdfDocCache.delete(oldestKey);
          }
          pdfDocCache.set(fileId, currentPdfDoc);
        }
      } else if (resolvedLink.startsWith('data:application/pdf')) {
        // Direct base64 PDF (small uploaded PDFs < 1 MB)
        const loadingTask = pdfjsLib.getDocument({ data: dataUrlToUint8Array(resolvedLink) });
        currentPdfDoc = await loadingTask.promise;
        if (sessionId !== pdfRenderSession) return;
      } else {
        // Direct .pdf URL or Firebase Storage URL — use HTTP range requests for fast first-page streaming
        const cacheKey = resolvedLink;
        if (pdfDocCache.has(cacheKey)) {
          currentPdfDoc = pdfDocCache.get(cacheKey);
          if (spinnerText) spinnerText.textContent = 'Opening cached document...';
        } else {
          if (spinnerText) spinnerText.textContent = 'Connecting to document server...';
          const loadingTask = pdfjsLib.getDocument({
            url: resolvedLink,
            rangeChunkSize: 65536,     // 64 KB chunks — allows page-by-page streaming
            disableAutoFetch: true,    // fetch only needed byte ranges first so Page 1 opens fast
            disableStream: false       // enable streaming transport
          });
          // Show download progress
          loadingTask.onProgress = ({ loaded, total }) => {
            if (spinnerText && sessionId === pdfRenderSession) {
              if (total) {
                const pct = Math.round((loaded / total) * 100);
                spinnerText.textContent = `Downloading PDF... ${pct}%`;
              } else {
                spinnerText.textContent = `Downloading PDF... ${Math.round(loaded / 1024)} KB`;
              }
            }
          };
          currentPdfDoc = await loadingTask.promise;
          if (sessionId !== pdfRenderSession) return;
          if (pdfDocCache.size >= 5) {
            const oldestKey = pdfDocCache.keys().next().value;
            pdfDocCache.delete(oldestKey);
          }
          pdfDocCache.set(cacheKey, currentPdfDoc);
        }
      }

      if (sessionId !== pdfRenderSession) return;
      totalPdfPages = currentPdfDoc.numPages;
      const totalEl = document.getElementById('pdfTotalPages');
      const curEl = document.getElementById('pdfCurrentPage');
      if (totalEl) totalEl.textContent = totalPdfPages;
      if (previewShownCount === 0 && curEl) curEl.textContent = 1;

      if (spinner) spinner.style.display = 'none';
      if (canvasContainer) canvasContainer.style.display = 'flex';

      // Render pages (if preview already shown for 1..4, keep them visible and render 5..N immediately)
      await renderAllPdfPages(previewShownCount);
    } catch (err) {
      console.warn('PDF.js render failed:', err);
      if (link.startsWith('data:application/pdf') || link.startsWith('rtdb-pdf://')) {
        if (spinner) spinner.style.display = 'none';
        if (canvasContainer) {
          canvasContainer.style.display = 'flex';
          canvasContainer.innerHTML = `<div class="pdf-page-card is-placeholder"><div class="pdf-page-loading" style="color:#ef4444;">Failed to load PDF: ${escapeHtml(err.message)}</div></div>`;
        }
      } else {
        renderEmbeddedDriveOrWeb(link);
      }
    }
  } else {
    // 2. Google Drive Link or Web Link -> In-Website Embedded Protected Frame
    renderEmbeddedDriveOrWeb(link);
  }
}

// Embed Drive / Web link inside the in-website modal
function renderEmbeddedDriveOrWeb(link) {
  const spinner = document.getElementById('pdfLoadingSpinner');
  const canvasContainer = document.getElementById('pdfCanvasContainer');
  const embedFrame = document.getElementById('pdfEmbedFrame');
  const navControls = document.getElementById('pdfNavControls');
  const zoomControls = document.getElementById('pdfZoomControls');

  if (navControls) navControls.style.display = 'none';
  if (zoomControls) zoomControls.style.display = 'none';
  if (canvasContainer) canvasContainer.style.display = 'none';

  if (!isSafeUrl(link) || link.startsWith('rtdb-pdf://') || link.startsWith('data:')) {
    if (spinner) spinner.style.display = 'none';
    showProtectionToast('Unsafe or unsupported embed URL blocked.');
    return;
  }

  let embedUrl = link;
  // Convert Google Drive view / open / uc links to embedded preview
  const driveMatch = link.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) || link.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (link.includes('drive.google.com') && driveMatch && driveMatch[1]) {
    embedUrl = `https://drive.google.com/file/d/${driveMatch[1]}/preview?rm=minimal`;
  }

  if (embedFrame) {
    embedFrame.style.display = 'block';
    embedFrame.src = embedUrl;
    embedFrame.onload = () => {
      if (spinner) spinner.style.display = 'none';
    };
  }
}

// Progressive rendering session counter (cancels stale background renders on zoom/close)
let pdfRenderSession = 0;

// Cache opened PDF documents to avoid re-downloading on second open of same PDF
const pdfDocCache = new Map();

// Sort semesters in natural serial order (Semester 1, Semester 2, ..., Semester 10)
function sortSemesters(keys) {
  return [...keys].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
}

// Sort years/batches newest first (e.g. 2025-29, 2024-28, 2023)
function sortYears(keys) {
  return [...keys].sort((a, b) => {
    const numA = parseInt((String(a).match(/\d+/) || ['0'])[0], 10);
    const numB = parseInt((String(b).match(/\d+/) || ['0'])[0], 10);
    if (numB !== numA) return numB - numA;
    return String(b).localeCompare(String(a), undefined, { numeric: true, sensitivity: 'base' });
  });
}

// Render a single PDF page into its placeholder card
async function renderSinglePdfPage(pdfDoc, pageNum, pageCard, sessionId) {
  if (!pdfDoc || !pageCard || sessionId !== pdfRenderSession) return;
  if (pageCard.dataset.rendered === 'true' || pageCard.dataset.rendering === 'true') return;
  pageCard.dataset.rendering = 'true';

  try {
    const page = await pdfDoc.getPage(pageNum);
    if (sessionId !== pdfRenderSession) return;

    const dprScale = Math.min(Math.max(window.devicePixelRatio || 1, 1.25), 1.5);
    const viewport = page.getViewport({ scale: currentPdfScale * dprScale });
    pageCard.innerHTML = '';
    pageCard.classList.remove('is-placeholder');
    pageCard.style.minHeight = '';

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    canvas.style.width = `${viewport.width / dprScale}px`;
    canvas.style.height = `${viewport.height / dprScale}px`;

    // Transparent Shield Overlay on top of canvas to prevent right-click save
    const shield = document.createElement('div');
    shield.className = 'pdf-shield-overlay';
    shield.setAttribute('title', 'Protected Document');

    pageCard.appendChild(canvas);
    pageCard.appendChild(shield);

    await page.render({ canvasContext: ctx, viewport: viewport }).promise;
    pageCard.dataset.rendered = 'true';
    if (typeof page.cleanup === 'function') page.cleanup();
  } catch (err) {
    console.warn(`Failed rendering page ${pageNum}:`, err);
  } finally {
    delete pageCard.dataset.rendering;
  }
}

// Progressive Render: opens Page 1 immediately, then 2-4 concurrently, loads remaining pages in background
async function renderAllPdfPages(existingPreviewCount = 0) {
  const container = document.getElementById('pdfCanvasContainer');
  if (!container || !currentPdfDoc) return;

  const sessionId = ++pdfRenderSession;
  const total = currentPdfDoc.numPages;
  const viewerBody = document.getElementById('pdfViewerBody');

  // Wider rootMargin so pages start rendering before user scrolls to them
  const observer = ('IntersectionObserver' in window) ? new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting && sessionId === pdfRenderSession) {
        const pNum = parseInt(entry.target.dataset.pageNum, 10);
        if (pNum) renderSinglePdfPage(currentPdfDoc, pNum, entry.target, sessionId);
      }
    });
  }, { root: viewerBody, rootMargin: '800px 0px' }) : null;

  let cards = [];
  if (existingPreviewCount > 0 && container.children.length === total) {
    cards = Array.from(container.children);
    cards.forEach(c => { if (observer) observer.observe(c); });
  } else {
    container.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (let pageNum = 1; pageNum <= total; pageNum++) {
      const pageCard = document.createElement('div');
      pageCard.className = 'pdf-page-card is-placeholder';
      pageCard.id = `pdf-page-${pageNum}`;
      pageCard.dataset.pageNum = String(pageNum);
      pageCard.innerHTML = `<div class="pdf-page-loading">Loading Page ${pageNum} of ${total}...</div>`;
      frag.appendChild(pageCard);
      cards.push(pageCard);
    }
    container.appendChild(frag);
    if (observer) cards.forEach(c => observer.observe(c));
  }

  // Render Page 1 FIRST for instant first-paint, then pages 2..4 concurrently
  const initialCount = existingPreviewCount > 0 ? existingPreviewCount : Math.min(4, total);
  if (existingPreviewCount === 0 && total >= 1) {
    await renderSinglePdfPage(currentPdfDoc, 1, cards[0], sessionId);
    if (sessionId !== pdfRenderSession) return;
    if (initialCount > 1) {
      const nextPages = [];
      for (let i = 2; i <= initialCount; i++) {
        nextPages.push(renderSinglePdfPage(currentPdfDoc, i, cards[i - 1], sessionId));
      }
      await Promise.all(nextPages);
    }
  }

  // Load remaining pages progressively in the background without blocking UI/scroll
  (async function loadRest() {
    const startIdx = existingPreviewCount > 0 ? existingPreviewCount + 1 : initialCount + 1;
    for (let i = startIdx; i <= total; i++) {
      if (sessionId !== pdfRenderSession) return;
      await renderSinglePdfPage(currentPdfDoc, i, cards[i - 1], sessionId);
      await new Promise(r => setTimeout(r, 35));
    }
    // Upgrade preview images 1..existingPreviewCount to crisp PDF.js canvases silently
    for (let i = 1; i <= existingPreviewCount; i++) {
      if (sessionId !== pdfRenderSession) return;
      await renderSinglePdfPage(currentPdfDoc, i, cards[i - 1], sessionId);
      await new Promise(r => setTimeout(r, 35));
    }
  })();
}

// Zoom controls
function zoomPdf(delta) {
  const newScale = Math.min(Math.max(currentPdfScale + delta, 0.6), 2.4);
  if (newScale === currentPdfScale) return;
  currentPdfScale = newScale;
  updateZoomLabel();
  renderAllPdfPages();
}

function updateZoomLabel() {
  const el = document.getElementById('pdfZoomLevel');
  if (el) el.textContent = `${Math.round(currentPdfScale * 100)}%`;
}

// Page jump controls
function changePdfPage(delta) {
  const targetPage = currentPdfPage + delta;
  if (targetPage >= 1 && targetPage <= totalPdfPages) {
    currentPdfPage = targetPage;
    const curEl = document.getElementById('pdfCurrentPage');
    if (curEl) curEl.textContent = currentPdfPage;
    const targetCard = document.getElementById(`pdf-page-${currentPdfPage}`);
    if (targetCard) {
      if (targetCard.dataset.rendered !== 'true' && currentPdfDoc) {
        renderSinglePdfPage(currentPdfDoc, currentPdfPage, targetCard, pdfRenderSession);
      }
      targetCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}

// Function to handle clicking a subject (always opens inside in-website viewer)
function handleSubjectClick(event, branch, year, sem, subject) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  let link = '#';
  if (data && data.jut && data.jut[branch] && data.jut[branch][year] && data.jut[branch][year][sem] && data.jut[branch][year][sem][subject]) {
    link = data.jut[branch][year][sem][subject];
  } else if (data && data.chaibasa && data.chaibasa[branch] && data.chaibasa[branch][year] && data.chaibasa[branch][year][sem] && data.chaibasa[branch][year][sem][subject]) {
    link = data.chaibasa[branch][year][sem][subject];
  }

  if (!link || link === '#') return;

  // Open inside the in-website Secure Viewer!
  openPdfViewer(subject, link);
}

// Handle clicking a Note item (opens inside in-website Secure Viewer)
function handleNoteClick(event, branch, sem, subject) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  const link = (data && data.notes && data.notes[branch] && data.notes[branch][sem])
    ? data.notes[branch][sem][subject]
    : null;
  if (!link || link === '#') return;
  openPdfViewer(subject + ' (Notes)', link);
}

// Format PDF size for display next to uploaded PDFs
function formatPdfSize(bytes) {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

function getPdfSizeText(link) {
  if (typeof link !== 'string') return '';
  if (link.startsWith('data:application/pdf')) {
    const base64Part = link.split(',')[1] || '';
    const bytes = Math.round((base64Part.length * 3) / 4);
    return formatPdfSize(bytes);
  }
  const match = link.match(/[?&]size=(\d+)/);
  if (match && match[1]) {
    return formatPdfSize(parseInt(match[1], 10));
  }
  return '';
}

// Handle clicking a Note Module inside a Subject Folder
function handleNoteModuleClick(event, branch, sem, subject, modName) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  const link = (data && data.notes && data.notes[branch] && data.notes[branch][sem] && data.notes[branch][sem][subject])
    ? data.notes[branch][sem][subject][modName]
    : null;
  if (!link || link === '#') return;
  openPdfViewer(`${subject} - ${modName}`, link);
}

function cleanKeys(obj) {
  if (!obj || typeof obj !== 'object') return [];
  return Object.keys(obj).filter(k => k !== '_init');
}

function getOrderedNoteBranches(notesSection) {
  const set = new Set(['CSE', 'ECE', 'EE', 'ME', 'Civil']);
  if (data) {
    ['jut', 'chaibasa'].forEach(sec => {
      if (data[sec] && typeof data[sec] === 'object') {
        cleanKeys(data[sec]).forEach(b => set.add(b));
      }
    });
  }
  if (notesSection && typeof notesSection === 'object') {
    cleanKeys(notesSection).forEach(b => {
      // Skip accidental empty 'CE' placeholder if it has no semesters/notes
      if (b === 'CE' && cleanKeys(notesSection[b]).length === 0) return;
      set.add(b);
    });
  }
  return Array.from(set);
}

// Build Notes section: Branch -> Semester -> Subject (Modules Folder or Single PDF/Link)
function buildNotesSection(containerId, notesSection) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';

  const branchKeys = getOrderedNoteBranches(notesSection);
  if (branchKeys.length === 0) {
    container.innerHTML = '<p class="muted" style="text-align:center; padding: 20px 0;">Notes will be uploaded soon by Admin.</p>';
    return;
  }

  for (const branchName of branchKeys) {
    const branchObj = (notesSection && notesSection[branchName]) ? notesSection[branchName] : {};
    const semKeys = cleanKeys(branchObj);
    const branchDiv = document.createElement('div');
    branchDiv.className = 'branch';
    branchDiv.setAttribute('data-name', branchName);
    branchDiv.innerHTML = `
      <div class="branch-head" onclick="toggleNode(this)">
        <span class="toggler"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></span>
        ${escapeHtml(branchName)}
      </div>
      <div class="branch-body">
        <div class="body-inner">
        ${semKeys.length === 0 ? '<p class="muted" style="font-size:13px; padding:6px 0;">No semesters added yet.</p>' : sortSemesters(semKeys).map(sem => {
          const subjectsObj = branchObj[sem] || {};
          const subjectKeys = cleanKeys(subjectsObj);
          return `
            <div class="semester" data-name="${escapeHtml(sem)}">
              <div class="sem-head" onclick="toggleNode(this)">
                <span class="toggler"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></span>
                ${escapeHtml(sem)}
              </div>
              <div class="sem-body">
                <div class="body-inner">
                ${subjectKeys.length === 0 ? '<p class="muted" style="font-size:13px; padding:4px 0;">No notes added yet.</p>' : subjectKeys.map(subject => {
                  const entry = subjectsObj[subject];
                  if (entry && typeof entry === 'object') {
                    const modKeys = sortSemesters(cleanKeys(entry));
                    return `
                      <div class="subject-folder" data-name="${escapeHtml(subject)}">
                        <div class="subject-folder-head" onclick="toggleNode(this)">
                          <span class="toggler"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></span>
                          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" style="color:var(--primary);flex-shrink:0;"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
                          <span>${escapeHtml(subject)}</span>
                          <span class="module-count-badge">${modKeys.length} Module${modKeys.length === 1 ? '' : 's'}</span>
                        </div>
                        <div class="subject-folder-body">
                          <div class="body-inner">
                          ${modKeys.length === 0 ? '<p class="muted" style="font-size:12px; padding:4px 0;">Modules coming soon.</p>' : modKeys.map(modName => {
                            const modLink = entry[modName] || '#';
                            const isDataUrl = typeof modLink === 'string' && (modLink.startsWith('data:application/pdf') || modLink.startsWith('rtdb-pdf://'));
                            const isPdf = isDataUrl || (typeof modLink === 'string' && (modLink.includes('.pdf') || modLink.includes('firebasestorage.googleapis.com') || modLink.toLowerCase().includes('alt=media')));
                            const sizeText = isPdf ? getPdfSizeText(modLink) : '';
                            return `
                              <a class="subject" href="javascript:void(0)" data-name="${escapeHtml(modName)}" onclick="handleNoteModuleClick(event, '${escapeJsAttr(branchName)}', '${escapeJsAttr(sem)}', '${escapeJsAttr(subject)}', '${escapeJsAttr(modName)}')">
                                ${escapeHtml(modName)}
                                ${isPdf ? `<span class="badge-pdf">PDF</span>${sizeText ? `<span class="badge-size">${escapeHtml(sizeText)}</span>` : ''}` : '<span class="badge-drive">Link</span>'}
                              </a>
                            `;
                          }).join('')}
                          </div>
                        </div>
                      </div>
                    `;
                  }
                  const link = entry || '#';
                  const isDataUrl = typeof link === 'string' && (link.startsWith('data:application/pdf') || link.startsWith('rtdb-pdf://'));
                  const isPdf = isDataUrl || (typeof link === 'string' && (link.includes('.pdf') || link.includes('firebasestorage.googleapis.com') || link.toLowerCase().includes('alt=media')));
                  const sizeText = isPdf ? getPdfSizeText(link) : '';
                  return `
                    <a class="subject" href="javascript:void(0)" data-name="${escapeHtml(subject)}" onclick="handleNoteClick(event, '${escapeJsAttr(branchName)}', '${escapeJsAttr(sem)}', '${escapeJsAttr(subject)}')">
                      ${escapeHtml(subject)}
                      ${isPdf ? `<span class="badge-pdf">PDF</span>${sizeText ? `<span class="badge-size">${escapeHtml(sizeText)}</span>` : ''}` : '<span class="badge-drive">Link</span>'}
                    </a>
                  `;
                }).join('')}
                </div>
              </div>
            </div>
          `;
        }).join('')}
        </div>
      </div>
    `;
    container.appendChild(branchDiv);
  }
}

// Function to build HTML for a section
function buildSection(containerId, section) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';
  for (const branchName of cleanKeys(section)) {
    const branchDiv = document.createElement('div');
    branchDiv.className = 'branch';
    branchDiv.setAttribute('data-name', branchName);
    branchDiv.innerHTML = `
      <div class="branch-head" onclick="toggleNode(this)">
        <span class="toggler"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></span>
        ${escapeHtml(branchName)}
      </div>
      <div class="branch-body">
        <div class="body-inner">
        ${sortYears(cleanKeys(section[branchName])).map(year => `
          <div class="year" data-name="${escapeHtml(year)}">
            <div class="year-head" onclick="toggleNode(this)">
              <span class="toggler"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></span>
              ${escapeHtml(year)}
            </div>
            <div class="year-body">
              <div class="body-inner">
              ${sortSemesters(cleanKeys(section[branchName][year])).map(sem => `
                <div class="semester" data-name="${escapeHtml(sem)}">
                  <div class="sem-head" onclick="toggleNode(this)">
                    <span class="toggler"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></span>
                    ${escapeHtml(sem)}
                  </div>
                  <div class="sem-body">
                    <div class="body-inner">
                    ${cleanKeys(section[branchName][year][sem]).map(subject => {
                      const link = section[branchName][year][sem][subject] || '#';
                      const isDataUrl = typeof link === 'string' && (link.startsWith('data:application/pdf') || link.startsWith('rtdb-pdf://'));
                      const isPdf = isDataUrl || (typeof link === 'string' && (link.includes('.pdf') || link.includes('firebasestorage.googleapis.com') || link.toLowerCase().includes('alt=media')));
                      const sizeText = isPdf ? getPdfSizeText(link) : '';
                      return `
                        <a class="subject" href="javascript:void(0)" data-name="${escapeHtml(subject)}" onclick="handleSubjectClick(event, '${escapeJsAttr(branchName)}', '${escapeJsAttr(year)}', '${escapeJsAttr(sem)}', '${escapeJsAttr(subject)}')">
                          ${escapeHtml(subject)}
                          ${isPdf ? `<span class="badge-pdf">PDF</span>${sizeText ? `<span class="badge-size">${escapeHtml(sizeText)}</span>` : ''}` : '<span class="badge-drive">Link</span>'}
                        </a>
                      `;
                    }).join('')}
                    </div>
                  </div>
                </div>
              `).join('')}
              </div>
            </div>
          </div>
        `).join('')}
        </div>
      </div>
    `;
    container.appendChild(branchDiv);
  }
}

// Toggle display for branch/year/semester nodes
function toggleNode(el){
  // el is the clicked head element (branch-head, year-head, sem-head, subject-folder-head)
  const parent = el.parentElement;
  // find the immediate body (branch-body, year-body, sem-body, subject-folder-body)
  const body = parent.querySelector(':scope > .branch-body, :scope > .year-body, :scope > .sem-body, :scope > .subject-folder-body');
  if(body) body.classList.toggle('active');
  el.classList.toggle('open');
  // prevent event bubbling if used as onclick on nested elements
  if(window.event) window.event.stopPropagation();
}



// initialize
document.addEventListener('DOMContentLoaded', function(){
  applyThemeOnLoad();

  // Attach Anti-Download & Security Protection Event Listeners
  const modal = document.getElementById('pdfViewerModal');
  if (modal) {
    modal.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      showProtectionToast('Right-click is disabled to protect document.');
    });
    modal.addEventListener('dragstart', (e) => e.preventDefault());
  }

  window.addEventListener('keydown', (e) => {
    if (!isPdfViewerOpen()) return;
    if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      showProtectionToast('Downloading is disabled on this document.');
    } else if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) {
      e.preventDefault();
      showProtectionToast('Printing is disabled on this document.');
    } else if (e.key === 'Escape') {
      closePdfViewer();
    }
  });

  const viewerBody = document.getElementById('pdfViewerBody');
  if (viewerBody) {
    viewerBody.addEventListener('scroll', () => {
      if (!currentPdfDoc) return;
      const cards = viewerBody.querySelectorAll('.pdf-page-card');
      const scrollTop = viewerBody.scrollTop + 100;
      cards.forEach((card, index) => {
        if (card.offsetTop <= scrollTop) {
          currentPdfPage = index + 1;
          const curEl = document.getElementById('pdfCurrentPage');
          if (curEl) curEl.textContent = currentPdfPage;
        }
      });
    });
  }

  initData().then(() => {
    renderAllSections();
  }).finally(() => {
    setupRealtimeListener();
    if (typeof setupApkReleasesListener === 'function') setupApkReleasesListener();
    if (typeof initVisitorAnalytics === 'function') initVisitorAnalytics();
    if (typeof initFCM === 'function') initFCM();
    // trigger header social icons drop-in animation once on page load
    try{
      setTimeout(() => {
        const socials = document.querySelector('.site-header .socials');
        if(socials) socials.classList.add('animate');
      }, 180);
    }catch(e){console.warn(e)}
  });
});

// Toggle header menu on small screens
function toggleHeaderMenu(){
  const header = document.querySelector('.site-header');
  const btn = document.querySelector('.menu-btn');
  if(!header) return;
  const opened = header.classList.toggle('menu-open');
  if(btn) btn.setAttribute('aria-expanded', opened ? 'true' : 'false');
}

// Close mobile menu when resizing to large screens
window.addEventListener('resize', function(){
  const header = document.querySelector('.site-header');
  if(header && window.innerWidth > 600 && header.classList.contains('menu-open')){
    header.classList.remove('menu-open');
    const btn = document.querySelector('.menu-btn');
    if(btn) btn.setAttribute('aria-expanded', 'false');
  }
});

// Drawer (right-side) functions
function openDrawer(){
  const drawer = document.getElementById('sideDrawer');
  const overlay = document.getElementById('drawerOverlay');
  const btn = document.querySelector('.menu-btn');
  if(drawer) drawer.classList.add('open');
  if(overlay) overlay.classList.add('show');
  if(btn) btn.setAttribute('aria-expanded','true');
  if(drawer) drawer.setAttribute('aria-hidden','false');
  if(overlay) overlay.setAttribute('aria-hidden','false');
}

function closeDrawer(){
  const drawer = document.getElementById('sideDrawer');
  const overlay = document.getElementById('drawerOverlay');
  const btn = document.querySelector('.menu-btn');
  if(drawer) drawer.classList.remove('open');
  if(overlay) overlay.classList.remove('show');
  if(btn) btn.setAttribute('aria-expanded','false');
  if(drawer) drawer.setAttribute('aria-hidden','true');
  if(overlay) overlay.setAttribute('aria-hidden','true');
}

function toggleDrawer(){
  const drawer = document.getElementById('sideDrawer');
  if(!drawer) return;
  if(drawer.classList.contains('open')) closeDrawer(); else openDrawer();
}

// Close drawer with Escape key
window.addEventListener('keydown', function(e){
  if(e.key === 'Escape') closeDrawer();
});

// ----------------------
// Firebase Cloud Messaging setup (web)
// NOTE: Browsers require user permission for notifications. It is not possible
// to receive push notifications when the user has not granted permission.
// Replace placeholders (Firebase config in index.html and VAPID key) with your values.
// ----------------------
function initFCM(){
  if (!('serviceWorker' in navigator) || !('Notification' in window) || !window.firebase) return;
  navigator.serviceWorker.register('firebase-messaging-sw.js')
    .then(reg => {
      console.log('SW registered for FCM:', reg);
      try {
        const messaging = firebase.messaging();
        // If permission already granted, attempt to get token; otherwise request it.
        if (Notification.permission === 'granted') {
          getFCMToken(messaging);
        } else {
          Notification.requestPermission().then(permission => {
            if (permission === 'granted') getFCMToken(messaging);
            else console.warn('Notification permission was not granted');
          });
        }

        // Handle messages when page is in foreground
        messaging.onMessage(payload => {
          console.log('FCM foreground message:', payload);
          const title = payload.notification?.title || 'Notification';
          const options = { body: payload.notification?.body, icon: payload.notification?.icon };
          // show notification via service worker registration for consistent UX
          navigator.serviceWorker.getRegistration().then(swReg => { if (swReg) swReg.showNotification(title, options); });
        });
      } catch(e){ console.error('FCM init error', e); }
    }).catch(err => console.error('Service Worker registration failed:', err));
}

function getFCMToken(messaging){
  // Replace with VAPID key from Firebase console -> Cloud Messaging -> Web Push certificates
  const vapidKey = 'BOi88OGzqk9sbxLIfSrtCp47TLs7umMsRlYWGvWo6w3BvmebQsbvBwYkmDWblV9yxhd25q5AdZ9q2OoXgGrgzYY';
  messaging.getToken({ vapidKey }).then((currentToken) => {
    if (currentToken) {
      console.log('FCM registration token:', currentToken);
      // TODO: send this token to your server or admin panel so you can target this client
    } else {
      console.warn('No registration token available. Request permission to generate one.');
    }
  }).catch((err) => {
    console.error('An error occurred while retrieving token.', err);
  });
}

// ============================================
// Live Visitor & Device Analytics Tracker
// ============================================
function detectVisitorInfo() {
  const ua = navigator.userAgent || '';
  const width = window.innerWidth || screen.width || 0;
  const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

  let device = 'other';
  if (/ipad|tablet|playbook|silk/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua) && width >= 600)) {
    device = 'tablet';
  } else if (/mobi|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(ua) || (isTouch && width <= 768)) {
    device = 'mobile';
  } else if (/windows|macintosh|mac os x|linux|cros/i.test(ua) || width > 768) {
    device = 'laptop';
  }

  let os = 'Other';
  if (/android/i.test(ua)) os = 'Android';
  else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
  else if (/windows/i.test(ua)) os = 'Windows';
  else if (/macintosh|mac os x/i.test(ua)) os = 'macOS';
  else if (/linux/i.test(ua)) os = 'Linux';

  let browser = 'Other';
  if (/edg/i.test(ua)) browser = 'Edge';
  else if (/opr|opera/i.test(ua)) browser = 'Opera';
  else if (/chrome|crios/i.test(ua)) browser = 'Chrome';
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';
  else if (/safari/i.test(ua)) browser = 'Safari';

  const screenSize = `${window.screen ? window.screen.width : width}x${window.screen ? window.screen.height : 0}`;
  return { device, os, browser, screen: screenSize };
}

function getTodayDateKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function incrementAnalyticsCounter(refPath) {
  if (!window.firebase || !firebase.database) return;
  try {
    firebase.database().ref(refPath).transaction(val => (val || 0) + 1);
  } catch (e) {}
}

function initVisitorAnalytics() {
  if (!window.firebase || !firebase.database) return;
  try {
    const info = detectVisitorInfo();
    const todayKey = getTodayDateKey();
    const db = firebase.database();

    // Unique visitor check via anonymous localStorage ID
    let isNewUser = false;
    try {
      let vid = localStorage.getItem('pyqVisitorId');
      if (!vid) {
        vid = 'v_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
        localStorage.setItem('pyqVisitorId', vid);
        isNewUser = true;
      }
    } catch (e) {}

    // Avoid double-counting rapid refreshes in the same browser tab session
    let sessionTracked = false;
    try {
      sessionTracked = sessionStorage.getItem('pyqVisitTracked') === '1';
      if (!sessionTracked) sessionStorage.setItem('pyqVisitTracked', '1');
    } catch (e) {}

    if (!sessionTracked) {
      incrementAnalyticsCounter('analytics/summary/totalVisits');
      incrementAnalyticsCounter(`analytics/summary/devices/${info.device}`);
      incrementAnalyticsCounter(`analytics/summary/os/${info.os}`);
      incrementAnalyticsCounter(`analytics/summary/browsers/${info.browser}`);
      if (isNewUser) {
        incrementAnalyticsCounter('analytics/summary/uniqueUsers');
      }

      // Daily summary (kept for 1 year / 365+ days) & Monthly summary
      const monthKey = todayKey.slice(0, 7); // YYYY-MM
      incrementAnalyticsCounter(`analytics/daily/${todayKey}/visits`);
      incrementAnalyticsCounter(`analytics/monthly/${monthKey}/visits`);
      const dailyDeviceKey = (info.device === 'mobile' || info.device === 'laptop') ? info.device : 'other';
      incrementAnalyticsCounter(`analytics/daily/${todayKey}/${dailyDeviceKey}`);
      incrementAnalyticsCounter(`analytics/monthly/${monthKey}/${dailyDeviceKey}`);

      // Push recent visit record
      db.ref('analytics/recentVisits').push({
        device: info.device,
        os: info.os,
        browser: info.browser,
        screen: info.screen,
        isNewUser: isNewUser,
        timestamp: Date.now()
      }).catch(() => {});
    }

    // Live online presence (auto-removed when tab closes)
    const sessionId = 's_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    const onlineRef = db.ref(`analytics/online/${sessionId}`);
    db.ref('.info/connected').on('value', (snap) => {
      if (snap.val() === true) {
        onlineRef.onDisconnect().remove();
        onlineRef.set({
          device: info.device,
          os: info.os,
          browser: info.browser,
          startedAt: Date.now()
        });
      }
    });
  } catch (err) {
    console.warn('Analytics tracker notice:', err);
  }
}

function trackPdfViewAnalytics() {
  if (!window.firebase || !firebase.database) return;
  const todayKey = getTodayDateKey();
  const monthKey = todayKey.slice(0, 7);
  incrementAnalyticsCounter('analytics/summary/pdfViews');
  incrementAnalyticsCounter(`analytics/daily/${todayKey}/pdfViews`);
  incrementAnalyticsCounter(`analytics/monthly/${monthKey}/pdfViews`);
}

// ============================================
// Android APK Releases & Downloader
// ============================================
let apkReleasesList = [];

function setupApkReleasesListener() {
  if (!window.firebase || !firebase.database) return;
  try {
    firebase.database().ref('appReleases').on('value', (snap) => {
      const val = snap.val() || {};
      apkReleasesList = Object.keys(val).map(id => ({ id, ...val[id] }))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      renderApkDownloadUI();
    });
  } catch (e) {
    console.warn('APK listener notice:', e);
  }
}

function renderApkDownloadUI() {
  const card = document.getElementById('apkDownloadCard');
  const drawerBtn = document.getElementById('drawerApkBtn');
  const metaEl = document.getElementById('apkLatestMeta');
  const olderWrap = document.getElementById('apkOlderVersionsWrap');

  if (!apkReleasesList || apkReleasesList.length === 0) {
    if (card) card.style.display = 'none';
    if (drawerBtn) drawerBtn.style.display = 'none';
    return;
  }

  const latest = apkReleasesList[0];
  if (card) card.style.display = 'flex';
  if (drawerBtn) drawerBtn.style.display = 'flex';

  const sizeLabel = latest.size ? formatPdfSize(latest.size) : getPdfSizeText(latest.url || '');
  const metaParts = [latest.version || 'Latest'];
  if (sizeLabel) metaParts.push(sizeLabel);
  if (latest.notes) metaParts.push(latest.notes);
  if (metaEl) metaEl.textContent = metaParts.join(' • ');

  if (olderWrap) {
    if (apkReleasesList.length > 1) {
      olderWrap.style.display = 'block';
      olderWrap.innerHTML = `<div class="muted" style="margin-bottom:6px; font-weight:600;">Previous Versions:</div>` +
        apkReleasesList.slice(1, 5).map(rel => {
          const sz = rel.size ? ` (${formatPdfSize(rel.size)})` : '';
          return `
            <div style="display:flex; justify-content:space-between; align-items:center; padding:4px 0; gap:8px;">
              <span>${escapeHtml(rel.version || 'APK')}${escapeHtml(sz)}</span>
              <button class="btn" type="button" onclick="downloadApkById('${escapeJsAttr(rel.id)}')" style="padding:3px 10px; font-size:11px;">Download</button>
            </div>
          `;
        }).join('');
    } else {
      olderWrap.style.display = 'none';
      olderWrap.innerHTML = '';
    }
  }
}

function downloadLatestApk() {
  if (!apkReleasesList || apkReleasesList.length === 0) return;
  downloadApkRelease(apkReleasesList[0]);
}

function downloadApkById(id) {
  const rel = apkReleasesList.find(r => r.id === id);
  if (rel) downloadApkRelease(rel);
}

async function downloadApkRelease(rel) {
  if (!rel || !isSafeUrl(rel.url)) {
    showProtectionToast('Invalid APK download link.');
    return;
  }
  const url = rel.url;
  const fileName = rel.fileName || `CollegePYQ-${rel.version || 'app'}.apk`;
  const btn = document.getElementById('apkMainDownloadBtn');

  if (url.startsWith('rtdb-apk://')) {
    const apkId = url.replace('rtdb-apk://', '').split('?')[0];
    if (btn) { btn.disabled = true; btn.textContent = 'Starting...'; }
    try {
      const metaSnap = await firebase.database().ref(`apkChunks/${apkId}/meta`).once('value');
      const meta = metaSnap.val();
      let dataUrl = '';
      if (meta && meta.totalChunks) {
        let done = 0;
        const promises = [];
        for (let i = 0; i < meta.totalChunks; i++) {
          promises.push(
            firebase.database().ref(`apkChunks/${apkId}/chunks/${i}`).once('value').then(s => {
              done++;
              if (btn) btn.textContent = `Downloading ${Math.round((done / meta.totalChunks) * 100)}%`;
              return s.val() || '';
            })
          );
        }
        dataUrl = (await Promise.all(promises)).join('');
      } else {
        const snap = await firebase.database().ref(`apkChunks/${apkId}/chunks`).once('value');
        const val = snap.val();
        if (!val) throw new Error('APK file not found in database.');
        const arr = Array.isArray(val) ? val : Object.keys(val).sort((a, b) => Number(a) - Number(b)).map(k => val[k]);
        dataUrl = arr.join('');
      }

      const bytes = dataUrlToUint8Array(dataUrl);
      const blob = new Blob([bytes], { type: 'application/vnd.android.package-archive' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
    } catch (err) {
      alert('Failed to download APK: ' + (err.message || err));
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Download APK'; }
    }
    return;
  }

  // External HTTPS link (Google Drive / GitHub Releases / Direct APK URL)
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.click();
}
