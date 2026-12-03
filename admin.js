// admin.js

// ── Security: Admin session auto-logout after 30 minutes of inactivity ──
const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
let _sessionTimer = null;
function _resetSessionTimer() {
  if (!firebase.auth().currentUser) return;
  clearTimeout(_sessionTimer);
  _sessionTimer = setTimeout(async () => {
    if (firebase.auth().currentUser) {
      await handleLogout();
      alert('Your session expired after 30 minutes of inactivity. Please log in again.');
    }
  }, SESSION_TIMEOUT_MS);
}
['click', 'keydown', 'mousemove', 'touchstart'].forEach(evt =>
  document.addEventListener(evt, _resetSessionTimer, { passive: true })
);

// ── Security: Block right-click & save shortcuts inside PDF viewer ──
document.addEventListener('contextmenu', function(e) {
  if (e.target.closest && e.target.closest('#pdfViewerModal')) {
    e.preventDefault();
    showProtectionToast('Right-click is disabled for protected documents.');
  }
});


let currentUser = null;
let data = null;
let currentSection = '';
let realtimeListenerAttached = false;

// Role, Permissions & Audit Log state
let isSuperAdmin = false;
let adminConfig = null;
let currentSubAdminProfile = null;
let allSubAdmins = {};
let allActivityLogs = [];
let allApkReleases = {};
let analyticsData = { summary: {}, daily: {}, monthly: {}, online: {}, recentVisits: {} };
let roleListenersAttached = false;
let editingSubAdminKey = null;

