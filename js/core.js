'use strict';


      /* ========================================================================
         1. KONFIGURATION & STATE
         ======================================================================== */
      const APP_VERSION = 'v1.1.44';
      const LS_KEYS = {
        clientId: 'mb_oauth_client_id',
        rootName: 'mb_root_folder_name',
        scope: 'mb_oauth_scope',
        theme: 'mb_theme_mode',
        pendingSaves: 'mb_pending_board_saves',
        demoMode: 'mb_demo_mode',
        demoData: 'mb_demo_data_v1',
        geminiKey: 'mb_gemini_api_key',
        lastFolderId: 'mb_last_folder_id',
        lastView: 'mb_last_view',
        lastQuickView: 'mb_last_quick_view',
        expandedFolders: 'mb_expanded_folders',
        sidebarScroll: 'mb_sidebar_scroll',
        cardFields: 'mb_card_fields',
        galleryCols: 'mb_gallery_cols',
        authToken: 'mb_oauth_token',
        hasConsented: 'mb_oauth_consented'
      };

      const DEFAULT_CARD_FIELDS = {
        title: true,
        note: true,
        tags: true,
        location: true,
        status: true,
        badges: true,
        date: true,
        actions: true
      };

      function loadCardFields() {
        try {
          const parsed = JSON.parse(localStorage.getItem(LS_KEYS.cardFields) || '{}');
          return { ...DEFAULT_CARD_FIELDS, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
        } catch (e) {
          return { ...DEFAULT_CARD_FIELDS };
        }
      }

      function saveCardFields() {
        try {
          localStorage.setItem(LS_KEYS.cardFields, JSON.stringify(state.cardFields));
        } catch (e) {}
      }

      function loadExpandedFolders() {
        try {
          const arr = JSON.parse(localStorage.getItem(LS_KEYS.expandedFolders) || '[]');
          return Array.isArray(arr) ? new Set(arr) : new Set();
        } catch (e) {
          return new Set();
        }
      }

      function saveExpandedFolders() {
        try {
          localStorage.setItem(LS_KEYS.expandedFolders, JSON.stringify(Array.from(state.expandedFolders)));
        } catch (e) {}
      }

      const CLIENT_SESSION_ID = 'sess-' + Math.random().toString(36).slice(2, 10);

      /**
       * Extracts Web Share Target and Bookmarklet parameters (?title=...&text=...&url=...&image=...&price=...)
       * on startup and removes them from the address bar so page reloads do not re-trigger the modal.
       */
      function extractPendingShareFromUrl() {
        const params = new URLSearchParams(window.location.search);
        let rawTitle = (params.get('title') || '').trim();
        const rawText = (params.get('text') || '').trim();
        const rawUrl = (params.get('url') || '').trim();
        const rawImage = (params.get('image') || '').trim();
        const rawPrice = (params.get('price') || '').trim();
        if (!rawTitle && !rawText && !rawUrl && !rawImage) return null;

        let resolvedUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
        if (!resolvedUrl && rawText) {
          const match = rawText.match(/https?:\/\/[^\s<>"']+/i);
          if (match) {
            resolvedUrl = match[0];
            if (!rawTitle) {
              rawTitle = rawText.replace(match[0], '').replace(/[\s\-–:|]+$/, '').trim();
            }
          }
        }

        const resolvedImage = /^https?:\/\//i.test(rawImage) ? rawImage : '';
        const parsedPrice = parseFloat(rawPrice.replace(',', '.'));
        const resolvedPrice = (!Number.isNaN(parsedPrice) && parsedPrice > 0) ? parsedPrice : 0;

        ['title', 'text', 'url', 'image', 'price'].forEach((k) => params.delete(k));
        const nextSearch = params.toString();
        const cleanUrl = window.location.pathname + (nextSearch ? `?${nextSearch}` : '') + window.location.hash;
        window.history.replaceState({}, document.title, cleanUrl);

        if (!resolvedUrl && !rawText && !resolvedImage) return null;
        return { url: resolvedUrl, title: rawTitle, text: rawText, image: resolvedImage, price: resolvedPrice };
      }

      const state = {
        pendingShare: extractPendingShareFromUrl(),
        mode: 'unauthenticated', // 'unauthenticated' | 'drive' | 'demo'
        accessToken: null,
        tokenExpiresAt: 0,
        tokenClient: null,
        rootFolderId: null,
        folders: [],             // Flache Liste: { id, name, parents: [] }
        expandedFolders: loadExpandedFolders(),
        activeFolderId: null,
        quickView: null,         // null | 'all' | 'shopping' | 'todos'
        activeView: 'gallery',   // 'gallery' | 'home' | 'canvas' | 'planning'
        galleryMode: 'grid',     // 'grid' | 'list'
        searchQuery: '',
        searchScope: 'folder',   // 'folder' | 'all'
        folderContents: {},      // folderId -> { board, boardFileId, modifiedTime, driveFiles: [] }
        objectUrls: new Map(),   // driveFileId -> blobObjectUrl
        dirtyFolders: new Set(),
        savingFolders: new Set(),
        resaveFolders: new Set(),
        saveTimers: {},
        selectedGalleryIds: new Set(),
        gallerySelectMode: false,
        galleryManualSort: false,
        editingItem: null,
        pendingConflict: null,
        canvasZoom: 1,
        canvasMobileEdit: false,
        canvasPanX: 0,
        canvasPanY: 0,
        canvasLocked: window.innerWidth < 640,
        canvasFullscreen: false,
        canvasFitMode: 'cover', // 'cover' | 'contain'
        canvasBg: 'default',    // 'default' | 'white' | 'dark'
        canvasShowGrid: true,
        selectedCanvasIds: new Set(),
        homeEditMode: false,
        homeActiveZoneId: null,
        eyedropperPickedHex: '#C59B6D',
        canvasSplitOpen: false,
        shopFilter: 'all',
        todoFilter: 'Alle',
        globalTags: ['Basteln', 'Material', 'Deko', 'Inspiration', 'Weihnachten', 'Dekoobjekt', 'Verpackung', 'Möbel', 'Tischdeko', 'Trockenblume', 'Streudeko', 'Karte', 'Ostern', 'Christbaum', 'Vase', 'Kuchen', 'Rezept', 'Winter', 'Dekobasis', 'Kerzenhalter', 'Outdoor', 'Kerze', 'Plätzchen', 'Sommer', 'Frühling', 'Herbst', 'Pflanzen'],
        tagsFileId: null,
        globalLocations: ['Kiste 1, Arbeitszimmer', 'Regal links, Keller', 'Wohnzimmer-Schrank', 'Dachboden'],
        locationsFileId: null,
        folderIcons: {},
        folderIconsFileId: null,
        boardTemplates: [],
        templatesFileId: null,
        folderOrder: {},
        folderOrderFileId: null,
        inventoryRootId: null,
        recipesRootId: null,
        activeTagFilters: new Set(),
        activeLocationFilters: new Set(),
        galleryFilters: {
          type: 'all',          // 'all' | 'image' | 'bookmark' | 'ref'
          shopStatus: 'all',    // 'all' | 'shopping' | 'idea' | 'ordered' | 'bought'
          canvasState: 'all',   // 'all' | 'visible' | 'hidden'
          priceMin: '',
          priceMax: '',
          tagMatchMode: 'all',  // 'all' | 'any'
          onlyWithoutTags: false,
          onlyWithoutLocation: false
        },
        cardFields: loadCardFields(),
        galleryCols: localStorage.getItem(LS_KEYS.galleryCols) || 'auto',
        editingItemTags: new Set(),
        editingItemLocation: '',
        gallerySort: 'default',
        gallerySortDir: 'desc',
        tagDropdownOpen: false,
        locationDropdownOpen: false,
        inventoryPickerSelected: new Set(),
        inventoryPickerFolderId: null
      };

      /* ========================================================================
         2. HILFSFUNKTIONEN
         ======================================================================== */
      function uid(prefix = 'id') {
        return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      }

      function getItemTimestamp(item) {
        if (!item) return 0;
        if (item.createdAt) {
          const t = Date.parse(item.createdAt);
          if (!Number.isNaN(t)) return t;
        }
        const idStr = String(item.id || '');
        const parts = idStr.split('-');
        if (parts.length >= 3 && /^[0-9a-z]{6,10}$/i.test(parts[1])) {
          const ts = parseInt(parts[1], 36);
          if (ts > 1577836800000 && ts < 4102444800000) return ts;
        }
        return 0;
      }

      function formatShortDate(ts) {
        if (!ts) return '';
        try {
          return new Date(ts).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
        } catch (e) {
          return '';
        }
      }

      function escapeHtml(str) {
        return String(str || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

      function renderMarkdown(rawText) {
        const src = String(rawText || '').replace(/\r\n?/g, '\n');
        if (!src.trim()) return '';

        const formatInline = (line) => {
          let s = escapeHtml(line);
          s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
          s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
          s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
          s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
          return s;
        };

        const lines = src.split('\n');
        const out = [];
        let inList = false;
        const closeList = () => {
          if (inList) { out.push('</ul>'); inList = false; }
        };

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) {
            closeList();
            continue;
          }
          const hMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
          if (hMatch) {
            closeList();
            const lvl = hMatch[1].length;
            out.push(`<div class="md-h md-h${lvl}">${formatInline(hMatch[2])}</div>`);
            continue;
          }
          const chkMatch = trimmed.match(/^[-*]\s+\[([ xX])\]\s+(.+)$/);
          if (chkMatch) {
            if (!inList) { out.push('<ul class="md-list">'); inList = true; }
            const done = chkMatch[1].toLowerCase() === 'x';
            out.push(`<li class="md-check ${done ? 'done' : ''}">${done ? '☑' : '☐'} ${formatInline(chkMatch[2])}</li>`);
            continue;
          }
          const liMatch = trimmed.match(/^[-*]\s+(.+)$/);
          if (liMatch) {
            if (!inList) { out.push('<ul class="md-list">'); inList = true; }
            out.push(`<li>${formatInline(liMatch[1])}</li>`);
            continue;
          }
          closeList();
          out.push(`<p>${formatInline(line)}</p>`);
        }
        closeList();
        return out.join('');
      }

      function createDefaultBoard(folderName = 'Projekt') {
        return {
          version: 1,
          folderType: 'project',
          projectHome: {
            enabled: true,
            eyebrow: 'Projekt-Konzept',
            title: folderName,
            lead: '',
            swatches: [],
            zoneRules: [],
            tips: []
          },
          budget: { limit: 0, currency: 'EUR', includeSubfolders: true },
          items: [],
          todos: []
        };
      }

      function getSettings() {
        return {
          clientId: localStorage.getItem(LS_KEYS.clientId) || '',
          rootName: localStorage.getItem(LS_KEYS.rootName) || 'Moodboards',
          scope: localStorage.getItem(LS_KEYS.scope) || 'https://www.googleapis.com/auth/drive.file',
          geminiKey: localStorage.getItem(LS_KEYS.geminiKey) || ''
        };
      }

      function showSyncStatus(text, show = true) {
        const el = document.getElementById('toastBox');
        if (!el) return;
        if (show && text) {
          el.textContent = text;
          el.classList.remove('hidden');
        } else {
          el.classList.add('hidden');
        }
      }

      function revokeAllObjectUrls() {
        for (const url of state.objectUrls.values()) {
          URL.revokeObjectURL(url);
        }
        state.objectUrls.clear();
      }

      function showUiDialog({ title = 'Hinweis', message = '', fields = [], showCancel = false, okText = 'OK' }) {
        return new Promise((resolve) => {
          const modal = document.getElementById('uiDialogModal');
          const titleEl = document.getElementById('uiDialogTitle');
          const msgEl = document.getElementById('uiDialogMessage');
          const fieldsEl = document.getElementById('uiDialogFields');
          const cancelBtn = document.getElementById('uiDialogCancelBtn');
          const okBtn = document.getElementById('uiDialogOkBtn');
          const closeBtn = document.getElementById('uiDialogCloseBtn');

          titleEl.textContent = title;
          msgEl.textContent = message;
          msgEl.style.display = message ? 'block' : 'none';
          cancelBtn.style.display = showCancel ? 'inline-flex' : 'none';
          okBtn.textContent = okText;

          fieldsEl.innerHTML = fields.map((f, idx) => `
            <div class="form-group">
              <label class="form-label" for="uiDlgField_${idx}">${escapeHtml(f.label || '')}</label>
              ${f.type === 'textarea'
                ? `<textarea id="uiDlgField_${idx}" class="form-control" rows="${f.rows || 4}" placeholder="${escapeHtml(f.placeholder || '')}" style="resize:vertical;">${escapeHtml(f.value ?? '')}</textarea>`
                : `<input id="uiDlgField_${idx}" class="form-control" type="${f.type || 'text'}" value="${escapeHtml(f.value ?? '')}" placeholder="${escapeHtml(f.placeholder || '')}" />`
              }
            </div>
          `).join('');

          function cleanup(result) {
            modal.classList.add('hidden');
            okBtn.removeEventListener('click', onOk);
            cancelBtn.removeEventListener('click', onCancel);
            closeBtn.removeEventListener('click', onCancel);
            document.removeEventListener('keydown', onKey);
            resolve(result);
          }

          function onOk() {
            if (fields.length > 0) {
              const values = {};
              for (let i = 0; i < fields.length; i++) {
                const inp = document.getElementById(`uiDlgField_${i}`);
                const val = inp.value;
                if (fields[i].required && !val.trim()) {
                  inp.focus();
                  return;
                }
                values[fields[i].key] = val;
              }
              cleanup(values);
            } else {
              cleanup(true);
            }
          }

          function onCancel() {
            cleanup(fields.length > 0 ? null : false);
          }

          function onKey(e) {
            if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
            else if (e.key === 'Enter' && document.activeElement && document.activeElement.tagName !== 'BUTTON' && document.activeElement.tagName !== 'TEXTAREA') {
              e.preventDefault();
              onOk();
            }
          }

          okBtn.addEventListener('click', onOk);
          cancelBtn.addEventListener('click', onCancel);
          closeBtn.addEventListener('click', onCancel);
          document.addEventListener('keydown', onKey);
          modal.classList.remove('hidden');

          const firstInput = document.getElementById('uiDlgField_0');
          if (firstInput) setTimeout(() => { firstInput.focus(); firstInput.select(); }, 30);
          else setTimeout(() => okBtn.focus(), 30);
        });
      }

      function uiAlert(message, title = 'Hinweis') {
        return showUiDialog({ title, message, showCancel: false, okText: 'OK' });
      }

      function uiConfirm(message, title = 'Bestätigung', okText = 'OK') {
        return showUiDialog({ title, message, showCancel: true, okText });
      }

      function uiPromptForm(title, fields, message = '') {
        return showUiDialog({ title, message, fields, showCancel: true, okText: 'Speichern' });
      }

      /* ========================================================================
         3. DEMO-MODUS ADAPTER (LOKAL OHNE GOOGLE LOGIN TESTBAR)
         ======================================================================== */
      const DemoAdapter = {
        load() {
          const raw = localStorage.getItem(LS_KEYS.demoData);
          if (raw) return JSON.parse(raw);
          const rootId = 'demo-root';
          const f1 = 'demo-xmas';
          const f2 = 'demo-table';
          const initial = {
            rootFolderId: rootId,
            folders: [
              { id: f1, name: 'Weihnachten 2026', parents: [rootId] },
              { id: f2, name: 'Esstisch & Tafel', parents: [f1] }
            ],
            boards: {
              [f1]: {
                ...createDefaultBoard('Weihnachten 2026'),
                items: [
                  {
                    id: 'demo-item-1',
                    type: 'bookmark',
                    url: 'https://example.com/skandi-kerzen',
                    previewImageUrl: '',
                    title: 'Beispiel-Bookmark: Stabkerzen Salbei',
                    note: 'Demo-Eintrag – füge oben Bilder oder eigene Bookmarks hinzu.',
                    tags: ['salbei', 'kerze', 'weihnachten']
                  }
                ]
              },
              [f2]: createDefaultBoard('Esstisch & Tafel')
            }
          };
          localStorage.setItem(LS_KEYS.demoData, JSON.stringify(initial));
          return initial;
        },
        save(data) {
          try {
            localStorage.setItem(LS_KEYS.demoData, JSON.stringify(data));
          } catch (err) {
            console.warn('DemoAdapter.save fehlgeschlagen:', err);
            if (typeof uiAlert === 'function') {
              uiAlert('Der lokale Demo-Speicher (ca. 5 MB) ist voll. Bitte lösche alte Demo-Bilder oder verbinde Google Drive.', 'Speicher voll');
            }
          }
        }
      };

      /* ========================================================================
         4. GOOGLE OAUTH & DRIVE REST API V3 ADAPTER
         ======================================================================== */
      const DriveAdapter = {
        async apiFetch(url, options = {}) {
          if (!state.accessToken) {
            const err = new Error('Kein Access Token');
            err.status = 401;
            throw err;
          }
          const headers = new Headers(options.headers || {});
          headers.set('Authorization', `Bearer ${state.accessToken}`);
          const res = await fetch(url, { ...options, headers });
          if (res.status === 401) {
            handleTokenExpired();
            const err = new Error('Sitzung abgelaufen (401)');
            err.status = 401;
            throw err;
          }
          if (!res.ok) {
            const txt = await res.text();
            const err = new Error(`Drive API Fehler (${res.status}): ${txt}`);
            err.status = res.status;
            throw err;
          }
          return res;
        },

        async findFolderByPath(segments) {
          let parentId = 'root';
          for (const seg of segments) {
            const escapedSeg = seg.replace(/'/g, "\\'");
            const q = encodeURIComponent(`name='${escapedSeg}' and mimeType='application/vnd.google-apps.folder' and trashed=false and '${parentId}' in parents`);
            const res = await this.apiFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`);
            const data = await res.json();
            if (!data.files || data.files.length === 0) return null;
            parentId = data.files[0].id;
          }
          return parentId;
        },

        async ensureRootFolder(rootName) {
          const segments = String(rootName || 'Moodboards').split('/').map((s) => s.trim()).filter(Boolean);
          if (segments.length > 1) {
            let parentId = 'root';
            for (const seg of segments) {
              const escapedSeg = seg.replace(/'/g, "\\'");
              const q = encodeURIComponent(`name='${escapedSeg}' and mimeType='application/vnd.google-apps.folder' and trashed=false and '${parentId}' in parents`);
              const res = await this.apiFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`);
              const data = await res.json();
              if (data.files && data.files.length > 0) {
                parentId = data.files[0].id;
              } else {
                const created = await this.createFolder(parentId, seg);
                parentId = created.id;
              }
            }
            return parentId;
          }

          const targetName = segments[0] || 'Moodboards';
          if (targetName === 'Moodboards') {
            const movedId = await this.findFolderByPath(['Vibe Coding', 'Moodboard', 'Moodboards']);
            if (movedId) return movedId;
          }

          const escaped = targetName.replace(/'/g, "\\'");
          const qAny = encodeURIComponent(`name='${escaped}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
          const resAny = await this.apiFetch(`https://www.googleapis.com/drive/v3/files?q=${qAny}&orderBy=createdTime&fields=files(id,name)`);
          const dataAny = await resAny.json();
          if (dataAny.files && dataAny.files.length > 0) return dataAny.files[0].id;

          const created = await this.createFolder('root', targetName);
          return created.id;
        },

        async createFolder(parentId, name) {
          const res = await this.apiFetch('https://www.googleapis.com/drive/v3/files?fields=id,name,parents', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name,
              mimeType: 'application/vnd.google-apps.folder',
              parents: [parentId]
            })
          });
          return res.json();
        },

        async renameFile(fileId, name) {
          const res = await this.apiFetch(`https://www.googleapis.com/drive/v3/files/${fileId}?fields=id,name`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name })
          });
          return res.json();
        },

        async moveFile(fileId, oldParentId, newParentId) {
          const params = new URLSearchParams({
            addParents: newParentId,
            removeParents: oldParentId,
            fields: 'id,name,parents'
          });
          const res = await this.apiFetch(`https://www.googleapis.com/drive/v3/files/${fileId}?${params.toString()}`, {
            method: 'PATCH'
          });
          return res.json();
        },

        async trashFile(fileId) {
          await this.apiFetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ trashed: true })
          });
        },

        async listAllSubfolders(rootId) {
          // Lädt rekursiv alle Ordner unterhalb von rootId ebenenweise parallel
          const all = [];
          let level = [rootId];
          while (level.length > 0) {
            const levelResults = await Promise.all(level.map(async (parentId) => {
              const q = encodeURIComponent(`'${parentId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`);
              const res = await this.apiFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=100&fields=files(id,name,parents)&orderBy=name`);
              const data = await res.json();
              return data.files || [];
            }));
            const nextLevel = [];
            for (const files of levelResults) {
              for (const f of files) {
                all.push(f);
                nextLevel.push(f.id);
              }
            }
            level = nextLevel;
          }
          return all;
        },

        async listFolderFiles(folderId) {
          const q = encodeURIComponent(`'${folderId}' in parents and mimeType!='application/vnd.google-apps.folder' and trashed=false`);
          const res = await this.apiFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=200&fields=files(id,name,mimeType,modifiedTime,webViewLink,size,thumbnailLink)`);
          const data = await res.json();
          return data.files || [];
        },

        async downloadJson(fileId) {
          const res = await this.apiFetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`);
          return res.json();
        },

        async getFileMeta(fileId) {
          const res = await this.apiFetch(`https://www.googleapis.com/drive/v3/files/${fileId}?fields=id,modifiedTime`);
          return res.json();
        },

        inflightBlobs: new Map(),

        async fetchBlobUrl(fileId) {
          if (state.objectUrls.has(fileId)) return state.objectUrls.get(fileId);
          if (this.inflightBlobs.has(fileId)) return this.inflightBlobs.get(fileId);
          const p = (async () => {
            try {
              const res = await this.apiFetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`);
              const blob = await res.blob();
              const url = URL.createObjectURL(blob);
              state.objectUrls.set(fileId, url);
              return url;
            } finally {
              this.inflightBlobs.delete(fileId);
            }
          })();
          this.inflightBlobs.set(fileId, p);
          return p;
        },

        async uploadMultipart(folderId, filename, mimeType, bodyBlob, existingFileId = null) {
          const metadata = existingFileId ? { name: filename } : { name: filename, parents: [folderId] };
          const form = new FormData();
          form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
          form.append('file', bodyBlob);

          const endpoint = existingFileId
            ? `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart&fields=id,name,modifiedTime,mimeType,webViewLink`
            : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,mimeType,webViewLink`;

          const res = await this.apiFetch(endpoint, {
            method: existingFileId ? 'PATCH' : 'POST',
            body: form
          });
          return res.json();
        },

        async createGoogleDoc(folderId, title) {
          const res = await this.apiFetch('https://www.googleapis.com/drive/v3/files?fields=id,name,mimeType,webViewLink,modifiedTime', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: title,
              mimeType: 'application/vnd.google-apps.document',
              parents: [folderId]
            })
          });
          return res.json();
        }
      };

      /* ========================================================================
         5. AUTHENTIFIZIERUNG & 401-OFFLINE-PUFFER
         ======================================================================== */
      function saveAuthToken(accessToken, expiresAt, scope) {
        try {
          localStorage.setItem(LS_KEYS.authToken, JSON.stringify({ accessToken, expiresAt, scope }));
          localStorage.setItem(LS_KEYS.hasConsented, '1');
        } catch (e) {}
      }

      function clearAuthToken() {
        localStorage.removeItem(LS_KEYS.authToken);
      }

      function restoreAuthSession() {
        if (localStorage.getItem(LS_KEYS.demoMode) === '1') return false;
        const { clientId, scope } = getSettings();
        if (!clientId) return false;
        try {
          const raw = localStorage.getItem(LS_KEYS.authToken);
          if (!raw) return false;
          const parsed = JSON.parse(raw);
          if (!parsed || !parsed.accessToken || parsed.scope !== scope) return false;
          if (Number(parsed.expiresAt || 0) <= Date.now() + 60000) {
            clearAuthToken();
            return false;
          }
          state.accessToken = parsed.accessToken;
          state.tokenExpiresAt = Number(parsed.expiresAt);
          state.mode = 'drive';
          updateAuthUI();
          renderSidebar();
          (async () => {
            await flushPendingLocalSaves();
            await loadDriveWorkspace();
          })();
          return true;
        } catch (e) {
          clearAuthToken();
          return false;
        }
      }

      function initAuthClient() {
        const { clientId, scope } = getSettings();
        if (!clientId || !window.google || !google.accounts || !google.accounts.oauth2) return false;
        state.tokenClient = google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope,
          callback: async (tokenResponse) => {
            if (tokenResponse.error) {
              await uiAlert('Google Login fehlgeschlagen: ' + tokenResponse.error, 'Fehler');
              return;
            }
            state.accessToken = tokenResponse.access_token;
            state.tokenExpiresAt = Date.now() + (Number(tokenResponse.expires_in || 3600) * 1000);
            state.mode = 'drive';
            saveAuthToken(state.accessToken, state.tokenExpiresAt, scope);
            localStorage.removeItem(LS_KEYS.demoMode);
            document.getElementById('tokenExpiredBanner').classList.add('hidden');
            document.getElementById('demoBanner').classList.add('hidden');
            updateAuthUI();
            await flushPendingLocalSaves();
            await loadDriveWorkspace();
          }
        });
        return true;
      }

      function requestGoogleSignIn() {
        const { clientId } = getSettings();
        if (!clientId) {
          openModal('settingsModal');
          return;
        }
        if (!state.tokenClient && !initAuthClient()) {
          uiAlert('Google Identity Services Script wird noch geladen oder ist offline. Bitte kurz warten.');
          return;
        }
        const hasConsented = localStorage.getItem(LS_KEYS.hasConsented) === '1';
        state.tokenClient.requestAccessToken({ prompt: (state.accessToken || hasConsented) ? '' : 'consent' });
      }

      function handleTokenExpired() {
        state.accessToken = null;
        clearAuthToken();
        document.getElementById('tokenExpiredBanner').classList.remove('hidden');
        updateAuthUI();
      }

      function bufferBoardLocally(folderId, board) {
        const pending = JSON.parse(localStorage.getItem(LS_KEYS.pendingSaves) || '{}');
        pending[folderId] = { savedAt: Date.now(), board };
        localStorage.setItem(LS_KEYS.pendingSaves, JSON.stringify(pending));
      }

      async function flushPendingLocalSaves() {
        const pending = JSON.parse(localStorage.getItem(LS_KEYS.pendingSaves) || '{}');
        const folderIds = Object.keys(pending);
        if (folderIds.length === 0) return;
        showSyncStatus('Speichere gepufferte Änderungen nach Google Drive…', true);
        for (const fId of folderIds) {
          try {
            const files = await DriveAdapter.listFolderFiles(fId);
            const boardFile = files.find((f) => f.name === 'board.json');
            const blob = new Blob([JSON.stringify(pending[fId].board, null, 2)], { type: 'application/json' });
            await DriveAdapter.uploadMultipart(fId, 'board.json', 'application/json', blob, boardFile ? boardFile.id : null);
            delete pending[fId];
          } catch (e) {
            console.warn('Puffer-Sync fehlgeschlagen für', fId, e);
          }
        }
        localStorage.setItem(LS_KEYS.pendingSaves, JSON.stringify(pending));
        showSyncStatus('', false);
      }

      function updateAuthUI() {
        const statusEl = document.getElementById('authStatusText');
        const btn = document.getElementById('authActionBtn');
        if (state.mode === 'drive' && state.accessToken) {
          statusEl.innerHTML = '<span style="color:var(--accent-sage-dark);">●</span> Drive verbunden';
          btn.textContent = 'Aktualisieren';
        } else if (state.mode === 'demo') {
          statusEl.innerHTML = '<span style="color:var(--accent-oak);">●</span> Demo-Modus';
          btn.textContent = 'Verbinden';
        } else {
          statusEl.innerHTML = '<span style="color:var(--text-muted);">●</span> Getrennt';
          btn.textContent = 'Verbinden';
        }
      }

      /* ========================================================================
         6. WORKSPACE & ORDNER LADEN + SPEICHERN (MIT KONFLIKTSCHUTZ)
         ======================================================================== */
      async function loadRootMetadataDrive() {
        if (!state.rootFolderId || state.mode !== 'drive') return;
        try {
          const files = await DriveAdapter.listFolderFiles(state.rootFolderId);
          const tagFile = files.find((f) => f.name === 'tags.json');
          const locFile = files.find((f) => f.name === 'locations.json');
          const iconFile = files.find((f) => f.name === 'folder_icons.json');
          const tplFile = files.find((f) => f.name === 'templates.json');
          const orderFile = files.find((f) => f.name === 'folder_order.json');

          await Promise.all([
            (async () => {
              if (tagFile) {
                state.tagsFileId = tagFile.id;
                const data = await DriveAdapter.downloadJson(tagFile.id);
                if (Array.isArray(data.tags)) state.globalTags = data.tags;
              } else {
                await saveGlobalTags();
              }
            })(),
            (async () => {
              if (locFile) {
                state.locationsFileId = locFile.id;
                const data = await DriveAdapter.downloadJson(locFile.id);
                if (Array.isArray(data.locations)) state.globalLocations = data.locations;
              } else {
                await saveGlobalLocations();
              }
            })(),
            (async () => {
              if (iconFile) {
                state.folderIconsFileId = iconFile.id;
                const data = await DriveAdapter.downloadJson(iconFile.id);
                if (data && typeof data.icons === 'object' && data.icons) state.folderIcons = data.icons;
              }
            })(),
            (async () => {
              if (tplFile) {
                state.templatesFileId = tplFile.id;
                const data = await DriveAdapter.downloadJson(tplFile.id);
                if (Array.isArray(data.templates)) state.boardTemplates = data.templates;
              }
            })(),
            (async () => {
              if (orderFile) {
                state.folderOrderFileId = orderFile.id;
                const data = await DriveAdapter.downloadJson(orderFile.id);
                if (data && typeof data.order === 'object' && data.order) state.folderOrder = data.order;
              }
            })()
          ]);
        } catch (e) {
          console.warn('Root-Metadaten konnten nicht geladen werden:', e);
        }
      }

      async function saveFolderOrder() {
        if (state.mode === 'demo') {
          const demo = DemoAdapter.load();
          demo.folderOrder = state.folderOrder;
          DemoAdapter.save(demo);
          return;
        }
        if (state.mode !== 'drive' || !state.rootFolderId || !state.accessToken) return;
        try {
          const blob = new Blob([JSON.stringify({ order: state.folderOrder }, null, 2)], { type: 'application/json' });
          const saved = await DriveAdapter.uploadMultipart(state.rootFolderId, 'folder_order.json', 'application/json', blob, state.folderOrderFileId);
          state.folderOrderFileId = saved.id;
        } catch (e) {
          console.warn('folder_order.json konnte nicht gespeichert werden:', e);
        }
      }

      async function saveBoardTemplates() {
        if (state.mode === 'demo') {
          const demo = DemoAdapter.load();
          demo.boardTemplates = state.boardTemplates;
          DemoAdapter.save(demo);
          return;
        }
        if (state.mode !== 'drive' || !state.rootFolderId || !state.accessToken) return;
        try {
          const blob = new Blob([JSON.stringify({ templates: state.boardTemplates }, null, 2)], { type: 'application/json' });
          const saved = await DriveAdapter.uploadMultipart(state.rootFolderId, 'templates.json', 'application/json', blob, state.templatesFileId);
          state.templatesFileId = saved.id;
        } catch (e) {
          console.warn('templates.json konnte nicht gespeichert werden:', e);
        }
      }

      async function saveFolderIcons() {
        if (state.mode === 'demo') {
          const demo = DemoAdapter.load();
          demo.folderIcons = state.folderIcons;
          DemoAdapter.save(demo);
          return;
        }
        if (state.mode !== 'drive' || !state.rootFolderId || !state.accessToken) return;
        try {
          const blob = new Blob([JSON.stringify({ icons: state.folderIcons }, null, 2)], { type: 'application/json' });
          const saved = await DriveAdapter.uploadMultipart(state.rootFolderId, 'folder_icons.json', 'application/json', blob, state.folderIconsFileId);
          state.folderIconsFileId = saved.id;
        } catch (e) {
          console.warn('folder_icons.json konnte nicht gespeichert werden:', e);
        }
      }

      function getFolderIcon(folderId) {
        if (state.folderIcons && state.folderIcons[folderId]) return state.folderIcons[folderId];
        if (isInventoryFolder(folderId)) return '📦';
        if (isRecipesFolder(folderId)) return '🍳';
        return '📁';
      }

      async function saveGlobalLocations() {
        if (state.mode === 'demo') {
          const demo = DemoAdapter.load();
          demo.globalLocations = state.globalLocations;
          DemoAdapter.save(demo);
          return;
        }
        if (state.mode !== 'drive' || !state.rootFolderId || !state.accessToken) return;
        try {
          const blob = new Blob([JSON.stringify({ locations: state.globalLocations }, null, 2)], { type: 'application/json' });
          const saved = await DriveAdapter.uploadMultipart(state.rootFolderId, 'locations.json', 'application/json', blob, state.locationsFileId);
          state.locationsFileId = saved.id;
        } catch (e) {
          console.warn('locations.json konnte nicht gespeichert werden:', e);
        }
      }

      function renderGlobalLocationsManager() {
        const listEl = document.getElementById('globalLocationsList');
        if (!listEl) return;
        if (state.globalLocations.length === 0) {
          listEl.innerHTML = '<span style="font-size:0.84rem; color:var(--text-muted);">Noch keine Lagerorte angelegt.</span>';
          return;
        }
        listEl.innerHTML = state.globalLocations.map((loc, idx) => `
          <span class="meta-pill" style="padding-right:6px;">
            <span>📍 ${escapeHtml(loc)}</span>
            <button class="btn-icon" data-del-gloc="${idx}" type="button" style="width:20px; height:20px; font-size:0.7rem;" title="Lagerort löschen">✕</button>
          </span>
        `).join('');
        listEl.querySelectorAll('[data-del-gloc]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const idx = Number(btn.getAttribute('data-del-gloc'));
            const removed = state.globalLocations[idx];
            state.globalLocations.splice(idx, 1);
            state.activeLocationFilters.delete(removed);
            renderGlobalLocationsManager();
            await saveGlobalLocations();
            renderMainView();
          });
        });
      }

      function openLocationsManagerModal() {
        renderGlobalLocationsManager();
        openModal('locationsManagerModal');
      }

      function isInventoryFolder(folderId) {
        if (!folderId || !state.inventoryRootId) return false;
        let currId = folderId;
        const visited = new Set();
        while (currId && !visited.has(currId)) {
          if (currId === state.inventoryRootId) return true;
          visited.add(currId);
          const f = state.folders.find((x) => x.id === currId);
          currId = f && f.parents ? f.parents[0] : null;
        }
        return false;
      }

      function getInventoryFolders() {
        if (!state.inventoryRootId) return [];
        return state.folders.filter((f) => isInventoryFolder(f.id));
      }

      function isRecipesFolder(folderId) {
        if (!folderId || !state.recipesRootId) return false;
        let currId = folderId;
        const visited = new Set();
        while (currId && !visited.has(currId)) {
          if (currId === state.recipesRootId) return true;
          visited.add(currId);
          const f = state.folders.find((x) => x.id === currId);
          currId = f && f.parents ? f.parents[0] : null;
        }
        return false;
      }

      function getRecipesFolders() {
        if (!state.recipesRootId) return [];
        return state.folders.filter((f) => isRecipesFolder(f.id));
      }

      function resolveBoardItem(item, sourceFolderId = null) {
        if (!item) return null;
        if (item.type !== 'ref') {
          return {
            ...item,
            isRef: false,
            isMissingRef: false,
            targetItem: item,
            targetFolderId: sourceFolderId || state.activeFolderId,
            refItem: null
          };
        }
        let resolvedFolderId = item.refFolderId;
        const invContent = state.folderContents[resolvedFolderId];
        let orig = invContent ? (invContent.board.items || []).find((i) => i.id === item.refItemId) : null;
        if (!orig) {
          for (const invF of [...getInventoryFolders(), ...getRecipesFolders()]) {
            const fc = state.folderContents[invF.id];
            const found = fc ? (fc.board.items || []).find((i) => i.id === item.refItemId) : null;
            if (found) {
              orig = found;
              resolvedFolderId = invF.id;
              break;
            }
          }
        }
        if (!orig) {
          return {
            ...item,
            type: 'bookmark',
            isRef: true,
            isMissingRef: true,
            title: item.title || '⚠️ Fehlendes Inventory-Element',
            note: 'Das Original im Inventory wurde gelöscht oder verschoben.',
            tags: item.tags || [],
            location: '',
            targetItem: null,
            targetFolderId: item.refFolderId,
            refItem: item
          };
        }
        const origPrice = orig.shopping && orig.shopping.price ? Number(orig.shopping.price) : 0;
        const refShop = item.shopping || { enabled: false, price: origPrice, quantity: 1, status: 'idea' };
        const mergedPrice = (refShop.price !== undefined && refShop.price !== null && refShop.price !== '' && Number(refShop.price) > 0)
          ? Number(refShop.price)
          : origPrice;
        return {
          ...orig,
          id: item.id,
          canvas: item.canvas,
          canvasHidden: item.canvasHidden,
          shopping: {
            enabled: !!refShop.enabled,
            price: mergedPrice,
            quantity: Math.max(1, Number(refShop.quantity) || 1),
            status: refShop.status || 'idea'
          },
          isRef: true,
          isMissingRef: false,
          refFolderId: resolvedFolderId,
          refItemId: item.refItemId,
          targetItem: orig,
          targetFolderId: resolvedFolderId,
          refItem: item
        };
      }

      async function preloadReferencedInventoryFolders(board) {
        if (!board || !Array.isArray(board.items)) return;
        const refs = board.items.filter((it) => it.type === 'ref' && it.refFolderId);
        const needed = Array.from(new Set(
          refs.filter((it) => !state.folderContents[it.refFolderId]).map((it) => it.refFolderId)
        ));
        if (needed.length > 0 && typeof ensureFoldersLoaded === 'function') {
          await ensureFoldersLoaded(needed);
        }
        const hasMissing = refs.some((it) => {
          const fc = state.folderContents[it.refFolderId];
          return !fc || !(fc.board.items || []).some((x) => x.id === it.refItemId);
        });
        if (hasMissing && typeof ensureFoldersLoaded === 'function') {
          const allRefs = [...getInventoryFolders(), ...getRecipesFolders()].map((f) => f.id).filter((id) => !state.folderContents[id]);
          if (allRefs.length > 0) await ensureFoldersLoaded(allRefs);
        }
      }

      async function saveGlobalTags() {
        if (state.mode === 'demo') {
          const demo = DemoAdapter.load();
          demo.globalTags = state.globalTags;
          DemoAdapter.save(demo);
          return;
        }
        if (state.mode !== 'drive' || !state.rootFolderId || !state.accessToken) return;
        try {
          const blob = new Blob([JSON.stringify({ tags: state.globalTags }, null, 2)], { type: 'application/json' });
          const saved = await DriveAdapter.uploadMultipart(state.rootFolderId, 'tags.json', 'application/json', blob, state.tagsFileId);
          state.tagsFileId = saved.id;
        } catch (e) {
          console.warn('tags.json konnte nicht gespeichert werden:', e);
        }
      }

      function renderGlobalTagsManager() {
        const listEl = document.getElementById('globalTagsList');
        if (state.globalTags.length === 0) {
          listEl.innerHTML = '<span style="font-size:0.84rem; color:var(--text-muted);">Noch keine Tags angelegt.</span>';
          return;
        }
        listEl.innerHTML = state.globalTags.map((tag, idx) => `
          <span class="meta-pill" style="padding-right:6px;">
            <span>#${escapeHtml(tag)}</span>
            <button class="btn-icon" data-del-gtag="${idx}" type="button" style="width:20px; height:20px; font-size:0.7rem;" title="Tag löschen">✕</button>
          </span>
        `).join('');
        listEl.querySelectorAll('[data-del-gtag]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const idx = Number(btn.getAttribute('data-del-gtag'));
            const removed = state.globalTags[idx];
            state.globalTags.splice(idx, 1);
            state.activeTagFilters.delete(removed);
            renderGlobalTagsManager();
            await saveGlobalTags();
            renderMainView();
          });
        });
      }

      function openTagsManagerModal() {
        renderGlobalTagsManager();
        openModal('tagsManagerModal');
      }

      function saveNavState() {
        if (state.activeFolderId) localStorage.setItem(LS_KEYS.lastFolderId, state.activeFolderId);
        localStorage.setItem(LS_KEYS.lastView, state.activeView || 'gallery');
        localStorage.setItem(LS_KEYS.lastQuickView, state.quickView || '');
      }

      async function loadDriveWorkspace() {
        showSyncStatus('Lade Ordnerstruktur aus Google Drive…', true);
        try {
          const { rootName } = getSettings();
          state.rootFolderId = await DriveAdapter.ensureRootFolder(rootName);
          const [, loadedFolders] = await Promise.all([
            loadRootMetadataDrive(),
            DriveAdapter.listAllSubfolders(state.rootFolderId)
          ]);
          state.folders = loadedFolders;
          state.expandedFolders.add(state.rootFolderId);

          let invFolder = state.folders.find((f) => f.name === '_Inventory' && (f.parents || []).includes(state.rootFolderId));
          let recFolder = state.folders.find((f) => f.name === '_Recipes' && (f.parents || []).includes(state.rootFolderId));
          const missingSystem = [];
          if (!invFolder) {
            missingSystem.push(DriveAdapter.createFolder(state.rootFolderId, '_Inventory').then((f) => { invFolder = f; state.folders.push(f); }));
          }
          if (!recFolder) {
            missingSystem.push(DriveAdapter.createFolder(state.rootFolderId, '_Recipes').then((f) => { recFolder = f; state.folders.push(f); }));
          }
          if (missingSystem.length > 0) await Promise.all(missingSystem);
          state.inventoryRootId = invFolder.id;
          state.recipesRootId = recFolder.id;

          const savedFolderId = localStorage.getItem(LS_KEYS.lastFolderId);
          const savedView = localStorage.getItem(LS_KEYS.lastView);
          const savedQuick = localStorage.getItem(LS_KEYS.lastQuickView) || null;
          if (savedView) state.activeView = savedView;

          if (savedFolderId && state.folders.some((f) => f.id === savedFolderId)) {
            state.activeFolderId = savedFolderId;
          } else if (!state.activeFolderId || !state.folders.some((f) => f.id === state.activeFolderId)) {
            state.activeFolderId = state.folders.length > 0 ? state.folders[0].id : null;
          }

          // Elternordner im Baum automatisch mit ausklappen
          let curr = state.folders.find((f) => f.id === state.activeFolderId);
          while (curr && curr.parents && curr.parents[0]) {
            state.expandedFolders.add(curr.parents[0]);
            curr = state.folders.find((f) => f.id === curr.parents[0]);
          }

          if (savedQuick) {
            state.quickView = savedQuick;
            renderSidebar();
            renderMainView();
          } else {
            renderSidebar();
            if (state.activeFolderId) {
              await openFolder(state.activeFolderId);
            } else {
              renderMainView();
            }
          }
        } catch (err) {
          console.error(err);
          await uiAlert(err.message, 'Fehler');
        } finally {
          showSyncStatus('', false);
        }
      }

      function startDemoMode() {
        state.mode = 'demo';
        localStorage.setItem(LS_KEYS.demoMode, '1');
        document.getElementById('demoBanner').classList.remove('hidden');
        document.getElementById('tokenExpiredBanner').classList.add('hidden');
        const demo = DemoAdapter.load();
        if (Array.isArray(demo.globalTags)) state.globalTags = demo.globalTags;
        if (Array.isArray(demo.globalLocations)) state.globalLocations = demo.globalLocations;
        state.folderIcons = (demo.folderIcons && typeof demo.folderIcons === 'object') ? demo.folderIcons : {};
        state.boardTemplates = Array.isArray(demo.boardTemplates) ? demo.boardTemplates : [];
        state.folderOrder = (demo.folderOrder && typeof demo.folderOrder === 'object') ? demo.folderOrder : {};
        state.rootFolderId = demo.rootFolderId;
        state.folders = demo.folders;
        let invFolder = state.folders.find((f) => f.name === '_Inventory' && (f.parents || []).includes(state.rootFolderId));
        if (!invFolder) {
          invFolder = { id: 'demo-inventory', name: '_Inventory', parents: [state.rootFolderId] };
          state.folders.push(invFolder);
          demo.boards[invFolder.id] = createDefaultBoard('Inventar');
          DemoAdapter.save(demo);
        }
        state.inventoryRootId = invFolder.id;

        let recFolder = state.folders.find((f) => f.name === '_Recipes' && (f.parents || []).includes(state.rootFolderId));
        if (!recFolder) {
          recFolder = { id: 'demo-recipes', name: '_Recipes', parents: [state.rootFolderId] };
          state.folders.push(recFolder);
          demo.boards[recFolder.id] = createDefaultBoard('Rezepte');
          DemoAdapter.save(demo);
        }
        state.recipesRootId = recFolder.id;
        state.expandedFolders.add(demo.rootFolderId);

        const savedFolderId = localStorage.getItem(LS_KEYS.lastFolderId);
        const savedView = localStorage.getItem(LS_KEYS.lastView);
        const savedQuick = localStorage.getItem(LS_KEYS.lastQuickView) || null;
        if (savedView) state.activeView = savedView;
        state.activeFolderId = (savedFolderId && demo.folders.some((f) => f.id === savedFolderId))
          ? savedFolderId
          : (demo.folders[0]?.id || null);

        updateAuthUI();
        renderSidebar();
        if (state.activeFolderId) openFolder(state.activeFolderId);
        else renderMainView();
        if (savedQuick) {
          state.quickView = savedQuick;
          renderSidebar();
          renderMainView();
        }
      }

      async function openFolder(folderId) {
        state.activeFolderId = folderId;
        state.quickView = null;
        state.selectedGalleryIds.clear();
        state.gallerySelectMode = false;
        saveNavState();
        revokeAllObjectUrls();
        renderSidebar();

        if (state.mode === 'demo') {
          const demo = DemoAdapter.load();
          const folder = demo.folders.find((f) => f.id === folderId);
          const board = demo.boards[folderId] || createDefaultBoard(folder?.name || 'Ordner');
          state.folderContents[folderId] = { board, boardFileId: null, modifiedTime: null, driveFiles: [] };
          await preloadReferencedInventoryFolders(board);
          renderMainView();
          return;
        }

        showSyncStatus('Lade Ordnerinhalte…', true);
        try {
          const files = await DriveAdapter.listFolderFiles(folderId);
          const boardFile = files.find((f) => f.name === 'board.json');
          const folder = state.folders.find((f) => f.id === folderId);
          let board = createDefaultBoard(folder ? folder.name : 'Projekt');

          if (boardFile) {
            board = await DriveAdapter.downloadJson(boardFile.id);
          }

          // Externe Dateien (z. B. Bilder, Google Docs, Sheets, PDFs) erkennen
          const otherFiles = files.filter((f) => f.name !== 'board.json');
          state.folderContents[folderId] = {
            board,
            boardFileId: boardFile ? boardFile.id : null,
            modifiedTime: boardFile ? boardFile.modifiedTime : null,
            driveFiles: otherFiles
          };

          // Falls Bilder per Drive direkt im Ordner liegen und noch nicht in board.items stehen, automatisch ergänzen
          let addedNew = false;
          for (const df of otherFiles) {
            if (df.mimeType.startsWith('image/')) {
              const exists = board.items.some((it) => it.driveFileId === df.id);
              if (!exists) {
                board.items.push({
                  id: uid('img'),
                  type: 'image',
                  driveFileId: df.id,
                  title: df.name.replace(/\.[^.]+$/, ''),
                  sourceUrl: '',
                  note: '',
                  tags: [],
                  shopping: { enabled: false, price: 0, quantity: 1, status: 'bought' }
                });
                addedNew = true;
              }
            }
          }
          if (addedNew) scheduleBoardSave(folderId);
          await preloadReferencedInventoryFolders(board);
          renderMainView();
        } catch (err) {
          console.error(err);
          if (err.status !== 401) await uiAlert(err.message, 'Fehler');
        } finally {
          showSyncStatus('', false);
        }
      }

      function scheduleBoardSave(folderId) {
        state.dirtyFolders.add(folderId);
        const content = state.folderContents[folderId];
        if (!content) return;

        if (state.mode === 'demo') {
          const demo = DemoAdapter.load();
          demo.boards[folderId] = content.board;
          DemoAdapter.save(demo);
          state.dirtyFolders.delete(folderId);
          return;
        }

        clearTimeout(state.saveTimers[folderId]);
        state.saveTimers[folderId] = setTimeout(() => {
          delete state.saveTimers[folderId];
          saveBoardNow(folderId);
        }, 700);
      }

      async function saveBoardNow(folderId, forceOverwrite = false) {
        const content = state.folderContents[folderId];
        if (!content) return;

        if (state.savingFolders.has(folderId)) {
          state.resaveFolders.add(folderId);
          return;
        }

        if (!state.accessToken) {
          bufferBoardLocally(folderId, content.board);
          handleTokenExpired();
          return;
        }

        state.savingFolders.add(folderId);
        try {
          // Konfliktschutz: modifiedTime & Session-ID prüfen bevor wir überschreiben
          if (content.boardFileId && content.modifiedTime && !forceOverwrite) {
            const remoteMeta = await DriveAdapter.getFileMeta(content.boardFileId);
            const localTs = Date.parse(content.modifiedTime) || 0;
            const remoteTs = Date.parse(remoteMeta.modifiedTime) || 0;
            if (remoteTs - localTs > 2000) {
              let isDifferentDevice = true;
              try {
                const remoteBoard = await DriveAdapter.downloadJson(content.boardFileId);
                if (remoteBoard && remoteBoard._lastUpdatedBy === CLIENT_SESSION_ID) {
                  isDifferentDevice = false;
                }
              } catch (e) { /* Im Zweifel Konflikt anzeigen */ }

              if (isDifferentDevice) {
                showSyncStatus('', false);
                state.pendingConflict = folderId;
                openModal('conflictModal');
                return;
              }
            }
          }

          content.board._lastUpdatedBy = CLIENT_SESSION_ID;
          const blob = new Blob([JSON.stringify(content.board, null, 2)], { type: 'application/json' });
          const saved = await DriveAdapter.uploadMultipart(folderId, 'board.json', 'application/json', blob, content.boardFileId);
          content.boardFileId = saved.id;
          content.modifiedTime = saved.modifiedTime;
          state.dirtyFolders.delete(folderId);
        } catch (err) {
          if (err.status === 401) {
            bufferBoardLocally(folderId, content.board);
          } else {
            await uiAlert('Fehler beim Speichern: ' + err.message, 'Fehler');
          }
        } finally {
          state.savingFolders.delete(folderId);
          showSyncStatus('', false);
          if (state.resaveFolders.has(folderId)) {
            state.resaveFolders.delete(folderId);
            saveBoardNow(folderId, forceOverwrite);
          }
        }
      }

      function getDriveThumbnailUrl(fileId) {
        if (!fileId) return '';
        for (const fc of Object.values(state.folderContents || {})) {
          const df = (fc && fc.driveFiles || []).find((f) => f.id === fileId);
          if (df && df.thumbnailLink) {
            return df.thumbnailLink.replace(/=s\d+$/, '=s480');
          }
        }
        return '';
      }

      /** Lädt Drive-Bilder (optional per IntersectionObserver verzögert) und ruft optionale Callbacks auf. */
      function hydrateDriveImages(rootEl, opts = {}) {
        if (!rootEl) return;
        const { lazy = false, onLoaded = null, onAllDone = null } = opts;
        const imgs = Array.from(rootEl.querySelectorAll('img[data-drive-img]'));
        if (imgs.length === 0) {
          if (onAllDone) onAllDone();
          return;
        }

        let pending = 0;
        const finishOne = () => {
          pending = Math.max(0, pending - 1);
          if (pending === 0 && onAllDone) onAllDone();
        };

        const loadDriveImg = async (imgEl, fileId) => {
          if (!imgEl.isConnected) {
            finishOne();
            return;
          }
          if (lazy && !state.objectUrls.has(fileId)) {
            const thumbUrl = getDriveThumbnailUrl(fileId);
            if (thumbUrl) {
              imgEl.addEventListener('error', async () => {
                if (!imgEl.isConnected) return;
                try {
                  imgEl.src = await DriveAdapter.fetchBlobUrl(fileId);
                } catch (e) {
                  console.warn('Bild-Fallback fehlgeschlagen:', fileId, e);
                }
              }, { once: true });
              if (onLoaded) imgEl.addEventListener('load', () => onLoaded(imgEl), { once: true });
              imgEl.src = thumbUrl;
              finishOne();
              return;
            }
          }
          try {
            const url = await DriveAdapter.fetchBlobUrl(fileId);
            if (!imgEl.isConnected) return;
            if (onLoaded) {
              if (imgEl.complete && imgEl.naturalWidth && imgEl.src === url) onLoaded(imgEl);
              else imgEl.addEventListener('load', () => onLoaded(imgEl), { once: true });
            }
            imgEl.src = url;
          } catch (e) {
            console.warn('Bild konnte nicht geladen werden:', fileId, e);
          } finally {
            finishOne();
          }
        };

        const eagerList = [];
        const lazyList = [];
        for (const imgEl of imgs) {
          const fileId = imgEl.getAttribute('data-drive-img');
          if (!fileId || state.mode !== 'drive') {
            if (onLoaded) {
              if (imgEl.complete && imgEl.naturalWidth) onLoaded(imgEl);
              else imgEl.addEventListener('load', () => onLoaded(imgEl), { once: true });
            }
            continue;
          }
          if (lazy && typeof IntersectionObserver !== 'undefined') lazyList.push({ imgEl, fileId });
          else eagerList.push({ imgEl, fileId });
        }

        if (eagerList.length > 0) {
          pending = eagerList.length;
          const concurrency = Math.min(6, eagerList.length);
          let cursor = 0;
          const runWorker = async () => {
            while (cursor < eagerList.length) {
              const item = eagerList[cursor++];
              await loadDriveImg(item.imgEl, item.fileId);
            }
          };
          for (let i = 0; i < concurrency; i++) runWorker();
        } else if (onAllDone) {
          onAllDone();
        }

        if (lazyList.length > 0) {
          const io = new IntersectionObserver((entries) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              const imgEl = entry.target;
              io.unobserve(imgEl);
              const fileId = imgEl.getAttribute('data-drive-img');
              if (fileId) {
                pending++;
                loadDriveImg(imgEl, fileId);
              }
            }
          }, { rootMargin: '250px' });
          lazyList.forEach(({ imgEl }) => io.observe(imgEl));
        }
      }