// UI Elements & Icons
const iconEdit = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4Z"/></svg>`;
const iconDelete = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>`;
const iconAdd = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" x2="12" y1="5" y2="19"/><line x1="5" x2="19" y1="12" y2="12"/></svg>`;
const iconToggle = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>`;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

function cleanKeys(obj) {
  if (!obj || typeof obj !== 'object') return [];
  return Object.keys(obj).filter(k => k !== '_init');
}

let notesBranchSyncInProgress = false;

function ensureNotesBranches() {
  if (!data) data = {};
  if (!data.notes || typeof data.notes !== 'object') {
    data.notes = {};
  }
  let changed = false;
  const branchSet = new Set(['CSE', 'ECE', 'EE', 'ME', 'Civil']);
  ['jut', 'chaibasa'].forEach(sec => {
    if (data[sec] && typeof data[sec] === 'object') {
      cleanKeys(data[sec]).forEach(b => branchSet.add(b));
    }
  });
  if (currentSubAdminProfile && Array.isArray(currentSubAdminProfile.branches)) {
    currentSubAdminProfile.branches.forEach(b => {
      if (b && b !== 'ALL') branchSet.add(b);
    });
  }
  // Remove accidental empty 'CE' placeholder if it has no semesters/notes
  if (data.notes.CE && typeof data.notes.CE === 'object' && cleanKeys(data.notes.CE).length === 0) {
    delete data.notes.CE;
    changed = true;
  }
  branchSet.forEach(b => {
    if (!data.notes[b] || typeof data.notes[b] !== 'object') {
      data.notes[b] = { _init: true };
      changed = true;
    }
  });
  return changed;
}

async function syncNotesBranchesIfNeeded() {
  if (notesBranchSyncInProgress || !currentUser) return;
  if (!isSuperAdmin && !canAddOrEdit()) return;
  const changed = ensureNotesBranches();
  if (changed && window.firebase && firebase.database) {
    notesBranchSyncInProgress = true;
    try {
      try { localStorage.setItem('pyqData', JSON.stringify(data)); } catch (e) {}
      await firebase.database().ref('pyqData/notes').set(data.notes);
    } catch (e) {
      console.warn('Notes branch sync notice:', e);
    } finally {
      notesBranchSyncInProgress = false;
    }
  }
}

function emailToKey(email) {
  return (email || '').trim().toLowerCase().replace(/\./g, '_dot_').replace(/[@#$[\]/]/g, '_');
}

// Listen for auth state changes
firebase.auth().onAuthStateChanged((user) => {
  currentUser = user;
  if (user) {
    _resetSessionTimer();              // start inactivity auto-logout timer
    document.getElementById('password-section').style.display = 'none';
    document.getElementById('admin-content').style.display = 'block';
    setupRealtimeListener();
    initRoleAndPermissions(user);
    loadSection();
  } else {
    clearTimeout(_sessionTimer);       // stop timer on logout
    document.getElementById('password-section').style.display = 'block';
    document.getElementById('admin-content').style.display = 'none';
    isSuperAdmin = false;
    currentSubAdminProfile = null;
    roleListenersAttached = false;
    updateSyncStatus('offline', 'Not Logged In');
  }
});

// ============================================
// Role, Real-Time Permissions & Audit Logging
// ============================================

async function initRoleAndPermissions(user) {
  if (!window.firebase || !firebase.database || !user || !user.email) return;
  const userEmail = user.email.trim().toLowerCase();
  const userKey = emailToKey(userEmail);

  try {
    // Check if user is listed as a sub-admin first
    const subSnap = await firebase.database().ref(`subAdmins/${userKey}`).once('value');
    const cfgSnap = await firebase.database().ref('adminConfig').once('value');
    adminConfig = cfgSnap.val();

    if ((!adminConfig || !adminConfig.superAdminEmail) && !subSnap.exists()) {
      // First owner login automatically becomes Main Super Admin
      adminConfig = {
        superAdminEmail: userEmail,
        superAdminName: user.displayName || 'Main Admin',
        createdAt: Date.now()
      };
      await firebase.database().ref('adminConfig').set(adminConfig);
    }

    if (adminConfig && adminConfig.superAdminEmail && adminConfig.superAdminEmail.toLowerCase() === userEmail) {
      isSuperAdmin = true;
      currentSubAdminProfile = null;
      applyRoleUI();
      attachSuperAdminListeners();
    } else {
      isSuperAdmin = false;
      applyRoleUI();
      // Attach real-time listener for THIS sub-admin's permissions (instant updates!)
      firebase.database().ref(`subAdmins/${userKey}`).on('value', (snap) => {
        currentSubAdminProfile = snap.val();
        applyRoleUI();
        buildAdminSection();
      });
    }
  } catch (err) {
    console.warn('Role initialization notice:', err);
    // Fail closed: never grant Super Admin on database/rule errors
    isSuperAdmin = false;
    currentSubAdminProfile = null;
    applyRoleUI();
  }
}

function attachSuperAdminListeners() {
  if (roleListenersAttached || !firebase.database) return;
  roleListenersAttached = true;

  firebase.database().ref('subAdmins').on('value', (snap) => {
    allSubAdmins = snap.val() || {};
    renderSubAdminsList();
  });

  firebase.database().ref('activityLogs').limitToLast(250).on('value', (snap) => {
    const raw = snap.val() || {};
    allActivityLogs = Object.keys(raw).map(k => ({ id: k, ...raw[k] }))
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    renderActivityLogs();
  });

  // Live Visitor Analytics listeners
  firebase.database().ref('analytics/summary').on('value', (snap) => {
    analyticsData.summary = snap.val() || {};
    renderAnalyticsDashboard();
  });
  firebase.database().ref('analytics/online').on('value', (snap) => {
    analyticsData.online = snap.val() || {};
    renderAnalyticsDashboard();
  });
  firebase.database().ref('analytics/daily').limitToLast(366).on('value', (snap) => {
    analyticsData.daily = snap.val() || {};
    renderAnalyticsDashboard();
  });
  firebase.database().ref('analytics/monthly').limitToLast(12).on('value', (snap) => {
    analyticsData.monthly = snap.val() || {};
    renderAnalyticsDashboard();
  });
  firebase.database().ref('analytics/recentVisits').limitToLast(30).on('value', (snap) => {
    analyticsData.recentVisits = snap.val() || {};
    renderAnalyticsDashboard();
  });

  // Live Android APK releases listener
  firebase.database().ref('appReleases').on('value', (snap) => {
    allApkReleases = snap.val() || {};
    renderApkReleasesList();
  });
}

function applyRoleUI() {
  const roleBadge = document.getElementById('roleBadge');
  const superBtns = document.querySelectorAll('.super-only-btn');
  const accessBanner = document.getElementById('subAdminAccessBanner');
  const accessText = document.getElementById('subAdminAccessText');
  const importExportRow = document.getElementById('importExportRow');
  const backupRow = document.getElementById('backupRow');
  const r2ConfigCard = document.getElementById('r2ConfigCard');

  if (isSuperAdmin) {
    if (roleBadge) {
      roleBadge.textContent = 'Main Super Admin';
      roleBadge.className = 'role-badge super';
    }
    superBtns.forEach(el => {
      if (el.id === 'importExportRow' || el.id === 'backupRow' || el.id === 'r2ConfigCard') {
        el.style.display = 'flex';
      } else {
        el.style.display = 'inline-flex';
      }
    });
    if (importExportRow) importExportRow.style.display = 'flex';
    if (backupRow) backupRow.style.display = 'flex';
    if (r2ConfigCard) r2ConfigCard.style.display = 'flex';
    loadR2ConfigUI();
    if (accessBanner) accessBanner.style.display = 'none';
    syncSectionSelectOptions(null);
    populatePermissionCheckboxes('create');
    syncNotesBranchesIfNeeded();
  } else {
    superBtns.forEach(el => { el.style.display = 'none'; });
    if (importExportRow) importExportRow.style.display = 'none';
    if (backupRow) backupRow.style.display = 'none';
    if (r2ConfigCard) r2ConfigCard.style.display = 'none';
    switchAdminTab('content');

    if (!currentSubAdminProfile) {
      if (roleBadge) {
        roleBadge.textContent = 'No Access Assigned';
        roleBadge.className = 'role-badge';
      }
      if (accessBanner && accessText) {
        accessBanner.style.display = 'flex';
        accessText.innerHTML = `<strong>Access Revoked / Not Found:</strong> Aapka email (${escapeHtml(currentUser ? currentUser.email : '')}) kisi active Sub-Admin list me nahi hai. Main Admin se sampark karein.`;
      }
      return;
    }

    const active = currentSubAdminProfile.active !== false;
    const accessLabel = currentSubAdminProfile.accessType === 'full'
      ? 'Full Access (Add, Update & Delete)'
      : currentSubAdminProfile.accessType === 'read_only'
        ? 'View Only (Read Only)'
        : 'Add & Update Only (No Delete)';

    if (roleBadge) {
      roleBadge.textContent = active ? `${currentSubAdminProfile.name || 'Sub-Admin'}` : 'Account Paused';
      roleBadge.className = 'role-badge';
    }

    if (accessBanner && accessText) {
      accessBanner.style.display = 'flex';
      if (!active) {
        accessText.innerHTML = `<strong>Account Paused:</strong> Main Admin ne aapka access abhi pause kar diya hai.`;
      } else {
        const secs = escapeHtml((currentSubAdminProfile.sections || []).map(s => s.toUpperCase()).join(', ') || 'None');
        const brs = escapeHtml((currentSubAdminProfile.branches || ['ALL']).join(', '));
        const sems = escapeHtml((currentSubAdminProfile.semesters || ['ALL']).join(', '));
        accessText.innerHTML = `<strong>${escapeHtml(currentSubAdminProfile.name)}</strong> (${escapeHtml(currentSubAdminProfile.email)}) &bull; <strong>Access:</strong> ${escapeHtml(accessLabel)}<br><span style="font-size:12px;color:var(--muted);"><strong>Sections:</strong> ${secs} &bull; <strong>Branches:</strong> ${brs} &bull; <strong>Semesters:</strong> ${sems}</span>`;
      }
    }

    syncSectionSelectOptions(currentSubAdminProfile.sections || []);
    buildAdminSection();
  }
}

function syncSectionSelectOptions(allowedSections) {
  const sel = document.getElementById('section-select');
  if (!sel) return;
  let firstAllowed = null;
  Array.from(sel.options).forEach(opt => {
    if (!allowedSections) {
      opt.disabled = false;
      opt.style.display = '';
    } else {
      const ok = allowedSections.includes(opt.value);
      opt.disabled = !ok;
      opt.style.display = ok ? '' : 'none';
      if (ok && !firstAllowed) firstAllowed = opt.value;
    }
  });
  if (allowedSections && !allowedSections.includes(sel.value) && firstAllowed) {
    sel.value = firstAllowed;
    currentSection = firstAllowed;
  }
}

function switchAdminTab(tabName) {
  document.querySelectorAll('.admin-tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  const panes = {
    content: document.getElementById('tab-content'),
    analytics: document.getElementById('tab-analytics'),
    apk: document.getElementById('tab-apk'),
    subadmins: document.getElementById('tab-subadmins'),
    logs: document.getElementById('tab-logs')
  };
  Object.keys(panes).forEach(k => {
    if (panes[k]) panes[k].style.display = (k === tabName) ? 'block' : 'none';
  });
  if (tabName === 'analytics') {
    renderAnalyticsDashboard();
  } else if (tabName === 'apk') {
    renderApkReleasesList();
  } else if (tabName === 'subadmins') {
    populatePermissionCheckboxes('create');
    renderSubAdminsList();
  } else if (tabName === 'logs') {
    renderActivityLogs();
  }
}

// Permission Check Helpers
function canAccessSection(section) {
  if (isSuperAdmin) return true;
  if (!currentSubAdminProfile || currentSubAdminProfile.active === false) return false;
  const secs = currentSubAdminProfile.sections || [];
  return secs.includes(section);
}

function canAccessBranch(branch) {
  if (isSuperAdmin) return true;
  if (!currentSubAdminProfile || currentSubAdminProfile.active === false) return false;
  const brs = currentSubAdminProfile.branches || [];
  return brs.includes('ALL') || brs.some(b => (b || '').trim().toLowerCase() === (branch || '').trim().toLowerCase());
}

function canAccessSemester(sem) {
  if (isSuperAdmin) return true;
  if (!currentSubAdminProfile || currentSubAdminProfile.active === false) return false;
  const sems = currentSubAdminProfile.semesters || [];
  return sems.includes('ALL') || sems.some(s => s.trim().toLowerCase() === (sem || '').trim().toLowerCase());
}

function canAddOrEdit() {
  if (isSuperAdmin) return true;
  if (!currentSubAdminProfile || currentSubAdminProfile.active === false) return false;
  return currentSubAdminProfile.accessType === 'add_edit' || currentSubAdminProfile.accessType === 'full';
}

function canDelete() {
  if (isSuperAdmin) return true;
  if (!currentSubAdminProfile || currentSubAdminProfile.active === false) return false;
  return currentSubAdminProfile.accessType === 'full';
}

async function checkPermissionOrAlert(actionType, section, branch, sem) {
  if (isSuperAdmin) return true;
  if (!currentSubAdminProfile || currentSubAdminProfile.active === false) {
    await showModal('Access Denied', 'Aapka admin account active nahi hai ya Main Admin dwara pause kiya gaya hai.', false);
    return false;
  }
  if (section && !canAccessSection(section)) {
    await showModal('Access Denied', `Aapko "${section}" section ka access nahi mila hai.`, false);
    return false;
  }
  if (branch && !canAccessBranch(branch)) {
    await showModal('Access Denied', `Aapko "${branch}" branch ka access nahi mila hai.`, false);
    return false;
  }
  if (sem && !canAccessSemester(sem)) {
    await showModal('Access Denied', `Aapko "${sem}" semester ka access nahi mila hai.`, false);
    return false;
  }
  if (actionType === 'delete' && !canDelete()) {
    await showModal('No Delete Permission', 'Aapko sirf Add & Update karne ki permission hai. Delete karne ka access nahi hai.', false);
    return false;
  }
  if ((actionType === 'add' || actionType === 'edit') && !canAddOrEdit()) {
    await showModal('Read Only Access', 'Aapke paas sirf View karne ka access hai, koi change nahi kar sakte.', false);
    return false;
  }
  return true;
}

// Audit Logger: Saves actor Name, Gmail, Action, Target & Timestamp
async function logActivity(action, section, targetDetails) {
  if (!window.firebase || !firebase.database || !currentUser) return;
  try {
    const actorEmail = currentUser.email || 'unknown';
    const actorName = isSuperAdmin
      ? ((adminConfig && adminConfig.superAdminName) || 'Main Super Admin')
      : ((currentSubAdminProfile && currentSubAdminProfile.name) || actorEmail.split('@')[0]);

    await firebase.database().ref('activityLogs').push({
      actorName: actorName,
      actorEmail: actorEmail,
      actorRole: isSuperAdmin ? 'Super Admin' : 'Sub-Admin',
      action: action,
      section: section || currentSection || 'system',
      target: targetDetails || '',
      timestamp: Date.now()
    });
  } catch (e) {
    console.warn('Activity log error:', e);
  }
}

// Gather all known branches across PYQs and Notes for permission checkboxes
function getAllKnownBranches() {
  const set = new Set(['CSE', 'ECE', 'EE', 'ME', 'Civil']);
  if (data) {
    ['jut', 'chaibasa', 'notes'].forEach(sec => {
      if (data[sec] && typeof data[sec] === 'object') {
        cleanKeys(data[sec]).forEach(b => {
          if (sec === 'notes' && b === 'CE' && cleanKeys(data.notes[b]).length === 0) return;
          set.add(b);
        });
      }
    });
  }
  return Array.from(set);
}

function getAllKnownSemesters() {
  const defaults = ['Semester 1', 'Semester 2', 'Semester 3', 'Semester 4', 'Semester 5', 'Semester 6', 'Semester 7', 'Semester 8'];
  const map = new Map();
  defaults.forEach(s => map.set(s.toLowerCase(), s));
  if (data) {
    ['jut', 'chaibasa'].forEach(sec => {
      const secObj = data[sec] || {};
      for (const b of cleanKeys(secObj)) {
        for (const y of cleanKeys(secObj[b])) {
          for (const s of cleanKeys(secObj[b][y])) {
            if (!map.has(s.toLowerCase())) map.set(s.toLowerCase(), s);
          }
        }
      }
    });
    if (data.notes) {
      for (const b of cleanKeys(data.notes)) {
        for (const s of cleanKeys(data.notes[b])) {
          if (!map.has(s.toLowerCase())) map.set(s.toLowerCase(), s);
        }
      }
    }
  }
  return sortSemesters(Array.from(map.values()));
}

function populatePermissionCheckboxes(prefix, selectedBranches = ['ALL'], selectedSemesters = ['ALL']) {
  const brContainer = document.getElementById(`${prefix}PermBranches`);
  const semContainer = document.getElementById(`${prefix}PermSemesters`);

  if (brContainer) {
    const branches = getAllKnownBranches();
    const isAllBr = selectedBranches.includes('ALL');
    brContainer.innerHTML = `
      <label class="perm-chip"><input type="checkbox" value="ALL" ${isAllBr ? 'checked' : ''} onchange="toggleAllChip(this, '${escapeJsAttr(prefix)}PermBranches')"> All Branches</label>
      ${branches.map(b => `<label class="perm-chip"><input type="checkbox" value="${escapeHtml(b)}" ${!isAllBr && selectedBranches.some(x => (x || '').trim().toLowerCase() === b.toLowerCase()) ? 'checked' : ''} onchange="uncheckAllChip('${escapeJsAttr(prefix)}PermBranches')"> ${escapeHtml(b)}</label>`).join('')}
    `;
  }

  if (semContainer) {
    const sems = getAllKnownSemesters();
    const isAllSem = selectedSemesters.includes('ALL');
    semContainer.innerHTML = `
      <label class="perm-chip"><input type="checkbox" value="ALL" ${isAllSem ? 'checked' : ''} onchange="toggleAllChip(this, '${escapeJsAttr(prefix)}PermSemesters')"> All Semesters</label>
      ${sems.map(s => `<label class="perm-chip"><input type="checkbox" value="${escapeHtml(s)}" ${!isAllSem && selectedSemesters.some(x => x.toLowerCase() === s.toLowerCase()) ? 'checked' : ''} onchange="uncheckAllChip('${escapeJsAttr(prefix)}PermSemesters')"> ${escapeHtml(s)}</label>`).join('')}
    `;
  }
}

function toggleAllChip(allCheckbox, containerId) {
  const box = document.getElementById(containerId);
  if (!box || !allCheckbox.checked) return;
  box.querySelectorAll('input[type="checkbox"]').forEach(cb => {
    if (cb.value !== 'ALL') cb.checked = false;
  });
}

function uncheckAllChip(containerId) {
  const box = document.getElementById(containerId);
  if (!box) return;
  const allCb = box.querySelector('input[value="ALL"]');
  if (allCb) allCb.checked = false;
}

function readCheckedValues(containerId, defaultVal = []) {
  const box = document.getElementById(containerId);
  if (!box) return defaultVal;
  const checked = Array.from(box.querySelectorAll('input[type="checkbox"]:checked')).map(c => c.value);
  return checked.length > 0 ? checked : defaultVal;
}

// Create Sub-Admin Firebase Auth account (via Secondary App so Super Admin stays logged in) + Save Permissions
async function handleCreateSubAdmin(e) {
  if (e && e.preventDefault) e.preventDefault();
  if (!isSuperAdmin) return;

  const name = document.getElementById('newSubAdminName').value.trim();
  const email = document.getElementById('newSubAdminEmail').value.trim().toLowerCase();
  const password = document.getElementById('newSubAdminPassword').value;
  const accessType = document.getElementById('newSubAdminAccessType').value;
  const sections = readCheckedValues('createPermSections', ['notes']);
  const branches = readCheckedValues('createPermBranches', ['ALL']);
  const semesters = readCheckedValues('createPermSemesters', ['ALL']);
  const btn = document.getElementById('createSubAdminBtn');

  if (!name || !email || !password) {
    await showModal('Missing Info', 'Name, Email aur Password sabhi zaroori hain.', false);
    return;
  }
  if (adminConfig && adminConfig.superAdminEmail === email) {
    await showModal('Error', 'Ye email pehle se Main Super Admin hai.', false);
    return;
  }

  btn.disabled = true;
  const origHtml = btn.innerHTML;
  btn.textContent = 'Creating Sub-Admin...';

  let secondaryApp = null;
  try {
    // Secondary Firebase App prevents signing out the Main Super Admin!
    const existing = firebase.apps.find(a => a.name === 'SubAdminCreator');
    secondaryApp = existing || firebase.initializeApp(firebase.app().options, 'SubAdminCreator');

    try {
      await secondaryApp.auth().createUserWithEmailAndPassword(email, password);
      await secondaryApp.auth().signOut();
    } catch (authErr) {
      if (authErr.code === 'auth/email-already-in-use') {
        // Account already exists in Firebase Auth — still save/update permissions in RTDB
        console.warn('Email already exists in Auth, updating RTDB permissions.');
      } else {
        throw authErr;
      }
    }

    const key = emailToKey(email);
    await firebase.database().ref(`subAdmins/${key}`).set({
      name,
      email,
      active: true,
      accessType,
      sections,
      branches,
      semesters,
      createdAt: Date.now()
    });

    await logActivity('PERMISSION', 'system', `Created Sub-Admin: ${name} (${email}) [${accessType}]`);
    document.getElementById('createSubAdminForm').reset();
    populatePermissionCheckboxes('create');
    await showModal('Success', `Sub-Admin "${name}" (${email}) create ho gaya hai aur uski permissions live save ho gayi hain!`, false);
  } catch (err) {
    console.error('Create Sub-Admin error:', err);
    await showModal('Error', 'Failed to create Sub-Admin: ' + err.message, false);
  } finally {
    btn.disabled = false;
    btn.innerHTML = origHtml;
  }
}

function renderSubAdminsList() {
  const container = document.getElementById('subAdminsList');
  if (!container) return;
  const keys = Object.keys(allSubAdmins || {});
  if (keys.length === 0) {
    container.innerHTML = '<p class="muted">Abhi koi Sub-Admin nahi banaya gaya hai. Upar form se banayein.</p>';
    return;
  }

  container.innerHTML = keys.map(key => {
    const sa = allSubAdmins[key];
    const active = sa.active !== false;
    const typeClass = !active ? 'paused' : (sa.accessType === 'full' ? 'full' : 'nodelete');
    const typeLabel = !active
      ? 'Paused'
      : sa.accessType === 'full'
        ? 'Full Access (Add, Edit & Delete)'
        : sa.accessType === 'read_only'
          ? 'View Only'
          : 'Add & Update Only (No Delete)';
    const secs = escapeHtml((sa.sections || []).map(s => s.toUpperCase()).join(', ') || 'None');
    const brs = escapeHtml((sa.branches || ['ALL']).join(', '));
    const sems = escapeHtml((sa.semesters || ['ALL']).join(', '));

    return `
      <div class="subadmin-row">
        <div class="subadmin-info">
          <div style="font-weight:700; font-size:15px;">${escapeHtml(sa.name || 'Sub-Admin')} <span class="muted" style="font-weight:500; font-size:13px;">(${escapeHtml(sa.email)})</span></div>
          <div class="subadmin-tags">
            <span class="perm-tag ${typeClass}">${escapeHtml(typeLabel)}</span>
            <span class="perm-tag">Sections: ${secs}</span>
            <span class="perm-tag">Branches: ${brs}</span>
            <span class="perm-tag">Semesters: ${sems}</span>
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn primary" style="padding:8px 12px; font-size:12px;" onclick="openEditAccessModal('${escapeJsAttr(key)}')">Edit Access</button>
          <button class="btn" style="padding:8px 12px; font-size:12px; color:#ef4444;" onclick="removeSubAdmin('${escapeJsAttr(key)}')">Remove</button>
        </div>
      </div>
    `;
  }).join('');
}

function openEditAccessModal(key) {
  const sa = allSubAdmins[key];
  if (!sa) return;
  editingSubAdminKey = key;

  document.getElementById('editAccessUserLabel').textContent = `Gmail: ${sa.email}`;
  document.getElementById('editAccessName').value = sa.name || '';
  document.getElementById('editAccessActive').value = sa.active === false ? 'false' : 'true';
  document.getElementById('editAccessType').value = sa.accessType || 'add_edit';

  const secBox = document.getElementById('editPermSections');
  if (secBox) {
    const secs = sa.sections || [];
    secBox.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.checked = secs.includes(cb.value);
    });
  }

  populatePermissionCheckboxes('edit', sa.branches || ['ALL'], sa.semesters || ['ALL']);
  document.getElementById('editAccessModal').classList.add('show');
}

function closeEditAccessModal() {
  const modal = document.getElementById('editAccessModal');
  if (modal) modal.classList.remove('show');
  editingSubAdminKey = null;
}

async function saveSubAdminAccessChanges() {
  if (!editingSubAdminKey || !isSuperAdmin) return;
  const sa = allSubAdmins[editingSubAdminKey];
  if (!sa) return;

  const name = document.getElementById('editAccessName').value.trim() || sa.name;
  const active = document.getElementById('editAccessActive').value === 'true';
  const accessType = document.getElementById('editAccessType').value;
  const sections = readCheckedValues('editPermSections', []);
  const branches = readCheckedValues('editPermBranches', ['ALL']);
  const semesters = readCheckedValues('editPermSemesters', ['ALL']);

  await firebase.database().ref(`subAdmins/${editingSubAdminKey}`).update({
    name,
    active,
    accessType,
    sections,
    branches,
    semesters,
    updatedAt: Date.now()
  });

  await logActivity('PERMISSION', 'system', `Updated access for ${name} (${sa.email}): ${active ? accessType : 'PAUSED'}, Branches: ${branches.join(',')}, Semesters: ${semesters.join(',')}`);
  closeEditAccessModal();
}

async function removeSubAdmin(key) {
  if (!isSuperAdmin) return;
  const sa = allSubAdmins[key];
  const confirmed = await showModal('Remove Sub-Admin', `Remove "${sa ? sa.name : ''}" (${sa ? sa.email : ''}) from admin access?`, false);
  if (confirmed) {
    await firebase.database().ref(`subAdmins/${key}`).remove();
    await logActivity('PERMISSION', 'system', `Removed Sub-Admin: ${sa ? sa.name : key} (${sa ? sa.email : ''})`);
  }
}

function renderActivityLogs() {
  const container = document.getElementById('activityLogsList');
  if (!container) return;

  const q = (document.getElementById('logSearchInput')?.value || '').trim().toLowerCase();
  const filtered = allActivityLogs.filter(item => {
    if (!q) return true;
    return (
      (item.actorName || '').toLowerCase().includes(q) ||
      (item.actorEmail || '').toLowerCase().includes(q) ||
      (item.action || '').toLowerCase().includes(q) ||
      (item.target || '').toLowerCase().includes(q) ||
      (item.section || '').toLowerCase().includes(q)
    );
  });

  if (filtered.length === 0) {
    container.innerHTML = '<p class="muted" style="text-align:center; padding:24px;">No activity logs found.</p>';
    return;
  }

  container.innerHTML = filtered.map(log => {
    const timeStr = log.timestamp ? new Date(log.timestamp).toLocaleString() : '';
    const actionSafe = escapeHtml(log.action || 'UPDATE');
    return `
      <div class="log-item">
        <div class="log-top">
          <div>
            <span class="log-actor">${escapeHtml(log.actorName || 'Admin')}</span>
            <span class="log-email">(${escapeHtml(log.actorEmail || '')}) • ${escapeHtml(log.actorRole || '')}</span>
          </div>
          <span class="log-action-badge ${actionSafe}">${actionSafe}</span>
        </div>
        <div class="log-target"><strong>[${escapeHtml((log.section || '').toUpperCase())}]</strong> ${escapeHtml(log.target || '')}</div>
        <div class="log-time">${escapeHtml(timeStr)}</div>
      </div>
    `;
  }).join('');
}

async function clearActivityLogs() {
  if (!isSuperAdmin) return;
  const confirmed = await showModal('Clear Activity Logs', 'Delete all recorded activity logs?', false);
  if (confirmed) {
    await firebase.database().ref('activityLogs').remove();
  }
}

// ── Live Visitor Analytics Dashboard Renderer ──
function renderAnalyticsDashboard() {
  const summary = (analyticsData && analyticsData.summary) || {};
  const devices = summary.devices || {};
  const onlineObj = (analyticsData && analyticsData.online) || {};
  const onlineEntries = Object.values(onlineObj);

  const mobileCount = Number(devices.mobile || 0);
  const laptopCount = Number(devices.laptop || 0);
  const tabletCount = Number(devices.tablet || 0);
  const otherCount = Number(devices.other || 0);
  const combinedOther = tabletCount + otherCount;

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val);
  };

  setTxt('anLiveOnline', onlineEntries.length);
  setTxt('anTotalVisits', Number(summary.totalVisits || 0).toLocaleString());
  setTxt('anUniqueUsers', Number(summary.uniqueUsers || 0).toLocaleString());
  setTxt('anMobileUsers', mobileCount.toLocaleString());
  setTxt('anLaptopUsers', laptopCount.toLocaleString());
  setTxt('anOtherUsers', combinedOther.toLocaleString());
  setTxt('anPdfViews', Number(summary.pdfViews || 0).toLocaleString());

  // Device Breakdown Bars
  const barsEl = document.getElementById('anDeviceBars');
  if (barsEl) {
    const totalDev = mobileCount + laptopCount + tabletCount + otherCount;
    const rows = [
      { label: 'Mobile', count: mobileCount, color: '#4f46e5' },
      { label: 'Laptop / Desktop', count: laptopCount, color: '#10b981' },
      { label: 'Tablet', count: tabletCount, color: '#f59e0b' },
      { label: 'Other', count: otherCount, color: '#64748b' }
    ];
    barsEl.innerHTML = totalDev === 0
      ? '<p class="muted" style="margin:0;">Abhi koi visitor data record nahi hua hai.</p>'
      : rows.map(r => {
          const pct = totalDev > 0 ? Math.round((r.count / totalDev) * 100) : 0;
          return `
            <div style="margin-bottom:10px;">
              <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
                <span><strong>${escapeHtml(r.label)}</strong></span>
                <span>${r.count.toLocaleString()} (${pct}%)</span>
              </div>
              <div style="height:8px; background:var(--border-color); border-radius:4px; overflow:hidden;">
                <div style="height:100%; width:${pct}%; background:${r.color}; border-radius:4px;"></div>
              </div>
            </div>
          `;
        }).join('');
  }

  // OS & Browser Breakdown
  const osEl = document.getElementById('anOsBrowserList');
  if (osEl) {
    const osEntries = Object.entries(summary.os || {}).sort((a, b) => b[1] - a[1]);
    const brEntries = Object.entries(summary.browsers || {}).sort((a, b) => b[1] - a[1]);
    const renderChips = (title, items) => {
      if (items.length === 0) return '';
      return `<div style="margin-bottom:10px;"><div style="font-weight:600; margin-bottom:6px;">${escapeHtml(title)}</div><div style="display:flex; flex-wrap:wrap; gap:6px;">${items.map(([k, v]) => `<span class="role-badge" style="font-size:12px;">${escapeHtml(k)}: ${Number(v).toLocaleString()}</span>`).join('')}</div></div>`;
    };
    const html = renderChips('Operating Systems', osEntries) + renderChips('Browsers', brEntries);
    osEl.innerHTML = html || '<p class="muted" style="margin:0;">No OS/Browser data yet.</p>';
  }

  // Shared table renderer for Monthly (1 Year) and Daily (up to 366 Days)
  const renderTrafficTable = (keys, sourceObj, colLabel) => {
    if (keys.length === 0) return '<p class="muted" style="margin:0;">Abhi traffic record nahi hai.</p>';
    return `
      <table style="width:100%; border-collapse:collapse; text-align:left;">
        <thead>
          <tr style="border-bottom:1px solid var(--border-color); color:var(--muted);">
            <th style="padding:8px 6px;">${escapeHtml(colLabel)}</th>
            <th style="padding:8px 6px;">Visits</th>
            <th style="padding:8px 6px;">Mobile</th>
            <th style="padding:8px 6px;">Laptop</th>
            <th style="padding:8px 6px;">Other</th>
            <th style="padding:8px 6px;">PDFs Opened</th>
          </tr>
        </thead>
        <tbody>
          ${keys.map(k => {
            const row = sourceObj[k] || {};
            return `
              <tr style="border-bottom:1px solid var(--border-color);">
                <td style="padding:8px 6px; font-weight:600;">${escapeHtml(k)}</td>
                <td style="padding:8px 6px;">${Number(row.visits || 0).toLocaleString()}</td>
                <td style="padding:8px 6px;">${Number(row.mobile || 0).toLocaleString()}</td>
                <td style="padding:8px 6px;">${Number(row.laptop || 0).toLocaleString()}</td>
                <td style="padding:8px 6px;">${Number(row.other || 0).toLocaleString()}</td>
                <td style="padding:8px 6px;">${Number(row.pdfViews || 0).toLocaleString()}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;
  };

  // Monthly Traffic Summary (1 Year)
  const monthlyEl = document.getElementById('anMonthlyTable');
  if (monthlyEl) {
    const monthlyObj = (analyticsData && analyticsData.monthly) || {};
    const months = Object.keys(monthlyObj).sort((a, b) => b.localeCompare(a)).slice(0, 12);
    monthlyEl.innerHTML = renderTrafficTable(months, monthlyObj, 'Month');
  }

  // Daily Traffic Table (filtered by selected range up to 366 days)
  const dailyEl = document.getElementById('anDailyTable');
  if (dailyEl) {
    const dailyObj = (analyticsData && analyticsData.daily) || {};
    const rangeEl = document.getElementById('anDailyRange');
    const maxDays = rangeEl ? parseInt(rangeEl.value, 10) || 366 : 366;
    const days = Object.keys(dailyObj).sort((a, b) => b.localeCompare(a)).slice(0, maxDays);
    dailyEl.innerHTML = renderTrafficTable(days, dailyObj, 'Date');
  }

  // Recent Visitors List
  const recentEl = document.getElementById('anRecentVisitors');
  if (recentEl) {
    const recentObj = (analyticsData && analyticsData.recentVisits) || {};
    const items = Object.values(recentObj).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    if (items.length === 0) {
      recentEl.innerHTML = '<p class="muted" style="margin:0;">No recent visits yet.</p>';
    } else {
      recentEl.innerHTML = items.map(v => {
        const timeStr = v.timestamp ? new Date(v.timestamp).toLocaleString() : '—';
        const devLabel = v.device === 'mobile' ? 'Mobile' : (v.device === 'laptop' ? 'Laptop/Desktop' : (v.device === 'tablet' ? 'Tablet' : 'Other'));
        const badgeText = v.isNewUser ? 'New User' : 'Returning';
        return `
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding:8px 4px; border-bottom:1px solid var(--border-color);">
            <div>
              <strong>${escapeHtml(devLabel)}</strong> &bull; ${escapeHtml(v.os || 'Unknown')} &bull; ${escapeHtml(v.browser || 'Unknown')}
              <span class="muted" style="font-size:12px;">(${escapeHtml(v.screen || '')})</span>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
              <span class="role-badge" style="font-size:11px;">${escapeHtml(badgeText)}</span>
              <span class="muted" style="font-size:12px;">${escapeHtml(timeStr)}</span>
            </div>
          </div>
        `;
      }).join('');
    }
  }
}

function exportTrafficCsv() {
  if (!isSuperAdmin) return;
  const dailyObj = (analyticsData && analyticsData.daily) || {};
  const days = Object.keys(dailyObj).sort((a, b) => b.localeCompare(a)).slice(0, 366);
  const lines = ['Date,Visits,Mobile,Laptop,Other,PDFs Opened'];
  days.forEach(d => {
    const r = dailyObj[d] || {};
    lines.push(`${d},${Number(r.visits || 0)},${Number(r.mobile || 0)},${Number(r.laptop || 0)},${Number(r.other || 0)},${Number(r.pdfViews || 0)}`);
  });
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `pyq-traffic-1year-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

async function resetAnalyticsData() {
  if (!isSuperAdmin) return;
  const confirmed = await showModal('Reset Analytics', 'Kya aap saara visitor analytics data reset karna chahte hain?', false);
  if (confirmed && window.firebase && firebase.database) {
    await firebase.database().ref('analytics').remove();
    analyticsData = { summary: {}, daily: {}, monthly: {}, online: {}, recentVisits: {} };
    renderAnalyticsDashboard();
  }
}

// ============================================
// Android APK Releases Manager (Upload / Add / Delete)
// ============================================
function handleApkFileSelect(input) {
  const label = document.getElementById('apkFileLabel');
  if (!label) return;
  if (input.files && input.files[0]) {
    const f = input.files[0];
    if (f.size > MAX_PDF_SIZE_BYTES) {
      label.textContent = `Too Large (${formatFileSize(f.size)}) - Max 100 MB`;
      label.style.color = '#ef4444';
    } else {
      label.textContent = `${f.name} (${formatFileSize(f.size)})`;
      label.style.color = 'var(--primary)';
    }
  } else {
    label.textContent = 'Or Upload .apk File (Max 100 MB)';
    label.style.color = '';
  }
}

async function uploadApkSmart(file, progressWrap, progressBar, btn) {
  if (file.size > MAX_PDF_SIZE_BYTES) {
    throw new Error(`APK size (${formatFileSize(file.size)}) 100 MB limit se badi hai.`);
  }
  let latestPct = 0;
  let latestStatus = 'Uploading APK';
  const renderProg = () => {
    if (progressBar) {
      progressBar.style.width = latestPct + '%';
      progressBar.textContent = latestPct + '%';
    }
    if (btn) btn.textContent = `${latestStatus} (${latestPct}%)`;
  };
  if (progressWrap) progressWrap.style.display = 'block';
  renderProg();

  // Prefer Cloudflare R2 if configured
  const r2Cfg = getR2Config();
  if (r2Cfg) {
    return await uploadToR2(
      file,
      r2Cfg,
      (pct) => { latestPct = Math.round(pct); renderProg(); },
      (st) => { latestStatus = st || 'Uploading APK'; renderProg(); }
    );
  }

  latestStatus = 'Reading APK';
  renderProg();
  const dataUrl = await fileToDataUrl(file, (pct) => {
    latestPct = Math.round(pct * 0.2);
    renderProg();
  });

  const apkId = 'apk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  const chunkSize = 1024 * 1024; // 1 MB chunks
  const totalChunks = Math.ceil(dataUrl.length / chunkSize);
  const chunksRef = firebase.database().ref(`apkChunks/${apkId}`);

  latestStatus = 'Uploading APK';
  latestPct = 20;
  renderProg();

  const metaPromise = chunksRef.child('meta').set({
    name: file.name,
    size: file.size,
    totalChunks: totalChunks,
    createdAt: Date.now()
  });

  let completed = 0;
  let nextIdx = 0;
  const CONCURRENCY = 5;
  async function worker() {
    while (nextIdx < totalChunks) {
      const i = nextIdx++;
      const chunk = dataUrl.slice(i * chunkSize, (i + 1) * chunkSize);
      await chunksRef.child(`chunks/${i}`).set(chunk);
      completed++;
      latestPct = 20 + Math.round((completed / totalChunks) * 80);
      latestStatus = `Uploading ${completed}/${totalChunks}`;
      renderProg();
    }
  }
  const workers = Array.from({ length: Math.min(CONCURRENCY, totalChunks) }, () => worker());
  await Promise.all([metaPromise, ...workers]);

  latestPct = 100;
  latestStatus = 'Published';
  renderProg();
  return `rtdb-apk://${apkId}?size=${file.size}`;
}

async function handlePublishApk(e) {
  if (e && e.preventDefault) e.preventDefault();
  if (!isSuperAdmin) {
    await showModal('Access Denied', 'Only Main Super Admin can publish APK versions.', false);
    return;
  }

  const versionEl = document.getElementById('apkVersionInput');
  const notesEl = document.getElementById('apkNotesInput');
  const linkEl = document.getElementById('apkLinkInput');
  const fileEl = document.getElementById('apkFileInput');
  const progressWrap = document.getElementById('apkProgressWrap');
  const progressBar = document.getElementById('apkProgressBar');
  const btn = document.getElementById('publishApkBtn');

  const version = versionEl ? versionEl.value.trim() : '';
  const notes = notesEl ? notesEl.value.trim() : '';
  const linkVal = linkEl ? linkEl.value.trim() : '';
  const file = fileEl && fileEl.files && fileEl.files[0] ? fileEl.files[0] : null;

  if (!version) {
    await showModal('Warning', 'Please enter a Version Name (e.g. v1.0.0).', false);
    return;
  }
  if (!file && !linkVal) {
    await showModal('Warning', 'Please paste an APK download link OR choose an .apk file.', false);
    return;
  }
  if (!file && !isSafeUrl(linkVal)) {
    await showModal('Invalid URL', 'Please enter a valid http/https APK download link.', false);
    return;
  }

  btn.disabled = true;
  try {
    let finalUrl = linkVal;
    let fileName = `CollegePYQ-${version}.apk`;
    let size = 0;

    if (file) {
      fileName = file.name || fileName;
      size = file.size || 0;
      finalUrl = await uploadApkSmart(file, progressWrap, progressBar, btn);
    }

    const releaseId = 'rel_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    await firebase.database().ref(`appReleases/${releaseId}`).set({
      version,
      notes,
      url: finalUrl,
      fileName,
      size,
      createdAt: Date.now()
    });

    await logActivity('ADD', 'apk', `Published Android APK ${version} (${file ? formatFileSize(size) : 'Link'})`);
    if (versionEl) versionEl.value = '';
    if (notesEl) notesEl.value = '';
    if (linkEl) linkEl.value = '';
    if (fileEl) fileEl.value = '';
    handleApkFileSelect({ files: [] });
    if (progressWrap) progressWrap.style.display = 'none';
    await showModal('Success', `Android APK ${version} published successfully! Users can now download it.`, false);
  } catch (err) {
    await showModal('Upload Error', 'Failed to publish APK: ' + (err.message || err), false);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Publish APK Version';
  }
}

function renderApkReleasesList() {
  const container = document.getElementById('apkReleasesList');
  if (!container) return;
  const items = Object.keys(allApkReleases || {}).map(id => ({ id, ...allApkReleases[id] }))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  if (items.length === 0) {
    container.innerHTML = '<p class="muted">Abhi koi APK version publish nahi kiya gaya hai. Upar form se add karein.</p>';
    return;
  }

  container.innerHTML = items.map((rel, idx) => {
    const isLatest = idx === 0;
    const sizeText = rel.size ? formatFileSize(rel.size) : getPdfSizeText(rel.url || '');
    const dateStr = rel.createdAt ? new Date(rel.createdAt).toLocaleString() : '—';
    const isRtdb = typeof rel.url === 'string' && rel.url.startsWith('rtdb-apk://');
    return `
      <div class="subadmin-item">
        <div class="subadmin-item-head">
          <div>
            <strong>${escapeHtml(rel.version || 'APK')}</strong>
            ${isLatest ? '<span class="role-badge super" style="margin-left:6px;">Latest</span>' : ''}
            ${sizeText ? `<span class="role-badge" style="margin-left:6px;">${escapeHtml(sizeText)}</span>` : ''}
            <span class="role-badge" style="margin-left:6px;">${isRtdb ? 'Uploaded APK' : 'External Link'}</span>
            <div class="muted" style="font-size:12px; margin-top:4px;">
              ${escapeHtml(rel.fileName || '')} &bull; ${escapeHtml(dateStr)}
              ${rel.notes ? `<br>${escapeHtml(rel.notes)}` : ''}
            </div>
          </div>
          <div style="display:flex; gap:8px; align-items:center;">
            <button class="btn" type="button" style="color:#ef4444; font-size:12px; padding:6px 12px;" onclick="deleteApkRelease('${escapeJsAttr(rel.id)}')">Delete</button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

async function deleteApkRelease(releaseId) {
  if (!isSuperAdmin) return;
  const rel = allApkReleases[releaseId];
  if (!rel) return;
  const confirmed = await showModal('Delete APK Version', `Delete APK "${rel.version || releaseId}"? Users will no longer see this version.`, false);
  if (!confirmed) return;

  try {
    if (typeof rel.url === 'string' && rel.url.startsWith('rtdb-apk://')) {
      const apkId = rel.url.replace('rtdb-apk://', '').split('?')[0];
      if (apkId) {
        await firebase.database().ref(`apkChunks/${apkId}`).remove();
      }
    }
    await firebase.database().ref(`appReleases/${releaseId}`).remove();
    await logActivity('DELETE', 'apk', `Deleted Android APK ${rel.version || releaseId}`);
  } catch (err) {
    await showModal('Error', 'Failed to delete APK: ' + (err.message || err), false);
  }
}

// Update Realtime Database Status Badge
function updateSyncStatus(status, text) {
  const badge = document.getElementById('syncBadge');
  const label = document.getElementById('syncText');
  if (!badge || !label) return;

  badge.className = 'sync-badge ' + status;
  label.textContent = text;
}

// Initial Data Load (Fallback / Offline first)
(function initAdminData() {
  const stored = localStorage.getItem('pyqData');
  if (stored) {
    try {
      data = JSON.parse(stored);
    } catch (e) {
      data = {};
    }
  }

  // Also fetch project JSON as fallback baseline
  fetch('pyq-data.json?_=' + Date.now()).then(r => {
    if (!r.ok) throw new Error('no-file');
    return r.json();
  }).then(json => {
    if (!data || Object.keys(data).length === 0) {
      data = json;
      try { localStorage.setItem('pyqData', JSON.stringify(data)); } catch (e) {}
      if (currentUser) buildAdminSection();
    }
  }).catch(() => {
    if (!data) data = { jut: {}, chaibasa: {} };
  });
})();

// Realtime Database Listener
function setupRealtimeListener() {
  if (realtimeListenerAttached || !window.firebase || !firebase.database) return;
  try {
    updateSyncStatus('syncing', 'Connecting to Realtime DB...');
    const dbRef = firebase.database().ref('pyqData');
    dbRef.on('value', (snapshot) => {
      const val = snapshot.val();
      const warningBox = document.getElementById('rtdbRulesWarning');
      if (warningBox) warningBox.style.display = 'none';

      if (val && typeof val === 'object' && Object.keys(val).length > 0) {
        data = val;
        try { localStorage.setItem('pyqData', JSON.stringify(data)); } catch (e) {}
        buildAdminSection();
        if (isSuperAdmin) {
          populatePermissionCheckboxes('create');
          syncNotesBranchesIfNeeded();
        }
        updateSyncStatus('connected', 'Live in Realtime DB');
      } else if (val === null) {
        updateSyncStatus('syncing', 'Realtime DB Empty (Click Push)');
      }
    }, (error) => {
      console.warn('Realtime Database listener error:', error);
      updateSyncStatus('error', 'Sync Issue: ' + (error.code || error.message));
      if (error && (error.code === 'PERMISSION_DENIED' || (error.message && error.message.includes('Permission denied')))) {
        const warningBox = document.getElementById('rtdbRulesWarning');
        if (warningBox) warningBox.style.display = 'flex';
      }
    });
    realtimeListenerAttached = true;
  } catch (err) {
    console.error('Failed to attach Realtime listener:', err);
    updateSyncStatus('error', 'Error connecting to DB');
  }
}

// Save Data (syncs to Firebase Realtime Database & localStorage)
async function saveData() {
  try {
    try {
      localStorage.setItem('pyqData', JSON.stringify(data));
    } catch (storageErr) {
      console.warn('localStorage quota notice (skipping local cache):', storageErr);
    }
    try { autoBackupToLocalStorage(); } catch (bErr) { console.warn('Auto-backup notice:', bErr); }
    updateStorageStats();
    if (window.firebase && firebase.database) {
      updateSyncStatus('syncing', 'Saving to Realtime DB...');
      await firebase.database().ref('pyqData').set(data);
      updateSyncStatus('connected', 'Live in Realtime DB');
      const warningBox = document.getElementById('rtdbRulesWarning');
      if (warningBox) warningBox.style.display = 'none';
    }
  } catch (e) {
    console.error('Failed to save data to Firebase Realtime DB:', e);
    updateSyncStatus('error', 'Sync Failed: ' + (e.message || 'Check RTDB Rules'));
    if (e && (e.code === 'PERMISSION_DENIED' || (e.message && e.message.includes('Permission denied')))) {
      const warningBox = document.getElementById('rtdbRulesWarning');
      if (warningBox) warningBox.style.display = 'flex';
    }
    await showModal('Sync Notice', 'Saved locally, but Firebase Realtime DB sync failed: ' + e.message + '\n\nPlease check Firebase Console -> Realtime Database -> Rules (Rule instructions are shown on dashboard banner).', false);
  }
}

// Push local data directly to Realtime Database
async function seedFirebaseFromLocal() {
  if (!isSuperAdmin) {
    await showModal('Access Denied', 'Only Main Super Admin can push entire database.', false);
    return;
  }
  if (!data || Object.keys(data).length === 0) {
    await showModal('Error', 'No data available to push.', false);
    return;
  }
  const confirmed = await showModal('Push to Realtime DB', 'Are you sure you want to push current local data to Firebase Realtime Database? This will sync live to all users.', false);
  if (confirmed) {
    try {
      updateSyncStatus('syncing', 'Pushing data to DB...');
      await firebase.database().ref('pyqData').set(data);
      updateSyncStatus('connected', 'Live in Realtime DB');
      const warningBox = document.getElementById('rtdbRulesWarning');
      if (warningBox) warningBox.style.display = 'none';
      await logActivity('IMPORT', 'system', 'Pushed full local data to Realtime Database');
      await showModal('Success', 'Successfully pushed data to Firebase Realtime Database! All students will see changes live.', false);
    } catch (e) {
      console.error(e);
      updateSyncStatus('error', 'Push Failed');
      if (e && (e.code === 'PERMISSION_DENIED' || (e.message && e.message.includes('Permission denied')))) {
        const warningBox = document.getElementById('rtdbRulesWarning');
        if (warningBox) warningBox.style.display = 'flex';
      }
      await showModal('Error', 'Failed to push to Firebase: ' + e.message + '\n\nCheck the red banner on top for rules fix.', false);
    }
  }
}

// Convert file to Base64 Data URL (Universal Fallback for PDFs)
function fileToDataUrl(file, onProgress) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = (e) => reject(e);
    if (onProgress) {
      reader.onprogress = (evt) => {
        if (evt.lengthComputable) {
          const pct = Math.round((evt.loaded / evt.total) * 100);
          onProgress(pct);
        }
      };
    }
    reader.readAsDataURL(file);
  });
}

// Handle opening subject link or previewing PDF blob
function handleAdminSubjectClick(event, branch, year, sem, subject) {
  if (!data || !data[currentSection] || !data[currentSection][branch] || !data[currentSection][branch][year] || !data[currentSection][branch][year][sem]) return;
  const link = data[currentSection][branch][year][sem][subject];
  if (!link) return;

  if (link.startsWith('data:application/pdf')) {
    if (event) event.preventDefault();
    try {
      const parts = link.split(',');
      const byteString = atob(parts[1]);
      const mimeString = parts[0].split(':')[1].split(';')[0];
      const ab = new ArrayBuffer(byteString.length);
      const ia = new Uint8Array(ab);
      for (let i = 0; i < byteString.length; i++) {
        ia[i] = byteString.charCodeAt(i);
      }
      const blob = new Blob([ab], { type: mimeString });
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank');
      return;
    } catch (e) {
      console.warn('Error opening PDF blob:', e);
    }
  }
}

// Helper: Deep merge objects (prototype-pollution safe)
function deepMerge(target, source) {
  const result = { ...(target && typeof target === 'object' ? target : {}) };
  if (!source || typeof source !== 'object') return result;
  for (const key of Object.keys(source)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      result[key] = deepMerge(result[key] || {}, source[key]);
    } else {
      result[key] = source[key];
    }
  }
  return result;
}

// Custom Modal for standard alerts/prompts
function showHtmlModal(title, htmlContent) {
  return new Promise(resolve => {
    const overlay = document.getElementById('adminModal');
    const titleEl = document.getElementById('modalTitle');
    const messageEl = document.getElementById('modalMessage');
    const inputEl = document.getElementById('modalInput');
    const cancelBtn = document.getElementById('modalCancel');
    const confirmBtn = document.getElementById('modalConfirm');

    titleEl.textContent = title;
    messageEl.innerHTML = htmlContent;
    inputEl.style.display = 'none';
    inputEl.value = '';

    const cleanup = () => {
      overlay.classList.remove('show');
      messageEl.innerHTML = '';
      cancelBtn.onclick = null;
      confirmBtn.onclick = null;
    };

    cancelBtn.onclick = () => { cleanup(); resolve(null); };
    confirmBtn.onclick = () => { cleanup(); resolve(true); };
    overlay.classList.add('show');
  });
}

function showModal(title, message, withInput = false, defaultValue = '') {
  return new Promise(resolve => {
    const overlay = document.getElementById('adminModal');
    const titleEl = document.getElementById('modalTitle');
    const messageEl = document.getElementById('modalMessage');
    const inputEl = document.getElementById('modalInput');
    const cancelBtn = document.getElementById('modalCancel');
    const confirmBtn = document.getElementById('modalConfirm');

    titleEl.textContent = title;
    messageEl.textContent = message;

    if (withInput) {
      inputEl.style.display = 'block';
      inputEl.value = defaultValue;
    } else {
      inputEl.style.display = 'none';
      inputEl.value = '';
    }

    const cleanup = () => {
      overlay.classList.remove('show');
      cancelBtn.onclick = null;
      confirmBtn.onclick = null;
    };

    cancelBtn.onclick = () => {
      cleanup();
      resolve(null);
    };

    confirmBtn.onclick = () => {
      cleanup();
      resolve(withInput ? inputEl.value : true);
    };

    overlay.classList.add('show');
    if (withInput) inputEl.focus();
  });
}

// ── Brute-Force Lockout (client-side layer; Firebase also rate-limits server-side) ──
const LOGIN_MAX_ATTEMPTS = 5;      // allowed failures before lockout
const LOGIN_LOCKOUT_MS  = 300000;  // 5-minute lockout
let loginAttempts = 0;
let loginLockedUntil = 0;

// Auth Handlers
async function handleAuth(e) {
  if (e && e.preventDefault) e.preventDefault();

  // Brute-force check
  const now = Date.now();
  if (loginLockedUntil > now) {
    const secsLeft = Math.ceil((loginLockedUntil - now) / 1000);
    const help = document.getElementById('login-help');
    if (help) {
      help.textContent = `Too many failed attempts. Please wait ${secsLeft} seconds before trying again.`;
      help.style.color = 'crimson';
    }
    return;
  }

  const emailEl = document.getElementById('email');
  const pwdEl = document.getElementById('password');
  const email = emailEl ? emailEl.value.trim() : '';
  const pwd = pwdEl ? pwdEl.value : '';
  const help = document.getElementById('login-help');

  // Basic client-side input validation
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    if (help) { help.textContent = 'Please enter a valid email address.'; help.style.color = 'crimson'; }
    return;
  }
  if (!pwd || pwd.length < 6) {
    if (help) { help.textContent = 'Password must be at least 6 characters.'; help.style.color = 'crimson'; }
    return;
  }

  // Disable login button during request to prevent double-submit
  const loginBtn = document.getElementById('loginBtn');
  if (loginBtn) { loginBtn.disabled = true; loginBtn.querySelector('span').textContent = 'Signing in...'; }

  try {
    await firebase.auth().signInWithEmailAndPassword(email, pwd);
    // Success: reset lockout
    loginAttempts = 0;
    loginLockedUntil = 0;
    if (emailEl) emailEl.value = '';
    if (pwdEl) pwdEl.value = '';
    if (help) {
      help.textContent = 'Use your admin credentials to manage PYQ data.';
      help.style.color = 'inherit';
    }
  } catch (error) {
    // Track failed attempts
    loginAttempts++;
    if (loginAttempts >= LOGIN_MAX_ATTEMPTS) {
      loginLockedUntil = Date.now() + LOGIN_LOCKOUT_MS;
      loginAttempts = 0;
      if (help) {
        help.textContent = `Account temporarily locked after ${LOGIN_MAX_ATTEMPTS} failed attempts. Try again in 5 minutes.`;
        help.style.color = 'crimson';
      }
    } else {
      const remaining = LOGIN_MAX_ATTEMPTS - loginAttempts;
      // Show generic message (don't reveal whether email exists or not)
      let msg = 'Invalid email or password.';
      if (remaining <= 2) msg += ` ${remaining} attempt${remaining === 1 ? '' : 's'} remaining before lockout.`;
      if (help) { help.textContent = msg; help.style.color = 'crimson'; }
    }
  } finally {
    if (loginBtn) { loginBtn.disabled = false; loginBtn.querySelector('span').textContent = 'Login to Dashboard'; }
  }
}

async function handleLogout() {
  try {
    clearTimeout(_sessionTimer);       // cancel session auto-logout timer
    pdfDocCache.clear();               // clear cached PDF documents on logout
    isSuperAdmin = false;
    currentSubAdminProfile = null;
    adminConfig = null;
    allSubAdmins = {};
    allActivityLogs = [];
    allApkReleases = {};
    analyticsData = { summary: {}, daily: {}, monthly: {}, online: {}, recentVisits: {} };
    await firebase.auth().signOut();
  } catch (error) {
    await showModal('Error', 'Failed to log out.', false);
  }
}

function loadSection() {
  const sel = document.getElementById('section-select');
  currentSection = sel ? sel.value : 'jut';
  buildAdminSection();
}

// Build Admin Dashboard Tree (with real-time role & permission filtering)
function buildAdminSection() {
  updateStorageStats();
  const container = document.getElementById('section-content');
  if (!container) return;
  container.innerHTML = '';

  if (currentUser && !isSuperAdmin && !canAccessSection(currentSection)) {
    container.innerHTML = `<p class="muted" style="text-align:center; padding:32px;">Aapko is section (<strong>${currentSection.toUpperCase()}</strong>) ka access nahi diya gaya hai.</p>`;
    return;
  }

  const allowEdit = canAddOrEdit();
  const allowDelete = canDelete();

  if (currentSection === 'notes') {
    ensureNotesBranches();
    buildNotesAdminSection(container);
    return;
  }

  if (!data || !data[currentSection]) {
    container.innerHTML = '<p class="muted" style="text-align:center; padding:32px;">No data found for this section. You can import JSON or add new branches.</p>';
    return;
  }

  const sectionData = data[currentSection];
  let visibleBranchCount = 0;
  for (const branchName of cleanKeys(sectionData)) {
    if (!canAccessBranch(branchName)) continue;
    visibleBranchCount++;

    const branchDiv = document.createElement('div');
    branchDiv.className = 'branch';
    branchDiv.innerHTML = `
      <div class="branch-head" onclick="toggleNode(this)">
        <span class="toggler">${iconToggle}</span> ${escapeHtml(branchName)}
        <div class="action-bar" onclick="event.stopPropagation()">
          ${allowDelete ? `<button class="btn-icon" onclick="deleteBranch('${escapeJsAttr(branchName)}')" aria-label="Delete Branch" title="Delete Branch">${iconDelete}</button>` : ''}
        </div>
      </div>
      <div class="branch-body">
        <div class="body-inner">
        ${sortYears(cleanKeys(sectionData[branchName])).map(year => `
          <div class="year">
            <div class="year-head" onclick="toggleNode(this)">
              <span class="toggler">${iconToggle}</span> ${escapeHtml(year)}
              <div class="action-bar" onclick="event.stopPropagation()">
                ${allowEdit ? `<button class="btn-icon edit" onclick="editYear('${escapeJsAttr(branchName)}', '${escapeJsAttr(year)}')" aria-label="Edit">${iconEdit}</button>` : ''}
                ${allowDelete ? `<button class="btn-icon" onclick="deleteYear('${escapeJsAttr(branchName)}', '${escapeJsAttr(year)}')" aria-label="Delete">${iconDelete}</button>` : ''}
              </div>
            </div>
            <div class="year-body">
              <div class="body-inner">
              ${sortSemesters(cleanKeys(sectionData[branchName][year])).filter(sem => canAccessSemester(sem)).map(sem => {
                const uniqueId = safeId(`${branchName}-${year}-${sem}`);
                return `
                <div class="semester">
                  <div class="sem-head" onclick="toggleNode(this)">
                    <span class="toggler">${iconToggle}</span> ${escapeHtml(sem)}
                    <div class="action-bar" onclick="event.stopPropagation()">
                      ${allowEdit ? `<button class="btn-icon edit" onclick="editSemester('${escapeJsAttr(branchName)}', '${escapeJsAttr(year)}', '${escapeJsAttr(sem)}')" aria-label="Edit">${iconEdit}</button>` : ''}
                      ${allowDelete ? `<button class="btn-icon" onclick="deleteSemester('${escapeJsAttr(branchName)}', '${escapeJsAttr(year)}', '${escapeJsAttr(sem)}')" aria-label="Delete">${iconDelete}</button>` : ''}
                    </div>
                  </div>
                  <div class="sem-body">
                    <div class="body-inner">
                    ${cleanKeys(sectionData[branchName][year][sem]).map(subject => {
                      const link = sectionData[branchName][year][sem][subject] || '#';
                      const isDataUrl = typeof link === 'string' && (link.startsWith('data:application/pdf') || link.startsWith('rtdb-pdf://'));
                      const isPdf = isDataUrl || (typeof link === 'string' && (link.includes('.pdf') || link.includes('firebasestorage.googleapis.com') || link.toLowerCase().includes('alt=media')));
                      const sizeText = isPdf ? getPdfSizeText(link) : '';
                      return `
                      <div style="display:flex; align-items:center; gap:8px; margin-bottom:8px;">
                        <a class="subject" href="javascript:void(0)" onclick="handleAdminSubjectClick(event, '${escapeJsAttr(branchName)}', '${escapeJsAttr(year)}', '${escapeJsAttr(sem)}', '${escapeJsAttr(subject)}')" style="margin:0; flex:1;" title="Click to view securely">
                          ${escapeHtml(subject)}
                          ${isPdf ? `<span class="badge-pdf">PDF</span>${sizeText ? `<span class="badge-size">${escapeHtml(sizeText)}</span>` : ''}` : '<span class="badge-drive">Link</span>'}
                        </a>
                        ${allowEdit ? `<button class="btn-icon edit" onclick="openEditSubjectModal('${escapeJsAttr(branchName)}', '${escapeJsAttr(year)}', '${escapeJsAttr(sem)}', '${escapeJsAttr(subject)}')" aria-label="Edit" title="Edit">${iconEdit}</button>` : ''}
                        ${allowDelete ? `<button class="btn-icon" onclick="deleteSubject('${escapeJsAttr(branchName)}', '${escapeJsAttr(year)}', '${escapeJsAttr(sem)}', '${escapeJsAttr(subject)}')" aria-label="Delete" title="Delete">${iconDelete}</button>` : ''}
                      </div>
                    `;
                    }).join('')}

                    ${allowEdit ? `
                    <!-- Add Subject Box with Link or PDF -->
                    <div class="admin-subject-box">
                      <div class="box-title">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                        Add Subject (Link or PDF)
                      </div>
                      <div class="grid-inputs">
                        <input type="text" class="input" id="subName-${uniqueId}" placeholder="Subject Name (e.g. Mathematics)">
                        <input type="text" class="input" id="subLink-${uniqueId}" placeholder="Drive or Web Link">
                      </div>
                      <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                        <label class="file-upload-label" style="flex:1;">
                          <input type="file" id="subFile-${uniqueId}" accept="application/pdf" style="display:none;" onchange="handleFileSelect('${uniqueId}', this)">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                          <span id="fileLabel-${uniqueId}">Or Upload PDF File</span>
                        </label>
                        <button class="btn primary" id="addBtn-${uniqueId}" onclick="addSubjectWithMedia('${escapeJsAttr(branchName)}', '${escapeJsAttr(year)}', '${escapeJsAttr(sem)}', '${uniqueId}')">
                          ${iconAdd} Add Subject
                        </button>
                      </div>
                      <div id="progressWrap-${uniqueId}" class="upload-progress-wrap">
                        <div id="progressBar-${uniqueId}" class="upload-progress-bar"></div>
                      </div>
                    </div>
                    ` : ''}

                    </div>
                  </div>
                </div>
              `;
              }).join('')}
              ${allowEdit ? `
              <div class="admin-add-row">
                <input type="text" class="input" id="semInput-${safeId(`${branchName}-${year}`)}" placeholder="Enter semester (e.g. semester 3)">
                <button class="btn primary" onclick="addSemester('${escapeJsAttr(branchName)}', '${escapeJsAttr(year)}')">${iconAdd} Add Sem</button>
              </div>
              ` : ''}
              </div>
            </div>
          </div>
        `).join('')}
        ${allowEdit ? `
        <div class="admin-add-row">
          <input type="number" class="input" id="yearInput-${safeId(branchName)}" placeholder="Enter year (e.g. 2025)">
          <button class="btn primary" onclick="addYear('${escapeJsAttr(branchName)}')">${iconAdd} Add Year</button>
        </div>
        ` : ''}
        </div>
      </div>
    `;
    container.appendChild(branchDiv);
  }

  if (visibleBranchCount === 0) {
    container.innerHTML = '<p class="muted" style="text-align:center; padding:32px;">Aapko is section me kisi bhi branch ka access nahi diya gaya hai.</p>';
  }

  // Only Super Admin can create top-level Branches
  if (isSuperAdmin) {
    const newBranchRow = document.createElement('div');
    newBranchRow.className = 'admin-add-row';
    newBranchRow.style.marginTop = '24px';
    newBranchRow.style.paddingTop = '16px';
    newBranchRow.innerHTML = `
      <input type="text" class="input" id="newBranchInput" placeholder="Add new Branch (e.g. CSE, ECE, ME, Civil)">
      <button class="btn primary" onclick="addNewBranch()">${iconAdd} Add Branch</button>
    `;
    container.appendChild(newBranchRow);
  }
}

// Helpers
function escapeStr(str) {
  return String(str ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r/g, '\\r').replace(/\n/g, '\\n');
}

function safeId(str) {
  return (str || '').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function toggleNode(el) {
  const parent = el.parentElement;
  const body = parent.querySelector(':scope > .branch-body, :scope > .year-body, :scope > .sem-body, :scope > .subject-folder-body');
  if (body) body.classList.toggle('active');
  el.classList.toggle('open');
}

const MAX_PDF_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB limit

function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

function getPdfSizeText(link) {
  if (typeof link !== 'string') return '';
  if (link.startsWith('data:application/pdf')) {
    const base64Part = link.split(',')[1] || '';
    const bytes = Math.round((base64Part.length * 3) / 4);
    return formatFileSize(bytes);
  }
  const match = link.match(/[?&]size=(\d+)/);
  if (match && match[1]) {
    return formatFileSize(parseInt(match[1], 10));
  }
  return '';
}

// Calculate and display total storage used & item count on Admin Dashboard
function updateStorageStats() {
  const sizeEl = document.getElementById('statTotalSize');
  const itemsEl = document.getElementById('statTotalItems');
  if (!sizeEl || !itemsEl || !data) return;

  let totalBytes = 0;
  let totalItems = 0;

  const processUrl = (url) => {
    totalItems++;
    if (typeof url !== 'string') return;
    if (url.startsWith('data:application/pdf')) {
      const base64Part = url.split(',')[1] || '';
      totalBytes += Math.round((base64Part.length * 3) / 4);
    } else if (url.startsWith('rtdb-pdf://')) {
      const match = url.match(/[?&]size=(\d+)/);
      if (match && match[1]) {
        totalBytes += parseInt(match[1], 10);
      }
    }
  };

  // Scan JUT & Chaibasa
  ['jut', 'chaibasa'].forEach(sec => {
    const secObj = data[sec] || {};
    for (const branch of cleanKeys(secObj)) {
      for (const year of cleanKeys(secObj[branch])) {
        for (const sem of cleanKeys(secObj[branch][year])) {
          for (const sub of cleanKeys(secObj[branch][year][sem])) {
            processUrl(secObj[branch][year][sem][sub]);
          }
        }
      }
    }
  });

  // Scan Notes (supports both Single PDF/Link & Subject -> Modules)
  const notesObj = data.notes || {};
  for (const branch of cleanKeys(notesObj)) {
    for (const sem of cleanKeys(notesObj[branch])) {
      for (const sub of cleanKeys(notesObj[branch][sem])) {
        const val = notesObj[branch][sem][sub];
        if (val && typeof val === 'object') {
          for (const mod of cleanKeys(val)) {
            processUrl(val[mod]);
          }
        } else {
          processUrl(val);
        }
      }
    }
  }

  sizeEl.textContent = formatFileSize(totalBytes);
  itemsEl.textContent = totalItems;
}

// Handle file selection preview label with size
function handleFileSelect(uniqueId, fileInput) {
  const label = document.getElementById(`fileLabel-${uniqueId}`);
  if (!label) return;
  if (fileInput.files && fileInput.files[0]) {
    const file = fileInput.files[0];
    const sizeText = formatFileSize(file.size);
    if (file.size > MAX_PDF_SIZE_BYTES) {
      label.textContent = `Too Large (${sizeText} > 100 MB)`;
      label.style.color = '#ef4444';
    } else {
      label.textContent = `PDF: ${file.name} (${sizeText})`;
      label.style.color = 'var(--primary)';
    }
  } else {
    label.textContent = 'Or Upload PDF File (Max 100 MB)';
    label.style.color = '';
  }
}

// Generate lightweight preview images of first 4 pages concurrently at upload time
async function generatePreviewPages(file) {
  if (!window.pdfjsLib) return null;
  try {
    const arrayBuf = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuf) }).promise;
    const totalPages = pdf.numPages;
    const previewCount = Math.min(4, totalPages);
    const pageNums = Array.from({ length: previewCount }, (_, idx) => idx + 1);
    const pages = await Promise.all(pageNums.map(async (i) => {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 0.9 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport }).promise;
      if (typeof page.cleanup === 'function') page.cleanup();
      return canvas.toDataURL('image/jpeg', 0.72);
    }));
    if (typeof pdf.destroy === 'function') pdf.destroy().catch(() => {});
    return { totalPages, pages };
  } catch (e) {
    console.warn('Preview generation skipped:', e);
    return null;
  }
}

// ── Cloudflare R2 Storage Integration (10 GB Free, $0 Egress) ──
function getR2Config() {
  if (adminConfig && adminConfig.r2 && adminConfig.r2.workerUrl && adminConfig.r2.apiToken) {
    return {
      workerUrl: String(adminConfig.r2.workerUrl).replace(/\/+$/, ''),
      apiToken: String(adminConfig.r2.apiToken)
    };
  }
  try {
    const raw = localStorage.getItem('pyqR2Config');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.workerUrl && parsed.apiToken) {
        return {
          workerUrl: String(parsed.workerUrl).replace(/\/+$/, ''),
          apiToken: String(parsed.apiToken)
        };
      }
    }
  } catch (e) {}
  return null;
}

function loadR2ConfigUI() {
  const urlEl = document.getElementById('r2WorkerUrl');
  const tokEl = document.getElementById('r2ApiToken');
  const badge = document.getElementById('r2StatusBadge');
  const cfg = getR2Config();
  if (cfg) {
    if (urlEl && !urlEl.value) urlEl.value = cfg.workerUrl;
    if (tokEl && !tokEl.value) tokEl.value = cfg.apiToken;
    if (badge) {
      badge.textContent = 'Cloudflare R2 Active (10 GB Free)';
      badge.className = 'role-badge super';
    }
  } else if (badge) {
    badge.textContent = 'Using Firebase RTDB (Fallback)';
    badge.className = 'role-badge';
  }
}

async function saveR2Settings() {
  if (!isSuperAdmin) {
    await showModal('Access Denied', 'Only Main Super Admin can update R2 storage settings.', false);
    return;
  }
  const urlEl = document.getElementById('r2WorkerUrl');
  const tokEl = document.getElementById('r2ApiToken');
  const workerUrl = urlEl ? urlEl.value.trim().replace(/\/+$/, '') : '';
  const apiToken = tokEl ? tokEl.value.trim() : '';

  if (workerUrl && !/^https:\/\/[a-z0-9.-]+/i.test(workerUrl)) {
    await showModal('Invalid URL', 'R2 Worker URL must start with https://', false);
    return;
  }
  if (workerUrl && !apiToken) {
    await showModal('Missing Token', 'Please enter your R2 Worker API_TOKEN.', false);
    return;
  }

  const r2Obj = (workerUrl && apiToken) ? { workerUrl, apiToken } : null;
  try {
    if (r2Obj) {
      localStorage.setItem('pyqR2Config', JSON.stringify(r2Obj));
    } else {
      localStorage.removeItem('pyqR2Config');
    }
  } catch (e) {}

  if (window.firebase && firebase.database) {
    try {
      await firebase.database().ref('adminConfig/r2').set(r2Obj);
      if (adminConfig) adminConfig.r2 = r2Obj;
    } catch (e) {
      console.warn('Could not sync R2 config to Firebase:', e);
    }
  }
  loadR2ConfigUI();
  await showModal('Saved', r2Obj ? 'Cloudflare R2 active! Naye PDFs ab R2 me upload honge.' : 'R2 disabled — Firebase RTDB fallback active.', false);
}

function uploadToR2(file, cfg, onProgress, onStatus) {
  return new Promise((resolve, reject) => {
    if (onStatus) onStatus('Uploading to Cloudflare R2...');
    const formData = new FormData();
    formData.append('file', file, file.name);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${cfg.workerUrl}/upload`, true);
    xhr.setRequestHeader('Authorization', `Bearer ${cfg.apiToken}`);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };
    xhr.onload = () => {
      try {
        const res = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && res.success && res.url) {
          const sep = res.url.includes('?') ? '&' : '?';
          resolve(`${res.url}${sep}size=${file.size}`);
        } else {
          reject(new Error(res.error || `R2 upload failed (HTTP ${xhr.status})`));
        }
      } catch (e) {
        reject(new Error(`Invalid R2 response (HTTP ${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error('Network error uploading to Cloudflare R2'));
    xhr.send(formData);
  });
}

// Shared helper to upload a PDF and show live % on both progressBar and button
async function runUploadWithProgress(file, progressWrap, progressBar, btn) {
  let latestPct = 0;
  let latestStatus = 'Uploading';
  const renderProgress = () => {
    if (progressBar) {
      progressBar.style.width = latestPct + '%';
      progressBar.textContent = latestPct + '%';
    }
    if (btn) {
      btn.textContent = `${latestStatus} (${latestPct}%)`;
    }
  };
  if (progressWrap) progressWrap.style.display = 'block';
  renderProgress();

  const url = await uploadPdfSmart(
    file,
    (pct) => { latestPct = Math.max(0, Math.min(100, Math.round(pct))); renderProgress(); },
    (statusText) => { latestStatus = statusText || 'Uploading'; renderProgress(); }
  );
  latestPct = 100;
  latestStatus = 'Uploaded';
  renderProgress();
  return url;
}

// Smart PDF Uploader: uses Cloudflare R2 when configured, otherwise parallel chunked Firebase Realtime DB
async function uploadPdfSmart(file, onProgress, onStatus) {
  if (file.size > MAX_PDF_SIZE_BYTES) {
    throw new Error(`File size (${formatFileSize(file.size)}) 100 MB limit se badi hai.`);
  }

  // Prefer Cloudflare R2 if configured (10 GB free, $0 egress, fast CDN)
  const r2Cfg = getR2Config();
  if (r2Cfg) {
    return await uploadToR2(file, r2Cfg, onProgress, onStatus);
  }

  if (onStatus) onStatus('Preparing PDF');
  const isSmall = file.size <= 800 * 1024 || !window.firebase || !firebase.database;

  // Read file & generate preview concurrently to save time
  const [dataUrl, preview] = await Promise.all([
    fileToDataUrl(file, (pct) => {
      if (onProgress) onProgress(Math.round(pct * (isSmall ? 0.95 : 0.2)));
    }),
    isSmall ? Promise.resolve(null) : generatePreviewPages(file)
  ]);

  // For small PDFs (< 800 KB), store directly as Data URL
  if (isSmall) {
    if (onProgress) onProgress(100);
    return dataUrl;
  }

  // Upload in 1 MB chunks with 5x parallel concurrency for much faster speed & smooth % updates
  const fileId = 'pdf_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  const chunkSize = 1024 * 1024; // 1 MB base64 chunks
  const totalChunks = Math.ceil(dataUrl.length / chunkSize);
  const chunksRef = firebase.database().ref(`pdfChunks/${fileId}`);

  if (onStatus) onStatus('Uploading');
  if (onProgress) onProgress(20);

  const metaPromise = chunksRef.child('meta').set({
    name: file.name,
    size: file.size,
    totalChunks: totalChunks,
    totalPages: preview ? preview.totalPages : 0,
    createdAt: Date.now()
  });

  const previewPromise = (preview && preview.pages && preview.pages.length > 0)
    ? chunksRef.child('preview').set(preview)
    : Promise.resolve();

  let completedChunks = 0;
  const CONCURRENCY = 5;
  let nextIdx = 0;

  async function uploadWorker() {
    while (nextIdx < totalChunks) {
      const i = nextIdx++;
      const chunk = dataUrl.slice(i * chunkSize, (i + 1) * chunkSize);
      await chunksRef.child(`chunks/${i}`).set(chunk);
      completedChunks++;
      if (onProgress) {
        const uploadPct = 20 + Math.round((completedChunks / totalChunks) * 80);
        onProgress(uploadPct);
      }
      if (onStatus) onStatus(`Uploading ${completedChunks}/${totalChunks}`);
    }
  }

  const workers = Array.from({ length: Math.min(CONCURRENCY, totalChunks) }, () => uploadWorker());
  await Promise.all([metaPromise, previewPromise, ...workers]);

  return `rtdb-pdf://${fileId}?size=${file.size}`;
}

// Cleanup chunked PDF from Realtime DB when deleted
async function cleanupRtdbPdfIfNeeded(url) {
  if (typeof url === 'string' && url.startsWith('rtdb-pdf://') && window.firebase && firebase.database) {
    try {
      const fileId = url.replace('rtdb-pdf://', '').split('?')[0];
      if (fileId) {
        await firebase.database().ref(`pdfChunks/${fileId}`).remove();
      }
    } catch (e) {
      console.warn('Chunk cleanup notice:', e);
    }
  }
}

// Convert File to Base64 Data URL with progress
function fileToDataUrl(file, onProgress) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };
    reader.onload = (e) => {
      if (onProgress) onProgress(100);
      resolve(e.target.result);
    };
    reader.onerror = (e) => reject(new Error('File reading failed.'));
    reader.readAsDataURL(file);
  });
}

// ============================================
// Secure In-Website PDF Viewer & Protection for Admin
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

// Open In-Website Viewer for any subject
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
          // Step B: Instantly load first 4 preview pages if available (< 0.5 sec)
          try {
            const previewSnap = await firebase.database().ref(`pdfChunks/${fileId}/preview`).once('value');
            const preview = previewSnap.val();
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
                  pageCard.innerHTML = `<img src="${escapeHtml(imgUrl)}" style="display:block;width:100%;max-width:720px;height:auto;pointer-events:none;" alt="Page ${idx + 1}"><div class="pdf-shield-overlay" title="Protected Document"></div>`;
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
          const metaSnap = await firebase.database().ref(`pdfChunks/${fileId}/meta`).once('value');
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
            const res = await fetch(resolvedLink);
            const buf = await res.arrayBuffer();
            docInit = { data: new Uint8Array(buf) };
          } else {
            docInit = { data: new Uint8Array(await (await fetch(resolvedLink)).arrayBuffer()) };
          }
          const loadingTask = pdfjsLib.getDocument(docInit);
          currentPdfDoc = await loadingTask.promise;
          if (sessionId !== pdfRenderSession) return;
          pdfDocCache.set(fileId, currentPdfDoc);
        }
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
            disableAutoFetch: false,   // let PDF.js prefetch upcoming pages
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

// Embed Drive / Web link inside in-website modal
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
  const driveMatch = link.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveMatch && driveMatch[1]) {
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

    const viewport = page.getViewport({ scale: currentPdfScale * 1.5 });
    pageCard.innerHTML = '';
    pageCard.classList.remove('is-placeholder');
    pageCard.style.minHeight = '';

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    canvas.style.width = `${viewport.width / 1.5}px`;
    canvas.style.height = `${viewport.height / 1.5}px`;

    // Transparent Shield Overlay on top of canvas to prevent right-click save
    const shield = document.createElement('div');
    shield.className = 'pdf-shield-overlay';
    shield.setAttribute('title', 'Protected Document');

    pageCard.appendChild(canvas);
    pageCard.appendChild(shield);

    await page.render({ canvasContext: ctx, viewport: viewport }).promise;
    pageCard.dataset.rendered = 'true';
  } catch (err) {
    console.warn(`Failed rendering page ${pageNum}:`, err);
  } finally {
    delete pageCard.dataset.rendering;
  }
}

// Progressive Render: opens first 4 pages immediately (concurrently), loads remaining pages in background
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
  }, { root: viewerBody, rootMargin: '600px 0px' }) : null;

  let cards = [];
  if (existingPreviewCount > 0 && container.children.length === total) {
    cards = Array.from(container.children);
    cards.forEach(c => { if (observer) observer.observe(c); });
  } else {
    container.innerHTML = '';
    for (let pageNum = 1; pageNum <= total; pageNum++) {
      const pageCard = document.createElement('div');
      pageCard.className = 'pdf-page-card is-placeholder';
      pageCard.id = `pdf-page-${pageNum}`;
      pageCard.dataset.pageNum = String(pageNum);
      pageCard.innerHTML = `<div class="pdf-page-loading">Loading Page ${pageNum} of ${total}...</div>`;
      container.appendChild(pageCard);
      cards.push(pageCard);
      if (observer) observer.observe(pageCard);
    }
  }

  // Render first 4 pages CONCURRENTLY (not sequentially) for instant first view
  const initialCount = existingPreviewCount > 0 ? existingPreviewCount : Math.min(4, total);
  if (existingPreviewCount === 0) {
    const firstPagePromises = [];
    for (let i = 1; i <= initialCount; i++) {
      if (sessionId !== pdfRenderSession) return;
      firstPagePromises.push(renderSinglePdfPage(currentPdfDoc, i, cards[i - 1], sessionId));
    }
    await Promise.all(firstPagePromises);
  }

  // Load remaining pages progressively in the background without blocking UI
  (async function loadRest() {
    const startIdx = existingPreviewCount > 0 ? existingPreviewCount + 1 : initialCount + 1;
    for (let i = startIdx; i <= total; i++) {
      if (sessionId !== pdfRenderSession) return;
      await renderSinglePdfPage(currentPdfDoc, i, cards[i - 1], sessionId);
      await new Promise(r => setTimeout(r, 10));
    }
    // Upgrade preview images 1..existingPreviewCount to crisp PDF.js canvases silently
    for (let i = 1; i <= existingPreviewCount; i++) {
      if (sessionId !== pdfRenderSession) return;
      await renderSinglePdfPage(currentPdfDoc, i, cards[i - 1], sessionId);
      await new Promise(r => setTimeout(r, 10));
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

// Handle Admin clicking subject to open inside in-website secure viewer
function handleAdminSubjectClick(event, branch, year, sem, subject) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  let link = '#';
  if (data && data[currentSection] && data[currentSection][branch] && data[currentSection][branch][year] && data[currentSection][branch][year][sem]) {
    link = data[currentSection][branch][year][sem][subject] || '#';
  }
  if (!link || link === '#') return;

  openPdfViewer(subject, link);
}

// Global viewer protection listeners for admin
document.addEventListener('DOMContentLoaded', () => {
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
});

// ADD SUBJECT with Link OR PDF Upload
async function addSubjectWithMedia(branch, year, sem, uniqueId) {
  if (!(await checkPermissionOrAlert('add', currentSection, branch, sem))) return;
  const nameInput = document.getElementById(`subName-${uniqueId}`);
  const linkInput = document.getElementById(`subLink-${uniqueId}`);
  const fileInput = document.getElementById(`subFile-${uniqueId}`);
  const addBtn = document.getElementById(`addBtn-${uniqueId}`);
  const progressWrap = document.getElementById(`progressWrap-${uniqueId}`);
  const progressBar = document.getElementById(`progressBar-${uniqueId}`);

  const subject = nameInput ? nameInput.value.trim() : '';
  const link = linkInput ? linkInput.value.trim() : '';
  const file = fileInput && fileInput.files ? fileInput.files[0] : null;

  if (!subject) {
    await showModal('Missing Info', 'Please enter a Subject Name.', false);
    return;
  }

  if (!link && !file) {
    await showModal('Missing Media', 'Please provide either a Drive/Web Link OR choose a PDF file to upload.', false);
    return;
  }
  if (link && !file && !isSafeUrl(link)) {
    await showModal('Invalid Link', 'Only valid http:// or https:// links are allowed.', false);
    return;
  }

  if (data[currentSection][branch][year][sem][subject]) {
    await showModal('Already Exists', `Subject "${subject}" already exists in this semester.`, false);
    return;
  }

  let finalUrl = link;

  // If PDF file selected: Upload up to 100 MB
  if (file) {
    if (file.size > MAX_PDF_SIZE_BYTES) {
      await showModal('PDF Size Limit', `File size (${formatFileSize(file.size)}) 100 MB se badi hai. Maximum 100 MB tak ki PDF upload kar sakte hain.`, false);
      return;
    }

    addBtn.disabled = true;

    try {
      finalUrl = await runUploadWithProgress(file, progressWrap, progressBar, addBtn);
    } catch (readErr) {
      addBtn.disabled = false;
      addBtn.innerHTML = `${iconAdd} Add Subject`;
      if (progressWrap) progressWrap.style.display = 'none';
      await showModal('Upload Error', 'Failed to upload PDF file: ' + readErr.message, false);
      return;
    }
  }

  // Save subject to data structure & sync to Realtime Database
  data[currentSection][branch][year][sem][subject] = finalUrl;
  await saveData();
  await logActivity('ADD', currentSection, `${branch} > ${year} > ${sem} > ${subject} (${file ? 'PDF' : 'Link'})`);
  buildAdminSection();
}

// Modal Edit Subject State
let editSubjectState = null;

function openEditSubjectModal(branch, year, sem, subject, moduleName = null) {
  editSubjectState = { branch, year, sem, oldSubject: subject, moduleName };
  let targetObj;
  let itemKey = subject;
  if (year === null && currentSection === 'notes') {
    if (moduleName !== null) {
      targetObj = data.notes[branch][sem][subject];
      itemKey = moduleName;
    } else {
      targetObj = data.notes[branch][sem];
    }
  } else {
    targetObj = data[currentSection][branch][year][sem];
  }
  const currentLink = (targetObj && targetObj[itemKey]) ? targetObj[itemKey] : '';

  const nameInput = document.getElementById('editSubjectName');
  const linkInput = document.getElementById('editSubjectLink');
  const fileInput = document.getElementById('editSubjectFile');
  const fileLabel = document.getElementById('editSubjectFileLabel');
  const progressWrap = document.getElementById('editUploadProgressWrap');
  const progressBar = document.getElementById('editUploadProgressBar');

  if (nameInput) nameInput.value = itemKey;
  if (linkInput) linkInput.value = (currentLink.startsWith('data:application/pdf') || currentLink.startsWith('rtdb-pdf://')) ? '[Existing PDF File]' : currentLink;
  if (fileInput) fileInput.value = '';
  if (fileLabel) {
    fileLabel.textContent = 'Choose PDF (Optional)';
    fileLabel.style.color = '';
  }
  if (progressWrap) progressWrap.style.display = 'none';
  if (progressBar) progressBar.style.width = '0%';

  const modal = document.getElementById('subjectModal');
  if (modal) modal.classList.add('show');

  const saveBtn = document.getElementById('subjectModalSave');
  if (saveBtn) {
    saveBtn.onclick = handleSubjectModalSave;
  }
}

function closeSubjectModal() {
  const modal = document.getElementById('subjectModal');
  if (modal) modal.classList.remove('show');
  editSubjectState = null;
}

function handleModalFileChange(fileInput) {
  const label = document.getElementById('editSubjectFileLabel');
  if (!label) return;
  if (fileInput.files && fileInput.files[0]) {
    const file = fileInput.files[0];
    const sizeText = formatFileSize(file.size);
    if (file.size > MAX_PDF_SIZE_BYTES) {
      label.textContent = `Too Large (${sizeText} > 100 MB)`;
      label.style.color = '#ef4444';
    } else {
      label.textContent = `PDF: ${file.name} (${sizeText})`;
      label.style.color = 'var(--primary)';
    }
  } else {
    label.textContent = 'Choose PDF (Optional)';
    label.style.color = '';
  }
}

async function handleSubjectModalSave() {
  if (!editSubjectState) return;
  const { branch, year, sem, oldSubject, moduleName } = editSubjectState;
  if (!(await checkPermissionOrAlert('edit', currentSection, branch, sem))) return;

  const nameInput = document.getElementById('editSubjectName');
  const linkInput = document.getElementById('editSubjectLink');
  const fileInput = document.getElementById('editSubjectFile');
  const saveBtn = document.getElementById('subjectModalSave');
  const progressWrap = document.getElementById('editUploadProgressWrap');
  const progressBar = document.getElementById('editUploadProgressBar');

  let targetObj;
  let oldKey = oldSubject;
  if (year === null && currentSection === 'notes') {
    if (moduleName !== null && moduleName !== undefined) {
      targetObj = data.notes[branch][sem][oldSubject];
      oldKey = moduleName;
    } else {
      targetObj = data.notes[branch][sem];
    }
  } else {
    targetObj = data[currentSection][branch][year][sem];
  }

  const newSubject = nameInput ? nameInput.value.trim() : '';
  let finalLink = linkInput ? linkInput.value.trim() : '';
  if (finalLink === '[Existing PDF File]') {
    finalLink = targetObj[oldKey];
  }
  const file = fileInput && fileInput.files ? fileInput.files[0] : null;

  if (!newSubject) {
    alert('Subject name cannot be empty.');
    return;
  }

  // Upload new PDF if provided (up to 100 MB)
  if (file) {
    if (file.size > MAX_PDF_SIZE_BYTES) {
      alert(`File size (${formatFileSize(file.size)}) 100 MB se badi hai. Maximum 100 MB allowed hai.`);
      return;
    }

    saveBtn.disabled = true;

    try {
      const oldUrl = targetObj[oldKey];
      finalLink = await runUploadWithProgress(file, progressWrap, progressBar, saveBtn);
      await cleanupRtdbPdfIfNeeded(oldUrl);
    } catch (readErr) {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save Changes';
      if (progressWrap) progressWrap.style.display = 'none';
      alert('Failed to upload PDF file: ' + readErr.message);
      return;
    }
  }

  if (!finalLink) {
    alert('Please provide a Link or choose a PDF file.');
    return;
  }

  // Update object
  if (newSubject !== oldKey) {
    delete targetObj[oldKey];
  }
  targetObj[newSubject] = finalLink;

  saveBtn.disabled = false;
  saveBtn.textContent = 'Save Changes';
  closeSubjectModal();
  await saveData();
  const pathDesc = (year === null && currentSection === 'notes')
    ? (moduleName ? `${branch} > ${sem} > ${oldSubject} > ${newSubject}` : `${branch} > ${sem} > ${newSubject}`)
    : `${branch} > ${year} > ${sem} > ${newSubject}`;
  await logActivity('UPDATE', currentSection, `Updated: ${pathDesc}`);
  buildAdminSection();
}

// Delete Subject
async function deleteSubject(branch, year, sem, subject) {
  if (!(await checkPermissionOrAlert('delete', currentSection, branch, sem))) return;
  const confirmed = await showModal('Delete Subject', `Are you sure you want to delete subject "${subject}"?`, false);
  if (confirmed) {
    const oldUrl = data[currentSection][branch][year][sem][subject];
    await cleanupRtdbPdfIfNeeded(oldUrl);
    delete data[currentSection][branch][year][sem][subject];
    await saveData();
    await logActivity('DELETE', currentSection, `${branch} > ${year} > ${sem} > ${subject}`);
    buildAdminSection();
  }
}

// Branch Management
async function addNewBranch() {
  if (!isSuperAdmin) {
    await showModal('Access Denied', 'Sirf Main Super Admin hi nayi Branch add kar sakta hai.', false);
    return;
  }
  const input = document.getElementById('newBranchInput');
  const branch = input ? input.value.trim() : '';
  if (!branch) return;
  if (!data[currentSection]) data[currentSection] = {};
  const existing = Object.keys(data[currentSection]).find(b => b.toLowerCase() === branch.toLowerCase());
  if (existing) {
    await showModal('Error', `Branch "${existing}" already exists.`, false);
    return;
  }
  data[currentSection][branch] = { _init: true };
  if (input) input.value = '';
  await saveData();
  await logActivity('ADD', currentSection, `Added Branch: ${branch}`);
  populatePermissionCheckboxes('create');
  buildAdminSection();
}

async function deleteBranch(branch) {
  if (!(await checkPermissionOrAlert('delete', currentSection, branch, null))) return;
  const confirmed = await showModal('Delete Branch', `Are you sure you want to delete branch "${branch}" and all its subjects?`, false);
  if (confirmed) {
    delete data[currentSection][branch];
    await saveData();
    await logActivity('DELETE', currentSection, `Deleted Branch: ${branch}`);
    buildAdminSection();
  }
}

// Year Management
async function addYear(branch) {
  if (!(await checkPermissionOrAlert('add', currentSection, branch, null))) return;
  const input = document.getElementById('yearInput-' + safeId(branch));
  const year = input ? input.value.trim() : '';
  if (year && !data[currentSection][branch][year]) {
    data[currentSection][branch][year] = { _init: true };
    input.value = '';
    await saveData();
    await logActivity('ADD', currentSection, `${branch} > Added Year: ${year}`);
    buildAdminSection();
  } else if (year) {
    await showModal('Error', 'Year already exists.', false);
  }
}

async function editYear(branch, oldYear) {
  if (!(await checkPermissionOrAlert('edit', currentSection, branch, null))) return;
  const newYear = await showModal('Edit Year', `Enter new year:`, true, oldYear);
  if (newYear && newYear.trim() !== '' && newYear !== oldYear) {
    data[currentSection][branch][newYear] = data[currentSection][branch][oldYear];
    delete data[currentSection][branch][oldYear];
    await saveData();
    await logActivity('UPDATE', currentSection, `${branch} > Renamed Year ${oldYear} to ${newYear}`);
    buildAdminSection();
  }
}

async function deleteYear(branch, year) {
  if (!(await checkPermissionOrAlert('delete', currentSection, branch, null))) return;
  const confirmed = await showModal('Delete Year', `Are you sure you want to delete year ${year}?`, false);
  if (confirmed) {
    delete data[currentSection][branch][year];
    await saveData();
    await logActivity('DELETE', currentSection, `${branch} > Deleted Year: ${year}`);
    buildAdminSection();
  }
}

// Semester Management
async function addSemester(branch, year) {
  if (!(await checkPermissionOrAlert('add', currentSection, branch, null))) return;
  const input = document.getElementById('semInput-' + safeId(`${branch}-${year}`));
  const sem = input ? input.value.trim() : '';
  if (sem && !data[currentSection][branch][year][sem]) {
    data[currentSection][branch][year][sem] = { _init: true };
    input.value = '';
    await saveData();
    await logActivity('ADD', currentSection, `${branch} > ${year} > Added Semester: ${sem}`);
    buildAdminSection();
  } else if (sem) {
    await showModal('Error', 'Semester already exists.', false);
  }
}

async function editSemester(branch, year, oldSem) {
  if (!(await checkPermissionOrAlert('edit', currentSection, branch, oldSem))) return;
  const newSem = await showModal('Edit Semester', `Enter new semester:`, true, oldSem);
  if (newSem && newSem.trim() !== '' && newSem !== oldSem) {
    data[currentSection][branch][year][newSem] = data[currentSection][branch][year][oldSem];
    delete data[currentSection][branch][year][oldSem];
    await saveData();
    await logActivity('UPDATE', currentSection, `${branch} > ${year} > Renamed Semester ${oldSem} to ${newSem}`);
    buildAdminSection();
  }
}

async function deleteSemester(branch, year, sem) {
  if (!(await checkPermissionOrAlert('delete', currentSection, branch, sem))) return;
  const confirmed = await showModal('Delete Semester', `Are you sure you want to delete semester ${sem}?`, false);
  if (confirmed) {
    delete data[currentSection][branch][year][sem];
    await saveData();
    await logActivity('DELETE', currentSection, `${branch} > ${year} > Deleted Semester: ${sem}`);
    buildAdminSection();
  }
}

// Export / Import
function exportData() {
  const dataStr = JSON.stringify(data, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'pyq-data.json';
  a.click();
  URL.revokeObjectURL(url);
  // Also trigger auto-backup
  try { autoBackupToLocalStorage(); } catch (e) { console.warn('Auto-backup after export failed:', e); }
}

// ── Backup System ──

async function createFullBackup() {
  if (!isSuperAdmin) {
    await showModal('Access Denied', 'Only Main Super Admin can create full backups.', false);
    return;
  }
  const btn = document.querySelector('#backupRow button');
  const origText = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Creating Backup...'; }
  try {
    const backup = {
      _backupMeta: {
        version: 1,
        timestamp: Date.now(),
        date: new Date().toISOString(),
        createdBy: currentUser ? currentUser.email : 'unknown'
      },
      pyqData: data || {}
    };
    // Fetch pdfChunks metadata (keys only, not actual chunk data)
    if (window.firebase && firebase.database) {
      try {
        const pdfSnap = await firebase.database().ref('pdfChunks').once('value');
        const pdfVal = pdfSnap.val();
        if (pdfVal) {
          const meta = {};
          Object.keys(pdfVal).forEach(function(key) {
            const entry = pdfVal[key];
            meta[key] = {
              totalChunks: entry ? Object.keys(entry).length : 0,
              keys: entry ? Object.keys(entry) : []
            };
          });
          backup.pdfChunksMeta = meta;
        }
      } catch (pdfErr) {
        console.warn('Could not fetch pdfChunks metadata:', pdfErr);
      }
      // Fetch adminConfig if super admin
      try {
        const configSnap = await firebase.database().ref('adminConfig').once('value');
        if (configSnap.val()) backup.adminConfig = configSnap.val();
      } catch (cfgErr) {
        console.warn('Could not fetch adminConfig:', cfgErr);
      }
      // Fetch subAdmins
      try {
        const saSnap = await firebase.database().ref('subAdmins').once('value');
        if (saSnap.val()) backup.subAdmins = saSnap.val();
      } catch (saErr) {
        console.warn('Could not fetch subAdmins:', saErr);
      }
    }
    const dateStr = new Date().toISOString().slice(0, 10);
    const dataStr = JSON.stringify(backup, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pyq-backup-' + dateStr + '.json';
    a.click();
    URL.revokeObjectURL(url);
    await showModal('Backup Complete', 'Full backup downloaded as pyq-backup-' + dateStr + '.json', false);
  } catch (err) {
    console.error('Full backup failed:', err);
    await showModal('Backup Error', 'Backup failed: ' + (err.message || err), false);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = origText || 'Full Backup'; }
  }
}

function autoBackupToLocalStorage() {
  try {
    var stored = localStorage.getItem('pyqAutoBackup');
    var history = stored ? JSON.parse(stored) : { backups: [] };
    if (!Array.isArray(history.backups)) history.backups = [];
    var entry = {
      timestamp: Date.now(),
      date: new Date().toISOString(),
      data: data || {}
    };
    history.backups.unshift(entry);
    // Keep only last 3 backups
    if (history.backups.length > 3) {
      history.backups = history.backups.slice(0, 3);
    }
    localStorage.setItem('pyqAutoBackup', JSON.stringify(history));
    // Update last backup time display
    var el = document.getElementById('lastBackupTime');
    if (el) el.textContent = 'Last auto-backup: ' + new Date().toLocaleTimeString();
  } catch (e) {
    console.warn('Auto-backup to localStorage failed:', e);
  }
}

function showBackupHistory() {
  try {
    var stored = localStorage.getItem('pyqAutoBackup');
    var history = stored ? JSON.parse(stored) : { backups: [] };
    if (!Array.isArray(history.backups) || history.backups.length === 0) {
      return '<p style="color:var(--muted); text-align:center; padding:16px;">No auto-backups found.</p>';
    }
    var html = '<div style="max-height:400px; overflow-y:auto;">';
    history.backups.forEach(function(b, i) {
      var d = new Date(b.timestamp);
      var sizeKB = Math.round(JSON.stringify(b.data).length / 1024);
      html += '<div style="display:flex; align-items:center; justify-content:space-between; padding:12px; border-bottom:1px solid var(--border); gap:12px;">';
      html += '<div>';
      html += '<strong>Backup #' + (i + 1) + '</strong><br>';
      html += '<span style="font-size:12px; color:var(--muted);">' + escapeHtml(d.toLocaleString()) + ' &bull; ' + sizeKB + ' KB</span>';
      html += '</div>';
      html += '<div style="display:flex; gap:8px;">';
      html += '<button class="btn" onclick="downloadAutoBackup(' + i + ')" style="font-size:12px; padding:4px 10px;">Download</button>';
      html += '<button class="btn" onclick="restoreAutoBackup(' + i + ')" style="font-size:12px; padding:4px 10px; background:var(--warning,#f59e0b); color:#fff;">Restore</button>';
      html += '</div>';
      html += '</div>';
    });
    html += '</div>';
    return html;
  } catch (e) {
    return '<p style="color:var(--danger,#ef4444); padding:16px;">Error reading backup history: ' + escapeHtml(String(e)) + '</p>';
  }
}

async function showBackupHistoryModal() {
  var content = showBackupHistory();
  await showHtmlModal('Auto-Backup History', content);
}

function downloadAutoBackup(index) {
  try {
    var stored = localStorage.getItem('pyqAutoBackup');
    var history = stored ? JSON.parse(stored) : { backups: [] };
    if (!history.backups[index]) return;
    var b = history.backups[index];
    var backup = {
      _backupMeta: {
        version: 1,
        timestamp: b.timestamp,
        date: b.date,
        source: 'auto-backup'
      },
      pyqData: b.data
    };
    var dataStr = JSON.stringify(backup, null, 2);
    var blob = new Blob([dataStr], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'pyq-autobackup-' + new Date(b.timestamp).toISOString().slice(0, 10) + '.json';
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    console.error('Download auto-backup failed:', e);
  }
}

async function restoreAutoBackup(index) {
  try {
    var stored = localStorage.getItem('pyqAutoBackup');
    var history = stored ? JSON.parse(stored) : { backups: [] };
    if (!history.backups[index]) return;
    await restoreFromBackup({ _backupMeta: { source: 'auto-backup', timestamp: history.backups[index].timestamp }, pyqData: history.backups[index].data });
  } catch (e) {
    console.error('Restore auto-backup failed:', e);
  }
}

async function restoreFromBackup(backupJson) {
  if (!isSuperAdmin) {
    await showModal('Access Denied', 'Only Main Super Admin can restore backups.', false);
    return;
  }
  // Validate structure
  if (!backupJson || typeof backupJson !== 'object') {
    await showModal('Error', 'Invalid backup: not a valid JSON object.', false);
    return;
  }
  if (!backupJson.pyqData || typeof backupJson.pyqData !== 'object' || Array.isArray(backupJson.pyqData)) {
    await showModal('Error', 'Invalid backup: missing or invalid pyqData.', false);
    return;
  }
  var meta = backupJson._backupMeta || {};
  var dateInfo = meta.date ? ' from ' + escapeHtml(String(meta.date)) : '';
  var confirmed = await showModal('Confirm Restore', 'Are you sure you want to restore this backup' + dateInfo + '? This will REPLACE all current data.', true);
  if (!confirmed) return;
  try {
    data = backupJson.pyqData;
    await saveData();
    await logActivity('RESTORE', 'system', 'Restored backup' + dateInfo + (meta.source ? ' (source: ' + meta.source + ')' : ''));
    buildAdminSection();
    await showModal('Restore Complete', 'Data has been restored and synced successfully.', false);
  } catch (err) {
    console.error('Restore failed:', err);
    await showModal('Restore Error', 'Restore failed: ' + (err.message || err), false);
  }
}

function handleRestoreFile(input) {
  if (!input.files || input.files.length === 0) return;
  var file = input.files[0];
  var reader = new FileReader();
  reader.onload = async function(e) {
    try {
      var parsed = JSON.parse(e.target.result);
      await restoreFromBackup(parsed);
    } catch (err) {
      await showModal('Error', 'Invalid JSON file: ' + (err.message || err), false);
    }
    input.value = '';
  };
  reader.readAsText(file);
}

async function importData() {
  if (!isSuperAdmin) {
    await showModal('Access Denied', 'Only Main Super Admin can import JSON.', false);
    return;
  }
  const fileInput = document.getElementById('importFile');
  if (!fileInput || !fileInput.files || fileInput.files.length === 0) {
    await showModal('Warning', 'Please choose a JSON file first.', false);
    return;
  }
  const file = fileInput.files[0];
  const reader = new FileReader();
  reader.onload = async function (e) {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        await showModal('Error', 'Invalid JSON structure. Expected an object.', false);
        return;
      }
      const merge = document.getElementById('mergeImport') && document.getElementById('mergeImport').checked;
      if (merge) {
        data = deepMerge(data, parsed);
      } else {
        data = parsed;
      }
      await saveData();
      await logActivity('IMPORT', 'system', `Imported JSON (${merge ? 'Merged' : 'Replaced'})`);
      buildAdminSection();
      await showModal('Success', 'Import successful and synced to Realtime Database.', false);
      fileInput.value = '';
      const fname = document.getElementById('file-name');
      if (fname) fname.textContent = 'Choose JSON';
    } catch (err) {
      console.error('Failed to import JSON', err);
      await showModal('Error', 'Invalid JSON file.', false);
    }
  };
  reader.onerror = async function () {
    await showModal('Error', 'Failed to read file.', false);
  };
  reader.readAsText(file);
}

// ============================================
// Notes Management (Branch -> Semester -> Note)
// ============================================

function buildNotesAdminSection(container) {
  ensureNotesBranches();
  const notesData = data.notes || {};
  const allowEdit = canAddOrEdit();
  const allowDelete = canDelete();
  let visibleBranchCount = 0;

  for (const branchName of cleanKeys(notesData)) {
    if (!canAccessBranch(branchName)) continue;
    visibleBranchCount++;

    const branchObj = notesData[branchName] || {};
    const branchDiv = document.createElement('div');
    branchDiv.className = 'branch';
    branchDiv.innerHTML = `
      <div class="branch-head" onclick="toggleNode(this)">
        <span class="toggler">${iconToggle}</span> ${escapeHtml(branchName)}
        <div class="action-bar" onclick="event.stopPropagation()">
          ${allowDelete ? `<button class="btn-icon" onclick="deleteBranch('${escapeJsAttr(branchName)}')" aria-label="Delete Branch" title="Delete Branch">${iconDelete}</button>` : ''}
        </div>
      </div>
      <div class="branch-body">
        <div class="body-inner">
        ${sortSemesters(cleanKeys(branchObj)).filter(sem => canAccessSemester(sem)).map(sem => {
          const uniqueId = safeId(`notes-${branchName}-${sem}`);
          const semObj = branchObj[sem] || {};
          return `
          <div class="semester">
            <div class="sem-head" onclick="toggleNode(this)">
              <span class="toggler">${iconToggle}</span> ${escapeHtml(sem)}
              <div class="action-bar" onclick="event.stopPropagation()">
                ${allowEdit ? `<button class="btn-icon edit" onclick="editNoteSemester('${escapeJsAttr(branchName)}', '${escapeJsAttr(sem)}')" aria-label="Edit">${iconEdit}</button>` : ''}
                ${allowDelete ? `<button class="btn-icon" onclick="deleteNoteSemester('${escapeJsAttr(branchName)}', '${escapeJsAttr(sem)}')" aria-label="Delete">${iconDelete}</button>` : ''}
              </div>
            </div>
            <div class="sem-body">
              <div class="body-inner">
              ${cleanKeys(semObj).map(subject => {
                const entry = semObj[subject];
                if (entry && typeof entry === 'object') {
                  // Subject Folder containing Modules
                  const modUniqueId = safeId(`notes-${branchName}-${sem}-${subject}`);
                  const modKeys = sortSemesters(cleanKeys(entry));
                  return `
                  <div class="subject-folder">
                    <div class="subject-folder-head" onclick="toggleNode(this)">
                      <span class="toggler">${iconToggle}</span>
                      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" style="color:var(--primary);flex-shrink:0;"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
                      <span style="font-weight:600;">${escapeHtml(subject)}</span>
                      <span class="module-count-badge">${modKeys.length} Module${modKeys.length === 1 ? '' : 's'}</span>
                      <div class="action-bar" onclick="event.stopPropagation()">
                        ${allowEdit ? `<button class="btn-icon edit" onclick="editNoteSubjectFolder('${escapeJsAttr(branchName)}', '${escapeJsAttr(sem)}', '${escapeJsAttr(subject)}')" aria-label="Rename Subject" title="Rename Subject">${iconEdit}</button>` : ''}
                        ${allowDelete ? `<button class="btn-icon" onclick="deleteNoteSubjectFolder('${escapeJsAttr(branchName)}', '${escapeJsAttr(sem)}', '${escapeJsAttr(subject)}')" aria-label="Delete Subject Folder" title="Delete Subject Folder">${iconDelete}</button>` : ''}
                      </div>
                    </div>
                    <div class="subject-folder-body">
                      <div class="body-inner">
                        ${modKeys.length === 0 ? '<p class="muted" style="font-size:12px; margin:6px 0;">No modules yet. Add Module 1, Module 2 below.</p>' : modKeys.map(modName => {
                          const link = entry[modName] || '#';
                          const isDataUrl = typeof link === 'string' && (link.startsWith('data:application/pdf') || link.startsWith('rtdb-pdf://'));
                          const isPdf = isDataUrl || (typeof link === 'string' && (link.includes('.pdf') || link.includes('firebasestorage.googleapis.com') || link.toLowerCase().includes('alt=media')));
                          const sizeText = isPdf ? getPdfSizeText(link) : '';
                          return `
                          <div style="display:flex; align-items:center; gap:8px; margin-bottom:8px;">
                            <a class="subject" href="javascript:void(0)" onclick="handleAdminModuleClick(event, '${escapeJsAttr(branchName)}', '${escapeJsAttr(sem)}', '${escapeJsAttr(subject)}', '${escapeJsAttr(modName)}')" style="margin:0; flex:1;" title="Click to view securely">
                              ${escapeHtml(modName)}
                              ${isPdf ? `<span class="badge-pdf">PDF</span>${sizeText ? `<span class="badge-size">${escapeHtml(sizeText)}</span>` : ''}` : '<span class="badge-drive">Link</span>'}
                            </a>
                            ${allowEdit ? `<button class="btn-icon edit" onclick="openEditSubjectModal('${escapeJsAttr(branchName)}', null, '${escapeJsAttr(sem)}', '${escapeJsAttr(subject)}', '${escapeJsAttr(modName)}')" aria-label="Edit Module" title="Edit Module">${iconEdit}</button>` : ''}
                            ${allowDelete ? `<button class="btn-icon" onclick="deleteNoteModule('${escapeJsAttr(branchName)}', '${escapeJsAttr(sem)}', '${escapeJsAttr(subject)}', '${escapeJsAttr(modName)}')" aria-label="Delete Module" title="Delete Module">${iconDelete}</button>` : ''}
                          </div>
                          `;
                        }).join('')}

                        ${allowEdit ? `
                        <!-- Add Module Box inside Subject Folder -->
                        <div class="admin-subject-box">
                          <div class="box-title">
                            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            Add Module to ${escapeHtml(subject)} (Link or PDF)
                          </div>
                          <div class="grid-inputs">
                            <input type="text" class="input" id="subName-${modUniqueId}" placeholder="Module Name (e.g. Module 1)">
                            <input type="text" class="input" id="subLink-${modUniqueId}" placeholder="Drive or Web Link">
                          </div>
                          <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                            <label class="file-upload-label" style="flex:1;">
                              <input type="file" id="subFile-${modUniqueId}" accept="application/pdf" style="display:none;" onchange="handleFileSelect('${modUniqueId}', this)">
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                              <span id="fileLabel-${modUniqueId}">Or Upload PDF File (Max 100 MB)</span>
                            </label>
                            <button class="btn primary" id="addBtn-${modUniqueId}" onclick="addNoteModuleWithMedia('${escapeJsAttr(branchName)}', '${escapeJsAttr(sem)}', '${escapeJsAttr(subject)}', '${modUniqueId}')">
                              ${iconAdd} Add Module
                            </button>
                          </div>
                          <div id="progressWrap-${modUniqueId}" class="upload-progress-wrap">
                            <div id="progressBar-${modUniqueId}" class="upload-progress-bar"></div>
                          </div>
                        </div>
                        ` : ''}
                      </div>
                    </div>
                  </div>
                  `;
                }

                // Single PDF / Link Subject directly
                const link = entry || '#';
                const isDataUrl = typeof link === 'string' && (link.startsWith('data:application/pdf') || link.startsWith('rtdb-pdf://'));
                const isPdf = isDataUrl || (typeof link === 'string' && (link.includes('.pdf') || link.includes('firebasestorage.googleapis.com') || link.toLowerCase().includes('alt=media')));
                const sizeText = isPdf ? getPdfSizeText(link) : '';
                return `
                <div style="display:flex; align-items:center; gap:8px; margin-bottom:8px;">
                  <a class="subject" href="javascript:void(0)" onclick="handleAdminNoteClick(event, '${escapeJsAttr(branchName)}', '${escapeJsAttr(sem)}', '${escapeJsAttr(subject)}')" style="margin:0; flex:1;" title="Click to view securely">
                    ${escapeHtml(subject)}
                    ${isPdf ? `<span class="badge-pdf">PDF</span>${sizeText ? `<span class="badge-size">${escapeHtml(sizeText)}</span>` : ''}` : '<span class="badge-drive">Link</span>'}
                  </a>
                  ${allowEdit ? `<button class="btn-icon edit" onclick="openEditSubjectModal('${escapeJsAttr(branchName)}', null, '${escapeJsAttr(sem)}', '${escapeJsAttr(subject)}')" aria-label="Edit" title="Edit">${iconEdit}</button>` : ''}
                  ${allowDelete ? `<button class="btn-icon" onclick="deleteNote('${escapeJsAttr(branchName)}', '${escapeJsAttr(sem)}', '${escapeJsAttr(subject)}')" aria-label="Delete" title="Delete">${iconDelete}</button>` : ''}
                </div>
              `;
              }).join('')}

              ${allowEdit ? `
              <!-- Option 1: Create Subject Folder (For Multiple Modules) -->
              <div class="admin-add-row" style="margin-bottom: 10px;">
                <input type="text" class="input" id="noteSubFolderInput-${uniqueId}" placeholder="1st Step: Subject Name for Modules (e.g. Mathematics)">
                <button class="btn primary" onclick="addNoteSubjectFolder('${escapeJsAttr(branchName)}', '${escapeJsAttr(sem)}', '${uniqueId}')">${iconAdd} Add Subject Folder</button>
              </div>

              <!-- Option 2: Add Single PDF/Link Subject Directly -->
              <div class="admin-subject-box">
                <div class="box-title">
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  Or Add Single PDF / Link Subject Directly
                </div>
                <div class="grid-inputs">
                  <input type="text" class="input" id="subName-${uniqueId}" placeholder="Subject Name">
                  <input type="text" class="input" id="subLink-${uniqueId}" placeholder="Drive or Web Link">
                </div>
                <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                  <label class="file-upload-label" style="flex:1;">
                    <input type="file" id="subFile-${uniqueId}" accept="application/pdf" style="display:none;" onchange="handleFileSelect('${uniqueId}', this)">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                    <span id="fileLabel-${uniqueId}">Or Upload PDF File (Max 100 MB)</span>
                  </label>
                  <button class="btn primary" id="addBtn-${uniqueId}" onclick="addNoteWithMedia('${escapeJsAttr(branchName)}', '${escapeJsAttr(sem)}', '${uniqueId}')">
                    ${iconAdd} Add Single Subject
                  </button>
                </div>
                <div id="progressWrap-${uniqueId}" class="upload-progress-wrap">
                  <div id="progressBar-${uniqueId}" class="upload-progress-bar"></div>
                </div>
              </div>
              ` : ''}

              </div>
            </div>
          </div>
          `;
        }).join('')}
        ${allowEdit ? `
        <div class="admin-add-row">
          <input type="text" class="input" id="noteSemInput-${safeId(branchName)}" placeholder="Enter semester (e.g. Semester 1)">
          <button class="btn primary" onclick="addNoteSemester('${escapeJsAttr(branchName)}')">${iconAdd} Add Sem</button>
        </div>
        ` : ''}
        </div>
      </div>
    `;
    container.appendChild(branchDiv);
  }

  if (visibleBranchCount === 0) {
    container.innerHTML = '<p class="muted" style="text-align:center; padding:32px;">Aapko Notes me kisi bhi branch ka access nahi diya gaya hai.</p>';
  }

  // Only Super Admin can add new Branches
  if (isSuperAdmin) {
    const newBranchRow = document.createElement('div');
    newBranchRow.className = 'admin-add-row';
    newBranchRow.style.marginTop = '24px';
    newBranchRow.style.paddingTop = '16px';
    newBranchRow.innerHTML = `
      <input type="text" class="input" id="newBranchInput" placeholder="Add new Branch (e.g. CSE, ECE, ME, Civil)">
      <button class="btn primary" onclick="addNewBranch()">${iconAdd} Add Branch</button>
    `;
    container.appendChild(newBranchRow);
  }
}

function handleAdminNoteClick(event, branch, sem, subject) {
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

async function addNoteWithMedia(branch, sem, uniqueId) {
  if (!(await checkPermissionOrAlert('add', 'notes', branch, sem))) return;
  const nameInput = document.getElementById(`subName-${uniqueId}`);
  const linkInput = document.getElementById(`subLink-${uniqueId}`);
  const fileInput = document.getElementById(`subFile-${uniqueId}`);
  const addBtn = document.getElementById(`addBtn-${uniqueId}`);
  const progressWrap = document.getElementById(`progressWrap-${uniqueId}`);
  const progressBar = document.getElementById(`progressBar-${uniqueId}`);

  const subject = nameInput ? nameInput.value.trim() : '';
  const link = linkInput ? linkInput.value.trim() : '';
  const file = fileInput && fileInput.files ? fileInput.files[0] : null;

  if (!subject) {
    await showModal('Missing Info', 'Please enter a Note / Subject Name.', false);
    return;
  }
  if (!link && !file) {
    await showModal('Missing Media', 'Please provide either a Drive/Web Link OR choose a PDF file to upload.', false);
    return;
  }
  if (link && !file && !isSafeUrl(link)) {
    await showModal('Invalid Link', 'Only valid http:// or https:// links are allowed.', false);
    return;
  }
  if (data.notes[branch][sem][subject]) {
    await showModal('Already Exists', `Note "${subject}" already exists in this semester.`, false);
    return;
  }

  let finalUrl = link;
  if (file) {
    if (file.size > MAX_PDF_SIZE_BYTES) {
      await showModal('PDF Size Limit', `File size (${formatFileSize(file.size)}) 100 MB se badi hai. Maximum 100 MB tak ki PDF upload kar sakte hain.`, false);
      return;
    }
    addBtn.disabled = true;
    try {
      finalUrl = await runUploadWithProgress(file, progressWrap, progressBar, addBtn);
    } catch (readErr) {
      addBtn.disabled = false;
      addBtn.innerHTML = `${iconAdd} Add Note`;
      if (progressWrap) progressWrap.style.display = 'none';
      await showModal('Upload Error', 'Failed to upload PDF file: ' + readErr.message, false);
      return;
    }
  }

  data.notes[branch][sem][subject] = finalUrl;
  await saveData();
  await logActivity('ADD', 'notes', `${branch} > ${sem} > ${subject} (${file ? 'PDF' : 'Link'})`);
  buildAdminSection();
}

async function deleteNote(branch, sem, subject) {
  if (!(await checkPermissionOrAlert('delete', 'notes', branch, sem))) return;
  const confirmed = await showModal('Delete Note', `Are you sure you want to delete note "${subject}"?`, false);
  if (confirmed) {
    const oldUrl = data.notes[branch][sem][subject];
    await cleanupRtdbPdfIfNeeded(oldUrl);
    delete data.notes[branch][sem][subject];
    await saveData();
    await logActivity('DELETE', 'notes', `${branch} > ${sem} > ${subject}`);
    buildAdminSection();
  }
}

async function addNoteSemester(branch) {
  if (!(await checkPermissionOrAlert('add', 'notes', branch, null))) return;
  const input = document.getElementById('noteSemInput-' + safeId(branch));
  const sem = input ? input.value.trim() : '';
  if (sem && !data.notes[branch][sem]) {
    data.notes[branch][sem] = { _init: true };
    input.value = '';
    await saveData();
    await logActivity('ADD', 'notes', `${branch} > Added Semester: ${sem}`);
    buildAdminSection();
  } else if (sem) {
    await showModal('Error', 'Semester already exists.', false);
  }
}

async function editNoteSemester(branch, oldSem) {
  if (!(await checkPermissionOrAlert('edit', 'notes', branch, oldSem))) return;
  const newSem = await showModal('Edit Semester', `Enter new semester:`, true, oldSem);
  if (newSem && newSem.trim() !== '' && newSem !== oldSem) {
    data.notes[branch][newSem.trim()] = data.notes[branch][oldSem];
    delete data.notes[branch][oldSem];
    await saveData();
    await logActivity('UPDATE', 'notes', `${branch} > Renamed Semester ${oldSem} to ${newSem.trim()}`);
    buildAdminSection();
  }
}

async function deleteNoteSemester(branch, sem) {
  if (!(await checkPermissionOrAlert('delete', 'notes', branch, sem))) return;
  const confirmed = await showModal('Delete Semester', `Are you sure you want to delete semester ${sem} and all its notes?`, false);
  if (confirmed) {
    const semObj = data.notes[branch][sem] || {};
    for (const sub in semObj) {
      if (semObj[sub] && typeof semObj[sub] === 'object') {
        for (const mod in semObj[sub]) {
          await cleanupRtdbPdfIfNeeded(semObj[sub][mod]);
        }
      } else {
        await cleanupRtdbPdfIfNeeded(semObj[sub]);
      }
    }
    delete data.notes[branch][sem];
    await saveData();
    await logActivity('DELETE', 'notes', `${branch} > Deleted Semester: ${sem}`);
    buildAdminSection();
  }
}

// Subject Folder & Module CRUD for Notes
async function addNoteSubjectFolder(branch, sem, uniqueId) {
  if (!(await checkPermissionOrAlert('add', 'notes', branch, sem))) return;
  const input = document.getElementById(`noteSubFolderInput-${uniqueId}`);
  const subjectName = input ? input.value.trim() : '';
  if (!subjectName) {
    await showModal('Missing Info', 'Please enter a Subject Name.', false);
    return;
  }
  if (!data.notes[branch][sem]) data.notes[branch][sem] = { _init: true };
  if (data.notes[branch][sem][subjectName]) {
    await showModal('Already Exists', `Subject "${subjectName}" already exists in this semester.`, false);
    return;
  }
  data.notes[branch][sem][subjectName] = { _init: true };
  if (input) input.value = '';
  await saveData();
  await logActivity('ADD', 'notes', `${branch} > ${sem} > Created Subject Folder: ${subjectName}`);
  buildAdminSection();
}

async function editNoteSubjectFolder(branch, sem, oldSubject) {
  if (!(await checkPermissionOrAlert('edit', 'notes', branch, sem))) return;
  const newSubject = await showModal('Rename Subject', 'Enter new Subject Name:', true, oldSubject);
  if (newSubject && newSubject.trim() !== '' && newSubject.trim() !== oldSubject) {
    const trimmed = newSubject.trim();
    if (data.notes[branch][sem][trimmed]) {
      await showModal('Already Exists', `Subject "${trimmed}" already exists.`, false);
      return;
    }
    data.notes[branch][sem][trimmed] = data.notes[branch][sem][oldSubject];
    delete data.notes[branch][sem][oldSubject];
    await saveData();
    await logActivity('UPDATE', 'notes', `${branch} > ${sem} > Renamed Subject Folder ${oldSubject} to ${trimmed}`);
    buildAdminSection();
  }
}

async function deleteNoteSubjectFolder(branch, sem, subject) {
  if (!(await checkPermissionOrAlert('delete', 'notes', branch, sem))) return;
  const confirmed = await showModal('Delete Subject Folder', `Are you sure you want to delete "${subject}" and all its modules?`, false);
  if (confirmed) {
    const folderObj = data.notes[branch][sem][subject] || {};
    for (const mod in folderObj) {
      await cleanupRtdbPdfIfNeeded(folderObj[mod]);
    }
    delete data.notes[branch][sem][subject];
    await saveData();
    await logActivity('DELETE', 'notes', `${branch} > ${sem} > Deleted Subject Folder: ${subject}`);
    buildAdminSection();
  }
}

function handleAdminModuleClick(event, branch, sem, subject, modName) {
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

async function addNoteModuleWithMedia(branch, sem, subject, uniqueId) {
  if (!(await checkPermissionOrAlert('add', 'notes', branch, sem))) return;
  const nameInput = document.getElementById(`subName-${uniqueId}`);
  const linkInput = document.getElementById(`subLink-${uniqueId}`);
  const fileInput = document.getElementById(`subFile-${uniqueId}`);
  const addBtn = document.getElementById(`addBtn-${uniqueId}`);
  const progressWrap = document.getElementById(`progressWrap-${uniqueId}`);
  const progressBar = document.getElementById(`progressBar-${uniqueId}`);

  const modName = nameInput ? nameInput.value.trim() : '';
  const link = linkInput ? linkInput.value.trim() : '';
  const file = fileInput && fileInput.files ? fileInput.files[0] : null;

  if (!modName) {
    await showModal('Missing Info', 'Please enter a Module Name (e.g. Module 1).', false);
    return;
  }
  if (!link && !file) {
    await showModal('Missing Media', 'Please provide either a Drive/Web Link OR choose a PDF file to upload.', false);
    return;
  }
  if (link && !file && !isSafeUrl(link)) {
    await showModal('Invalid Link', 'Only valid http:// or https:// links are allowed.', false);
    return;
  }
  if (data.notes[branch][sem][subject][modName]) {
    await showModal('Already Exists', `Module "${modName}" already exists in "${subject}".`, false);
    return;
  }

  let finalUrl = link;
  if (file) {
    if (file.size > MAX_PDF_SIZE_BYTES) {
      await showModal('PDF Size Limit', `File size (${formatFileSize(file.size)}) 100 MB se badi hai. Maximum 100 MB tak ki PDF upload kar sakte hain.`, false);
      return;
    }
    addBtn.disabled = true;
    try {
      finalUrl = await runUploadWithProgress(file, progressWrap, progressBar, addBtn);
    } catch (readErr) {
      addBtn.disabled = false;
      addBtn.innerHTML = `${iconAdd} Add Module`;
      if (progressWrap) progressWrap.style.display = 'none';
      await showModal('Upload Error', 'Failed to upload PDF file: ' + readErr.message, false);
      return;
    }
  }

  data.notes[branch][sem][subject][modName] = finalUrl;
  await saveData();
  await logActivity('ADD', 'notes', `${branch} > ${sem} > ${subject} > ${modName} (${file ? 'PDF' : 'Link'})`);
  buildAdminSection();
}

async function deleteNoteModule(branch, sem, subject, modName) {
  if (!(await checkPermissionOrAlert('delete', 'notes', branch, sem))) return;
  const confirmed = await showModal('Delete Module', `Are you sure you want to delete "${modName}" from "${subject}"?`, false);
  if (confirmed) {
    const oldUrl = data.notes[branch][sem][subject][modName];
    await cleanupRtdbPdfIfNeeded(oldUrl);
    delete data.notes[branch][sem][subject][modName];
    await saveData();
    await logActivity('DELETE', 'notes', `${branch} > ${sem} > ${subject} > ${modName}`);
    buildAdminSection();
  }
}

