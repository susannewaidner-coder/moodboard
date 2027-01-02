'use strict';

      /**
       * Appends a fixed-position popover menu to document.body and positions it
       * within the viewport, flipping above the anchor if there is not enough space below.
       */
      function positionPopoverMenu(menu, anchorRect, alignRight = false) {
        const margin = 8;
        menu.style.visibility = 'hidden';
        document.body.appendChild(menu);

        const menuW = menu.offsetWidth || 190;
        const menuH = menu.offsetHeight || 160;

        let top = anchorRect.bottom + 4;
        if (top + menuH > window.innerHeight - margin) {
          const aboveTop = anchorRect.top - menuH - 4;
          top = aboveTop >= margin ? aboveTop : Math.max(margin, window.innerHeight - menuH - margin);
        }

        let left = alignRight ? (anchorRect.right - menuW) : anchorRect.left;
        left = Math.max(margin, Math.min(window.innerWidth - menuW - margin, left));

        menu.style.top = `${top}px`;
        menu.style.left = `${left}px`;
        menu.style.visibility = '';
      }

      /* ========================================================================
         7. SIDEBAR (VERSCHACHTELTER ORDNERBAUM)
         ======================================================================== */
      function renderSidebar() {
        const treeEl = document.getElementById('folderTree');
        const invTreeEl = document.getElementById('inventoryTree');
        const recTreeEl = document.getElementById('recipesTree');
        document.querySelectorAll('.nav-item[data-quick]').forEach((btn) => {
          btn.classList.toggle('active', state.quickView === btn.getAttribute('data-quick'));
        });

        const tabsEl = document.getElementById('viewTabs');
        const isInvActive = state.activeFolderId && isInventoryFolder(state.activeFolderId);
        const isRecActive = state.activeFolderId && isRecipesFolder(state.activeFolderId);
        if (tabsEl) tabsEl.style.display = (state.mode === 'unauthenticated' || state.quickView || isInvActive || isRecActive) ? 'none' : 'flex';

        const invRootOpenEl = document.getElementById('sidebarInventoryRootOpen');
        if (invRootOpenEl) invRootOpenEl.style.color = (!state.quickView && state.activeFolderId === state.inventoryRootId) ? 'var(--accent-oak)' : '';
        const recRootOpenEl = document.getElementById('sidebarRecipesRootOpen');
        if (recRootOpenEl) recRootOpenEl.style.color = (!state.quickView && state.activeFolderId === state.recipesRootId) ? 'var(--accent-oak)' : '';

        const isAuth = state.mode !== 'unauthenticated';
        ['navManageTagsBtn', 'navManageLocationsBtn', 'navRaindropImportBtn'].forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.style.display = isAuth ? '' : 'none';
        });

        if (!isAuth) {
          treeEl.innerHTML = '<div style="padding:8px 10px; font-size:0.82rem; color:var(--text-muted);">Verbinde Google Drive oder starte den Demo-Modus.</div>';
          if (invTreeEl) invTreeEl.innerHTML = '';
          if (recTreeEl) recTreeEl.innerHTML = '';
          return;
        }
        if (typeof saveExpandedFolders === 'function') saveExpandedFolders();

        function sortFolderChildren(list, parentId) {
          const order = Array.isArray(state.folderOrder && state.folderOrder[parentId]) ? state.folderOrder[parentId] : null;
          if (!order || order.length === 0) return list;
          const idxMap = new Map(order.map((id, i) => [id, i]));
          return list.slice().sort((a, b) => {
            const ia = idxMap.has(a.id) ? idxMap.get(a.id) : Infinity;
            const ib = idxMap.has(b.id) ? idxMap.get(b.id) : Infinity;
            if (ia !== ib) return ia - ib;
            return 0;
          });
        }

        const isProtectedRoot = (id) => id === state.inventoryRootId || id === state.recipesRootId;

        function buildLevel(parentId, excludeIds = null, icon = '📁') {
          const exSet = excludeIds instanceof Set ? excludeIds : (excludeIds ? new Set([excludeIds]) : new Set());
          const children = sortFolderChildren(
            state.folders.filter((f) => (f.parents || []).includes(parentId) && !exSet.has(f.id)),
            parentId
          );
          if (children.length === 0) return '';
          return children.map((folder) => {
            const hasSub = state.folders.some((c) => (c.parents || []).includes(folder.id));
            const isExpanded = state.expandedFolders.has(folder.id);
            const isActive = !state.quickView && state.activeFolderId === folder.id;
            return `
              <div class="tree-node" data-folder-id="${folder.id}">
                <div class="tree-row ${isActive ? 'active' : ''}" ${!isProtectedRoot(folder.id) ? `draggable="true" data-drag-folder="${folder.id}"` : ''} data-drop-folder="${folder.id}">
                  <button class="tree-toggle ${hasSub ? '' : 'empty'}" data-toggle-folder="${folder.id}" type="button" title="${hasSub ? (isExpanded ? 'Zuklappen' : 'Ausklappen') : ''}">${hasSub ? (isExpanded ? '▼' : '▶') : ''}</button>
                  <span class="tree-label" data-select-folder="${folder.id}" title="${escapeHtml(folder.name)}">${getFolderIcon(folder.id)} ${escapeHtml(folder.name)}</span>
                  <span class="tree-actions">
                    <button class="btn-icon" data-folder-menu="${folder.id}" type="button" title="Ordner-Aktionen">⋯</button>
                  </span>
                </div>
                ${hasSub && isExpanded ? `<div class="tree-children">${buildLevel(folder.id, null, icon)}</div>` : ''}
              </div>
            `;
          }).join('');
        }

        const rootExcludes = new Set([state.inventoryRootId, state.recipesRootId].filter(Boolean));
        const html = buildLevel(state.rootFolderId, rootExcludes, '📁');
        treeEl.innerHTML = html || '<div style="padding:8px 10px; font-size:0.82rem; color:var(--text-muted);">Noch keine Projekte. Klicke oben auf ＋.</div>';

        if (invTreeEl) {
          const invHtml = state.inventoryRootId ? buildLevel(state.inventoryRootId, null, '📦') : '';
          invTreeEl.innerHTML = invHtml || '<div style="padding:6px 10px; font-size:0.8rem; color:var(--text-muted);">Noch keine Inventar-Ordner. Klicke auf ＋.</div>';
        }

        if (recTreeEl) {
          const recHtml = state.recipesRootId ? buildLevel(state.recipesRootId, null, '🍳') : '';
          recTreeEl.innerHTML = recHtml || '<div style="padding:6px 10px; font-size:0.8rem; color:var(--text-muted);">Noch keine Rezept-Ordner. Klicke auf ＋.</div>';
        }

        const treesScope = document.querySelector('.sidebar-scroll') || treeEl;
        if (!window._sidebarScrollRestored && treesScope) {
          window._sidebarScrollRestored = true;
          const savedScroll = Number(localStorage.getItem(LS_KEYS.sidebarScroll) || 0);
          if (savedScroll > 0) requestAnimationFrame(() => { treesScope.scrollTop = savedScroll; });
        }
        treesScope.querySelectorAll('[data-toggle-folder]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = btn.getAttribute('data-toggle-folder');
            if (state.expandedFolders.has(id)) state.expandedFolders.delete(id);
            else state.expandedFolders.add(id);
            renderSidebar();
          });
        });

        treesScope.querySelectorAll('[data-select-folder]').forEach((el) => {
          el.addEventListener('click', () => {
            openFolder(el.getAttribute('data-select-folder'));
            closeMobileSidebar();
          });
        });

        let expandHoverTimer = null;
        const clearDropHighlights = () => {
          document.querySelectorAll('.drop-target-folder, .drop-before-folder, .drop-after-folder').forEach((n) => {
            n.classList.remove('drop-target-folder', 'drop-before-folder', 'drop-after-folder');
          });
          if (expandHoverTimer) { clearTimeout(expandHoverTimer); expandHoverTimer = null; }
        };

        const canDropIntoParent = (dragId, targetParentId) => {
          if (!dragId || !targetParentId || dragId === targetParentId || dragId === state.inventoryRootId || dragId === state.recipesRootId) return false;
          const folder = state.folders.find((f) => f.id === dragId);
          if (!folder) return false;
          const oldParent = (folder.parents || [])[0] || state.rootFolderId;
          if (oldParent === targetParentId) return false;
          const subtree = new Set(getSubtreeFolderIds(dragId));
          return !subtree.has(targetParentId);
        };

        const canDropRelative = (dragId, targetFolderId) => {
          if (!dragId || !targetFolderId || dragId === targetFolderId || dragId === state.inventoryRootId || dragId === state.recipesRootId || targetFolderId === state.inventoryRootId || targetFolderId === state.recipesRootId) return false;
          const targetFolder = state.folders.find((f) => f.id === targetFolderId);
          if (!targetFolder) return false;
          const targetParentId = (targetFolder.parents || [])[0] || state.rootFolderId;
          const subtree = new Set(getSubtreeFolderIds(dragId));
          return !subtree.has(targetParentId);
        };

        treesScope.querySelectorAll('[data-drag-folder]').forEach((row) => {
          const fId = row.getAttribute('data-drag-folder');
          row.addEventListener('dragstart', (e) => {
            state.draggingFolderId = fId;
            row.classList.add('dragging');
            if (e.dataTransfer) {
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', fId);
            }
          });
          row.addEventListener('dragend', () => {
            state.draggingFolderId = null;
            row.classList.remove('dragging');
            clearDropHighlights();
          });
        });

        treesScope.querySelectorAll('[data-drop-folder]').forEach((row) => {
          const targetId = row.getAttribute('data-drop-folder');
          if (row.dataset.dropBound) return;
          row.dataset.dropBound = '1';
          row.addEventListener('dragover', (e) => {
            const dragId = state.draggingFolderId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
            const rect = row.getBoundingClientRect();
            const relY = e.clientY - rect.top;
            let mode = 'inside';
            if (relY < rect.height * 0.25) mode = 'before';
            else if (relY > rect.height * 0.75) mode = 'after';

            if (mode === 'inside') {
              if (!canDropIntoParent(dragId, targetId)) return;
            } else {
              if (!canDropRelative(dragId, targetId)) return;
            }
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';

            const cls = mode === 'before' ? 'drop-before-folder' : (mode === 'after' ? 'drop-after-folder' : 'drop-target-folder');
            if (!row.classList.contains(cls)) {
              clearDropHighlights();
              row.classList.add(cls);
              if (mode === 'inside' && !state.expandedFolders.has(targetId) && state.folders.some((c) => (c.parents || []).includes(targetId))) {
                expandHoverTimer = setTimeout(() => {
                  state.expandedFolders.add(targetId);
                  renderSidebar();
                }, 550);
              }
            }
          });
          row.addEventListener('dragleave', (e) => {
            if (!row.contains(e.relatedTarget)) {
              row.classList.remove('drop-target-folder', 'drop-before-folder', 'drop-after-folder');
              if (expandHoverTimer) { clearTimeout(expandHoverTimer); expandHoverTimer = null; }
            }
          });
          row.addEventListener('drop', async (e) => {
            const dragId = state.draggingFolderId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
            const rect = row.getBoundingClientRect();
            const relY = e.clientY - rect.top;
            const mode = relY < rect.height * 0.25 ? 'before' : (relY > rect.height * 0.75 ? 'after' : 'inside');
            clearDropHighlights();
            state.draggingFolderId = null;
            if (mode === 'inside') {
              if (!canDropIntoParent(dragId, targetId)) return;
              e.preventDefault();
              await moveFolderToParent(dragId, targetId);
            } else {
              if (!canDropRelative(dragId, targetId)) return;
              e.preventDefault();
              await reorderFolderRelative(dragId, targetId, mode);
            }
          });
        });

        const bindRootDropZone = (el, getTargetParentId) => {
          if (!el || el.dataset.dropBound) return;
          el.dataset.dropBound = '1';
          el.addEventListener('dragover', (e) => {
            const dragId = state.draggingFolderId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
            const targetId = getTargetParentId();
            if (!canDropIntoParent(dragId, targetId)) return;
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
            if (!el.classList.contains('drop-target-folder')) {
              clearDropHighlights();
              el.classList.add('drop-target-folder');
            }
          });
          el.addEventListener('dragleave', (e) => {
            if (!el.contains(e.relatedTarget)) el.classList.remove('drop-target-folder');
          });
          el.addEventListener('drop', async (e) => {
            const dragId = state.draggingFolderId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
            const targetId = getTargetParentId();
            clearDropHighlights();
            state.draggingFolderId = null;
            if (!canDropIntoParent(dragId, targetId)) return;
            e.preventDefault();
            await moveFolderToParent(dragId, targetId);
          });
        };

        bindRootDropZone(document.getElementById('sidebarProjectsRootDrop'), () => state.rootFolderId);
        bindRootDropZone(document.getElementById('sidebarInventoryRootDrop'), () => state.inventoryRootId);
        bindRootDropZone(document.getElementById('sidebarRecipesRootDrop'), () => state.recipesRootId);

        function closeFolderMenu() {
          const old = document.getElementById('treeMenuPopover');
          if (old) old.remove();
        }

        treesScope.querySelectorAll('[data-folder-menu]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const fId = btn.getAttribute('data-folder-menu');
            const existing = document.getElementById('treeMenuPopover');
            if (existing && existing.getAttribute('data-for') === fId) {
              closeFolderMenu();
              return;
            }
            closeFolderMenu();

            const rect = btn.getBoundingClientRect();
            const menu = document.createElement('div');
            menu.id = 'treeMenuPopover';
            menu.setAttribute('data-for', fId);
            menu.className = 'tree-menu-popover';
            const isInvRoot = fId === state.inventoryRootId || fId === state.recipesRootId;
            menu.innerHTML = `
              <button class="tree-menu-item" data-menu-action="sub" type="button">＋ Unterordner anlegen</button>
              ${!isInvRoot ? '<button class="tree-menu-item" data-menu-action="icon" type="button">🎨 Icon wählen</button>' : ''}
              ${!isInvRoot ? '<button class="tree-menu-item" data-menu-action="rename" type="button">✎ Umbenennen</button>' : ''}
              ${!isInvRoot ? '<button class="tree-menu-item" data-menu-action="move" type="button">↗️ Verschieben</button>' : ''}
              ${!isInvRoot ? '<button class="tree-menu-item" data-menu-action="delete" type="button" style="color:var(--danger);">🗑 Löschen</button>' : ''}
            `;
            menu.addEventListener('click', (ev) => ev.stopPropagation());
            menu.querySelector('[data-menu-action="sub"]').addEventListener('click', () => {
              closeFolderMenu();
              promptCreateFolder(fId);
            });
            const iconBtn = menu.querySelector('[data-menu-action="icon"]');
            if (iconBtn) iconBtn.addEventListener('click', () => {
              closeFolderMenu();
              promptFolderIcon(fId);
            });
            const renBtn = menu.querySelector('[data-menu-action="rename"]');
            if (renBtn) renBtn.addEventListener('click', () => {
              closeFolderMenu();
              promptRenameFolder(fId);
            });
            const movBtn = menu.querySelector('[data-menu-action="move"]');
            if (movBtn) movBtn.addEventListener('click', () => {
              closeFolderMenu();
              promptMoveFolder(fId);
            });
            const delBtn = menu.querySelector('[data-menu-action="delete"]');
            if (delBtn) delBtn.addEventListener('click', () => {
              closeFolderMenu();
              promptDeleteFolder(fId);
            });
            positionPopoverMenu(menu, rect, false);
            document.addEventListener('click', closeFolderMenu, { once: true });
          });
        });
      }

      async function promptCreateFolder(parentId) {
        const res = await uiPromptForm('Neuen Ordner / Projekt anlegen', [
          { key: 'name', label: 'Name', placeholder: 'z. B. Weihnachten 2026', required: true }
        ]);
        if (!res || !res.name.trim()) return;
        const cleanName = res.name.trim();

        if (state.mode === 'demo') {
          const demo = DemoAdapter.load();
          const newFolder = { id: uid('demo-f'), name: cleanName, parents: [parentId] };
          demo.folders.push(newFolder);
          demo.boards[newFolder.id] = createDefaultBoard(cleanName);
          DemoAdapter.save(demo);
          state.folders = demo.folders;
          state.expandedFolders.add(parentId);
          await openFolder(newFolder.id);
          return;
        }

        showSyncStatus('Erstelle Ordner in Google Drive…', true);
        try {
          const created = await DriveAdapter.createFolder(parentId, cleanName);
          state.folders.push(created);
          state.expandedFolders.add(parentId);
          await openFolder(created.id);
        } catch (err) {
          await uiAlert(err.message, 'Fehler');
        } finally {
          showSyncStatus('', false);
        }
      }

      async function promptRenameFolder(folderId) {
        const folder = state.folders.find((f) => f.id === folderId);
        if (!folder) return;
        const res = await uiPromptForm('Ordner umbenennen', [
          { key: 'name', label: 'Neuer Ordnername', value: folder.name, required: true }
        ]);
        if (!res || !res.name.trim() || res.name.trim() === folder.name) return;
        const nextName = res.name.trim();

        if (state.mode === 'demo') {
          const demo = DemoAdapter.load();
          const target = demo.folders.find((f) => f.id === folderId);
          if (target) target.name = nextName;
          DemoAdapter.save(demo);
          state.folders = demo.folders;
          renderSidebar();
          renderMainView();
          return;
        }

        showSyncStatus('Benenne Ordner um…', true);
        try {
          await DriveAdapter.renameFile(folderId, nextName);
          folder.name = nextName;
          renderSidebar();
          renderMainView();
        } catch (err) {
          await uiAlert(err.message, 'Fehler');
        } finally {
          showSyncStatus('', false);
        }
      }

      let pendingFolderSelectCb = null;
      function openFolderSelectModal({ title, desc, options, confirmText = 'Übernehmen', onConfirm }) {
        document.getElementById('folderSelectTitle').textContent = title;
        document.getElementById('folderSelectDesc').textContent = desc || '';
        const dd = document.getElementById('folderSelectDropdown');
        dd.innerHTML = options.map((o) => `<option value="${escapeHtml(o.value)}" ${o.disabled ? 'disabled' : ''}>${escapeHtml(o.label)}</option>`).join('');
        const firstValid = options.find((o) => !o.disabled);
        if (firstValid) dd.value = firstValid.value;
        document.getElementById('folderSelectConfirmBtn').textContent = confirmText;
        pendingFolderSelectCb = onConfirm;
        openModal('folderSelectModal');
      }
      document.getElementById('folderSelectConfirmBtn').addEventListener('click', async () => {
        const val = document.getElementById('folderSelectDropdown').value;
        const cb = pendingFolderSelectCb;
        pendingFolderSelectCb = null;
        closeModal('folderSelectModal');
        if (cb && val) await cb(val);
      });

      const FOLDER_ICON_PRESETS = ['🎄', '🕯️', '🎁', '⭐', '❄️', '🌿', '🌸', '🌷', '☀️', '🍂', '🎃', '🐣', '🏡', '🛋️', '🍽️', '🪑', '🛏️', '🪴', '🎨', '✂️', '🧶', '📦', '📁', '✨', '💡', '🛒', '❤️', '🎉'];
      const FOLDER_ICON_CATEGORIES = [
        {
          label: '🎄 Feste, Saison & Stimmung',
          keywords: 'weihnachten advent winter ostern herbst frühling sommer fest party geschenk kerze stern schnee',
          icons: ['🎄', '🎅', '🤶', '🧑‍🎄', '🦌', '⛄', '❄️', '🌨️', '🌟', '⭐', '✨', '🕯️', '🪔', '🎁', '🎀', '🧦', '🔔', '🎊', '🎉', '🎈', '🪩', '🎆', '🎇', '🐣', '🐇', '🥚', '🎃', '👻', '🦇', '🍂', '🍁', '☀️', '🌤️', '🌈', '🔥', '🪵']
        },
        {
          label: '🏡 Wohnen, Möbel & Deko',
          keywords: 'haus wohnen möbel sofa stuhl tisch bett lampe spiegel bild rahmen deko bad küche',
          icons: ['🏡', '🏠', '🏘️', '🛋️', '🪑', '🛏️', '🪞', '🖼️', '🕰️', '⏰', '💡', '🔦', '🏮', '🕯️', '🛁', '🚿', '🧴', '🧺', '🧹', '🚪', '🪟', '🪜', '🏺', '🪴', '💐', '🧸', '📚', '📖', '🎵', '🎶']
        },
        {
          label: '🌿 Natur, Pflanzen & Blumen',
          keywords: 'blume pflanze baum blatt garten natur kranz rose tulpe grün',
          icons: ['🌿', '🌱', '🪴', '🌲', '🌳', '🌴', '🎋', '🎍', '🌾', '🍀', '☘️', '🍃', '🍂', '🍁', '🌸', '🌺', '🌻', '🌼', '🌷', '🌹', '🥀', '🪷', '💐', '🪻', '🍄', '🌰', '🐚', '🪨', '🌊', '🌙']
        },
        {
          label: '🎨 Basteln, Material & Handarbeit',
          keywords: 'basteln malen farbe pinsel schere stoff wolle nähen werkzeug papier',
          icons: ['🎨', '🖌️', '🖍️', '✏️', '✒️', '🖊️', '✂️', '📏', '📐', '📌', '📍', '📎', '🧵', '🪡', '🧶', '🪢', '🧤', '🧣', '👜', '🛍️', '🏷️', '📦', '📫', '🪵', '🔨', '🔧', '🪛', '⚙️', '🧲', '🔮']
        },
        {
          label: '🍽️ Tisch, Küche & Backen',
          keywords: 'tisch essen kochen backen kuchen plätzchen kaffee tee wein glas teller besteck',
          icons: ['🍽️', '🍴', '🥄', '🔪', '🥣', '🥗', '🍲', '🫖', '☕', '🍵', '🥛', '🍷', '🥂', '🍾', '🍸', '🧁', '🍰', '🎂', '🍪', '🍩', '🥐', '🥨', '🥖', '🍞', '🍫', '🍬', '🍭', '🍯', '🍎', '🍊', '🍋', '🍇', '🍓', '🍒']
        },
        {
          label: '🔴 Farben, Formen & Organisation',
          keywords: 'farbe kreis herz stern quadrat ordner liste einkauf kamera musik buch',
          icons: ['❤️', '🧡', '💛', '💚', '🩵', '💙', '💜', '🤎', '🖤', '🤍', '🩷', '🔴', '🟠', '🟡', '🟢', '🔵', '🟣', '🟤', '⚫', '⚪', '🔶', '🔷', '🔸', '🔹', '📁', '📂', '🗂️', '📋', '📝', '✅', '🛒', '💰', '📷', '📸']
        }
      ];
      let pendingIconFolderId = null;

      async function applyFolderIcon(folderId, icon) {
        if (!folderId) return;
        if (icon) state.folderIcons[folderId] = icon;
        else delete state.folderIcons[folderId];
        closeModal('folderIconModal');
        renderSidebar();
        await saveFolderIcons();
      }

      function renderFolderIconPicker(cur, query = '') {
        const grid = document.getElementById('folderIconGrid');
        const moreWrap = document.getElementById('folderIconMoreWrap');
        if (!grid || !moreWrap) return;
        const q = query.trim().toLowerCase();

        const renderBtns = (list) => list.map((em) => `
          <button type="button" class="btn btn-sm ${cur === em ? 'btn-primary' : ''}" data-pick-ficon="${em}" style="font-size:1.25rem; padding:6px 0; justify-content:center;">${em}</button>
        `).join('');

        if (!q) {
          grid.style.display = 'grid';
          grid.innerHTML = renderBtns(FOLDER_ICON_PRESETS);
          moreWrap.innerHTML = FOLDER_ICON_CATEGORIES.map((cat) => `
            <div style="margin-bottom:10px;">
              <div style="font-size:0.75rem; font-weight:600; color:var(--text-secondary); margin-bottom:5px;">${cat.label}</div>
              <div style="display:grid; grid-template-columns:repeat(9, 1fr); gap:4px;">
                ${renderBtns(cat.icons)}
              </div>
            </div>
          `).join('');
        } else {
          grid.style.display = 'none';
          const matchedCats = FOLDER_ICON_CATEGORIES.filter((cat) =>
            cat.label.toLowerCase().includes(q) ||
            cat.keywords.toLowerCase().includes(q) ||
            cat.icons.some((em) => em.includes(q))
          );
          if (matchedCats.length === 0) {
            moreWrap.innerHTML = '<div style="padding:14px; text-align:center; font-size:0.82rem; color:var(--text-muted);">Kein passendes Icon gefunden. Du kannst unten ein beliebiges eigenes Emoji einfügen (Win + .).</div>';
          } else {
            moreWrap.innerHTML = matchedCats.map((cat) => `
              <div style="margin-bottom:10px;">
                <div style="font-size:0.75rem; font-weight:600; color:var(--text-secondary); margin-bottom:5px;">${cat.label}</div>
                <div style="display:grid; grid-template-columns:repeat(9, 1fr); gap:4px;">
                  ${renderBtns(cat.icons)}
                </div>
              </div>
            `).join('');
          }
        }

        [grid, moreWrap].forEach((scope) => {
          scope.querySelectorAll('[data-pick-ficon]').forEach((btn) => {
            btn.addEventListener('click', () => applyFolderIcon(pendingIconFolderId, btn.getAttribute('data-pick-ficon')));
          });
        });
      }

      function promptFolderIcon(folderId) {
        const folder = state.folders.find((f) => f.id === folderId);
        if (!folder) return;
        pendingIconFolderId = folderId;
        document.getElementById('folderIconTitle').textContent = `🎨 Icon für „${folder.name}“`;
        const cur = state.folderIcons[folderId] || '';
        document.getElementById('customFolderIconInput').value = cur;
        const searchInp = document.getElementById('folderIconSearchInput');
        if (searchInp) {
          searchInp.value = '';
          searchInp.oninput = () => renderFolderIconPicker(cur, searchInp.value);
        }
        renderFolderIconPicker(cur, '');
        openModal('folderIconModal');
      }

      document.getElementById('saveCustomFolderIconBtn').addEventListener('click', () => {
        const val = document.getElementById('customFolderIconInput').value.trim();
        if (val) applyFolderIcon(pendingIconFolderId, val);
      });
      document.getElementById('resetFolderIconBtn').addEventListener('click', () => {
        applyFolderIcon(pendingIconFolderId, '');
      });

      function buildFolderOptionList(excludeSubtreeIds = new Set(), includeRoot = true, excludeSelfIds = new Set()) {
        const opts = [];
        if (includeRoot && state.rootFolderId && !excludeSubtreeIds.has(state.rootFolderId) && !excludeSelfIds.has(state.rootFolderId)) {
          opts.push({ value: state.rootFolderId, label: '📁 Moodboards (Hauptebene)' });
        }
        function sortChildren(list, pId) {
          const order = Array.isArray(state.folderOrder && state.folderOrder[pId]) ? state.folderOrder[pId] : null;
          if (!order || order.length === 0) return list;
          const idxMap = new Map(order.map((id, i) => [id, i]));
          return list.slice().sort((a, b) => {
            const ia = idxMap.has(a.id) ? idxMap.get(a.id) : Infinity;
            const ib = idxMap.has(b.id) ? idxMap.get(b.id) : Infinity;
            return ia - ib;
          });
        }
        function walk(parentId, prefix = '') {
          const children = sortChildren(
            state.folders.filter((f) => (f.parents || []).includes(parentId) && !excludeSubtreeIds.has(f.id)),
            parentId
          );
          for (const ch of children) {
            const icon = getFolderIcon(ch.id);
            const labelName = ch.name === '_Inventory' ? 'Inventar' : (ch.name === '_Recipes' ? 'Rezepte' : ch.name);
            const startIdx = opts.length;
            if (!excludeSelfIds.has(ch.id)) {
              opts.push({ value: ch.id, label: `${prefix}${icon} ${labelName}` });
              walk(ch.id, prefix + '  ↳ ');
            } else {
              walk(ch.id, prefix + '  ↳ ');
              if (opts.length > startIdx) {
                opts.splice(startIdx, 0, { value: '', label: `${prefix}${icon} ${labelName} (aktueller Ordner)`, disabled: true });
              }
            }
          }
        }
        if (state.rootFolderId) walk(state.rootFolderId, '');
        return opts;
      }

      async function moveFolderToParent(folderId, newParentId, skipRender = false) {
        const folder = state.folders.find((f) => f.id === folderId);
        if (!folder || !newParentId || folderId === state.inventoryRootId || folderId === state.recipesRootId) return;
        const oldParentId = (folder.parents || [])[0] || state.rootFolderId;
        if (oldParentId === newParentId) return;
        const subtree = new Set(getSubtreeFolderIds(folderId));
        if (subtree.has(newParentId)) return;
        if (state.mode === 'demo') {
          const demo = DemoAdapter.load();
          const target = demo.folders.find((f) => f.id === folderId);
          if (target) target.parents = [newParentId];
          DemoAdapter.save(demo);
          state.folders = demo.folders;
          state.expandedFolders.add(newParentId);
          if (!skipRender) { renderSidebar(); renderMainView(); }
          return;
        }
        showSyncStatus('Verschiebe Ordner in Drive…', true);
        try {
          await DriveAdapter.moveFile(folderId, oldParentId, newParentId);
          folder.parents = [newParentId];
          state.expandedFolders.add(newParentId);
          if (!skipRender) { renderSidebar(); renderMainView(); }
        } catch (err) {
          await uiAlert(err.message, 'Fehler');
        } finally {
          showSyncStatus('', false);
        }
      }

      async function reorderFolderRelative(dragId, targetFolderId, position) {
        const targetFolder = state.folders.find((f) => f.id === targetFolderId);
        if (!targetFolder) return;
        const targetParentId = (targetFolder.parents || [])[0] || state.rootFolderId;
        const dragFolder = state.folders.find((f) => f.id === dragId);
        if (!dragFolder) return;
        const oldParentId = (dragFolder.parents || [])[0] || state.rootFolderId;
        if (oldParentId !== targetParentId) {
          await moveFolderToParent(dragId, targetParentId, true);
        }
        if (!state.folderOrder || typeof state.folderOrder !== 'object') state.folderOrder = {};
        const prevOrder = Array.isArray(state.folderOrder[targetParentId]) ? state.folderOrder[targetParentId] : [];
        const idxMap = new Map(prevOrder.map((id, i) => [id, i]));
        const siblings = state.folders
          .filter((f) => (f.parents || []).includes(targetParentId) && f.id !== state.inventoryRootId && f.id !== state.recipesRootId)
          .slice()
          .sort((a, b) => {
            const ia = idxMap.has(a.id) ? idxMap.get(a.id) : Infinity;
            const ib = idxMap.has(b.id) ? idxMap.get(b.id) : Infinity;
            return ia - ib;
          })
          .map((f) => f.id)
          .filter((id) => id !== dragId);
        const tIdx = siblings.indexOf(targetFolderId);
        const insertAt = tIdx < 0 ? siblings.length : (position === 'before' ? tIdx : tIdx + 1);
        siblings.splice(insertAt, 0, dragId);
        state.folderOrder[targetParentId] = siblings;
        renderSidebar();
        renderMainView();
        await saveFolderOrder();
      }

      function promptMoveFolder(folderId) {
        const folder = state.folders.find((f) => f.id === folderId);
        if (!folder || folderId === state.inventoryRootId || folderId === state.recipesRootId) return;
        const subtree = new Set(getSubtreeFolderIds(folderId));
        const options = buildFolderOptionList(subtree, true);
        if (options.length === 0) {
          uiAlert('Kein gültiger Zielordner verfügbar.');
          return;
        }
        openFolderSelectModal({
          title: `Ordner „${folder.name}“ verschieben`,
          desc: 'Wähle den neuen übergeordneten Ordner:',
          options,
          confirmText: 'Verschieben',
          onConfirm: (newParentId) => moveFolderToParent(folderId, newParentId)
        });
      }

      async function promptDeleteFolder(folderId) {
        const folder = state.folders.find((f) => f.id === folderId);
        if (!folder || folderId === state.inventoryRootId || folderId === state.recipesRootId) return;
        if (!(await uiConfirm(`Ordner „${folder.name}“ inkl. aller Unterordner und Inhalte wirklich löschen?`, 'Ordner löschen', 'Löschen'))) return;
        const subtree = new Set(getSubtreeFolderIds(folderId));
        if (state.mode === 'demo') {
          const demo = DemoAdapter.load();
          demo.folders = demo.folders.filter((f) => !subtree.has(f.id));
          for (const id of subtree) {
            delete demo.boards[id];
            delete state.folderContents[id];
          }
          DemoAdapter.save(demo);
          state.folders = demo.folders;
          if (subtree.has(state.activeFolderId)) {
            state.activeFolderId = state.folders[0]?.id || null;
          }
          renderSidebar();
          if (state.activeFolderId) await openFolder(state.activeFolderId);
          else renderMainView();
          return;
        }
        showSyncStatus('Lösche Ordner in Google Drive…', true);
        try {
          await DriveAdapter.trashFile(folderId);
          state.folders = state.folders.filter((f) => !subtree.has(f.id));
          for (const id of subtree) delete state.folderContents[id];
          if (subtree.has(state.activeFolderId)) {
            state.activeFolderId = state.folders[0]?.id || null;
          }
          renderSidebar();
          if (state.activeFolderId) await openFolder(state.activeFolderId);
          else renderMainView();
        } catch (err) {
          await uiAlert(err.message, 'Fehler');
        } finally {
          showSyncStatus('', false);
        }
      }

      /* ========================================================================
         8. HAUPTANSICHT & GALERIE
         ======================================================================== */
      function getFolderBreadcrumb(folderId) {
        const chain = [];
        let curr = state.folders.find((f) => f.id === folderId);
        while (curr) {
          chain.unshift(curr.name);
          const pid = (curr.parents || [])[0];
          curr = state.folders.find((f) => f.id === pid);
        }
        return ['Moodboards', ...chain].join(' › ');
      }

      function renderMainView() {
        const container = document.getElementById('viewContainer');
        const titleEl = document.getElementById('folderTitle');
        const breadEl = document.getElementById('breadcrumb');
        const statsEl = document.getElementById('folderStats');

        document.querySelectorAll('.view-tab').forEach((t) => {
          t.classList.toggle('active', t.getAttribute('data-view') === state.activeView);
        });

        const tabsEl = document.getElementById('viewTabs');
        if (tabsEl) tabsEl.style.display = (state.mode === 'unauthenticated' || state.quickView) ? 'none' : 'flex';

        const isFolderContext = state.mode !== 'unauthenticated' && !state.quickView && !!state.activeFolderId && !!state.folderContents[state.activeFolderId];
        document.querySelectorAll('[data-folder-action="1"]').forEach((el) => {
          el.style.display = isFolderContext ? '' : 'none';
        });

        document.querySelectorAll('[data-project-only-action="1"]').forEach((el) => {
          el.style.display = (isFolderContext && !isInventoryFolder(state.activeFolderId) && !isRecipesFolder(state.activeFolderId)) ? '' : 'none';
        });
        document.querySelectorAll('[data-canvas-only-action="1"]').forEach((el) => {
          el.style.display = (isFolderContext && state.activeView === 'canvas') ? '' : 'none';
        });

        if (state.mode === 'unauthenticated') {
          breadEl.textContent = 'Start';
          titleEl.textContent = 'Willkommen in deinem Moodboard';
          statsEl.textContent = '';
          container.innerHTML = `
            <div class="empty-state">
              <h2>Dein visuelles Moodboard auf Google Drive</h2>
              <p>Verbinde deinen Google-Drive-Ordner über die Einstellungen oder teste die Oberfläche direkt im lokalen Demo-Modus.</p>
              <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
                <button id="welcomeConnectBtn" class="btn btn-primary" type="button">Mit Google Drive verbinden</button>
                <button id="welcomeDemoBtn" class="btn" type="button">Demo-Modus testen</button>
              </div>
            </div>
          `;
          document.getElementById('welcomeConnectBtn').addEventListener('click', requestGoogleSignIn);
          document.getElementById('welcomeDemoBtn').addEventListener('click', startDemoMode);
          return;
        }

        if (state.quickView === 'all') {
          breadEl.textContent = 'Ansichten';
          titleEl.textContent = 'Alle Elemente';
          renderAllItemsGallery(container, statsEl);
          return;
        }

        if (state.quickView === 'shopping' || state.quickView === 'todos') {
          breadEl.textContent = 'Ansichten';
          titleEl.textContent = state.quickView === 'shopping' ? 'Einkaufsliste' : 'Offene To-dos';
          renderGlobalQuickView(container, statsEl, state.quickView);
          return;
        }

        if (!state.activeFolderId || !state.folderContents[state.activeFolderId]) {
          breadEl.textContent = 'Moodboards';
          titleEl.textContent = 'Kein Ordner ausgewählt';
          statsEl.textContent = '';
          container.innerHTML = `
            <div class="empty-state">
              <h2>Noch kein Projektordner vorhanden</h2>
              <p>Lege links über „＋“ dein erstes Hauptprojekt an (z. B. <em>Weihnachten 2026</em> oder <em>Wohnzimmer</em>).</p>
              <button id="emptyCreateBtn" class="btn btn-primary" type="button">＋ Erstes Projekt anlegen</button>
            </div>
          `;
          document.getElementById('emptyCreateBtn').addEventListener('click', () => promptCreateFolder(state.rootFolderId));
          return;
        }

        const folder = state.folders.find((f) => f.id === state.activeFolderId);
        const isInvFolder = isInventoryFolder(state.activeFolderId);
        const isRecFolder = isRecipesFolder(state.activeFolderId);
        const isProjectFolder = !isInvFolder && !isRecFolder && !!(folder && (folder.parents || []).includes(state.rootFolderId));

        if (tabsEl) tabsEl.style.display = (state.mode === 'unauthenticated' || state.quickView || isInvFolder || isRecFolder) ? 'none' : 'flex';

        if (state.activeView === 'planning') state.activeView = 'budget';
        if (isInvFolder || isRecFolder) {
          state.activeView = 'gallery';
        } else if (!isProjectFolder && (state.activeView === 'home' || state.activeView === 'todos' || state.activeView === 'budget')) {
          state.activeView = 'gallery';
        }

        document.querySelectorAll('.view-tab').forEach((t) => {
          const isProjOnly = t.hasAttribute('data-project-only');
          t.style.display = (isProjOnly && !isProjectFolder) ? 'none' : '';
          t.classList.toggle('active', t.getAttribute('data-view') === state.activeView);
        });

        breadEl.textContent = getFolderBreadcrumb(state.activeFolderId);
        titleEl.textContent = folder ? folder.name : 'Projekt';

        if (state.activeView === 'gallery') {
          renderGalleryView(container, statsEl, state.activeFolderId);
        } else if (state.activeView === 'canvas') {
          renderCanvasView(container, statsEl, state.activeFolderId);
        } else if (state.activeView === 'home') {
          renderProjectHomeView(container, statsEl, state.activeFolderId);
        } else if (state.activeView === 'todos') {
          renderPlanningView(container, statsEl, state.activeFolderId, 'todos');
        } else {
          renderPlanningView(container, statsEl, state.activeFolderId, 'budget');
        }

        if (state.pendingShare) {
          const share = state.pendingShare;
          state.pendingShare = null;
          openItemModal(null, 'bookmark');
          if (share.url) document.getElementById('itemUrlInput').value = share.url;
          if (share.title) document.getElementById('itemTitleInput').value = share.title;
          if (share.image) {
            document.getElementById('itemPreviewInput').value = share.image;
            updateBookmarkPreviewThumb();
          }
          if (share.price > 0) {
            document.getElementById('itemShopEnabled').checked = true;
            document.getElementById('itemShopPrice').value = share.price.toFixed(2);
          }
          if (!share.url && share.text) document.getElementById('itemNoteInput').value = share.text;
          if (share.url && !(share.title && share.image)) fetchBookmarkMetadata(false);
        }
      }

      function countActiveGalleryFilters(includeScope = false) {
        const gf = state.galleryFilters || {};
        let count = state.activeTagFilters.size + state.activeLocationFilters.size;
        if (gf.type && gf.type !== 'all') count++;
        if (gf.shopStatus && gf.shopStatus !== 'all') count++;
        if (gf.canvasState && gf.canvasState !== 'all') count++;
        if (gf.priceMin !== '' && gf.priceMin !== undefined) count++;
        if (gf.priceMax !== '' && gf.priceMax !== undefined) count++;
        if (gf.onlyWithoutTags) count++;
        if (gf.onlyWithoutLocation) count++;
        if (includeScope && (state.allItemsScope || 'all') !== 'all') count++;
        return count;
      }

      function resetAllGalleryFilters() {
        state.activeTagFilters.clear();
        state.activeLocationFilters.clear();
        state.allItemsScope = 'all';
        state.galleryFilters = {
          type: 'all',
          shopStatus: 'all',
          canvasState: 'all',
          priceMin: '',
          priceMax: '',
          tagMatchMode: 'all',
          onlyWithoutTags: false,
          onlyWithoutLocation: false
        };
      }

      function matchesSearch(item) {
        const gf = state.galleryFilters || {};
        if (gf.type === 'image' && (item.type !== 'image' || item.isRef)) return false;
        if (gf.type === 'bookmark' && (item.type !== 'bookmark' || item.isRef)) return false;
        if (gf.type === 'swatch' && item.type !== 'swatch') return false;
        if (gf.type === 'note' && item.type !== 'note') return false;
        if (gf.type === 'ref' && !item.isRef) return false;

        if (gf.shopStatus && gf.shopStatus !== 'all') {
          if (!item.shopping || !item.shopping.enabled) return false;
          if (gf.shopStatus !== 'shopping' && (item.shopping.status || 'idea') !== gf.shopStatus) return false;
        }

        if (gf.canvasState === 'visible' && item.canvasHidden) return false;
        if (gf.canvasState === 'hidden' && !item.canvasHidden) return false;

        const hasMin = gf.priceMin !== '' && gf.priceMin !== undefined && !Number.isNaN(Number(gf.priceMin));
        const hasMax = gf.priceMax !== '' && gf.priceMax !== undefined && !Number.isNaN(Number(gf.priceMax));
        if (hasMin || hasMax) {
          if (!item.shopping || !item.shopping.enabled) return false;
          const p = Number(item.shopping.price || 0);
          if (hasMin && p < Number(gf.priceMin)) return false;
          if (hasMax && p > Number(gf.priceMax)) return false;
        }

        if (gf.onlyWithoutTags && (item.tags || []).length > 0) return false;
        if (gf.onlyWithoutLocation && item.location && String(item.location).trim()) return false;

        if (state.activeTagFilters.size > 0) {
          const itemTagsLower = new Set((item.tags || []).map((t) => t.toLowerCase()));
          if (gf.tagMatchMode === 'any') {
            let anyMatch = false;
            for (const reqTag of state.activeTagFilters) {
              if (itemTagsLower.has(reqTag.toLowerCase())) { anyMatch = true; break; }
            }
            if (!anyMatch) return false;
          } else {
            for (const reqTag of state.activeTagFilters) {
              if (!itemTagsLower.has(reqTag.toLowerCase())) return false;
            }
          }
        }
        if (state.activeLocationFilters.size > 0) {
          if (!item.location || !state.activeLocationFilters.has(item.location)) return false;
        }
        const q = state.searchQuery.trim().toLowerCase();
        if (!q) return true;
        const aiColors = (item.ai && item.ai.colorNames) ? item.ai.colorNames : [];
        const aiLabels = (item.ai && item.ai.labels) ? item.ai.labels : [];
        const aiDesc = (item.ai && item.ai.description) ? item.ai.description : '';
        const haystack = [
          item.title,
          item.note,
          item.url,
          item.sourceUrl,
          item.location || '',
          aiDesc,
          ...(item.tags || []),
          ...aiColors,
          ...aiLabels
        ].join(' ').toLowerCase();
        return haystack.includes(q);
      }

      async function ensureAllFoldersLoaded() {
        const missing = state.folders.map((f) => f.id).filter((id) => !state.folderContents[id]);
        if (missing.length === 0) return;
        showSyncStatus(`Lade ${missing.length} Ordner für Gesamtsuche…`, true);
        try {
          await ensureFoldersLoaded(missing);
        } finally {
          showSyncStatus('', false);
        }
      }

      function getGalleryGridColsInfo() {
        const cols = state.galleryCols || 'auto';
        const num = Number(cols);
        if (cols !== 'auto' && num >= 2 && num <= 6) {
          return {
            cls: num >= 5 ? 'custom-cols dense-cols' : 'custom-cols',
            style: `style="--gallery-cols:${num};"`
          };
        }
        return { cls: '', style: '' };
      }

      function getGalleryCardVisibilityClasses() {
        const cf = state.cardFields || {};
        const cls = [];
        if (cf.title === false) cls.push('hide-card-title');
        if (cf.note === false) cls.push('hide-card-note');
        if (cf.tags === false) cls.push('hide-card-tags');
        if (cf.location === false) cls.push('hide-card-location');
        if (cf.status === false) cls.push('hide-card-status');
        if (cf.badges === false) cls.push('hide-card-badges');
        if (cf.date === false) cls.push('hide-card-date');
        if (cf.actions === false) cls.push('hide-card-actions');
        if (cf.title === false && cf.note === false && cf.tags === false && cf.location === false && cf.actions === false && state.galleryMode !== 'list') {
          cls.push('hide-card-body');
        }
        return cls.join(' ');
      }

      function buildGalleryFilterControlsHtml(includeScopeSelect = false) {
        const activeCount = countActiveGalleryFilters(includeScopeSelect);
        const cf = state.cardFields || {};
        const cardFieldKeys = ['title', 'note', 'tags', 'location', 'status', 'badges', 'date', 'actions'];
        const hiddenCount = cardFieldKeys.filter((k) => cf[k] === false).length;
        const fieldDefs = [
          { key: 'title', label: 'Titel' },
          { key: 'note', label: 'Beschreibung' },
          { key: 'tags', label: 'Tags' },
          { key: 'location', label: 'Lagerort' },
          { key: 'status', label: 'Status & Preis' },
          { key: 'badges', label: 'Typ-Badges' },
          { key: 'date', label: 'Einstellungsdatum' },
          { key: 'actions', label: 'Quelle & Aktionen' }
        ];
        const curSort = state.gallerySort === 'newest' ? 'default' : (state.gallerySort || 'default');
        const isAsc = state.gallerySortDir === 'asc';
        return `
          <div class="pill-group">
            <button class="pill-btn ${state.galleryMode === 'grid' ? 'active' : ''}" data-gmode="grid" type="button">Kacheln</button>
            <button class="pill-btn ${state.galleryMode === 'list' ? 'active' : ''}" data-gmode="list" type="button">Liste</button>
          </div>
          <button id="openGalleryFilterBtn" class="btn btn-sm ${activeCount > 0 ? 'btn-oak' : ''}" type="button" title="Filter öffnen">
            🔍 Filter${activeCount > 0 ? ` (${activeCount})` : ''}
          </button>
          <div class="canvas-options-wrap">
            <button id="galleryCardFieldsBtn" class="btn btn-sm ${hiddenCount > 0 ? 'btn-oak' : ''}" type="button" title="Karten-Elemente ein-/ausblenden">
              👁️ Karten${hiddenCount > 0 ? ` (${cardFieldKeys.length - hiddenCount}/${cardFieldKeys.length})` : ''} ▾
            </button>
            <div id="galleryCardFieldsPopover" class="canvas-options-popover hidden" style="min-width:225px; padding:10px; gap:6px;">
              <div style="border-bottom:1px solid var(--border-color); padding-bottom:6px; margin-bottom:2px;">
                <div style="font-size:0.74rem; font-weight:600; color:var(--text-muted); margin-bottom:4px;">Spalten (Kachelansicht)</div>
                <div class="pill-group" style="width:100%; justify-content:space-between;">
                  ${['auto', '2', '3', '4', '5', '6'].map((c) => `
                    <button type="button" class="pill-btn ${(state.galleryCols || 'auto') === c ? 'active' : ''}" data-gallery-cols="${c}" style="flex:1; padding:3px 5px; font-size:0.74rem;">${c === 'auto' ? 'Auto' : c}</button>
                  `).join('')}
                </div>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--border-color); padding-bottom:5px; margin-bottom:2px;">
                <strong style="font-size:0.78rem;">Karten-Elemente</strong>
                <div style="display:flex; gap:4px;">
                  <button id="cardFieldsShowAllBtn" class="btn btn-sm" type="button" style="padding:2px 6px; font-size:0.7rem;">Alle</button>
                  <button id="cardFieldsOnlyImgBtn" class="btn btn-sm" type="button" style="padding:2px 6px; font-size:0.7rem;">Nur Bild</button>
                </div>
              </div>
              ${fieldDefs.map((fd) => `
                <label class="tag-filter-option" style="padding:3px 2px;">
                  <input type="checkbox" data-card-field="${fd.key}" ${cf[fd.key] !== false ? 'checked' : ''} />
                  <span>${fd.label}</span>
                </label>
              `).join('')}
            </div>
          </div>
          <div style="display:inline-flex; align-items:center; gap:4px;">
            <select id="gallerySortSelect" class="form-control" style="width:auto; padding:5px 10px; font-size:0.8rem; border-radius:var(--radius-pill);" aria-label="Sortierung">
              <option value="default" ${curSort === 'default' ? 'selected' : ''}>Sortierung: Standard</option>
              <option value="date" ${curSort === 'date' ? 'selected' : ''}>Datum</option>
              <option value="title" ${curSort === 'title' ? 'selected' : ''}>Titel</option>
              <option value="price" ${curSort === 'price' ? 'selected' : ''}>Preis</option>
            </select>
            <button id="gallerySortDirBtn" class="btn btn-sm" type="button" title="${isAsc ? 'Aufsteigend (klicken für absteigend)' : 'Absteigend (klicken für aufsteigend)'}" style="min-width:30px; padding:5px 8px;">${isAsc ? '↑' : '↓'}</button>
          </div>
        `;
      }

      function buildActiveFilterChipsHtml(includeScope = false) {
        if (countActiveGalleryFilters(includeScope) === 0) return '';
        const gf = state.galleryFilters || {};
        const typeLabels = { image: '🖼️ Nur Bilder', bookmark: '🔗 Nur Bookmarks', swatch: '🎨 Nur Swatches', note: '📝 Nur Textnotizen', ref: '🔗 Verknüpfungen' };
        const shopLabels = { shopping: '🛒 Einkaufsliste', idea: '💡 Idee', ordered: '📦 Bestellt', bought: '✅ Vorhanden' };
        const canvasLabels = { visible: '🎨 Auf Moodboard', hidden: '🙈 Ausgeblendet' };
        const scopeLabels = { projects: '📁 Nur Projekte', inventory: '📦 Nur Inventar', recipes: '🍳 Nur Rezepte', noDriveImg: '⚠️ Ohne Drive-Bild' };
        const chips = [];
        if (includeScope && state.allItemsScope && state.allItemsScope !== 'all') {
          chips.push(`<button class="pill-btn active" data-remove-gf="scope" type="button" style="border:1px solid var(--accent-oak); font-size:0.74rem;">${scopeLabels[state.allItemsScope] || escapeHtml(state.allItemsScope)} ✕</button>`);
        }
        if (gf.type && gf.type !== 'all') {
          chips.push(`<button class="pill-btn active" data-remove-gf="type" type="button" style="border:1px solid var(--accent-oak); font-size:0.74rem;">${typeLabels[gf.type]} ✕</button>`);
        }
        if (gf.shopStatus && gf.shopStatus !== 'all') {
          chips.push(`<button class="pill-btn active" data-remove-gf="shopStatus" type="button" style="border:1px solid var(--accent-oak); font-size:0.74rem;">${shopLabels[gf.shopStatus]} ✕</button>`);
        }
        if (gf.canvasState && gf.canvasState !== 'all') {
          chips.push(`<button class="pill-btn active" data-remove-gf="canvasState" type="button" style="border:1px solid var(--accent-oak); font-size:0.74rem;">${canvasLabels[gf.canvasState]} ✕</button>`);
        }
        if (gf.priceMin !== '' && gf.priceMin !== undefined) {
          chips.push(`<button class="pill-btn active" data-remove-gf="priceMin" type="button" style="border:1px solid var(--accent-oak); font-size:0.74rem;">ab ${escapeHtml(gf.priceMin)} € ✕</button>`);
        }
        if (gf.priceMax !== '' && gf.priceMax !== undefined) {
          chips.push(`<button class="pill-btn active" data-remove-gf="priceMax" type="button" style="border:1px solid var(--accent-oak); font-size:0.74rem;">bis ${escapeHtml(gf.priceMax)} € ✕</button>`);
        }
        if (gf.onlyWithoutTags) {
          chips.push(`<button class="pill-btn active" data-remove-gf="onlyWithoutTags" type="button" style="border:1px solid var(--accent-oak); font-size:0.74rem;">Ohne Tags ✕</button>`);
        }
        if (gf.onlyWithoutLocation) {
          chips.push(`<button class="pill-btn active" data-remove-gf="onlyWithoutLocation" type="button" style="border:1px solid var(--accent-oak); font-size:0.74rem;">Ohne Lagerort ✕</button>`);
        }
        Array.from(state.activeTagFilters).forEach((t) => {
          chips.push(`<button class="pill-btn active" data-remove-tag-chip="${escapeHtml(t)}" type="button" style="border:1px solid var(--accent-oak); font-size:0.74rem;">#${escapeHtml(t)} ✕</button>`);
        });
        Array.from(state.activeLocationFilters).forEach((l) => {
          chips.push(`<button class="pill-btn active" data-remove-loc-chip="${escapeHtml(l)}" type="button" style="border:1px solid var(--accent-oak); font-size:0.74rem;">📍 ${escapeHtml(l)} ✕</button>`);
        });
        chips.push(`<button id="clearAllGalleryFiltersBtn" class="pill-btn" type="button" style="font-size:0.74rem;">✕ Zurücksetzen</button>`);
        return `<div style="display:flex; flex-wrap:wrap; gap:4px; align-items:center;">${chips.join('')}</div>`;
      }

      function openGalleryFilterModal(includeScopeSelect, onUpdate) {
        const gf = state.galleryFilters || {};
        const scopeGroup = document.getElementById('gfScopeGroup');
        if (scopeGroup) scopeGroup.classList.toggle('hidden', !includeScopeSelect);
        document.getElementById('gfScopeSelect').value = state.allItemsScope || 'all';
        document.getElementById('gfTypeSelect').value = gf.type || 'all';
        document.getElementById('gfShopSelect').value = gf.shopStatus || 'all';
        document.getElementById('gfCanvasSelect').value = gf.canvasState || 'all';
        document.getElementById('gfPriceMin').value = gf.priceMin ?? '';
        document.getElementById('gfPriceMax').value = gf.priceMax ?? '';
        document.getElementById('gfWithoutTagsCb').checked = !!gf.onlyWithoutTags;
        document.getElementById('gfWithoutLocationCb').checked = !!gf.onlyWithoutLocation;
        document.getElementById('gfTagMatchMode').value = gf.tagMatchMode || 'all';

        const draftTags = new Set(state.activeTagFilters);
        const draftLocs = new Set(state.activeLocationFilters);

        const renderDraftLists = () => {
          const tagsBox = document.getElementById('gfTagsList');
          tagsBox.innerHTML = state.globalTags.map((tag) => {
            const active = draftTags.has(tag);
            return `<button type="button" class="pill-btn ${active ? 'active' : ''}" data-gf-tag="${escapeHtml(tag)}" style="border:1px solid ${active ? 'var(--accent-oak)' : 'var(--border-color)'}; font-size:0.78rem;">#${escapeHtml(tag)}</button>`;
          }).join('');
          tagsBox.querySelectorAll('[data-gf-tag]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const t = btn.getAttribute('data-gf-tag');
              if (draftTags.has(t)) draftTags.delete(t);
              else draftTags.add(t);
              renderDraftLists();
            });
          });

          const locsBox = document.getElementById('gfLocationsList');
          locsBox.innerHTML = state.globalLocations.map((loc) => {
            const active = draftLocs.has(loc);
            return `<button type="button" class="pill-btn ${active ? 'active' : ''}" data-gf-loc="${escapeHtml(loc)}" style="border:1px solid ${active ? 'var(--accent-oak)' : 'var(--border-color)'}; font-size:0.78rem;">📍 ${escapeHtml(loc)}</button>`;
          }).join('');
          locsBox.querySelectorAll('[data-gf-loc]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const l = btn.getAttribute('data-gf-loc');
              if (draftLocs.has(l)) draftLocs.delete(l);
              else draftLocs.add(l);
              renderDraftLists();
            });
          });
        };
        renderDraftLists();

        document.getElementById('gfResetBtn').onclick = () => {
          resetAllGalleryFilters();
          closeModal('galleryFilterModal');
          onUpdate();
        };

        document.getElementById('gfApplyBtn').onclick = () => {
          if (includeScopeSelect) {
            state.allItemsScope = document.getElementById('gfScopeSelect').value || 'all';
          }
          state.galleryFilters = {
            type: document.getElementById('gfTypeSelect').value || 'all',
            shopStatus: document.getElementById('gfShopSelect').value || 'all',
            canvasState: document.getElementById('gfCanvasSelect').value || 'all',
            priceMin: document.getElementById('gfPriceMin').value.trim(),
            priceMax: document.getElementById('gfPriceMax').value.trim(),
            tagMatchMode: document.getElementById('gfTagMatchMode').value || 'all',
            onlyWithoutTags: document.getElementById('gfWithoutTagsCb').checked,
            onlyWithoutLocation: document.getElementById('gfWithoutLocationCb').checked
          };
          state.activeTagFilters = draftTags;
          state.activeLocationFilters = draftLocs;
          closeModal('galleryFilterModal');
          onUpdate();
        };

        openModal('galleryFilterModal');
      }

      function bindGalleryFilterControls(container, onUpdate, includeScopeSelect = false) {
        document.getElementById('gallerySortSelect').addEventListener('change', (e) => {
          state.gallerySort = e.target.value;
          state.gallerySortDir = (state.gallerySort === 'title' || state.gallerySort === 'price') ? 'asc' : 'desc';
          if (state.gallerySort !== 'default') state.galleryManualSort = false;
          onUpdate();
        });
        const sortDirBtn = document.getElementById('gallerySortDirBtn');
        if (sortDirBtn) {
          sortDirBtn.addEventListener('click', () => {
            state.gallerySortDir = state.gallerySortDir === 'asc' ? 'desc' : 'asc';
            if (state.gallerySortDir === 'asc') state.galleryManualSort = false;
            onUpdate();
          });
        }
        container.querySelectorAll('[data-gmode]').forEach((btn) => {
          btn.addEventListener('click', () => {
            state.galleryMode = btn.getAttribute('data-gmode');
            onUpdate();
          });
        });

        const openFilterBtn = document.getElementById('openGalleryFilterBtn');
        if (openFilterBtn) {
          openFilterBtn.addEventListener('click', () => openGalleryFilterModal(includeScopeSelect, onUpdate));
        }

        const cardFieldsBtn = document.getElementById('galleryCardFieldsBtn');
        const cardFieldsPop = document.getElementById('galleryCardFieldsPopover');
        const cardFieldKeys = ['title', 'note', 'tags', 'location', 'status', 'badges', 'date', 'actions'];
        const applyCardFieldsToDom = () => {
          const grid = container.querySelector('.gallery-grid');
          if (grid) {
            const colInfo = getGalleryGridColsInfo();
            grid.className = [
              'gallery-grid',
              state.galleryMode === 'list' ? 'list-mode' : '',
              state.gallerySelectMode ? 'select-mode' : '',
              state.galleryManualSort ? 'manual-sort-mode' : '',
              colInfo.cls,
              getGalleryCardVisibilityClasses()
            ].filter(Boolean).join(' ');
            const numCols = Number(state.galleryCols);
            if ((state.galleryCols || 'auto') !== 'auto' && numCols >= 2 && numCols <= 6) {
              grid.style.setProperty('--gallery-cols', String(numCols));
            } else {
              grid.style.removeProperty('--gallery-cols');
            }
          }
          container.querySelectorAll('[data-gallery-cols]').forEach((b) => {
            b.classList.toggle('active', b.getAttribute('data-gallery-cols') === (state.galleryCols || 'auto'));
          });
          const tbl = container.querySelector('.gallery-table');
          if (tbl) {
            tbl.className = [
              'gallery-table',
              state.gallerySelectMode ? 'select-mode' : '',
              state.galleryManualSort ? 'manual-sort-mode' : '',
              getGalleryCardVisibilityClasses()
            ].filter(Boolean).join(' ');
          }
          const cf = state.cardFields || {};
          const hiddenCount = cardFieldKeys.filter((k) => cf[k] === false).length;
          if (cardFieldsBtn) {
            cardFieldsBtn.classList.toggle('btn-oak', hiddenCount > 0);
            cardFieldsBtn.textContent = `👁️ Karten${hiddenCount > 0 ? ` (${cardFieldKeys.length - hiddenCount}/${cardFieldKeys.length})` : ''} ▾`;
          }
          container.querySelectorAll('[data-card-field]').forEach((cb) => {
            cb.checked = cf[cb.getAttribute('data-card-field')] !== false;
          });
        };
        if (cardFieldsBtn && cardFieldsPop) {
          cardFieldsBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (window.closeAllAppPopovers) window.closeAllAppPopovers('galleryCardFieldsPopover');
            cardFieldsPop.classList.toggle('hidden');
            if (!cardFieldsPop.classList.contains('hidden') && window.fitPopoverToViewport) {
              window.fitPopoverToViewport(cardFieldsPop, false);
            }
          });
          cardFieldsPop.addEventListener('click', (e) => e.stopPropagation());
          cardFieldsPop.querySelectorAll('[data-gallery-cols]').forEach((btn) => {
            btn.addEventListener('click', () => {
              state.galleryCols = btn.getAttribute('data-gallery-cols') || 'auto';
              try { localStorage.setItem(LS_KEYS.galleryCols, state.galleryCols); } catch (err) {}
              applyCardFieldsToDom();
            });
          });
          cardFieldsPop.querySelectorAll('[data-card-field]').forEach((cb) => {
            cb.addEventListener('change', () => {
              state.cardFields[cb.getAttribute('data-card-field')] = cb.checked;
              if (typeof saveCardFields === 'function') saveCardFields();
              applyCardFieldsToDom();
            });
          });
          const showAllBtn = document.getElementById('cardFieldsShowAllBtn');
          if (showAllBtn) {
            showAllBtn.addEventListener('click', () => {
              cardFieldKeys.forEach((k) => { state.cardFields[k] = true; });
              if (typeof saveCardFields === 'function') saveCardFields();
              applyCardFieldsToDom();
            });
          }
          const onlyImgBtn = document.getElementById('cardFieldsOnlyImgBtn');
          if (onlyImgBtn) {
            onlyImgBtn.addEventListener('click', () => {
              cardFieldKeys.forEach((k) => { state.cardFields[k] = false; });
              if (typeof saveCardFields === 'function') saveCardFields();
              applyCardFieldsToDom();
            });
          }
        }

        container.querySelectorAll('[data-remove-gf]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const key = btn.getAttribute('data-remove-gf');
            if (key === 'scope') state.allItemsScope = 'all';
            else if (key === 'type' || key === 'shopStatus' || key === 'canvasState') state.galleryFilters[key] = 'all';
            else if (key === 'priceMin' || key === 'priceMax') state.galleryFilters[key] = '';
            else if (key === 'onlyWithoutTags' || key === 'onlyWithoutLocation') state.galleryFilters[key] = false;
            onUpdate();
          });
        });
        container.querySelectorAll('[data-remove-tag-chip]').forEach((btn) => {
          btn.addEventListener('click', () => {
            state.activeTagFilters.delete(btn.getAttribute('data-remove-tag-chip'));
            onUpdate();
          });
        });
        container.querySelectorAll('[data-remove-loc-chip]').forEach((btn) => {
          btn.addEventListener('click', () => {
            state.activeLocationFilters.delete(btn.getAttribute('data-remove-loc-chip'));
            onUpdate();
          });
        });
        const clearAllBtn = document.getElementById('clearAllGalleryFiltersBtn');
        if (clearAllBtn) {
          clearAllBtn.addEventListener('click', () => {
            resetAllGalleryFilters();
            onUpdate();
          });
        }
      }

      function renderAllItemsGallery(container, statsEl) {
        if (!window._loadingAllFolders && state.folders.some((f) => !state.folderContents[f.id])) {
          window._loadingAllFolders = true;
          ensureAllFoldersLoaded().finally(() => {
            window._loadingAllFolders = false;
            if (state.quickView === 'all' || state.searchScope === 'all') renderMainView();
          });
        }
        const scope = state.allItemsScope || 'all';
        const allItems = [];
        for (const [fId, data] of Object.entries(state.folderContents)) {
          if (scope === 'projects' && (isInventoryFolder(fId) || isRecipesFolder(fId))) continue;
          if (scope === 'inventory' && !isInventoryFolder(fId)) continue;
          if (scope === 'recipes' && !isRecipesFolder(fId)) continue;
          const folder = state.folders.find((f) => f.id === fId);
          const fLabel = folder ? (folder.name === '_Inventory' ? 'Inventar' : (folder.name === '_Recipes' ? 'Rezepte' : folder.name)) : '';
          for (const rawItem of (data.board.items || [])) {
            const item = resolveBoardItem(rawItem, fId);
            if (rawItem.type === 'ref' && !item.isMissingRef) continue;
            if (scope === 'noDriveImg' && (item.driveFileId || item.localDataUrl || item.type === 'swatch' || item.type === 'note')) continue;
            if (matchesSearch(item)) {
              allItems.push({ item, folderId: fId, folderName: fLabel });
            }
          }
        }
        const sortedEntries = sortGalleryItems(allItems.map((e) => ({ ...e.item, _folderLabel: e.folderName })));
        statsEl.textContent = `${sortedEntries.length} eindeutige Elemente in allen Ordnern`;

        container.innerHTML = `
          <div class="gallery-toolbar">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              ${buildGalleryFilterControlsHtml(true)}
            </div>
            ${buildActiveFilterChipsHtml(true)}
          </div>
          ${sortedEntries.length === 0
            ? '<div class="phase-placeholder">Keine passenden Elemente gefunden. Passe die Suche oder Filter an.</div>'
            : (state.galleryMode === 'list'
                ? renderGalleryTableHtml(sortedEntries, [], null, null, true)
                : (() => {
                    const colInfo = getGalleryGridColsInfo();
                    return `<div class="gallery-grid ${colInfo.cls} ${getGalleryCardVisibilityClasses()}" ${colInfo.style}>${sortedEntries.map((it) => renderItemCardHtml(it, it._folderLabel)).join('')}</div>`;
                  })())
          }
        `;
        bindGalleryFilterControls(container, () => renderAllItemsGallery(container, statsEl), true);
        bindGalleryItemEvents(container, null);
      }

      function sortGalleryItems(list) {
        const arr = list.slice();
        const dir = state.gallerySortDir === 'asc' ? 1 : -1;
        const mode = state.gallerySort === 'newest' ? 'default' : (state.gallerySort || 'default');
        if (mode === 'default') {
          if (dir === 1) arr.reverse();
        } else if (mode === 'date') {
          arr.sort((a, b) => (getItemTimestamp(a) - getItemTimestamp(b)) * dir);
        } else if (mode === 'title') {
          arr.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'de') * dir);
        } else if (mode === 'price') {
          arr.sort((a, b) => {
            const pa = (a.shopping && a.shopping.enabled) ? Number(a.shopping.price || 0) : null;
            const pb = (b.shopping && b.shopping.enabled) ? Number(b.shopping.price || 0) : null;
            if (pa === null && pb === null) return 0;
            if (pa === null) return 1;
            if (pb === null) return -1;
            return (pa - pb) * dir;
          });
        }
        return arr;
      }

      function getLinkedProjectsMap() {
        const map = new Map();
        for (const f of state.folders) {
          if (isInventoryFolder(f.id) || isRecipesFolder(f.id)) continue;
          const fc = state.folderContents[f.id];
          if (!fc || !fc.board || !Array.isArray(fc.board.items)) continue;
          for (const it of fc.board.items) {
            if (it.type !== 'ref' || !it.refItemId) continue;
            if (!map.has(it.refItemId)) map.set(it.refItemId, []);
            const arr = map.get(it.refItemId);
            if (!arr.some((p) => p.id === f.id)) arr.push({ id: f.id, name: f.name });
          }
        }
        return map;
      }

      function ensureProjectFoldersLoadedForRefs() {
        if (window._loadingProjectRefs) return;
        const missing = state.folders
          .filter((f) => !isInventoryFolder(f.id) && !isRecipesFolder(f.id) && !state.folderContents[f.id])
          .map((f) => f.id);
        if (missing.length === 0) return;
        window._loadingProjectRefs = true;
        ensureFoldersLoaded(missing).finally(() => {
          window._loadingProjectRefs = false;
          if (state.activeFolderId && (isInventoryFolder(state.activeFolderId) || isRecipesFolder(state.activeFolderId))) {
            renderMainView();
          }
        });
      }

      function renderGalleryView(container, statsEl, folderId) {
        if (state.searchScope === 'all' && (state.searchQuery.trim() || countActiveGalleryFilters(false) > 0)) {
          renderAllItemsGallery(container, statsEl);
          return;
        }
        const content = state.folderContents[folderId];
        const isInvFolder = isInventoryFolder(folderId);
        const isRecFolder = isRecipesFolder(folderId);
        if (isInvFolder || isRecFolder) ensureProjectFoldersLoadedForRefs();
        const linkedMap = (isInvFolder || isRecFolder) ? getLinkedProjectsMap() : null;
        const resolvedItems = (content.board.items || []).map((it) => resolveBoardItem(it, folderId));
        const items = sortGalleryItems(resolvedItems.filter(matchesSearch));
        const docMetaMap = (content.board && content.board.docMeta) ? content.board.docMeta : {};
        const docs = (content.driveFiles || []).filter((df) => {
          if (df.mimeType.startsWith('image/')) return false;
          const dm = docMetaMap[df.id] || {};
          return matchesSearch({
            title: dm.title || df.name,
            note: dm.note || '',
            url: dm.url || '',
            sourceUrl: '',
            location: dm.location || '',
            tags: Array.isArray(dm.tags) ? dm.tags : []
          });
        });

        statsEl.textContent = `${items.length} Elemente · ${docs.length} Drive-Dokumente`;

        container.innerHTML = `
          <div class="gallery-toolbar">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              ${buildGalleryFilterControlsHtml(false)}
              <button id="toggleManualSortBtn" class="btn btn-sm ${state.galleryManualSort ? 'btn-primary' : ''}" type="button" title="Karten per Drag &amp; Drop oder Pfeilen manuell sortieren">↕️ Sortieren</button>
              <button id="toggleBulkSelectBtn" class="btn btn-sm ${state.gallerySelectMode ? 'btn-primary' : ''}" type="button" title="Mehrere Karten auswählen">☑️ Auswählen</button>
            </div>

            ${buildActiveFilterChipsHtml()}
          </div>

          ${(state.gallerySelectMode || state.selectedGalleryIds.size > 0) ? `
            <div class="bulk-action-bar">
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <strong style="font-size:0.84rem;">${state.selectedGalleryIds.size} ausgewählt</strong>
                <button id="bulkSelectAllBtn" class="btn btn-sm" type="button">Alle (${items.length + docs.length})</button>
                <button id="bulkClearBtn" class="btn btn-sm" type="button" ${state.selectedGalleryIds.size === 0 ? 'disabled' : ''}>Aufheben</button>
              </div>
              <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                ${!isInvFolder && !isRecipesFolder(folderId) ? `<button id="bulkMoveToInvBtn" class="btn btn-oak btn-sm" type="button" ${state.selectedGalleryIds.size === 0 ? 'disabled' : ''}>📦 Ins Inventar</button><button id="bulkMoveToRecBtn" class="btn btn-sm" type="button" ${state.selectedGalleryIds.size === 0 ? 'disabled' : ''}>🍳 In Rezepte</button>` : ''}
                <button id="bulkMoveFolderBtn" class="btn btn-sm" type="button" ${state.selectedGalleryIds.size === 0 ? 'disabled' : ''}>📁 Verschieben</button>
                <button id="bulkSetLocBtn" class="btn btn-sm" type="button" ${state.selectedGalleryIds.size === 0 ? 'disabled' : ''}>📍 Lagerort</button>
                <button id="bulkSetStatusBtn" class="btn btn-sm" type="button" ${state.selectedGalleryIds.size === 0 ? 'disabled' : ''}>🏷️ Status</button>
                <button id="bulkToggleCanvasBtn" class="btn btn-sm" type="button" ${state.selectedGalleryIds.size === 0 ? 'disabled' : ''}>🎨 Moodboard an/aus</button>
                <button id="bulkDeleteBtn" class="btn btn-sm" type="button" style="color:var(--danger); border-color:var(--danger);" ${state.selectedGalleryIds.size === 0 ? 'disabled' : ''}>🗑 Löschen</button>
              </div>
            </div>
          ` : ''}

          <div id="galleryDropzone" class="dropzone ${localStorage.getItem('mb_dropzone_collapsed') === '1' ? 'collapsed' : ''}">
            <span id="galleryDropzoneLabel" class="dropzone-label">
              ${localStorage.getItem('mb_dropzone_collapsed') === '1'
                ? '📤 <strong>Bilder / PDFs hochladen</strong> (ablegen oder klicken)'
                : '<strong>Bilder oder PDFs hier ablegen</strong> oder klicken zum Hochladen (Laptop &amp; Handy-Kamera)'}
            </span>
            <button id="toggleGalleryDropzoneBtn" class="dropzone-toggle-btn" type="button" title="${localStorage.getItem('mb_dropzone_collapsed') === '1' ? 'Upload-Bereich ausklappen' : 'Upload-Bereich einklappen'}">
              ${localStorage.getItem('mb_dropzone_collapsed') === '1' ? '▾' : '▴'}
            </button>
          </div>

          ${state.galleryMode === 'list'
            ? renderGalleryTableHtml(items, docs, linkedMap, folderId, false)
            : (() => {
                const colInfo = getGalleryGridColsInfo();
                return `<div class="gallery-grid ${state.gallerySelectMode ? 'select-mode' : ''} ${state.galleryManualSort ? 'manual-sort-mode' : ''} ${colInfo.cls} ${getGalleryCardVisibilityClasses()}" ${colInfo.style}>
                  ${items.map((item) => renderItemCardHtml(item, '', linkedMap ? (linkedMap.get(item.id) || []) : [])).join('')}
                  ${docs.map((df) => renderDriveDocCardHtml(df, folderId)).join('')}
                </div>`;
              })()
          }
        `;

        document.getElementById('toggleManualSortBtn').addEventListener('click', async () => {
          if (!state.galleryManualSort) {
            if (state.searchQuery.trim() || countActiveGalleryFilters(false) > 0) {
              await uiAlert('Bitte setze zuerst Suche und aktive Filter zurück, um die Karten vollständig manuell zu sortieren.');
              return;
            }
            state.galleryManualSort = true;
            state.gallerySort = 'default';
            state.gallerySortDir = 'desc';
          } else {
            state.galleryManualSort = false;
          }
          renderGalleryView(container, statsEl, folderId);
        });

        document.getElementById('toggleBulkSelectBtn').addEventListener('click', () => {
          state.gallerySelectMode = !state.gallerySelectMode;
          if (!state.gallerySelectMode) state.selectedGalleryIds.clear();
          renderGalleryView(container, statsEl, folderId);
        });

        const bulkAll = document.getElementById('bulkSelectAllBtn');
        if (bulkAll) bulkAll.addEventListener('click', () => {
          items.forEach((it) => state.selectedGalleryIds.add(it.id));
          docs.forEach((df) => state.selectedGalleryIds.add('doc:' + df.id));
          renderGalleryView(container, statsEl, folderId);
        });
        const bulkClear = document.getElementById('bulkClearBtn');
        if (bulkClear) bulkClear.addEventListener('click', () => {
          state.selectedGalleryIds.clear();
          renderGalleryView(container, statsEl, folderId);
        });
        const bulkMoveInv = document.getElementById('bulkMoveToInvBtn');
        if (bulkMoveInv) bulkMoveInv.addEventListener('click', () => bulkMoveItemsToInventory(folderId, state.selectedGalleryIds, 'inventory'));
        const bulkMoveRec = document.getElementById('bulkMoveToRecBtn');
        if (bulkMoveRec) bulkMoveRec.addEventListener('click', () => bulkMoveItemsToInventory(folderId, state.selectedGalleryIds, 'recipes'));
        const bulkMoveFolder = document.getElementById('bulkMoveFolderBtn');
        if (bulkMoveFolder) bulkMoveFolder.addEventListener('click', () => bulkMoveItemsToFolder(folderId));
        const bulkLoc = document.getElementById('bulkSetLocBtn');
        if (bulkLoc) bulkLoc.addEventListener('click', () => bulkSetItemsLocation(folderId));
        const bulkStatus = document.getElementById('bulkSetStatusBtn');
        if (bulkStatus) bulkStatus.addEventListener('click', () => bulkSetItemsStatus(folderId));
        const bulkCanvas = document.getElementById('bulkToggleCanvasBtn');
        if (bulkCanvas) bulkCanvas.addEventListener('click', () => {
          const fc = state.folderContents[folderId];
          if (!fc) return;
          const targets = (fc.board.items || []).filter((it) => state.selectedGalleryIds.has(it.id));
          const allHidden = targets.every((it) => it.canvasHidden);
          targets.forEach((it) => { it.canvasHidden = !allHidden; });
          scheduleBoardSave(folderId);
          state.selectedGalleryIds.clear();
          renderGalleryView(container, statsEl, folderId);
        });
        const bulkDel = document.getElementById('bulkDeleteBtn');
        if (bulkDel) bulkDel.addEventListener('click', () => bulkDeleteItems(folderId));

        bindGalleryFilterControls(container, () => renderGalleryView(container, statsEl, folderId));

        const dz = document.getElementById('galleryDropzone');
        const dzToggleBtn = document.getElementById('toggleGalleryDropzoneBtn');
        const dzLabel = document.getElementById('galleryDropzoneLabel');
        if (dzToggleBtn) {
          dzToggleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const nextCollapsed = !dz.classList.contains('collapsed');
            dz.classList.toggle('collapsed', nextCollapsed);
            localStorage.setItem('mb_dropzone_collapsed', nextCollapsed ? '1' : '0');
            dzToggleBtn.textContent = nextCollapsed ? '▾' : '▴';
            dzToggleBtn.title = nextCollapsed ? 'Upload-Bereich ausklappen' : 'Upload-Bereich einklappen';
            if (dzLabel) {
              dzLabel.innerHTML = nextCollapsed
                ? '📤 <strong>Bilder / PDFs hochladen</strong> (ablegen oder klicken)'
                : '<strong>Bilder oder PDFs hier ablegen</strong> oder klicken zum Hochladen (Laptop &amp; Handy-Kamera)';
            }
          });
        }
        dz.addEventListener('click', () => document.getElementById('fileUploadInput').click());
        dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
        dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
        dz.addEventListener('drop', (e) => {
          e.preventDefault();
          dz.classList.remove('dragover');
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            handleFileUploads(e.dataTransfer.files);
          }
        });

        bindGalleryItemEvents(container, folderId);
      }

      function getItemViewMeta(item) {
        const badge = item.type === 'swatch'
          ? 'Swatch'
          : (item.type === 'note' ? 'Notiz' : (item.type === 'image' ? 'Bild' : 'Bookmark'));
        const tagsHtml = (item.tags || []).map((t) => `<span class="item-tag-pill">#${escapeHtml(t)}</span>`).join('');
        const thumbSrc = item.localDataUrl || item.previewImageUrl || '';
        const shop = item.shopping && item.shopping.enabled ? item.shopping : null;
        const shopStatus = (item.shopping && item.shopping.status) ? item.shopping.status : 'idea';
        const shopLabels = { idea: '💡 Idee', ordered: '📦 Bestellt', bought: '✅ Vorhanden' };
        const shopCardClass = `shop-${shopStatus}`;
        const priceVal = shop ? Number(shop.price || 0) : 0;
        const qtyPrefix = (shop && Number(shop.quantity || 1) > 1) ? `${Number(shop.quantity)}× ` : '';
        const shopPrefix = shop ? `🛒 ${qtyPrefix}` : '';
        const badgeText = priceVal > 0
          ? `${shopPrefix}${shopLabels[shopStatus] || '💡 Idee'} · ${priceVal.toFixed(2)} €`
          : `${shopPrefix}${shopLabels[shopStatus] || '💡 Idee'}`;
        const linkUrl = item.url || item.sourceUrl || '';
        const isBulkSel = state.selectedGalleryIds.has(item.id);
        const missingDriveImg = (item.type === 'image' || item.type === 'bookmark') && !item.driveFileId && !item.localDataUrl;
        const dateStr = formatShortDate(getItemTimestamp(item));
        return { badge, tagsHtml, thumbSrc, shop, shopStatus, shopCardClass, badgeText, linkUrl, isBulkSel, missingDriveImg, dateStr };
      }

      function renderItemTableRowHtml(item, folderLabel = '', linkedProjects = []) {
        const m = getItemViewMeta(item);
        const linkedHtml = linkedProjects.length > 0 ? (() => {
          const namesTitle = linkedProjects.map((p) => p.name).join(', ');
          const linkedText = linkedProjects.length === 1 ? `🔗 ${linkedProjects[0].name}` : `🔗 In ${linkedProjects.length} Projekten`;
          return `<div><button type="button" data-open-linked-projects="${item.id}" title="Verknüpft in: ${escapeHtml(namesTitle)}" style="background:none; border:none; padding:2px 0; font-size:0.74rem; color:var(--accent-oak); cursor:pointer; text-align:left; font-weight:500;">${escapeHtml(linkedText)}</button></div>`;
        })() : '';
        const refBadge = item.isRef ? (isRecipesFolder(item.targetFolderId) ? '<span class="item-tag-pill">🍳 Rezept</span>' : '<span class="item-tag-pill">🔗 Inventar</span>') : '';
        return `
          <tr class="item-card ${m.isBulkSel ? 'bulk-selected' : ''}" data-item-id="${item.id}">
            ${state.gallerySelectMode ? `<td><input type="checkbox" data-select-item="${item.id}" ${m.isBulkSel ? 'checked' : ''} title="Auswählen" style="width:18px; height:18px; accent-color:var(--accent-fir); cursor:pointer;" /></td>` : ''}
            ${state.galleryManualSort ? `
              <td>
                <div class="item-sort-controls">
                  <button type="button" data-sort-move="-1" data-sort-id="${item.id}" title="Nach oben verschieben" aria-label="Nach oben verschieben">▲</button>
                  <span class="item-sort-sep" aria-hidden="true"></span>
                  <button type="button" data-sort-move="1" data-sort-id="${item.id}" title="Nach unten verschieben" aria-label="Nach unten verschieben">▼</button>
                </div>
              </td>
            ` : ''}
            <td>
              <div class="gallery-table-thumb" data-open-item="${item.id}">
                ${item.type === 'swatch'
                  ? `<div style="width:100%; height:100%; background-color:${escapeHtml(item.swatchColor || '#C59B6D')};" title="${escapeHtml((item.swatchColor || '#C59B6D').toUpperCase())}"></div>`
                  : (item.type === 'note'
                      ? '<span style="font-size:1.3rem;">📝</span>'
                      : (m.thumbSrc
                          ? `<img src="${escapeHtml(m.thumbSrc)}" alt="${escapeHtml(item.title)}" data-drive-img="${item.driveFileId || ''}" loading="lazy" />`
                          : (item.driveFileId
                              ? `<img alt="${escapeHtml(item.title)}" data-drive-img="${item.driveFileId}" loading="lazy" />`
                              : `<span>🔗</span>`)))
                }
              </div>
            </td>
            <td style="min-width:210px; max-width:340px;">
              <div class="item-title" style="cursor:pointer;" data-open-item="${item.id}">${escapeHtml(item.title || 'Ohne Titel')}</div>
              ${item.note ? `<div class="item-note md-content">${renderMarkdown(item.note)}</div>` : ''}
              ${folderLabel ? `<div style="font-size:0.72rem; color:var(--accent-oak); margin-top:2px;">📁 ${escapeHtml(folderLabel)}</div>` : ''}
              ${linkedHtml}
              ${m.linkUrl ? `<div style="margin-top:2px;"><a href="${escapeHtml(m.linkUrl)}" target="_blank" rel="noopener" style="font-size:0.74rem;">↗ Quelle</a></div>` : ''}
            </td>
            <td class="col-badges" style="white-space:nowrap;">
              <span class="item-tag-pill">${m.badge}</span>
              ${refBadge}
              ${m.missingDriveImg ? '<div><span class="item-no-drive-pill">⚠️ Kein Drive-Bild</span></div>' : ''}
            </td>
            <td class="col-tags" style="min-width:130px;">
              ${m.tagsHtml ? `<div class="item-tags">${m.tagsHtml}</div>` : '<span style="color:var(--text-muted);">—</span>'}
            </td>
            <td class="col-location" style="white-space:nowrap;">
              ${item.location ? `<span class="item-loc-pill">📍 ${escapeHtml(item.location)}</span>` : '<span style="color:var(--text-muted);">—</span>'}
            </td>
            <td class="col-status" style="white-space:nowrap;">
              <span class="gallery-table-status status-${m.shopStatus}">${escapeHtml(m.badgeText)}</span>
            </td>
            <td class="col-date" style="white-space:nowrap;">
              <span class="item-date">${m.dateStr ? escapeHtml(m.dateStr) : '—'}</span>
            </td>
            <td class="col-actions" style="white-space:nowrap;">
              <div class="item-actions" style="justify-content:flex-end;">
                <button class="btn-icon" data-toggle-shop="${item.id}" type="button" title="${m.shop ? 'Auf der Einkaufsliste (klicken zum Entfernen)' : 'Auf Einkaufsliste setzen'}" style="${m.shop ? 'background:var(--accent-fir); color:#fff;' : ''}">🛒</button>
                <button class="btn-icon" data-edit-item="${item.id}" type="button" title="Bearbeiten">✎</button>
                <button class="btn-icon" data-item-menu="${item.id}" type="button" title="Weitere Aktionen">⋯</button>
              </div>
            </td>
          </tr>
        `;
      }

      function renderDriveDocTableRowHtml(df, folderId = state.activeFolderId) {
        let icon = '📄';
        let label = 'Datei';
        if (df.mimeType.includes('document')) { icon = '📝'; label = 'Google Doc'; }
        else if (df.mimeType.includes('spreadsheet')) { icon = '📊'; label = 'Google Sheet'; }
        else if (df.mimeType.includes('pdf')) { icon = '📕'; label = 'PDF'; }
        const fc = folderId ? state.folderContents[folderId] : null;
        const dm = (fc && fc.board && fc.board.docMeta && fc.board.docMeta[df.id]) ? fc.board.docMeta[df.id] : {};
        const displayTitle = dm.title || df.name;
        const dmTagsHtml = (Array.isArray(dm.tags) ? dm.tags : []).map((t) => `<span class="item-tag-pill">#${escapeHtml(t)}</span>`).join('');
        const dmLinkUrl = dm.url || '';
        const isBulkSel = state.selectedGalleryIds.has('doc:' + df.id);
        const isPdf = df.mimeType.includes('pdf');
        const cachedPdfThumb = isPdf ? state.objectUrls.get('pdfthumb:' + df.id) : '';
        const dateStr = df.modifiedTime ? formatShortDate(Date.parse(df.modifiedTime)) : '';
        return `
          <tr class="item-card ${isBulkSel ? 'bulk-selected' : ''}" data-doc-id="${df.id}">
            ${state.gallerySelectMode ? `<td><input type="checkbox" data-select-doc="${df.id}" ${isBulkSel ? 'checked' : ''} title="Auswählen" style="width:18px; height:18px; accent-color:var(--accent-fir); cursor:pointer;" /></td>` : ''}
            ${state.galleryManualSort ? '<td></td>' : ''}
            <td>
              <a class="gallery-table-thumb" data-doc-thumb="${df.id}" href="${escapeHtml(df.webViewLink || '#')}" target="_blank" rel="noopener" style="text-decoration:none;">
                ${isPdf ? `<img data-pdf-thumb="${df.id}" src="${cachedPdfThumb ? escapeHtml(cachedPdfThumb) : ''}" alt="${escapeHtml(displayTitle)}" style="display:${cachedPdfThumb ? 'block' : 'none'};" />` : ''}
                <span style="${cachedPdfThumb ? 'display:none;' : ''}">${icon}</span>
              </a>
            </td>
            <td style="min-width:210px; max-width:340px;">
              <div class="item-title">${escapeHtml(displayTitle)}</div>
              ${dm.note ? `<p class="item-note">${escapeHtml(dm.note)}</p>` : ''}
              ${dmLinkUrl ? `<div style="margin-top:2px;"><a href="${escapeHtml(dmLinkUrl)}" target="_blank" rel="noopener" style="font-size:0.74rem;">↗ Quelle</a></div>` : ''}
            </td>
            <td class="col-badges" style="white-space:nowrap;"><span class="item-tag-pill">${label}</span></td>
            <td class="col-tags" style="min-width:130px;">${dmTagsHtml ? `<div class="item-tags">${dmTagsHtml}</div>` : '<span style="color:var(--text-muted);">—</span>'}</td>
            <td class="col-location" style="white-space:nowrap;">${dm.location ? `<span class="item-loc-pill">📍 ${escapeHtml(dm.location)}</span>` : '<span style="color:var(--text-muted);">—</span>'}</td>
            <td class="col-status" style="white-space:nowrap;"><span style="color:var(--text-muted);">—</span></td>
            <td class="col-date" style="white-space:nowrap;"><span class="item-date">${dateStr ? escapeHtml(dateStr) : '—'}</span></td>
            <td class="col-actions" style="white-space:nowrap;">
              <div class="item-actions" style="justify-content:flex-end;">
                <a class="btn-icon" href="${escapeHtml(df.webViewLink || '#')}" target="_blank" rel="noopener" title="In Google Drive öffnen">↗</a>
                <button class="btn-icon" data-rename-doc="${df.id}" type="button" title="Metadaten &amp; Namen bearbeiten">✎</button>
                <button class="btn-icon" data-doc-menu="${df.id}" type="button" title="Weitere Aktionen">⋯</button>
              </div>
            </td>
          </tr>
        `;
      }

      function renderGalleryTableHtml(items, docs, linkedMap, folderId, isAllItems = false) {
        const cls = [
          'gallery-table',
          state.gallerySelectMode ? 'select-mode' : '',
          state.galleryManualSort ? 'manual-sort-mode' : '',
          getGalleryCardVisibilityClasses()
        ].filter(Boolean).join(' ');
        return `
          <div class="gallery-table-wrap">
            <table class="${cls}">
              <thead>
                <tr>
                  ${state.gallerySelectMode ? '<th style="width:32px;"></th>' : ''}
                  ${state.galleryManualSort ? '<th style="width:64px;">Reihenf.</th>' : ''}
                  <th style="width:64px;">Bild</th>
                  <th>Titel &amp; Beschreibung</th>
                  <th class="col-badges">Typ</th>
                  <th class="col-tags">Tags</th>
                  <th class="col-location">Lagerort</th>
                  <th class="col-status">Status &amp; Preis</th>
                  <th class="col-date">Datum</th>
                  <th class="col-actions" style="text-align:right;">Aktionen</th>
                </tr>
              </thead>
              <tbody>
                ${items.map((it) => renderItemTableRowHtml(it, isAllItems ? (it._folderLabel || '') : '', linkedMap ? (linkedMap.get(it.id) || []) : [])).join('')}
                ${docs.map((df) => renderDriveDocTableRowHtml(df, folderId)).join('')}
              </tbody>
            </table>
          </div>
        `;
      }

      function renderItemCardHtml(item, folderLabel = '', linkedProjects = []) {
        const m = getItemViewMeta(item);
        const { badge, tagsHtml, thumbSrc, shop, shopStatus, shopCardClass, badgeText, linkUrl, isBulkSel, missingDriveImg, dateStr } = m;
        return `
          <article class="item-card ${shopCardClass} ${isBulkSel ? 'bulk-selected' : ''} ${missingDriveImg ? 'no-drive-img' : ''}" data-item-id="${item.id}">
            <div class="item-thumb" data-open-item="${item.id}">
              <input type="checkbox" class="item-select-cb" data-select-item="${item.id}" ${isBulkSel ? 'checked' : ''} title="Auswählen" />
              ${item.type === 'swatch'
                ? `<div class="swatch-thumb-box" style="background-color:${escapeHtml(item.swatchColor || '#C59B6D')};"><span class="swatch-hex-chip">${escapeHtml((item.swatchColor || '#C59B6D').toUpperCase())}</span></div>`
                : (item.type === 'note'
                    ? `<div class="note-thumb-box"><div style="font-size:1.2rem;">📝</div><div class="note-thumb-preview md-content">${renderMarkdown(item.note || item.title || 'Textnotiz')}</div></div>`
                    : (thumbSrc
                        ? `<img src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(item.title)}" data-drive-img="${item.driveFileId || ''}" loading="lazy" />`
                        : (item.driveFileId
                            ? `<img alt="${escapeHtml(item.title)}" data-drive-img="${item.driveFileId}" loading="lazy" />`
                            : `<div class="doc-icon-box"><span>🔗</span><span class="doc-icon-label">Web-Link</span></div>`)))
              }
              <span class="item-type-badge">${badge}</span>
              ${item.isRef ? (isRecipesFolder(item.targetFolderId) ? '<span class="item-ref-badge" title="Verknüpftes Rezept">🍳 Rezept</span>' : '<span class="item-ref-badge" title="Verknüpftes Element aus dem Inventar">🔗 Inventar</span>') : ''}
              <span class="price-badge status-${shopStatus}">${badgeText}</span>
              <div class="item-sort-controls">
                <button type="button" data-sort-move="-1" data-sort-id="${item.id}" title="Nach vorne verschieben" aria-label="Nach vorne verschieben">
                  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="10 3 5 8 10 13"/></svg>
                </button>
                <span class="item-sort-sep" aria-hidden="true"></span>
                <button type="button" data-sort-move="1" data-sort-id="${item.id}" title="Nach hinten verschieben" aria-label="Nach hinten verschieben">
                  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 3 11 8 6 13"/></svg>
                </button>
              </div>
            </div>
            <div class="item-body">
              <div style="min-width:0; flex:1;">
                <h3 class="item-title">${escapeHtml(item.title || 'Ohne Titel')}</h3>
                ${item.note ? `<div class="item-note md-content">${renderMarkdown(item.note)}</div>` : ''}
                ${folderLabel ? `<div style="font-size:0.72rem; color:var(--accent-oak); margin-top:3px;">📁 ${escapeHtml(folderLabel)}</div>` : ''}
                ${linkedProjects.length > 0 ? (() => {
                  const namesTitle = linkedProjects.map((p) => p.name).join(', ');
                  const linkedText = linkedProjects.length === 1 ? `🔗 ${linkedProjects[0].name}` : `🔗 In ${linkedProjects.length} Projekten`;
                  return `<div><button type="button" data-open-linked-projects="${item.id}" title="Verknüpft in: ${escapeHtml(namesTitle)}" style="background:none; border:none; padding:2px 0; font-size:0.74rem; color:var(--accent-oak); cursor:pointer; text-align:left; font-weight:500;">${escapeHtml(linkedText)}</button></div>`;
                })() : ''}
                ${item.location ? `<div><span class="item-loc-pill">📍 ${escapeHtml(item.location)}</span></div>` : ''}
                ${missingDriveImg ? '<div><span class="item-no-drive-pill" title="Kein Bild in Google Drive gespeichert – über ✏️ Bearbeiten nachladbar">⚠️ Kein Drive-Bild</span></div>' : ''}
                ${tagsHtml ? `<div class="item-tags">${tagsHtml}</div>` : ''}
              </div>
              <div class="item-meta">
                <span style="display:inline-flex; align-items:center; gap:8px; min-width:0; flex-wrap:wrap;">
                  ${linkUrl ? `<a href="${escapeHtml(linkUrl)}" target="_blank" rel="noopener" style="font-size:0.75rem;">↗ Quelle</a>` : ''}
                  ${dateStr ? `<span class="item-date" title="Erstellt am ${escapeHtml(dateStr)}">${escapeHtml(dateStr)}</span>` : ''}
                </span>
                <div class="item-actions">
                  <button class="btn-icon" data-toggle-shop="${item.id}" type="button" title="${shop ? 'Auf der Einkaufsliste (klicken zum Entfernen)' : 'Auf Einkaufsliste setzen'}" style="${shop ? 'background:var(--accent-fir); color:#fff;' : ''}">🛒</button>
                  <button class="btn-icon" data-edit-item="${item.id}" type="button" title="Bearbeiten">✎</button>
                  <button class="btn-icon" data-item-menu="${item.id}" type="button" title="Weitere Aktionen">⋯</button>
                </div>
              </div>
            </div>
          </article>
        `;
      }

      function renderDriveDocCardHtml(df, folderId = state.activeFolderId) {
        let icon = '📄';
        let label = 'Datei';
        if (df.mimeType.includes('document')) { icon = '📝'; label = 'Google Doc'; }
        else if (df.mimeType.includes('spreadsheet')) { icon = '📊'; label = 'Google Sheet'; }
        else if (df.mimeType.includes('pdf')) { icon = '📕'; label = 'PDF'; }

        const fc = folderId ? state.folderContents[folderId] : null;
        const dm = (fc && fc.board && fc.board.docMeta && fc.board.docMeta[df.id]) ? fc.board.docMeta[df.id] : {};
        const displayTitle = dm.title || df.name;
        const dmTagsHtml = (Array.isArray(dm.tags) ? dm.tags : []).map((t) => `<span class="item-tag-pill">#${escapeHtml(t)}</span>`).join('');
        const dmLinkUrl = dm.url || '';

        const docKey = 'doc:' + df.id;
        const isBulkSel = state.selectedGalleryIds.has(docKey);
        const isPdf = df.mimeType.includes('pdf');
        const cachedPdfThumb = isPdf ? state.objectUrls.get('pdfthumb:' + df.id) : '';
        return `
          <article class="item-card ${isBulkSel ? 'bulk-selected' : ''}" data-doc-id="${df.id}">
            <a class="item-thumb" data-doc-thumb="${df.id}" href="${escapeHtml(df.webViewLink || '#')}" target="_blank" rel="noopener" style="text-decoration:none;">
              <input type="checkbox" class="item-select-cb" data-select-doc="${df.id}" ${isBulkSel ? 'checked' : ''} title="Auswählen" />
              ${isPdf ? `<img data-pdf-thumb="${df.id}" src="${cachedPdfThumb ? escapeHtml(cachedPdfThumb) : ''}" alt="${escapeHtml(displayTitle)}" style="display:${cachedPdfThumb ? 'block' : 'none'}; width:100%; height:100%; object-fit:cover;" />` : ''}
              <div class="doc-icon-box" style="${cachedPdfThumb ? 'display:none;' : ''}">
                <span>${icon}</span>
                <span class="doc-icon-label">${label}</span>
              </div>
              <span class="item-type-badge">${label}</span>
            </a>
            <div class="item-body">
              <div style="min-width:0; flex:1;">
                <h3 class="item-title">${escapeHtml(displayTitle)}</h3>
                ${dm.note ? `<p class="item-note">${escapeHtml(dm.note)}</p>` : ''}
                ${dm.location ? `<div><span class="item-loc-pill">📍 ${escapeHtml(dm.location)}</span></div>` : ''}
                ${dmTagsHtml ? `<div class="item-tags">${dmTagsHtml}</div>` : ''}
              </div>
              <div class="item-meta">
                <span>${dmLinkUrl ? `<a href="${escapeHtml(dmLinkUrl)}" target="_blank" rel="noopener" style="color:var(--accent-oak); text-decoration:none;">↗ Quelle</a>` : 'Google Drive Datei'}</span>
                <div class="item-actions">
                  <a class="btn-icon" href="${escapeHtml(df.webViewLink || '#')}" target="_blank" rel="noopener" title="In Google Drive öffnen">↗</a>
                  <button class="btn-icon" data-rename-doc="${df.id}" type="button" title="Metadaten &amp; Namen bearbeiten">✎</button>
                  <button class="btn-icon" data-doc-menu="${df.id}" type="button" title="Weitere Aktionen">⋯</button>
                </div>
              </div>
            </div>
          </article>
        `;
      }

      function bindGalleryItemEvents(container, folderId) {
        // Drive-Bilder CORS-frei über alt=media -> Blob -> ObjectURL nachladen (Lazy-Loading für lange Listen)
        hydrateDriveImages(container, { lazy: true });

        if (folderId && state.galleryManualSort) {
          const moveGalleryItem = (itemId, targetId, stepDir = 0) => {
            const fc = state.folderContents[folderId];
            if (!fc || !Array.isArray(fc.board.items)) return;
            const arr = fc.board.items;
            const fromIdx = arr.findIndex((it) => it.id === itemId);
            if (fromIdx === -1) return;
            let toIdx = fromIdx;
            if (stepDir !== 0) {
              toIdx = Math.max(0, Math.min(arr.length - 1, fromIdx + stepDir));
            } else if (targetId && targetId !== itemId) {
              toIdx = arr.findIndex((it) => it.id === targetId);
              if (toIdx === -1) return;
            }
            if (toIdx === fromIdx) return;
            const [moved] = arr.splice(fromIdx, 1);
            arr.splice(toIdx, 0, moved);
            scheduleBoardSave(folderId);
            renderMainView();
          };

          container.querySelectorAll('[data-sort-move]').forEach((btn) => {
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              e.preventDefault();
              const id = btn.getAttribute('data-sort-id');
              const dir = Number(btn.getAttribute('data-sort-move')) || 0;
              moveGalleryItem(id, null, dir);
            });
          });

          let draggingItemId = null;
          container.querySelectorAll('.item-card[data-item-id]').forEach((card) => {
            const id = card.getAttribute('data-item-id');
            card.setAttribute('draggable', 'true');
            card.addEventListener('dragstart', (e) => {
              draggingItemId = id;
              card.classList.add('sort-dragging');
              if (e.dataTransfer) {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', id);
              }
            });
            card.addEventListener('dragover', (e) => {
              if (!draggingItemId || draggingItemId === id) return;
              e.preventDefault();
              card.classList.add('sort-drop-before');
            });
            card.addEventListener('dragleave', () => {
              card.classList.remove('sort-drop-before');
            });
            card.addEventListener('drop', (e) => {
              e.preventDefault();
              card.classList.remove('sort-drop-before');
              if (draggingItemId && draggingItemId !== id) {
                moveGalleryItem(draggingItemId, id, 0);
              }
            });
            card.addEventListener('dragend', () => {
              draggingItemId = null;
              container.querySelectorAll('.sort-dragging, .sort-drop-before').forEach((el) => {
                el.classList.remove('sort-dragging', 'sort-drop-before');
              });
            });
          });
        }

        container.querySelectorAll('[data-rename-doc]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const docId = btn.getAttribute('data-rename-doc');
            const fc = state.folderContents[folderId];
            const df = fc ? (fc.driveFiles || []).find((x) => x.id === docId) : null;
            if (df) openDriveDocModal(df, folderId);
          });
        });

        container.querySelectorAll('[data-doc-menu]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const docId = btn.getAttribute('data-doc-menu');
            const fc = state.folderContents[folderId];
            const df = fc ? (fc.driveFiles || []).find((x) => x.id === docId) : null;
            if (!df) return;

            const old = document.getElementById('itemMenuPopover');
            if (old) {
              const same = old.getAttribute('data-for') === docId;
              old.remove();
              if (same) return;
            }

            const rect = btn.getBoundingClientRect();
            const menu = document.createElement('div');
            menu.id = 'itemMenuPopover';
            menu.setAttribute('data-for', docId);
            menu.className = 'tree-menu-popover';
            menu.style.top = `${Math.min(window.innerHeight - 130, rect.bottom + 4)}px`;
            menu.style.left = `${Math.max(10, Math.min(window.innerWidth - 195, rect.right - 180))}px`;
            menu.innerHTML = `
              <button class="tree-menu-item" data-doc-action="move" type="button">📁 Verschieben</button>
              <button class="tree-menu-item" data-doc-action="delete" type="button" style="color:var(--danger);">🗑 Löschen</button>
            `;
            menu.addEventListener('click', (ev) => ev.stopPropagation());
            menu.querySelector('[data-doc-action="move"]').addEventListener('click', () => {
              menu.remove();
              const options = buildFolderOptionList(new Set(), false, new Set([folderId]));
              if (options.length === 0) {
                uiAlert('Kein anderer Zielordner vorhanden.');
                return;
              }
              openFolderSelectModal({
                title: `„${df.name}“ verschieben`,
                desc: 'Wähle den Zielordner:',
                options,
                confirmText: 'Verschieben',
                onConfirm: async (targetId) => {
                  if (state.mode === 'drive') {
                    showSyncStatus('Verschiebe Datei in Drive…', true);
                    try {
                      await DriveAdapter.moveFile(df.id, folderId, targetId);
                    } catch (err) {
                      await uiAlert('Fehler beim Verschieben: ' + err.message, 'Fehler');
                      showSyncStatus('', false);
                      return;
                    }
                    showSyncStatus('', false);
                  }
                  fc.driveFiles = (fc.driveFiles || []).filter((x) => x.id !== df.id);
                  if (state.folderContents[targetId]) {
                    state.folderContents[targetId].driveFiles.unshift(df);
                  }
                  renderMainView();
                }
              });
            });
            menu.querySelector('[data-doc-action="delete"]').addEventListener('click', async () => {
              menu.remove();
              if (!(await uiConfirm(`Datei „${df.name}“ wirklich in den Papierkorb verschieben?`, 'Datei löschen', 'Löschen'))) return;
              if (state.mode === 'drive') {
                showSyncStatus('Lösche Datei in Drive…', true);
                try {
                  await DriveAdapter.trashFile(df.id);
                } catch (err) {
                  await uiAlert('Fehler beim Löschen: ' + err.message, 'Fehler');
                  showSyncStatus('', false);
                  return;
                }
                showSyncStatus('', false);
              }
              fc.driveFiles = (fc.driveFiles || []).filter((x) => x.id !== df.id);
              renderMainView();
            });
            document.body.appendChild(menu);
            document.addEventListener('click', () => menu.remove(), { once: true });
          });
        });

        container.querySelectorAll('[data-select-doc]').forEach((cb) => {
          cb.addEventListener('click', (e) => e.stopPropagation());
          cb.addEventListener('change', () => {
            const docKey = 'doc:' + cb.getAttribute('data-select-doc');
            if (cb.checked) state.selectedGalleryIds.add(docKey);
            else state.selectedGalleryIds.delete(docKey);
            renderMainView();
          });
        });

        container.querySelectorAll('[data-doc-thumb]').forEach((a) => {
          a.addEventListener('click', (e) => {
            if (!state.gallerySelectMode) return;
            e.preventDefault();
            const docKey = 'doc:' + a.getAttribute('data-doc-thumb');
            if (state.selectedGalleryIds.has(docKey)) state.selectedGalleryIds.delete(docKey);
            else state.selectedGalleryIds.add(docKey);
            renderMainView();
          });
        });

        const pdfThumbEls = Array.from(container.querySelectorAll('img[data-pdf-thumb]')).filter((el) => !el.getAttribute('src'));
        if (pdfThumbEls.length > 0 && state.mode === 'drive') {
          (async () => {
            if (!window.pdfjsLib) {
              await new Promise((resolve, reject) => {
                const s = document.createElement('script');
                s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
                s.onload = resolve;
                s.onerror = reject;
                document.head.appendChild(s);
              }).catch(() => {});
              if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
                window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
              }
            }
            if (!window.pdfjsLib) return;
            for (const imgEl of pdfThumbEls) {
              const docId = imgEl.getAttribute('data-pdf-thumb');
              if (!docId || !imgEl.isConnected) continue;
              try {
                const blobUrl = await DriveAdapter.fetchBlobUrl(docId);
                if (!blobUrl) continue;
                const pdf = await window.pdfjsLib.getDocument(blobUrl).promise;
                const page = await pdf.getPage(1);
                const vp = page.getViewport({ scale: 0.6 });
                const c = document.createElement('canvas');
                c.width = vp.width;
                c.height = vp.height;
                await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
                const dataUrl = c.toDataURL('image/jpeg', 0.8);
                state.objectUrls.set('pdfthumb:' + docId, dataUrl);
                if (imgEl.isConnected) {
                  imgEl.src = dataUrl;
                  imgEl.style.display = 'block';
                  const iconBox = imgEl.parentElement && imgEl.parentElement.querySelector('.doc-icon-box');
                  if (iconBox) iconBox.style.display = 'none';
                }
              } catch (err) {}
            }
          })();
        }

        container.querySelectorAll('[data-select-item]').forEach((cb) => {
          cb.addEventListener('click', (e) => e.stopPropagation());
          cb.addEventListener('change', () => {
            const id = cb.getAttribute('data-select-item');
            if (cb.checked) state.selectedGalleryIds.add(id);
            else state.selectedGalleryIds.delete(id);
            renderMainView();
          });
        });

        container.querySelectorAll('[data-open-item]').forEach((el) => {
          el.addEventListener('click', () => {
            const id = el.getAttribute('data-open-item');
            if (state.gallerySelectMode) {
              if (state.selectedGalleryIds.has(id)) state.selectedGalleryIds.delete(id);
              else state.selectedGalleryIds.add(id);
              renderMainView();
              return;
            }
            const found = findItemWithFolder(id);
            if (!found) return;
            const resolved = resolveBoardItem(found.item, found.fId);
            if (resolved.type === 'bookmark' && resolved.url) {
              window.open(resolved.url, '_blank', 'noopener');
              return;
            }
            openItemDetailPanel(found.item);
          });
        });

        container.querySelectorAll('[data-open-linked-projects]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const itemId = btn.getAttribute('data-open-linked-projects');
            const projects = getLinkedProjectsMap().get(itemId) || [];
            if (projects.length === 0) return;
            if (projects.length === 1) {
              openFolder(projects[0].id);
              return;
            }
            const old = document.getElementById('itemMenuPopover');
            if (old) old.remove();
            const rect = btn.getBoundingClientRect();
            const menu = document.createElement('div');
            menu.id = 'itemMenuPopover';
            menu.className = 'tree-menu-popover';
            menu.innerHTML = `<div style="padding:4px 8px; font-size:0.72rem; color:var(--text-muted); font-weight:600;">Verknüpft in Projekten:</div>` +
              projects.map((p) => `<button class="tree-menu-item" data-jump-proj="${escapeHtml(p.id)}" type="button">📁 ${escapeHtml(p.name)}</button>`).join('');
            menu.addEventListener('click', (ev) => ev.stopPropagation());
            menu.querySelectorAll('[data-jump-proj]').forEach((pBtn) => {
              pBtn.addEventListener('click', () => {
                menu.remove();
                openFolder(pBtn.getAttribute('data-jump-proj'));
              });
            });
            positionPopoverMenu(menu, rect, false);
            document.addEventListener('click', () => menu.remove(), { once: true });
          });
        });

        container.querySelectorAll('[data-edit-item]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-edit-item');
            const item = findItemById(id);
            if (item) openItemDetailPanel(item);
          });
        });

        container.querySelectorAll('[data-item-menu]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = btn.getAttribute('data-item-menu');
            const found = findItemWithFolder(id);
            if (!found) return;
            const { item, fId } = found;

            const old = document.getElementById('itemMenuPopover');
            if (old) {
              const same = old.getAttribute('data-for') === id;
              old.remove();
              if (same) return;
            }

            const rect = btn.getBoundingClientRect();
            const menu = document.createElement('div');
            menu.id = 'itemMenuPopover';
            menu.setAttribute('data-for', id);
            menu.className = 'tree-menu-popover';
            const canMoveToInv = !isInventoryFolder(fId) && !isRecipesFolder(fId) && item.type !== 'ref';
            const delLabel = item.type === 'ref' ? '🔗 Aus Projekt entfernen' : '🗑 Löschen';
            menu.innerHTML = `
              <button class="tree-menu-item" data-im-action="canvas" type="button">
                ${item.canvasHidden ? '🎨 Auf Moodboard zeigen' : '🎨 Vom Moodboard ausblenden'}
              </button>
              ${canMoveToInv ? '<button class="tree-menu-item" data-im-action="move-inv" type="button">📦 Ins Inventar verschieben</button><button class="tree-menu-item" data-im-action="move-rec" type="button">🍳 In Rezepte verschieben</button>' : ''}
              <button class="tree-menu-item" data-im-action="delete" type="button" style="color:var(--danger);">
                ${delLabel}
              </button>
            `;
            menu.addEventListener('click', (ev) => ev.stopPropagation());
            menu.querySelector('[data-im-action="canvas"]').addEventListener('click', () => {
              menu.remove();
              item.canvasHidden = !item.canvasHidden;
              scheduleBoardSave(fId);
              renderMainView();
            });
            const moveInvBtn = menu.querySelector('[data-im-action="move-inv"]');
            if (moveInvBtn) {
              moveInvBtn.addEventListener('click', () => {
                menu.remove();
                openMoveToInventoryModal(item, fId, 'inventory');
              });
            }
            const moveRecBtn = menu.querySelector('[data-im-action="move-rec"]');
            if (moveRecBtn) {
              moveRecBtn.addEventListener('click', () => {
                menu.remove();
                openMoveToInventoryModal(item, fId, 'recipes');
              });
            }
            menu.querySelector('[data-im-action="delete"]').addEventListener('click', () => {
              menu.remove();
              deleteItemById(id, folderId || fId);
            });
            positionPopoverMenu(menu, rect, true);
            document.addEventListener('click', () => menu.remove(), { once: true });
          });
        });

        container.querySelectorAll('[data-toggle-shop]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-toggle-shop');
            const found = findItemWithFolder(id);
            if (!found) return;
            const { item, fId } = found;
            if (!item.shopping) item.shopping = { enabled: false, price: 0, quantity: 1, status: 'idea' };
            item.shopping.enabled = !item.shopping.enabled;
            scheduleBoardSave(fId);
            renderMainView();
          });
        });
      }

      function findItemById(itemId) {
        const res = findItemWithFolder(itemId);
        return res ? res.item : null;
      }

      function findItemWithFolder(itemId) {
        for (const [fId, data] of Object.entries(state.folderContents)) {
          const found = (data.board.items || []).find((i) => i.id === itemId);
          if (found) return { item: found, fId };
        }
        return null;
      }

      async function deleteItemById(itemId, folderId) {
        const targetFolderId = folderId || state.activeFolderId;
        const content = state.folderContents[targetFolderId];
        if (!content) return;
        const item = content.board.items.find((i) => i.id === itemId);
        if (!item) return;

        const isRef = item.type === 'ref';
        const isInv = isInventoryFolder(targetFolderId);
        const isRec = isRecipesFolder(targetFolderId);
        const msg = isRef
          ? 'Verknüpfung aus diesem Projekt entfernen? (Das Original bleibt erhalten.)'
          : ((isInv || isRec)
            ? `Dieses Original-Element wirklich aus ${isRec ? 'den Rezepten' : 'dem Inventar'} löschen? Zugehörige Verknüpfungen in Projekten werden ebenfalls entfernt.`
            : 'Dieses Element wirklich entfernen?');
        if (!(await uiConfirm(msg, isRef ? 'Verknüpfung entfernen' : 'Element löschen', isRef ? 'Entfernen' : 'Löschen'))) return;

        content.board.items = content.board.items.filter((i) => i.id !== itemId);
        scheduleBoardSave(targetFolderId);
        if ((isInv || isRec) && !isRef) {
          await removeInventoryRefsAcrossProjects(new Set([itemId]));
        }
        if (!isRef && item.driveFileId && state.mode === 'drive') {
          try { await DriveAdapter.trashFile(item.driveFileId); } catch (e) { console.warn(e); }
        }
        renderMainView();
      }

      /* ========================================================================
         9. BILDUPLOAD, BOOKMARKS & GOOGLE DOC ERSTELLEN
         ======================================================================== */
      async function compressImageFileForUpload(file, maxSide = 2000, quality = 0.88) {
        if (!file || !file.type.startsWith('image/') || file.type === 'image/svg+xml' || file.type === 'image/gif') return file;
        const srcUrl = URL.createObjectURL(file);
        try {
          const img = await new Promise((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = reject;
            el.src = srcUrl;
          });
          const longest = Math.max(img.naturalWidth || 0, img.naturalHeight || 0);
          if (longest === 0 || (longest <= maxSide && file.size <= 1200 * 1024)) return file;
          const scale = Math.min(1, maxSide / longest);
          const w = Math.max(1, Math.round(img.naturalWidth * scale));
          const h = Math.max(1, Math.round(img.naturalHeight * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const outMime = (file.type === 'image/png' || file.type === 'image/webp') ? 'image/webp' : 'image/jpeg';
          const ext = outMime === 'image/webp' ? '.webp' : '.jpg';
          const blob = await new Promise((resolve) => canvas.toBlob(resolve, outMime, quality));
          if (!blob || blob.size >= file.size) return file;
          const outName = file.name.replace(/\.[^.]+$/, '') + ext;
          return new File([blob], outName, { type: outMime });
        } catch (e) {
          return file;
        } finally {
          URL.revokeObjectURL(srcUrl);
        }
      }

      async function handleFileUploads(fileList) {
        if (!state.activeFolderId) {
          await uiAlert('Bitte wähle zuerst einen Projektordner aus.');
          return;
        }
        const folderId = state.activeFolderId;
        const content = state.folderContents[folderId];
        const allFiles = Array.from(fileList || []);
        const files = allFiles.filter((f) => f.type.startsWith('image/'));
        const pdfFiles = allFiles.filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
        if (files.length === 0 && pdfFiles.length === 0) return;

        showSyncStatus(`Lade ${files.length + pdfFiles.length} Datei(en) hoch…`, true);
        try {
          for (const pdf of pdfFiles) {
            if (state.mode === 'drive') {
              const upPdf = await DriveAdapter.uploadMultipart(folderId, pdf.name, 'application/pdf', pdf);
              if (!Array.isArray(content.driveFiles)) content.driveFiles = [];
              content.driveFiles.unshift(upPdf);
            } else if (state.mode === 'demo') {
              const dataUrl = await new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.readAsDataURL(pdf);
              });
              if (!Array.isArray(content.driveFiles)) content.driveFiles = [];
              content.driveFiles.unshift({ id: uid('demo-pdf'), name: pdf.name, mimeType: 'application/pdf', webViewLink: dataUrl });
            }
          }
          const { geminiKey } = getSettings();
          for (let i = 0; i < files.length; i++) {
            const file = await compressImageFileForUpload(files[i]);
            const objUrl = URL.createObjectURL(file);
            const aiColors = await analyzeColorsFromUrl(objUrl);
            let newItem;
            if (state.mode === 'demo') {
              const dataUrl = await new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.readAsDataURL(file);
              });
              newItem = {
                id: uid('img'),
                type: 'image',
                createdAt: new Date().toISOString(),
                localDataUrl: dataUrl,
                title: file.name.replace(/\.[^.]+$/, ''),
                sourceUrl: '',
                note: '',
                tags: [],
                shopping: { enabled: false, price: 0, quantity: 1, status: 'bought' },
                ai: { ...aiColors, labels: [] }
              };
            } else {
              const uploaded = await DriveAdapter.uploadMultipart(folderId, file.name, file.type, file);
              state.objectUrls.set(uploaded.id, objUrl);
              newItem = {
                id: uid('img'),
                type: 'image',
                createdAt: new Date().toISOString(),
                driveFileId: uploaded.id,
                title: file.name.replace(/\.[^.]+$/, ''),
                sourceUrl: '',
                note: '',
                tags: [],
                shopping: { enabled: false, price: 0, quantity: 1, status: 'bought' },
                ai: { ...aiColors, labels: [] }
              };
            }
            if (geminiKey) {
              showSyncStatus(`Analysiere Bild ${i + 1}/${files.length} mit Gemini…`, true);
              try {
                const gRes = await analyzeImageWithGemini(newItem.localDataUrl || objUrl, geminiKey);
                applyGeminiResultToItem(newItem, gRes, true);
              } catch (ge) {
                console.warn('Gemini-Analyse übersprungen:', ge.message);
              }
              if (i < files.length - 1) await new Promise((r) => setTimeout(r, 2000));
            }
            if (state.mode === 'demo') URL.revokeObjectURL(objUrl);
            content.board.items.unshift(newItem);
          }
          scheduleBoardSave(folderId);
          renderMainView();
        } catch (err) {
          await uiAlert('Upload fehlgeschlagen: ' + err.message, 'Fehler');
        } finally {
          showSyncStatus('', false);
        }
      }

      async function createNewGoogleDoc() {
        if (!state.activeFolderId) {
          await uiAlert('Bitte wähle zuerst einen Ordner aus.');
          return;
        }
        if (state.mode !== 'drive') {
          await uiAlert('Google Docs können nur erstellt werden, wenn du mit Google Drive verbunden bist.');
          return;
        }
        const res = await uiPromptForm('Neues Google Doc erstellen', [
          { key: 'title', label: 'Dokument-Name', value: 'Projekt-Notizen', required: true }
        ]);
        if (!res || !res.title.trim()) return;
        showSyncStatus('Erstelle Google Doc…', true);
        try {
          const doc = await DriveAdapter.createGoogleDoc(state.activeFolderId, res.title.trim());
          state.folderContents[state.activeFolderId].driveFiles.unshift(doc);
          renderMainView();
          if (doc.webViewLink) window.open(doc.webViewLink, '_blank', 'noopener');
        } catch (err) {
          await uiAlert(err.message, 'Fehler');
        } finally {
          showSyncStatus('', false);
        }
      }

      /* ========================================================================
         10. MODALS (EINSTELLUNGEN, BOOKMARK/ITEM, LIGHTBOX)
         ======================================================================== */
      function openModal(id) {
        document.getElementById(id).classList.remove('hidden');
      }

      function closeModal(id) {
        document.getElementById(id).classList.add('hidden');
      }

      function renderTagPickerInto(picker, tagSet, onToggle) {
        if (!picker) return;
        const allOptions = Array.from(new Set([...state.globalTags, ...tagSet]));
        if (allOptions.length === 0) {
          picker.innerHTML = '<span style="font-size:0.8rem; color:var(--text-muted);">Noch keine Tags angelegt.</span>';
          return;
        }
        picker.innerHTML = allOptions.map((tag) => {
          const active = tagSet.has(tag);
          return `<button type="button" class="tag-pick-chip ${active ? 'active' : ''}" data-pick-tag="${escapeHtml(tag)}">${active ? '✓ ' : ''}#${escapeHtml(tag)}</button>`;
        }).join('');
        picker.querySelectorAll('[data-pick-tag]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const t = btn.getAttribute('data-pick-tag');
            if (tagSet.has(t)) tagSet.delete(t);
            else tagSet.add(t);
            renderTagPickerInto(picker, tagSet, onToggle);
            if (onToggle) onToggle();
          });
        });
      }

      function renderItemTagPicker() {
        renderTagPickerInto(document.getElementById('itemTagPicker'), state.editingItemTags);
      }

      function openDriveDocModal(df, folderId) {
        if (!df) return;
        const fc = state.folderContents[folderId];
        const dm = (fc && fc.board && fc.board.docMeta && fc.board.docMeta[df.id]) ? fc.board.docMeta[df.id] : {};
        state.editingItem = { _isDriveDoc: true, _driveFile: df, _folderId: folderId };
        const banner = document.getElementById('itemRefInfoBanner');
        if (banner) { banner.classList.add('hidden'); banner.style.display = 'none'; }
        const linkedBox = document.getElementById('itemLinkedProjectsBox');
        if (linkedBox) { linkedBox.classList.add('hidden'); linkedBox.style.display = 'none'; linkedBox.innerHTML = ''; }
        document.getElementById('itemModalTitle').textContent = 'Dokument / PDF bearbeiten';
        document.getElementById('itemTitleInput').value = dm.title || df.name || '';
        document.getElementById('itemUrlInput').value = dm.url || '';
        document.getElementById('itemPreviewInput').value = '';
        document.getElementById('itemNoteInput').value = dm.note || '';
        const locSelect = document.getElementById('itemLocationSelect');
        if (locSelect) {
          const curLoc = dm.location || '';
          const locOptions = Array.from(new Set([...state.globalLocations, ...(curLoc ? [curLoc] : [])]));
          locSelect.innerHTML = `<option value="">— Kein Lagerort —</option>` +
            locOptions.map((l) => `<option value="${escapeHtml(l)}" ${l === curLoc ? 'selected' : ''}>📍 ${escapeHtml(l)}</option>`).join('');
        }
        state.editingItemTags = new Set(Array.isArray(dm.tags) ? dm.tags : []);
        renderItemTagPicker();
        document.getElementById('itemPreviewGroup').style.display = 'none';
        document.getElementById('fetchBookmarkMetaBtn').style.display = 'none';
        document.getElementById('bookmarkMetaHint').textContent = '';
        const repGroup = document.getElementById('itemReplaceImageGroup');
        if (repGroup) repGroup.style.display = 'none';
        const shop = dm.shopping || { enabled: false, price: '', quantity: 1, status: 'idea' };
        document.getElementById('itemShopEnabled').checked = !!shop.enabled;
        document.getElementById('itemShopPrice').value = shop.price || '';
        document.getElementById('itemShopQty').value = shop.quantity || 1;
        document.getElementById('itemShopStatus').value = shop.status || 'idea';
        openModal('itemModal');
      }

      function openItemModal(item = null, newType = 'bookmark') {
        if (!state.activeFolderId && !item) {
          uiAlert('Bitte wähle zuerst einen Ordner aus.');
          return;
        }
        state.editingItem = item;
        state.creatingItemType = item ? null : (newType || 'bookmark');
        const resolved = item ? resolveBoardItem(item) : null;
        const dataItem = resolved || item;
        const modalType = dataItem ? dataItem.type : state.creatingItemType;
        const isRef = !!(item && item.type === 'ref');
        const showRefBanner = isRef && !isInventoryFolder(state.activeFolderId);
        const banner = document.getElementById('itemRefInfoBanner');
        if (banner) {
          banner.classList.toggle('hidden', !showRefBanner);
          banner.style.display = showRefBanner ? '' : 'none';
        }
        const linkedBox = document.getElementById('itemLinkedProjectsBox');
        if (linkedBox) {
          const isCentralOrig = item && item.type !== 'ref' && (isInventoryFolder(state.activeFolderId) || isRecipesFolder(state.activeFolderId));
          if (isCentralOrig) {
            const linked = getLinkedProjectsMap().get(item.id) || [];
            linkedBox.classList.remove('hidden');
            linkedBox.style.display = '';
            linkedBox.innerHTML = linked.length === 0
              ? '🔗 <strong>Verknüpfungen:</strong> Noch in keinem Projekt verknüpft.'
              : `<div style="margin-bottom:4px;">🔗 <strong>Verknüpft in ${linked.length} ${linked.length === 1 ? 'Projekt' : 'Projekten'}:</strong></div><div style="display:flex; flex-wrap:wrap; gap:5px;">` +
                linked.map((p) => `<button type="button" class="btn btn-sm" data-modal-jump-proj="${escapeHtml(p.id)}" style="padding:2px 8px; font-size:0.74rem;">📁 ${escapeHtml(p.name)}</button>`).join('') +
                '</div>';
            linkedBox.querySelectorAll('[data-modal-jump-proj]').forEach((b) => {
              b.addEventListener('click', () => {
                closeModal('itemModal');
                openFolder(b.getAttribute('data-modal-jump-proj'));
              });
            });
          } else {
            linkedBox.classList.add('hidden');
            linkedBox.style.display = 'none';
            linkedBox.innerHTML = '';
          }
        }

        const isBookmark = modalType === 'bookmark';
        const isSwatch = modalType === 'swatch';
        const isNote = modalType === 'note';
        const modalTitles = { swatch: 'Neuer Swatch', note: 'Neue Textnotiz', bookmark: 'Neues Web-Bookmark' };
        document.getElementById('itemModalTitle').textContent = item ? 'Element bearbeiten' : (modalTitles[modalType] || 'Neues Element');
        document.getElementById('itemTitleInput').value = dataItem ? (dataItem.title || '') : '';
        document.getElementById('itemUrlInput').value = dataItem ? (dataItem.url || dataItem.sourceUrl || '') : '';
        document.getElementById('itemPreviewInput').value = dataItem ? (dataItem.previewImageUrl || '') : '';
        document.getElementById('itemNoteInput').value = dataItem ? (dataItem.note || '') : '';

        const swatchGroup = document.getElementById('itemSwatchColorGroup');
        if (swatchGroup) {
          swatchGroup.classList.toggle('hidden', !isSwatch);
          const swCol = (dataItem && dataItem.swatchColor) ? dataItem.swatchColor : '#C59B6D';
          const swInp = document.getElementById('itemSwatchColorInput');
          const swHex = document.getElementById('itemSwatchColorHex');
          if (swInp) swInp.value = swCol;
          if (swHex) swHex.value = swCol.toUpperCase();
        }
        const urlGroup = document.getElementById('itemUrlGroup');
        if (urlGroup) urlGroup.style.display = (isSwatch || isNote) ? 'none' : 'block';

        const locSelect = document.getElementById('itemLocationSelect');
        if (locSelect) {
          const curLoc = dataItem ? (dataItem.location || '') : '';
          const locOptions = Array.from(new Set([...state.globalLocations, ...(curLoc ? [curLoc] : [])]));
          locSelect.innerHTML = `<option value="">— Kein Lagerort —</option>` +
            locOptions.map((l) => `<option value="${escapeHtml(l)}" ${l === curLoc ? 'selected' : ''}>📍 ${escapeHtml(l)}</option>`).join('');
        }

        state.editingItemTags = new Set(dataItem && Array.isArray(dataItem.tags) ? dataItem.tags : []);
        renderItemTagPicker();
        document.getElementById('itemPreviewGroup').style.display = isBookmark ? 'block' : 'none';
        document.getElementById('fetchBookmarkMetaBtn').style.display = isBookmark ? 'inline-flex' : 'none';
        document.getElementById('bookmarkMetaHint').textContent = isBookmark ? 'Beim Einfügen einer URL werden Titel & Vorschaubild automatisch geladen.' : '';
        updateBookmarkPreviewThumb();
        const repGroup = document.getElementById('itemReplaceImageGroup');
        const repStatus = document.getElementById('itemReplaceImageStatus');
        const repInput = document.getElementById('itemReplaceImageInput');
        const repUrlInput = document.getElementById('itemReplaceImageUrlInput');
        if (repInput) repInput.value = '';
        if (repUrlInput) repUrlInput.value = '';
        if (repGroup) repGroup.style.display = (item && !isSwatch && !isNote) ? 'block' : 'none';
        if (repStatus && dataItem) {
          if (dataItem.driveFileId) repStatus.textContent = '✅ In Google Drive gespeichert';
          else if (dataItem.localDataUrl) repStatus.textContent = '✅ Lokal im Projekt gespeichert';
          else if (dataItem.previewImageUrl) repStatus.textContent = '⚠️ Nur externer Bild-Link (nicht in Drive)';
          else repStatus.textContent = 'Noch keine Bilddatei hinterlegt';
        }
        const shop = dataItem && dataItem.shopping ? dataItem.shopping : { enabled: false, price: '', quantity: 1, status: 'idea' };
        document.getElementById('itemShopEnabled').checked = !!shop.enabled;
        document.getElementById('itemShopPrice').value = shop.price || '';
        document.getElementById('itemShopQty').value = shop.quantity || 1;
        document.getElementById('itemShopStatus').value = shop.status || 'idea';
        openModal('itemModal');
      }

      function closeItemDetailPanel() {
        const panel = document.getElementById('itemDetailPanel');
        if (panel) panel.classList.add('hidden');
        state.detailItem = null;
      }

      async function openItemDetailPanel(item) {
        if (!item) return;
        const panel = document.getElementById('itemDetailPanel');
        if (!panel) return;
        state.detailItem = item;
        const resolved = resolveBoardItem(item);
        const dataItem = resolved || item;
        const isRef = item.type === 'ref';
        const isSwatch = dataItem.type === 'swatch';
        const isNote = dataItem.type === 'note';
        const isBookmark = dataItem.type === 'bookmark';

        const typeLabels = { swatch: 'Swatch', note: 'Textnotiz', bookmark: 'Web-Bookmark', image: 'Bild' };
        document.getElementById('dpTypeBadge').textContent = (typeLabels[dataItem.type] || 'Element') + (isRef ? ' · Verknüpft' : '');
        document.getElementById('dpHeaderTitle').textContent = dataItem.title || 'Ohne Titel';

        // Vorschau oben
        const mediaWrap = document.getElementById('dpMediaWrap');
        const img = document.getElementById('dpImg');
        const swPrev = document.getElementById('dpSwatchPreview');
        if (isSwatch) {
          const hex = (dataItem.swatchColor || '#C59B6D').toUpperCase();
          mediaWrap.style.display = '';
          img.style.display = 'none';
          img.removeAttribute('src');
          swPrev.classList.remove('hidden');
          swPrev.style.display = 'flex';
          swPrev.style.backgroundColor = hex;
          swPrev.innerHTML = `<span class="swatch-hex-chip">${escapeHtml(hex)}</span>`;
        } else if (isNote) {
          mediaWrap.style.display = 'none';
          img.style.display = 'none';
          img.removeAttribute('src');
          swPrev.classList.add('hidden');
          swPrev.style.display = 'none';
        } else {
          swPrev.classList.add('hidden');
          swPrev.style.display = 'none';
          let src = '';
          if (dataItem.localDataUrl) src = dataItem.localDataUrl;
          else if (dataItem.driveFileId && state.mode === 'drive') {
            try { src = await DriveAdapter.fetchBlobUrl(dataItem.driveFileId); } catch (e) { src = ''; }
          } else {
            src = dataItem.previewImageUrl || '';
          }
          if (src) {
            mediaWrap.style.display = '';
            img.style.display = '';
            img.src = src;
          } else {
            mediaWrap.style.display = 'none';
            img.style.display = 'none';
            img.removeAttribute('src');
          }
        }

        // Direkt-Links (Quelle & Drive-Datei)
        const srcLink = document.getElementById('dpOpenSourceLink');
        const url = dataItem.sourceUrl || dataItem.url || '';
        if (srcLink) {
          srcLink.classList.toggle('hidden', !url);
          if (url) srcLink.href = url;
        }
        const driveLink = document.getElementById('dpOpenDriveLink');
        if (driveLink) {
          driveLink.classList.toggle('hidden', !dataItem.driveFileId);
          if (dataItem.driveFileId) driveLink.href = `https://drive.google.com/file/d/${encodeURIComponent(dataItem.driveFileId)}/view`;
        }

        // Ref-Hinweis & verknüpfte Projekte
        const refBanner = document.getElementById('dpRefInfoBanner');
        const showRefBanner = isRef && !isInventoryFolder(state.activeFolderId) && !isRecipesFolder(state.activeFolderId);
        if (refBanner) {
          refBanner.classList.toggle('hidden', !showRefBanner);
          refBanner.style.display = showRefBanner ? '' : 'none';
        }
        const linkedBox = document.getElementById('dpLinkedProjectsBox');
        if (linkedBox) {
          const isCentralOrig = !isRef && (isInventoryFolder(state.activeFolderId) || isRecipesFolder(state.activeFolderId));
          if (isCentralOrig) {
            const linked = getLinkedProjectsMap().get(item.id) || [];
            linkedBox.classList.remove('hidden');
            linkedBox.style.display = '';
            linkedBox.innerHTML = linked.length === 0
              ? '🔗 <strong>Verknüpfungen:</strong> Noch in keinem Projekt verknüpft.'
              : `<div style="margin-bottom:4px;">🔗 <strong>Verknüpft in ${linked.length} ${linked.length === 1 ? 'Projekt' : 'Projekten'}:</strong></div><div style="display:flex; flex-wrap:wrap; gap:5px;">` +
                linked.map((p) => `<button type="button" class="btn btn-sm" data-dp-jump-proj="${escapeHtml(p.id)}" style="padding:2px 8px; font-size:0.74rem;">📁 ${escapeHtml(p.name)}</button>`).join('') +
                '</div>';
            linkedBox.querySelectorAll('[data-dp-jump-proj]').forEach((b) => {
              b.addEventListener('click', () => openFolder(b.getAttribute('data-dp-jump-proj')));
            });
          } else {
            linkedBox.classList.add('hidden');
            linkedBox.style.display = 'none';
            linkedBox.innerHTML = '';
          }
        }

        // Felder befüllen
        document.getElementById('dpTitleInput').value = dataItem.title || '';
        const swGroup = document.getElementById('dpSwatchColorGroup');
        if (swGroup) {
          swGroup.classList.toggle('hidden', !isSwatch);
          const swCol = (dataItem.swatchColor || '#C59B6D').toUpperCase();
          document.getElementById('dpSwatchColorInput').value = swCol;
          document.getElementById('dpSwatchColorHex').value = swCol;
        }
        document.getElementById('dpUrlGroup').style.display = (isSwatch || isNote) ? 'none' : 'block';
        document.getElementById('dpUrlInput').value = url;
        document.getElementById('dpPreviewGroup').style.display = isBookmark ? 'block' : 'none';
        document.getElementById('dpPreviewInput').value = dataItem.previewImageUrl || '';
        document.getElementById('dpFetchMetaBtn').style.display = isBookmark ? 'inline-flex' : 'none';
        document.getElementById('dpMetaHint').textContent = '';

        const repGroup = document.getElementById('dpReplaceImageGroup');
        const repStatus = document.getElementById('dpReplaceImageStatus');
        const repInput = document.getElementById('dpReplaceImageInput');
        const repUrlInput = document.getElementById('dpReplaceImageUrlInput');
        if (repInput) repInput.value = '';
        if (repUrlInput) repUrlInput.value = '';
        if (repGroup) repGroup.style.display = (!isSwatch && !isNote) ? 'block' : 'none';
        if (repStatus) {
          if (dataItem.driveFileId) repStatus.textContent = '✅ In Google Drive gespeichert';
          else if (dataItem.localDataUrl) repStatus.textContent = '✅ Lokal gespeichert';
          else if (dataItem.previewImageUrl) repStatus.textContent = '⚠️ Nur externer Bild-Link';
          else repStatus.textContent = 'Noch keine Bilddatei hinterlegt';
        }

        const noteInp = document.getElementById('dpNoteInput');
        const notePrev = document.getElementById('dpNotePreview');
        const noteModeBtn = document.getElementById('dpNoteToggleModeBtn');
        noteInp.value = dataItem.note || '';
        const showPreviewFirst = !!(dataItem.note && dataItem.note.trim());
        state._dpNotePreviewMode = showPreviewFirst;
        noteInp.classList.toggle('hidden', showPreviewFirst);
        notePrev.classList.toggle('hidden', !showPreviewFirst);
        notePrev.innerHTML = dataItem.note ? renderMarkdown(dataItem.note) : '<span style="color:var(--text-muted);">Keine Notiz</span>';
        if (noteModeBtn) noteModeBtn.textContent = showPreviewFirst ? '✏️ Bearbeiten' : '👁️ Vorschau';

        const locSelect = document.getElementById('dpLocationSelect');
        if (locSelect) {
          const curLoc = dataItem.location || '';
          const locOptions = Array.from(new Set([...state.globalLocations, ...(curLoc ? [curLoc] : [])]));
          locSelect.innerHTML = `<option value="">— Kein Lagerort —</option>` +
            locOptions.map((l) => `<option value="${escapeHtml(l)}" ${l === curLoc ? 'selected' : ''}>📍 ${escapeHtml(l)}</option>`).join('');
        }

        state.detailTags = new Set(Array.isArray(dataItem.tags) ? dataItem.tags : []);
        renderTagPickerInto(document.getElementById('dpTagPicker'), state.detailTags);

        const shop = dataItem.shopping || { enabled: false, price: '', quantity: 1, status: 'idea' };
        document.getElementById('dpShopEnabled').checked = !!shop.enabled;
        document.getElementById('dpShopPrice').value = shop.price || '';
        document.getElementById('dpShopQty').value = shop.quantity || 1;
        document.getElementById('dpShopStatus').value = shop.status || 'idea';

        panel.classList.remove('hidden');
      }

      async function openLightbox(item) {
        await openItemDetailPanel(item);
      }

      /* ========================================================================
         11. THEME & MOBILE SIDEBAR
         ======================================================================== */
      function applyTheme(mode) {
        const isEvening = mode === 'evening';
        document.documentElement.classList.toggle('evening-mode', isEvening);
        document.body.classList.toggle('evening-mode', isEvening);
        const iconEl = document.getElementById('themeToggleIcon');
        const labelEl = document.getElementById('themeToggleLabel');
        if (iconEl) iconEl.textContent = isEvening ? '🌙' : '☀️';
        if (labelEl) labelEl.textContent = isEvening ? 'Modus: Abend' : 'Modus: Tag';
        localStorage.setItem(LS_KEYS.theme, mode);
      }

      function closeMobileSidebar() {
        document.getElementById('sidebar').classList.remove('open');
        document.getElementById('sidebarOverlay').classList.remove('open');
      }

      /* ========================================================================
         12. EVENT-BINDINGS & INITIALISIERUNG
         ======================================================================== */
      document.querySelectorAll('[data-close-modal]').forEach((btn) => {
        btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close-modal')));
      });

      document.getElementById('openSidebarBtn').addEventListener('click', () => {
        if (window.innerWidth <= 860) {
          document.getElementById('sidebar').classList.add('open');
          document.getElementById('sidebarOverlay').classList.add('open');
        } else {
          const collapsed = document.body.classList.toggle('sidebar-collapsed');
          localStorage.setItem('mb_sidebar_collapsed', collapsed ? '1' : '0');
        }
      });
      if (localStorage.getItem('mb_sidebar_collapsed') === '1' && window.innerWidth > 860) {
        document.body.classList.add('sidebar-collapsed');
      }
      document.getElementById('closeSidebarBtn').addEventListener('click', closeMobileSidebar);
      document.getElementById('sidebarOverlay').addEventListener('click', closeMobileSidebar);

      (function initCollapsibleSidebarSections() {
        let collapsed = {};
        try {
          collapsed = JSON.parse(localStorage.getItem('mb_sidebar_sections_collapsed') || '{}') || {};
        } catch (e) { collapsed = {}; }
        document.querySelectorAll('.sidebar-section[data-section]').forEach((sec) => {
          const key = sec.getAttribute('data-section');
          if (collapsed[key]) sec.classList.add('collapsed');
        });
        document.querySelectorAll('[data-toggle-section]').forEach((el) => {
          el.addEventListener('click', (e) => {
            e.stopPropagation();
            const key = el.getAttribute('data-toggle-section');
            const sec = document.querySelector(`.sidebar-section[data-section="${key}"]`);
            if (!sec) return;
            const next = !sec.classList.contains('collapsed');
            sec.classList.toggle('collapsed', next);
            collapsed[key] = next;
            try { localStorage.setItem('mb_sidebar_sections_collapsed', JSON.stringify(collapsed)); } catch (err) {}
          });
        });

        const sidebarScrollEl = document.querySelector('.sidebar-scroll');
        if (sidebarScrollEl) {
          const savedScroll = Number(localStorage.getItem(LS_KEYS.sidebarScroll) || 0);
          if (savedScroll > 0) {
            requestAnimationFrame(() => { sidebarScrollEl.scrollTop = savedScroll; });
          }
          let scrollSaveTimer = null;
          sidebarScrollEl.addEventListener('scroll', () => {
            clearTimeout(scrollSaveTimer);
            scrollSaveTimer = setTimeout(() => {
              try { localStorage.setItem(LS_KEYS.sidebarScroll, String(Math.round(sidebarScrollEl.scrollTop))); } catch (err) {}
            }, 120);
          }, { passive: true });
        }
      })();

      document.getElementById('themeToggleBtn').addEventListener('click', () => {
        const next = document.body.classList.contains('evening-mode') ? 'day' : 'evening';
        applyTheme(next);
        closeMobileSidebar();
      });

      document.getElementById('navManageTagsBtn').addEventListener('click', () => {
        closeMobileSidebar();
        openTagsManagerModal();
      });

      document.getElementById('navManageLocationsBtn').addEventListener('click', () => {
        closeMobileSidebar();
        openLocationsManagerModal();
      });

      document.getElementById('navRaindropImportBtn').addEventListener('click', async () => {
        closeMobileSidebar();
        if (!state.activeFolderId) {
          await uiAlert('Bitte wähle zuerst einen Ziel-Ordner im Navigationsmenü aus.');
          return;
        }
        document.getElementById('raindropCsvInput').value = '';
        document.getElementById('raindropCsvSummary').textContent = 'Noch keine Datei ausgewählt.';
        document.getElementById('raindropZipImagesInput').value = '';
        document.getElementById('raindropZipImagesSummary').textContent = 'Optional: Alle entpackten Bilder aus dem Raindrop-ZIP-Ordner markieren – werden automatisch zugeordnet und in Drive gespeichert.';
        document.getElementById('startRaindropImportBtn').disabled = true;
        state.parsedRaindropRows = null;
        state.raindropLocalImages = new Map();
        openModal('raindropImportModal');
      });

      document.getElementById('openSettingsBtn').addEventListener('click', () => {
        closeMobileSidebar();
        const s = getSettings();
        document.getElementById('clientIdInput').value = s.clientId;
        document.getElementById('rootFolderInput').value = s.rootName;
        document.getElementById('scopeSelect').value = s.scope;
        document.getElementById('geminiKeyInput').value = s.geminiKey;
        openModal('settingsModal');
      });

      document.getElementById('saveSettingsBtn').addEventListener('click', () => {
        const prevSettings = getSettings();
        const nextClientId = document.getElementById('clientIdInput').value.trim();
        const nextScope = document.getElementById('scopeSelect').value;
        localStorage.setItem(LS_KEYS.clientId, nextClientId);
        localStorage.setItem(LS_KEYS.rootName, document.getElementById('rootFolderInput').value.trim() || 'Moodboards');
        localStorage.setItem(LS_KEYS.scope, nextScope);
        localStorage.setItem(LS_KEYS.geminiKey, document.getElementById('geminiKeyInput').value.trim());
        if (prevSettings.clientId !== nextClientId || prevSettings.scope !== nextScope) {
          clearAuthToken();
        }
        state.tokenClient = null;
        closeModal('settingsModal');
        initAuthClient();
      });

      document.getElementById('authActionBtn').addEventListener('click', () => {
        if (state.mode === 'drive' && state.accessToken) loadDriveWorkspace();
        else requestGoogleSignIn();
      });
      document.getElementById('renewSessionBtn').addEventListener('click', requestGoogleSignIn);
      document.getElementById('exitDemoBtn').addEventListener('click', requestGoogleSignIn);

      document.getElementById('newRootFolderBtn').addEventListener('click', () => {
        if (state.mode === 'unauthenticated' || !state.rootFolderId) {
          uiAlert('Bitte verbinde dich zuerst mit Google Drive oder starte den Demo-Modus.');
          return;
        }
        promptCreateFolder(state.rootFolderId);
      });

      document.getElementById('newInventoryFolderBtn').addEventListener('click', () => {
        if (state.mode === 'unauthenticated' || !state.inventoryRootId) {
          uiAlert('Bitte verbinde dich zuerst mit Google Drive oder starte den Demo-Modus.');
          return;
        }
        promptCreateFolder(state.inventoryRootId);
      });

      document.getElementById('newRecipesFolderBtn').addEventListener('click', () => {
        if (state.mode === 'unauthenticated' || !state.recipesRootId) {
          uiAlert('Bitte verbinde dich zuerst mit Google Drive oder starte den Demo-Modus.');
          return;
        }
        promptCreateFolder(state.recipesRootId);
      });

      const invRootOpenBtn = document.getElementById('sidebarInventoryRootOpen');
      if (invRootOpenBtn) invRootOpenBtn.addEventListener('click', () => {
        if (state.inventoryRootId) { openFolder(state.inventoryRootId); closeMobileSidebar(); }
      });
      const recRootOpenBtn = document.getElementById('sidebarRecipesRootOpen');
      if (recRootOpenBtn) recRootOpenBtn.addEventListener('click', () => {
        if (state.recipesRootId) { openFolder(state.recipesRootId); closeMobileSidebar(); }
      });

      document.getElementById('addImageBtn').addEventListener('click', () => {
        if (!state.activeFolderId) { uiAlert('Bitte wähle zuerst einen Ordner aus.'); return; }
        document.getElementById('fileUploadInput').click();
      });

      document.getElementById('fileUploadInput').addEventListener('change', (e) => {
        if (e.target.files.length > 0) handleFileUploads(e.target.files);
        e.target.value = '';
      });

      function updateBookmarkPreviewThumb() {
        const prevUrl = document.getElementById('itemPreviewInput').value.trim();
        const img = document.getElementById('itemPreviewThumb');
        if (prevUrl) {
          img.src = prevUrl;
          img.style.display = 'block';
        } else {
          img.style.display = 'none';
        }
      }

      async function fetchBookmarkMetadata(force = false) {
        if (state.editingItem && state.editingItem.type === 'image') return;
        const url = document.getElementById('itemUrlInput').value.trim();
        if (!url || !/^https?:\/\//i.test(url)) return;

        const titleInp = document.getElementById('itemTitleInput');
        const prevInp = document.getElementById('itemPreviewInput');
        const noteInp = document.getElementById('itemNoteInput');
        const hintEl = document.getElementById('bookmarkMetaHint');

        if (!force && prevInp.value.trim() && titleInp.value.trim()) return;

        hintEl.textContent = '⏳ Lade Titel & Vorschaubild…';
        try {
          const res = await fetch(`https://api.microlink.io?url=${encodeURIComponent(url)}`);
          const json = await res.json();
          if (json && json.status === 'success' && json.data) {
            if ((!titleInp.value.trim() || force) && json.data.title) {
              titleInp.value = json.data.title.trim();
            }
            const imgUrl = (json.data.image && json.data.image.url) || (json.data.logo && json.data.logo.url) || '';
            if ((!prevInp.value.trim() || force) && imgUrl) {
              prevInp.value = imgUrl;
            }
            if (!noteInp.value.trim() && json.data.description) {
              noteInp.value = json.data.description.trim();
            }
            hintEl.textContent = imgUrl ? '✅ Titel & Vorschaubild geladen.' : 'ℹ️ Titel geladen (kein OG-Bild gefunden – Screenshot-Fallback genutzt).';
          } else {
            hintEl.textContent = /amazon\./i.test(url)
              ? '⚠️ Amazon blockiert automatische Abfragen – bitte über die Chrome Extension speichern oder Bild-URL manuell einfügen.'
              : '⚠️ Seite blockiert Metadaten-Abruf – Screenshot-Fallback genutzt.';
          }
          if (!prevInp.value.trim()) {
            prevInp.value = `https://s.wordpress.com/mshots/v1/${encodeURIComponent(url)}?w=600`;
          }
          updateBookmarkPreviewThumb();
        } catch (e) {
          if (!prevInp.value.trim()) {
            prevInp.value = `https://s.wordpress.com/mshots/v1/${encodeURIComponent(url)}?w=600`;
            updateBookmarkPreviewThumb();
          }
          hintEl.textContent = /amazon\./i.test(url)
            ? '⚠️ Amazon blockiert automatische Abfragen – bitte über die Chrome Extension speichern oder Bild-URL manuell einfügen.'
            : 'ℹ️ Seiten-Screenshot als Vorschaubild gesetzt.';
        }
      }

      document.getElementById('fetchBookmarkMetaBtn').addEventListener('click', () => fetchBookmarkMetadata(true));
      document.getElementById('itemUrlInput').addEventListener('change', () => fetchBookmarkMetadata(false));
      document.getElementById('itemUrlInput').addEventListener('paste', () => setTimeout(() => fetchBookmarkMetadata(false), 60));
      document.getElementById('itemPreviewInput').addEventListener('input', updateBookmarkPreviewThumb);

      document.getElementById('addBookmarkBtn').addEventListener('click', () => openItemModal(null, 'bookmark'));
      const addSwatchBtn = document.getElementById('addSwatchBtn');
      if (addSwatchBtn) addSwatchBtn.addEventListener('click', () => openItemModal(null, 'swatch'));
      const addNoteBtn = document.getElementById('addNoteBtn');
      if (addNoteBtn) addNoteBtn.addEventListener('click', () => openItemModal(null, 'note'));
      const topbarInvBtn = document.getElementById('topbarAddFromInvBtn');
      if (topbarInvBtn) topbarInvBtn.addEventListener('click', () => {
        if (state.activeFolderId) openInventoryPickerModal(state.activeFolderId, 'inventory');
      });
      const topbarRecBtn = document.getElementById('topbarAddFromRecBtn');
      if (topbarRecBtn) topbarRecBtn.addEventListener('click', () => {
        if (state.activeFolderId) openInventoryPickerModal(state.activeFolderId, 'recipes');
      });
      const topPlaceholderBtn = document.getElementById('topbarAddPlaceholderBtn');
      if (topPlaceholderBtn) topPlaceholderBtn.addEventListener('click', () => { window._canvasActions?.addPlaceholder(); });
      const topPaletteBtn = document.getElementById('topbarAddPaletteBtn');
      if (topPaletteBtn) topPaletteBtn.addEventListener('click', () => { window._canvasActions?.addPalette(); });
      const topLineBtn = document.getElementById('topbarAddLineBtn');
      if (topLineBtn) topLineBtn.addEventListener('click', () => { window._canvasActions?.addLine(); });
      const swColorInp = document.getElementById('itemSwatchColorInput');
      const swColorHex = document.getElementById('itemSwatchColorHex');
      if (swColorInp && swColorHex) {
        swColorInp.addEventListener('input', () => { swColorHex.value = swColorInp.value.toUpperCase(); });
        swColorHex.addEventListener('input', () => {
          const v = swColorHex.value.trim();
          if (/^#[0-9a-fA-F]{6}$/.test(v)) swColorInp.value = v;
        });
      }

      /* ========================================================================
         12b. RAINDROP CSV IMPORTER
         ======================================================================== */
      function parseCsvText(text) {
        const rows = [];
        let curRow = [];
        let curVal = '';
        let inQuotes = false;
        const clean = text.replace(/^\uFEFF/, '');
        for (let i = 0; i < clean.length; i++) {
          const ch = clean[i];
          const next = clean[i + 1];
          if (inQuotes) {
            if (ch === '"' && next === '"') { curVal += '"'; i++; }
            else if (ch === '"') { inQuotes = false; }
            else { curVal += ch; }
          } else {
            if (ch === '"') { inQuotes = true; }
            else if (ch === ',') { curRow.push(curVal); curVal = ''; }
            else if (ch === '\r' && next === '\n') { curRow.push(curVal); rows.push(curRow); curRow = []; curVal = ''; i++; }
            else if (ch === '\n' || ch === '\r') { curRow.push(curVal); rows.push(curRow); curRow = []; curVal = ''; }
            else { curVal += ch; }
          }
        }
        if (curVal.length > 0 || curRow.length > 0) {
          curRow.push(curVal);
          rows.push(curRow);
        }
        if (rows.length < 2) return [];
        const headers = rows[0].map((h) => h.trim().toLowerCase());
        return rows.slice(1)
          .filter((r) => r.some((cell) => cell.trim() !== ''))
          .map((r) => {
            const obj = {};
            headers.forEach((h, idx) => { obj[h] = (r[idx] || '').trim(); });
            return obj;
          });
      }

      function unwrapRaindropCover(coverUrl) {
        if (!coverUrl) return '';
        const prefix = 'https://rdl.ink/render/';
        if (coverUrl.startsWith(prefix)) {
          try { return decodeURIComponent(coverUrl.slice(prefix.length)); } catch (e) { return coverUrl; }
        }
        return coverUrl;
      }

      async function getOrCreateSubfolder(parentId, name) {
        const existing = state.folders.find((f) => (f.parents || []).includes(parentId) && f.name.toLowerCase() === name.toLowerCase());
        if (existing) return existing.id;
        if (state.mode === 'demo') {
          const demo = DemoAdapter.load();
          const newF = { id: uid('demo-f'), name, parents: [parentId] };
          demo.folders.push(newF);
          demo.boards[newF.id] = createDefaultBoard(name);
          DemoAdapter.save(demo);
          state.folders = demo.folders;
          return newF.id;
        }
        const created = await DriveAdapter.createFolder(parentId, name);
        state.folders.push(created);
        return created.id;
      }

      function normalizeImageKey(name) {
        if (!name) return '';
        let base = String(name).split(/[\\/]/).pop().split(/[?#]/)[0].trim();
        try { base = decodeURIComponent(base); } catch (e) {}
        return base.toLowerCase().replace(/[^a-z0-9.]+/g, '');
      }

      function findMatchingZipImage(row, coverUrl) {
        const map = state.raindropLocalImages;
        if (!map || map.size === 0) return null;
        const candidates = [];
        if (row.title) candidates.push(row.title);
        if (coverUrl) {
          try { candidates.push(new URL(coverUrl).pathname.split('/').pop()); } catch (e) { candidates.push(coverUrl); }
        }
        if (row.url) {
          try { candidates.push(new URL(row.url).pathname.split('/').pop()); } catch (e) {}
        }
        for (const cand of candidates) {
          const exact = String(cand || '').split(/[\\/]/).pop().split(/[?#]/)[0].trim().toLowerCase();
          if (exact && map.has(exact)) return map.get(exact);
          const norm = normalizeImageKey(cand);
          if (norm && map.has(norm)) return map.get(norm);
        }
        return null;
      }

      async function uploadRaindropImageBlob(blob, filenameHint, rowId, targetFolderId, fc) {
        if (blob.type === 'application/pdf' || /\.pdf$/i.test(filenameHint || '')) {
          return { driveFileId: '', localDataUrl: '', isPdf: true };
        }
        if (state.mode === 'demo') {
          const localDataUrl = await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.readAsDataURL(blob);
          });
          return { driveFileId: '', localDataUrl };
        }
        if (state.mode === 'drive') {
          const existingDriveImg = rowId ? (fc.driveFiles || []).find((df) => df.name.startsWith(`rd-${rowId}.`)) : null;
          if (existingDriveImg) return { driveFileId: existingDriveImg.id, localDataUrl: '' };
          const mime = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
          const extFromHint = (filenameHint || '').split('.').pop().toLowerCase();
          const ext = /^(jpe?g|png|webp|gif)$/.test(extFromHint) ? extFromHint : (mime.split('/')[1] || 'jpg').split(';')[0];
          const fname = `rd-${rowId || Date.now()}.${ext}`;
          const up = await DriveAdapter.uploadMultipart(targetFolderId, fname, mime, blob);
          fc.driveFiles.push(up);
          return { driveFileId: up.id, localDataUrl: '' };
        }
        return { driveFileId: '', localDataUrl: '' };
      }

      document.getElementById('raindropZipImagesInput').addEventListener('change', (e) => {
        const files = Array.from(e.target.files || []);
        const map = new Map();
        for (const f of files) {
          const exact = f.name.toLowerCase();
          if (!map.has(exact)) map.set(exact, f);
          const norm = normalizeImageKey(f.name);
          if (norm && !map.has(norm)) map.set(norm, f);
        }
        state.raindropLocalImages = map;
        document.getElementById('raindropZipImagesSummary').textContent = files.length > 0
          ? `✅ ${files.length} lokale Bilder bereit zum Abgleich`
          : 'Optional: Alle entpackten Bilder aus dem Raindrop-ZIP-Ordner markieren – werden automatisch zugeordnet und in Drive gespeichert.';
      });

      document.getElementById('raindropCsvInput').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const text = await file.text();
        const rows = parseCsvText(text);
        state.parsedRaindropRows = rows;
        const folders = Array.from(new Set(rows.map((r) => r.folder).filter(Boolean)));
        document.getElementById('raindropCsvSummary').textContent = rows.length > 0
          ? `✅ ${rows.length} Einträge erkannt (${folders.length} Ordner-Pfade)`
          : '⚠️ Keine gültigen Einträge gefunden.';
        document.getElementById('startRaindropImportBtn').disabled = rows.length === 0;
      });

      document.getElementById('startRaindropImportBtn').addEventListener('click', async () => {
        const rows = state.parsedRaindropRows || [];
        if (!state.activeFolderId || rows.length === 0) return;

        const createSubs = document.getElementById('raindropCreateSubfoldersCb').checked;
        const uploadImgs = document.getElementById('raindropUploadImagesCb').checked;
        const importTags = document.getElementById('raindropImportTagsCb').checked;

        closeModal('raindropImportModal');
        showSyncStatus(`Importiere ${rows.length} Raindrop-Einträge…`, true);

        // Gemeinsames Ordner-Präfix ermitteln (z. B. "Aktuelle Projekte / Weihnachten / Deko / Advent")
        const folderPartsList = rows.map((r) => (r.folder || '').split('/').map((s) => s.trim()).filter(Boolean)).filter((p) => p.length > 0);
        let commonLen = 0;
        if (folderPartsList.length > 0) {
          const minLen = Math.min(...folderPartsList.map((p) => p.length));
          while (commonLen < minLen && folderPartsList.every((p) => p[commonLen] === folderPartsList[0][commonLen])) {
            commonLen++;
          }
        }

        const touchedFolders = new Set([state.activeFolderId]);
        let importedCount = 0;
        let skippedCount = 0;
        let driveSavedCount = 0;
        const manualFixList = [];

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          showSyncStatus(`Importiere ${i + 1}/${rows.length}…`, true);

          let targetFolderId = state.activeFolderId;
          if (createSubs && row.folder) {
            const parts = row.folder.split('/').map((s) => s.trim()).filter(Boolean).slice(commonLen);
            for (const pName of parts) {
              targetFolderId = await getOrCreateSubfolder(targetFolderId, pName);
            }
          }
          await ensureFoldersLoaded([targetFolderId]);
          touchedFolders.add(targetFolderId);

          const fc = state.folderContents[targetFolderId];
          const url = row.url || '';
          const coverUrl = unwrapRaindropCover(row.cover || '');
          const localZipFile = findMatchingZipImage(row, coverUrl);
          const isPdfFile = !!(localZipFile && (localZipFile.type === 'application/pdf' || /\.pdf$/i.test(localZipFile.name))) ||
            /\.pdf(\?|$)/i.test(url) || /\.pdf$/i.test(row.title || '');
          const isRaindropFile = !isPdfFile && (/api\.raindrop\.io\/v2\/raindrop\/\d+\/file/i.test(url) || /\.(jpe?g|png|webp|gif)(\?|$)/i.test(url) || /wasabisys\.com\/cache\.raindrop\.io/i.test(url));
          const fetchCandidates = isRaindropFile
            ? [url, coverUrl].filter(Boolean)
            : [coverUrl].filter(Boolean);
          const fallbackPreviewUrl = isRaindropFile ? (url || coverUrl) : (coverUrl || '');

          if (isPdfFile && localZipFile && state.mode === 'drive') {
            const pdfName = localZipFile.name || (row.title && /\.pdf$/i.test(row.title) ? row.title : `${row.title || 'Dokument'}.pdf`);
            const alreadyPdf = (fc.driveFiles || []).find((df) => df.name === pdfName || (row.id && df.name.startsWith(`rd-${row.id}.`)));
            if (!alreadyPdf) {
              const upPdf = await DriveAdapter.uploadMultipart(targetFolderId, pdfName, 'application/pdf', localZipFile);
              fc.driveFiles.push(upPdf);
              driveSavedCount++;
              importedCount++;
            } else {
              skippedCount++;
            }
            continue;
          }

          if (isPdfFile && !localZipFile && uploadImgs && url && !/^https?:\/\/(api|up)\.raindrop\.io\//i.test(url) && state.mode === 'drive') {
            try {
              const res = await fetch(url);
              if (res.ok) {
                const blob = await res.blob();
                if (blob.type === 'application/pdf') {
                  const pdfName = (row.title && /\.pdf$/i.test(row.title)) ? row.title : `${row.title || 'Dokument'}.pdf`;
                  if (!(fc.driveFiles || []).some((df) => df.name === pdfName)) {
                    const upPdf = await DriveAdapter.uploadMultipart(targetFolderId, pdfName, 'application/pdf', blob);
                    fc.driveFiles.push(upPdf);
                    driveSavedCount++;
                    importedCount++;
                  } else {
                    skippedCount++;
                  }
                  continue;
                }
              }
            } catch (e) {}
          }

          const existingDriveImg = row.id ? (fc.driveFiles || []).find((df) => df.name.startsWith(`rd-${row.id}.`)) : null;

          const existingDup = (fc.board.items || []).find((it) =>
            (row.id && it.raindropId === row.id) ||
            (url && (it.url === url || it.sourceUrl === url)) ||
            (isRaindropFile && it.previewImageUrl && (it.previewImageUrl === coverUrl || it.previewImageUrl === url))
          );
          if (existingDup) {
            let fixed = false;
            if (row.id && !existingDup.raindropId) { existingDup.raindropId = row.id; fixed = true; }
            if ((isRaindropFile || localZipFile) && existingDup.type !== 'image') { existingDup.type = 'image'; fixed = true; }
            if (!existingDup.driveFileId && !existingDup.localDataUrl) {
              if (existingDriveImg) {
                existingDup.driveFileId = existingDriveImg.id;
                existingDup.previewImageUrl = '';
                fixed = true;
              } else if (localZipFile) {
                const upRes = await uploadRaindropImageBlob(localZipFile, localZipFile.name, row.id, targetFolderId, fc);
                if (upRes.driveFileId) existingDup.driveFileId = upRes.driveFileId;
                if (upRes.localDataUrl) existingDup.localDataUrl = upRes.localDataUrl;
                existingDup.previewImageUrl = '';
                existingDup.url = '';
                fixed = true;
              } else if (isRaindropFile && existingDup.previewImageUrl !== fallbackPreviewUrl) {
                existingDup.previewImageUrl = fallbackPreviewUrl;
                fixed = true;
              }
            }
            if (!existingDup.driveFileId && !existingDup.localDataUrl && isRaindropFile && uploadImgs) {
              const folderObj = state.folders.find((f) => f.id === targetFolderId);
              manualFixList.push({
                title: existingDup.title || row.title || 'Bild',
                url: existingDup.previewImageUrl || fallbackPreviewUrl || url,
                folderName: folderObj ? folderObj.name : ''
              });
            }
            if (fixed) importedCount++; else skippedCount++;
            continue;
          }

          let driveFileId = existingDriveImg ? existingDriveImg.id : '';
          let localDataUrl = '';

          // Tags verarbeiten
          const rawTags = (row.tags || '').split(',').map((t) => t.trim()).filter(Boolean);
          if (importTags) {
            for (const t of rawTags) {
              if (!state.globalTags.some((g) => g.toLowerCase() === t.toLowerCase())) {
                state.globalTags.push(t);
              }
            }
          }
          const allowedMap = new Map(state.globalTags.map((t) => [t.toLowerCase(), t]));
          const finalTags = rawTags.map((t) => allowedMap.get(t.toLowerCase())).filter(Boolean);

          if (!driveFileId && localZipFile) {
            const upRes = await uploadRaindropImageBlob(localZipFile, localZipFile.name, row.id, targetFolderId, fc);
            driveFileId = upRes.driveFileId;
            localDataUrl = upRes.localDataUrl;
          }

          if (!driveFileId && !localDataUrl && uploadImgs && fetchCandidates.length > 0) {
            for (const cand of fetchCandidates) {
              // Raindrop-Domains blockieren Browser-fetch() per CORS; direkt als previewImageUrl nutzen
              if (/^https?:\/\/(api|up)\.raindrop\.io\//i.test(cand)) continue;
              try {
                const res = await fetch(cand);
                if (res.ok) {
                  const blob = await res.blob();
                  if (blob.type.startsWith('image/')) {
                    const upRes = await uploadRaindropImageBlob(blob, '', row.id, targetFolderId, fc);
                    driveFileId = upRes.driveFileId;
                    localDataUrl = upRes.localDataUrl;
                    break;
                  }
                }
              } catch (e) { /* Nächsten Kandidaten oder previewImageUrl-Fallback nutzen */ }
            }
          }

          const title = row.title || (isRaindropFile ? 'Raindrop Bild' : url);
          const note = [row.note, row.excerpt].filter((s) => s && s !== 'null').join(' — ');
          const finalType = (driveFileId || localDataUrl || isRaindropFile) ? 'image' : 'bookmark';

          fc.board.items.push({
            id: uid(finalType === 'image' ? 'img' : 'bm'),
            createdAt: new Date().toISOString(),
            raindropId: row.id || undefined,
            type: finalType,
            driveFileId: driveFileId || undefined,
            localDataUrl: localDataUrl || undefined,
            url: (isRaindropFile || localZipFile) ? '' : url,
            sourceUrl: url,
            previewImageUrl: (!driveFileId && !localDataUrl) ? fallbackPreviewUrl : '',
            title,
            note,
            tags: Array.from(new Set(finalTags)),
            shopping: { enabled: false, price: 0, quantity: 1, status: 'bought' }
          });
          if (driveFileId || localDataUrl) driveSavedCount++;
          else if (uploadImgs && isRaindropFile && fallbackPreviewUrl) {
            const folderObj = state.folders.find((f) => f.id === targetFolderId);
            manualFixList.push({
              title,
              url: fallbackPreviewUrl,
              folderName: folderObj ? folderObj.name : ''
            });
          }
          importedCount++;
        }

        if (importTags) await saveGlobalTags();
        for (const fId of touchedFolders) {
          scheduleBoardSave(fId);
        }
        renderSidebar();
        renderMainView();
        showSyncStatus(`✅ ${importedCount} importiert (${skippedCount} übersprungen)`, true);
        setTimeout(() => showSyncStatus('', false), 3200);

        const sumStats = document.getElementById('raindropSummaryStats');
        const sumWrap = document.getElementById('raindropSummaryManualWrap');
        const sumList = document.getElementById('raindropSummaryManualList');
        if (sumStats && sumWrap && sumList) {
          sumStats.innerHTML = `
            <div><strong>Importiert / aktualisiert:</strong> ${importedCount}</div>
            <div><strong>Übersprungen (bereits vorhanden):</strong> ${skippedCount}</div>
            <div><strong>Direkt in Drive / Projekt gespeichert:</strong> ${driveSavedCount}</div>
            <div><strong>Manuell nachzuladen:</strong> ${manualFixList.length}</div>
          `;
          if (manualFixList.length > 0) {
            sumWrap.classList.remove('hidden');
            sumList.innerHTML = manualFixList.map((m) => `
              <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 10px; border:1px solid var(--border-color); border-radius:var(--radius-sm); background:var(--card-bg);">
                <div style="min-width:0;">
                  <div style="font-weight:600; font-size:0.84rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(m.title)}</div>
                  <div style="font-size:0.74rem; color:var(--text-secondary);">${m.folderName ? `Ordner: ${escapeHtml(m.folderName)}` : ''}</div>
                </div>
                <a href="${escapeHtml(m.url)}" target="_blank" rel="noopener" class="btn btn-oak btn-sm" style="flex-shrink:0; text-decoration:none;">🔗 Bild öffnen</a>
              </div>
            `).join('');
          } else {
            sumWrap.classList.add('hidden');
            sumList.innerHTML = '';
          }
          openModal('raindropSummaryModal');
        }
      });
      document.getElementById('addDocBtn').addEventListener('click', createNewGoogleDoc);

      document.getElementById('dpCloseBtn')?.addEventListener('click', closeItemDetailPanel);
      {
        const DP_DEFAULT_WIDTH = 390;
        const DP_EXPANDED_WIDTH = 620;
        const DP_MIN_WIDTH = 320;
        const DP_WIDTH_LS_KEY = 'mb_detail_panel_width';
        const getDpMaxWidth = () => Math.max(DP_MIN_WIDTH, Math.min(900, Math.floor(window.innerWidth * 0.7)));
        const applyDpWidth = (widthPx, persist = false) => {
          const panel = document.getElementById('itemDetailPanel');
          if (!panel) return DP_DEFAULT_WIDTH;
          const clamped = Math.max(DP_MIN_WIDTH, Math.min(getDpMaxWidth(), Math.round(widthPx)));
          panel.style.setProperty('--detail-panel-width', `${clamped}px`);
          const expandBtn = document.getElementById('dpExpandBtn');
          if (expandBtn) {
            const isWide = clamped >= 520;
            expandBtn.textContent = isWide ? '⤡' : '⤢';
            expandBtn.title = isWide ? 'Standardbreite wiederherstellen' : 'Vorschau-Breite vergrößern';
          }
          if (persist) {
            try { localStorage.setItem(DP_WIDTH_LS_KEY, String(clamped)); } catch (err) {}
          }
          return clamped;
        };
        const savedDpWidth = Number(localStorage.getItem(DP_WIDTH_LS_KEY) || 0);
        if (savedDpWidth >= DP_MIN_WIDTH) applyDpWidth(savedDpWidth, false);

        document.getElementById('dpExpandBtn')?.addEventListener('click', () => {
          const panel = document.getElementById('itemDetailPanel');
          const curWidth = panel ? panel.getBoundingClientRect().width : DP_DEFAULT_WIDTH;
          applyDpWidth(curWidth >= 520 ? DP_DEFAULT_WIDTH : DP_EXPANDED_WIDTH, true);
        });

        const dpResizer = document.getElementById('dpResizer');
        if (dpResizer) {
          dpResizer.addEventListener('dblclick', () => applyDpWidth(DP_DEFAULT_WIDTH, true));
          dpResizer.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            const panel = document.getElementById('itemDetailPanel');
            if (!panel) return;
            e.preventDefault();
            const startX = e.clientX;
            const startWidth = panel.getBoundingClientRect().width || DP_DEFAULT_WIDTH;
            let lastWidth = startWidth;
            panel.classList.add('resizing');
            try { dpResizer.setPointerCapture(e.pointerId); } catch (err) {}

            const onMove = (ev) => {
              lastWidth = applyDpWidth(startWidth + (startX - ev.clientX), false);
            };
            const onEnd = () => {
              panel.classList.remove('resizing');
              applyDpWidth(lastWidth, true);
              dpResizer.removeEventListener('pointermove', onMove);
              dpResizer.removeEventListener('pointerup', onEnd);
              dpResizer.removeEventListener('pointercancel', onEnd);
            };
            dpResizer.addEventListener('pointermove', onMove);
            dpResizer.addEventListener('pointerup', onEnd);
            dpResizer.addEventListener('pointercancel', onEnd);
          });
        }
      }
      document.getElementById('dpNoteToggleModeBtn')?.addEventListener('click', () => {
        const noteInp = document.getElementById('dpNoteInput');
        const notePrev = document.getElementById('dpNotePreview');
        const btn = document.getElementById('dpNoteToggleModeBtn');
        state._dpNotePreviewMode = !state._dpNotePreviewMode;
        noteInp.classList.toggle('hidden', state._dpNotePreviewMode);
        notePrev.classList.toggle('hidden', !state._dpNotePreviewMode);
        if (state._dpNotePreviewMode) {
          notePrev.innerHTML = noteInp.value.trim() ? renderMarkdown(noteInp.value) : '<span style="color:var(--text-muted);">Keine Notiz</span>';
          btn.textContent = '✏️ Bearbeiten';
        } else {
          btn.textContent = '👁️ Vorschau';
          noteInp.focus();
        }
      });
      const dpSwColInp = document.getElementById('dpSwatchColorInput');
      const dpSwColHex = document.getElementById('dpSwatchColorHex');
      if (dpSwColInp && dpSwColHex) {
        dpSwColInp.addEventListener('input', () => {
          dpSwColHex.value = dpSwColInp.value.toUpperCase();
          const swPrev = document.getElementById('dpSwatchPreview');
          if (swPrev && !swPrev.classList.contains('hidden')) {
            swPrev.style.backgroundColor = dpSwColHex.value;
            swPrev.innerHTML = `<span class="swatch-hex-chip">${escapeHtml(dpSwColHex.value)}</span>`;
          }
        });
        dpSwColHex.addEventListener('input', () => {
          const v = dpSwColHex.value.trim();
          if (/^#[0-9a-fA-F]{6}$/.test(v)) dpSwColInp.value = v;
        });
      }
      document.getElementById('dpFetchMetaBtn')?.addEventListener('click', async () => {
        const url = document.getElementById('dpUrlInput').value.trim();
        if (!url) return;
        const hintEl = document.getElementById('dpMetaHint');
        hintEl.textContent = '⏳ Lade Titel & Vorschaubild…';
        try {
          const res = await fetch(`https://api.microlink.io?url=${encodeURIComponent(url)}`);
          const json = await res.json();
          if (json && json.status === 'success' && json.data) {
            if (json.data.title) document.getElementById('dpTitleInput').value = json.data.title.trim();
            const imgUrl = (json.data.image && json.data.image.url) || (json.data.logo && json.data.logo.url) || '';
            if (imgUrl) document.getElementById('dpPreviewInput').value = imgUrl;
            if (!document.getElementById('dpNoteInput').value.trim() && json.data.description) {
              document.getElementById('dpNoteInput').value = json.data.description.trim();
            }
            hintEl.textContent = imgUrl ? '✅ Titel & Vorschaubild geladen.' : 'ℹ️ Titel geladen.';
          }
        } catch (e) {
          hintEl.textContent = '⚠️ Metadaten konnten nicht geladen werden.';
        }
      });
      function resolveTargetItemAndFolder(item) {
        let targetItem = item;
        let targetFolderId = state.activeFolderId;
        if (item.type === 'ref') {
          const resolved = resolveBoardItem(item);
          if (resolved && resolved.targetItem) {
            targetItem = resolved.targetItem;
            targetFolderId = resolved.targetFolderId;
          }
        } else {
          const found = findItemWithFolder(item.id);
          if (found) targetFolderId = found.fId;
        }
        return { targetItem, targetFolderId };
      }

      async function trashUnusedDriveImage(driveFileId, excludeItemId, targetFolderId) {
        if (!driveFileId || state.mode !== 'drive') return;
        const fc = state.folderContents[targetFolderId];
        if (!fc) return;
        const stillUsed = (fc.board.items || []).some((it) => it.id !== excludeItemId && it.driveFileId === driveFileId);
        if (!stillUsed) {
          try { await DriveAdapter.trashFile(driveFileId); } catch (e) {}
          fc.driveFiles = (fc.driveFiles || []).filter((df) => df.id !== driveFileId);
        }
      }

      async function applyReplaceImageUrl(item, urlInputEl, statusEl, previewInputEl, onDone) {
        if (!item || !urlInputEl) return;
        const imgUrl = urlInputEl.value.trim();
        if (!/^https?:\/\//i.test(imgUrl)) {
          if (statusEl) statusEl.textContent = '⚠️ Bitte gültige http(s)-Bild-URL eingeben';
          return;
        }
        const { targetItem, targetFolderId } = resolveTargetItemAndFolder(item);
        const oldDriveId = targetItem.driveFileId;
        targetItem.previewImageUrl = imgUrl;
        delete targetItem.driveFileId;
        delete targetItem.localDataUrl;
        if (targetItem.type === 'image' && (targetItem.url || targetItem.sourceUrl)) {
          targetItem.type = 'bookmark';
        }
        await trashUnusedDriveImage(oldDriveId, targetItem.id, targetFolderId);
        if (previewInputEl) previewInputEl.value = imgUrl;
        urlInputEl.value = '';
        if (statusEl) statusEl.textContent = '⚠️ Externer Bild-Link übernommen';
        scheduleBoardSave(targetFolderId);
        renderMainView();
        if (onDone) await onDone();
      }

      async function handleReplaceImageUpload(item, file, statusEl, previewInputEl, onDone) {
        if (!file || !item) return;
        if (statusEl) statusEl.textContent = 'Lade hoch…';
        try {
          const { targetItem, targetFolderId } = resolveTargetItemAndFolder(item);
          const fc = state.folderContents[targetFolderId];
          if (!fc) return;
          const oldDriveId = targetItem.driveFileId;
          if (oldDriveId) {
            await trashUnusedDriveImage(oldDriveId, targetItem.id, targetFolderId);
          }
          const upRes = await uploadRaindropImageBlob(file, file.name, targetItem.raindropId || targetItem.id, targetFolderId, fc);
          if (!targetItem.type) targetItem.type = 'image';
          if (upRes.driveFileId) targetItem.driveFileId = upRes.driveFileId;
          else delete targetItem.driveFileId;
          if (upRes.localDataUrl) targetItem.localDataUrl = upRes.localDataUrl;
          else delete targetItem.localDataUrl;
          targetItem.previewImageUrl = '';
          if (previewInputEl) previewInputEl.value = '';
          scheduleBoardSave(targetFolderId);
          if (statusEl) statusEl.textContent = upRes.driveFileId ? '✅ In Google Drive gespeichert' : '✅ Lokal im Projekt gespeichert';
          renderMainView();
          if (onDone) await onDone();
        } catch (err) {
          if (statusEl) statusEl.textContent = '❌ Fehler: ' + err.message;
        }
      }

      const dpRepBtn = document.getElementById('dpReplaceImageBtn');
      const dpRepInp = document.getElementById('dpReplaceImageInput');
      if (dpRepBtn && dpRepInp) {
        dpRepBtn.addEventListener('click', () => dpRepInp.click());
        dpRepInp.addEventListener('change', async (e) => {
          const file = e.target.files && e.target.files[0];
          await handleReplaceImageUpload(
            state.detailItem,
            file,
            document.getElementById('dpReplaceImageStatus'),
            document.getElementById('dpPreviewInput'),
            () => openItemDetailPanel(state.detailItem)
          );
          dpRepInp.value = '';
        });
      }
      document.getElementById('dpReplaceImageUrlBtn')?.addEventListener('click', () => {
        applyReplaceImageUrl(
          state.detailItem,
          document.getElementById('dpReplaceImageUrlInput'),
          document.getElementById('dpReplaceImageStatus'),
          document.getElementById('dpPreviewInput'),
          () => openItemDetailPanel(state.detailItem)
        );
      });
      document.getElementById('dpSaveBtn')?.addEventListener('click', () => {
        if (!state.detailItem) return;
        const title = document.getElementById('dpTitleInput').value.trim();
        const url = document.getElementById('dpUrlInput').value.trim();
        const previewImageUrl = document.getElementById('dpPreviewInput').value.trim();
        const note = document.getElementById('dpNoteInput').value.trim();
        const location = document.getElementById('dpLocationSelect').value;
        const tags = Array.from(state.detailTags || []);
        const shopping = {
          enabled: document.getElementById('dpShopEnabled').checked,
          price: Math.max(0, parseFloat(document.getElementById('dpShopPrice').value) || 0),
          quantity: Math.max(1, parseInt(document.getElementById('dpShopQty').value, 10) || 1),
          status: document.getElementById('dpShopStatus').value || 'idea'
        };

        if (state.detailItem.type === 'ref') {
          const resolved = resolveBoardItem(state.detailItem);
          if (resolved && resolved.targetItem) {
            const orig = resolved.targetItem;
            orig.title = title || 'Ohne Titel';
            if (orig.type === 'swatch') {
              const rawHex = (document.getElementById('dpSwatchColorHex')?.value || '#C59B6D').trim();
              orig.swatchColor = /^#[0-9a-fA-F]{6}$/.test(rawHex) ? rawHex.toUpperCase() : (orig.swatchColor || '#C59B6D');
            } else if (orig.type === 'image') {
              orig.sourceUrl = url;
            } else if (orig.type !== 'note') {
              orig.url = url;
              orig.previewImageUrl = previewImageUrl;
            }
            orig.note = note;
            orig.location = location;
            orig.tags = tags;
            orig.shopping = { ...(orig.shopping || { enabled: false, quantity: 1, status: 'idea' }), price: shopping.price };
            scheduleBoardSave(resolved.targetFolderId);
          }
          state.detailItem.shopping = shopping;
          const found = findItemWithFolder(state.detailItem.id);
          scheduleBoardSave(found ? found.fId : state.activeFolderId);
        } else {
          state.detailItem.title = title || 'Ohne Titel';
          if (state.detailItem.type === 'swatch') {
            const rawHex = (document.getElementById('dpSwatchColorHex')?.value || '#C59B6D').trim();
            state.detailItem.swatchColor = /^#[0-9a-fA-F]{6}$/.test(rawHex) ? rawHex.toUpperCase() : (state.detailItem.swatchColor || '#C59B6D');
          } else if (state.detailItem.type === 'image') {
            state.detailItem.sourceUrl = url;
          } else if (state.detailItem.type !== 'note') {
            state.detailItem.url = url;
            state.detailItem.previewImageUrl = previewImageUrl;
          }
          state.detailItem.note = note;
          state.detailItem.location = location;
          state.detailItem.tags = tags;
          state.detailItem.shopping = shopping;
          const found = findItemWithFolder(state.detailItem.id);
          scheduleBoardSave(found ? found.fId : state.activeFolderId);
        }
        renderMainView();
        openItemDetailPanel(state.detailItem);
        showSyncStatus('✅ Metadaten gespeichert', true);
        setTimeout(() => showSyncStatus('', false), 2200);
      });

      document.getElementById('saveItemBtn').addEventListener('click', async () => {
        const title = document.getElementById('itemTitleInput').value.trim();
        const url = document.getElementById('itemUrlInput').value.trim();
        const previewImageUrl = document.getElementById('itemPreviewInput').value.trim();
        const note = document.getElementById('itemNoteInput').value.trim();
        const location = document.getElementById('itemLocationSelect') ? document.getElementById('itemLocationSelect').value : '';
        const tags = Array.from(state.editingItemTags);
        const shopping = {
          enabled: document.getElementById('itemShopEnabled').checked,
          price: Math.max(0, parseFloat(document.getElementById('itemShopPrice').value) || 0),
          quantity: Math.max(1, parseInt(document.getElementById('itemShopQty').value, 10) || 1),
          status: document.getElementById('itemShopStatus').value || 'idea'
        };

        if (state.editingItem && state.editingItem._isDriveDoc) {
          const df = state.editingItem._driveFile;
          const fId = state.editingItem._folderId || state.activeFolderId;
          const fc = state.folderContents[fId];
          if (fc && df) {
            if (!fc.board.docMeta) fc.board.docMeta = {};
            const nextTitle = title || df.name;
            if (nextTitle && nextTitle !== df.name) {
              if (state.mode === 'drive') {
                try { await DriveAdapter.renameFile(df.id, nextTitle); } catch (err) { console.warn(err); }
              }
              df.name = nextTitle;
            }
            fc.board.docMeta[df.id] = { title: nextTitle, url, note, location, tags, shopping };
            scheduleBoardSave(fId);
          }
          closeModal('itemModal');
          renderMainView();
          return;
        }

        if (state.editingItem) {
          if (state.editingItem.type === 'ref') {
            const resolved = resolveBoardItem(state.editingItem);
            if (resolved && resolved.targetItem) {
              const orig = resolved.targetItem;
              orig.title = title || 'Ohne Titel';
              if (orig.type === 'swatch') {
                const rawHex = (document.getElementById('itemSwatchColorHex')?.value || document.getElementById('itemSwatchColorInput')?.value || '#C59B6D').trim();
                orig.swatchColor = /^#[0-9a-fA-F]{6}$/.test(rawHex) ? rawHex.toUpperCase() : (orig.swatchColor || '#C59B6D');
              } else if (orig.type === 'image') {
                orig.sourceUrl = url;
              } else if (orig.type !== 'note') {
                orig.url = url;
                orig.previewImageUrl = previewImageUrl;
              }
              orig.note = note;
              orig.location = location;
              orig.tags = tags;
              orig.shopping = { ...(orig.shopping || { enabled: false, quantity: 1, status: 'idea' }), price: shopping.price };
              scheduleBoardSave(resolved.targetFolderId);
            }
            state.editingItem.shopping = shopping;
            const found = findItemWithFolder(state.editingItem.id);
            scheduleBoardSave(found ? found.fId : state.activeFolderId);
          } else {
            state.editingItem.title = title || 'Ohne Titel';
            if (state.editingItem.type === 'swatch') {
              const rawHex = (document.getElementById('itemSwatchColorHex')?.value || document.getElementById('itemSwatchColorInput')?.value || '#C59B6D').trim();
              state.editingItem.swatchColor = /^#[0-9a-fA-F]{6}$/.test(rawHex) ? rawHex.toUpperCase() : (state.editingItem.swatchColor || '#C59B6D');
            } else if (state.editingItem.type === 'image') {
              state.editingItem.sourceUrl = url;
            } else if (state.editingItem.type !== 'note') {
              state.editingItem.url = url;
              state.editingItem.previewImageUrl = previewImageUrl;
            }
            state.editingItem.note = note;
            state.editingItem.location = location;
            state.editingItem.tags = tags;
            state.editingItem.shopping = shopping;
            const found = findItemWithFolder(state.editingItem.id);
            scheduleBoardSave(found ? found.fId : state.activeFolderId);
          }
        } else {
          const content = state.folderContents[state.activeFolderId];
          if (state.creatingItemType === 'swatch') {
            const rawHex = (document.getElementById('itemSwatchColorHex')?.value || document.getElementById('itemSwatchColorInput')?.value || '#C59B6D').trim();
            const swatchColor = /^#[0-9a-fA-F]{6}$/.test(rawHex) ? rawHex.toUpperCase() : '#C59B6D';
            content.board.items.unshift({
              id: uid('sw'),
              type: 'swatch',
              createdAt: new Date().toISOString(),
              swatchColor,
              title: title || swatchColor,
              note,
              location,
              tags,
              shopping
            });
            scheduleBoardSave(state.activeFolderId);
          } else if (state.creatingItemType === 'note') {
            if (!title && !note) { uiAlert('Bitte gib einen Titel oder Text für die Notiz ein.'); return; }
            content.board.items.unshift({
              id: uid('note'),
              type: 'note',
              createdAt: new Date().toISOString(),
              title: title || 'Notiz',
              note,
              location,
              tags,
              shopping
            });
            scheduleBoardSave(state.activeFolderId);
          } else {
            if (!url) { uiAlert('Bitte gib eine URL ein.'); return; }
            content.board.items.unshift({
              id: uid('bm'),
              type: 'bookmark',
              createdAt: new Date().toISOString(),
              url,
              previewImageUrl,
              title: title || url,
              note,
              location,
              tags,
              shopping
            });
            scheduleBoardSave(state.activeFolderId);
          }
        }
        closeModal('itemModal');
        renderMainView();
      });

      const itemRepImgBtn = document.getElementById('itemReplaceImageBtn');
      const itemRepImgInput = document.getElementById('itemReplaceImageInput');
      if (itemRepImgBtn && itemRepImgInput) {
        itemRepImgBtn.addEventListener('click', () => itemRepImgInput.click());
        itemRepImgInput.addEventListener('change', async (e) => {
          const file = e.target.files && e.target.files[0];
          await handleReplaceImageUpload(
            state.editingItem,
            file,
            document.getElementById('itemReplaceImageStatus'),
            document.getElementById('itemPreviewInput'),
            () => updateBookmarkPreviewThumb()
          );
          itemRepImgInput.value = '';
        });
      }
      document.getElementById('itemReplaceImageUrlBtn')?.addEventListener('click', () => {
        applyReplaceImageUrl(
          state.editingItem,
          document.getElementById('itemReplaceImageUrlInput'),
          document.getElementById('itemReplaceImageStatus'),
          document.getElementById('itemPreviewInput'),
          () => updateBookmarkPreviewThumb()
        );
      });

      /* ========================================================================
         12c. INVENTORY PICKER & VERSCHIEBEN INS INVENTORY
         ======================================================================== */
      let pendingMoveToInv = null;

      function renderInventoryPickerGrid() {
        const grid = document.getElementById('invPickerGrid');
        const folderFilter = document.getElementById('invPickerFolderSelect').value;
        const q = document.getElementById('invPickerSearchInput').value.trim().toLowerCase();
        const isRec = state.inventoryPickerScope === 'recipes';
        const sourceFolders = isRec ? getRecipesFolders() : getInventoryFolders();
        const invFolders = folderFilter === '__all__'
          ? sourceFolders
          : sourceFolders.filter((f) => f.id === folderFilter);

        const entries = [];
        for (const f of invFolders) {
          const fc = state.folderContents[f.id];
          if (!fc) continue;
          for (const it of (fc.board.items || [])) {
            if (it.type === 'ref') continue;
            const hay = [it.title, it.note, it.location || '', ...(it.tags || [])].join(' ').toLowerCase();
            if (q && !hay.includes(q)) continue;
            entries.push({ item: it, folderId: f.id, folderName: f.name });
          }
        }

        if (entries.length === 0) {
          grid.innerHTML = `<div style="grid-column:1/-1; padding:24px; text-align:center; color:var(--text-muted); font-size:0.86rem;">Keine passenden ${isRec ? 'Rezepte' : 'Inventar-Elemente'} gefunden.</div>`;
        } else {
          grid.innerHTML = entries.map(({ item, folderId, folderName }) => {
            const key = `${folderId}::${item.id}`;
            const isSel = state.inventoryPickerSelected.has(key);
            const src = item.localDataUrl || item.previewImageUrl || '';
            return `
              <div class="inv-picker-card ${isSel ? 'selected' : ''}" data-inv-pick="${escapeHtml(key)}">
                <div class="inv-picker-thumb">
                  ${src
                    ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(item.title)}" data-drive-img="${item.driveFileId || ''}" loading="lazy" />`
                    : (item.driveFileId
                        ? `<img alt="${escapeHtml(item.title)}" data-drive-img="${item.driveFileId}" loading="lazy" />`
                        : `<span style="font-size:1.8rem;">🔗</span>`)}
                </div>
                <div style="padding:8px; font-size:0.78rem;">
                  <div style="font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(item.title || 'Ohne Titel')}</div>
                  <div style="color:var(--text-muted); font-size:0.7rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${isRec ? '🍳' : '📦'} ${escapeHtml(folderName === '_Inventory' ? 'Inventar' : (folderName === '_Recipes' ? 'Rezepte' : folderName))}${item.location ? ' · 📍 ' + escapeHtml(item.location) : ''}</div>
                </div>
              </div>
            `;
          }).join('');

          hydrateDriveImages(grid, { lazy: true });

          grid.querySelectorAll('[data-inv-pick]').forEach((card) => {
            card.addEventListener('click', () => {
              const key = card.getAttribute('data-inv-pick');
              if (state.inventoryPickerSelected.has(key)) state.inventoryPickerSelected.delete(key);
              else state.inventoryPickerSelected.add(key);
              card.classList.toggle('selected', state.inventoryPickerSelected.has(key));
              updateInvPickerFooter();
            });
          });
        }
        updateInvPickerFooter();
      }

      function updateInvPickerFooter() {
        const count = state.inventoryPickerSelected.size;
        document.getElementById('invPickerCount').textContent = `${count} ausgewählt`;
        document.getElementById('invPickerConfirmBtn').disabled = count === 0;
      }

      async function openInventoryPickerModal(targetFolderId, scope = 'inventory') {
        const isRec = scope === 'recipes';
        if (isRec ? !state.recipesRootId : !state.inventoryRootId) {
          await uiAlert(isRec ? 'Rezepte-Ordner noch nicht geladen.' : 'Inventar-Ordner noch nicht geladen.');
          return;
        }
        state.inventoryPickerScope = scope;
        state.inventoryPickerFolderId = targetFolderId;
        state.inventoryPickerSelected = new Set();
        const titleEl = document.getElementById('inventoryPickerTitle');
        if (titleEl) titleEl.textContent = isRec ? '🍳 Aus Rezepten einbinden' : '📦 Aus Inventar einbinden';
        const invFolders = isRec ? getRecipesFolders() : getInventoryFolders();
        showSyncStatus(isRec ? 'Lade Rezepte…' : 'Lade Inventar…', true);
        await ensureFoldersLoaded(invFolders.map((f) => f.id));
        showSyncStatus('', false);

        const sel = document.getElementById('invPickerFolderSelect');
        sel.innerHTML = `<option value="__all__">${isRec ? 'Alle Rezept-Ordner' : 'Alle Inventar-Ordner'}</option>` +
          invFolders.map((f) => `<option value="${escapeHtml(f.id)}">${isRec ? '🍳' : '📦'} ${escapeHtml((f.name === '_Inventory' || f.name === '_Recipes') ? 'Hauptordner' : f.name)}</option>`).join('');
        document.getElementById('invPickerSearchInput').value = '';
        renderInventoryPickerGrid();
        openModal('inventoryPickerModal');
      }

      document.getElementById('invPickerFolderSelect').addEventListener('change', renderInventoryPickerGrid);
      document.getElementById('invPickerSearchInput').addEventListener('input', renderInventoryPickerGrid);
      document.getElementById('invPickerConfirmBtn').addEventListener('click', () => {
        const targetId = state.inventoryPickerFolderId || state.activeFolderId;
        const fc = state.folderContents[targetId];
        if (!fc || state.inventoryPickerSelected.size === 0) return;

        let added = 0;
        for (const key of state.inventoryPickerSelected) {
          const [refFolderId, refItemId] = key.split('::');
          const alreadyLinked = (fc.board.items || []).some((it) => it.type === 'ref' && it.refFolderId === refFolderId && it.refItemId === refItemId);
          if (alreadyLinked) continue;
          const invFc = state.folderContents[refFolderId];
          const orig = invFc ? (invFc.board.items || []).find((i) => i.id === refItemId) : null;
          const origPrice = orig && orig.shopping && orig.shopping.price ? Number(orig.shopping.price) : 0;
          fc.board.items.unshift({
            id: uid('ref'),
            type: 'ref',
            createdAt: new Date().toISOString(),
            refFolderId,
            refItemId,
            shopping: { enabled: false, price: origPrice, quantity: 1, status: 'idea' }
          });
          added++;
        }

        if (added > 0) scheduleBoardSave(targetId);
        closeModal('inventoryPickerModal');
        renderMainView();
        showSyncStatus(`✅ ${added} Element(e) aus Inventar eingebunden`, true);
        setTimeout(() => showSyncStatus('', false), 2600);
      });

      async function openMoveToInventoryModal(item, sourceFolderId, scope = 'inventory') {
        const isRec = scope === 'recipes';
        const invFolders = isRec ? getRecipesFolders() : getInventoryFolders();
        if (invFolders.length === 0) {
          await uiAlert(isRec ? 'Kein Rezepte-Ordner vorhanden.' : 'Kein Inventar-Ordner vorhanden.');
          return;
        }
        pendingMoveToInv = { item, sourceFolderId, scope };
        const titleEl = document.getElementById('moveToInventoryTitle');
        if (titleEl) titleEl.textContent = isRec ? '🍳 In Rezepte verschieben' : '📦 Ins Inventar verschieben';
        const sel = document.getElementById('moveToInvFolderSelect');
        sel.innerHTML = invFolders.map((f) =>
          `<option value="${escapeHtml(f.id)}">${isRec ? '🍳' : '📦'} ${escapeHtml(f.name === '_Inventory' ? 'Inventar (Hauptordner)' : (f.name === '_Recipes' ? 'Rezepte (Hauptordner)' : f.name))}</option>`
        ).join('');
        openModal('moveToInventoryModal');
      }

      document.getElementById('moveToInvConfirmBtn').addEventListener('click', async () => {
        if (!pendingMoveToInv) return;
        const { item, sourceFolderId, scope = 'inventory' } = pendingMoveToInv;
        const isRec = scope === 'recipes';
        const targetInvId = document.getElementById('moveToInvFolderSelect').value;
        if (!targetInvId) return;

        closeModal('moveToInventoryModal');
        showSyncStatus(isRec ? 'Verschiebe Element in Rezepte…' : 'Verschiebe Element ins Inventar…', true);
        try {
          await ensureFoldersLoaded([targetInvId]);
          const sourceFc = state.folderContents[sourceFolderId];
          const invFc = state.folderContents[targetInvId];
          if (!sourceFc || !invFc) return;

          if (state.mode === 'drive' && item.driveFileId && sourceFolderId !== targetInvId) {
            await DriveAdapter.moveFile(item.driveFileId, sourceFolderId, targetInvId);
            const dfIdx = (sourceFc.driveFiles || []).findIndex((df) => df.id === item.driveFileId);
            if (dfIdx >= 0) {
              const [movedDf] = sourceFc.driveFiles.splice(dfIdx, 1);
              invFc.driveFiles.push(movedDf);
            }
          }

          const invItem = {
            ...item,
            id: uid(item.type === 'image' ? 'img' : 'bm')
          };
          delete invItem.canvas;
          delete invItem.canvasHidden;
          invFc.board.items.unshift(invItem);

          const refItem = {
            id: item.id,
            type: 'ref',
            refFolderId: targetInvId,
            refItemId: invItem.id,
            canvas: item.canvas,
            canvasHidden: item.canvasHidden,
            shopping: item.shopping || { enabled: false, price: 0, quantity: 1, status: 'idea' }
          };
          const idx = sourceFc.board.items.findIndex((i) => i.id === item.id);
          if (idx >= 0) sourceFc.board.items[idx] = refItem;

          if (state.mode === 'drive') {
            await saveBoardNow(targetInvId, true);
            await saveBoardNow(sourceFolderId, true);
          } else {
            scheduleBoardSave(targetInvId);
            scheduleBoardSave(sourceFolderId);
          }
          renderMainView();
          showSyncStatus(isRec ? '✅ In Rezepte verschoben & verknüpft' : '✅ Ins Inventar verschoben & verknüpft', true);
          setTimeout(() => showSyncStatus('', false), 2600);
        } catch (err) {
          await uiAlert('Fehler beim Verschieben: ' + err.message, 'Fehler');
        } finally {
          pendingMoveToInv = null;
        }
      });

      async function moveRawItemBetweenFolders(item, sourceFolderId, targetFolderId, createRefInSource = false) {
        await ensureFoldersLoaded([targetFolderId]);
        const sourceFc = state.folderContents[sourceFolderId];
        const targetFc = state.folderContents[targetFolderId];
        if (!sourceFc || !targetFc || sourceFolderId === targetFolderId) return;

        if (item.type === 'ref') {
          if (createRefInSource) return;
          const idx = sourceFc.board.items.findIndex((i) => i.id === item.id);
          if (idx >= 0) {
            sourceFc.board.items.splice(idx, 1);
            targetFc.board.items.unshift(item);
          }
          return;
        }

        if (state.mode === 'drive' && item.driveFileId) {
          await DriveAdapter.moveFile(item.driveFileId, sourceFolderId, targetFolderId);
          const dfIdx = (sourceFc.driveFiles || []).findIndex((df) => df.id === item.driveFileId);
          if (dfIdx >= 0) {
            const [movedDf] = sourceFc.driveFiles.splice(dfIdx, 1);
            targetFc.driveFiles.push(movedDf);
          }
        }

        const movedItem = createRefInSource
          ? { ...item, id: uid(item.type === 'image' ? 'img' : 'bm') }
          : { ...item };
        if (createRefInSource) {
          delete movedItem.canvas;
          delete movedItem.canvasHidden;
        }
        targetFc.board.items.unshift(movedItem);

        const idx = sourceFc.board.items.findIndex((i) => i.id === item.id);
        if (idx >= 0) {
          if (createRefInSource) {
            sourceFc.board.items[idx] = {
              id: item.id,
              type: 'ref',
              refFolderId: targetFolderId,
              refItemId: movedItem.id,
              canvas: item.canvas,
              canvasHidden: item.canvasHidden,
              shopping: item.shopping || { enabled: false, price: 0, quantity: 1, status: 'bought' }
            };
          } else {
            sourceFc.board.items.splice(idx, 1);
          }
        }

        // Falls ein Inventar- oder Rezept-Element verschoben wurde, bestehende Projekt-Verknüpfungen aktualisieren
        if (!createRefInSource && (isInventoryFolder(sourceFolderId) || isRecipesFolder(sourceFolderId))) {
          const projIds = state.folders.filter((f) => !isInventoryFolder(f.id) && !isRecipesFolder(f.id)).map((f) => f.id);
          await ensureFoldersLoaded(projIds);
          for (const pId of projIds) {
            const pFc = state.folderContents[pId];
            if (!pFc) continue;
            let changed = false;
            for (const it of (pFc.board.items || [])) {
              if (it.type === 'ref' && it.refItemId === movedItem.id && it.refFolderId !== targetFolderId) {
                it.refFolderId = targetFolderId;
                changed = true;
              }
            }
            if (changed) {
              if (state.mode === 'drive') await saveBoardNow(pId, true);
              else scheduleBoardSave(pId);
            }
          }
        }
      }

      async function bulkMoveItemsToInventory(sourceFolderId, idSet = state.selectedGalleryIds, scope = 'inventory') {
        const isRec = scope === 'recipes';
        const invFolders = isRec ? getRecipesFolders() : getInventoryFolders();
        if (invFolders.length === 0) return;
        const sourceFcPre = state.folderContents[sourceFolderId];
        const preTargets = sourceFcPre ? (sourceFcPre.board.items || []).filter((it) => idSet.has(it.id) && it.type !== 'ref') : [];
        const options = invFolders.map((f) => ({
          value: f.id,
          label: `${isRec ? '🍳' : '📦'} ${f.name === '_Inventory' ? 'Inventar (Hauptordner)' : (f.name === '_Recipes' ? 'Rezepte (Hauptordner)' : f.name)}`
        }));
        openFolderSelectModal({
          title: `${preTargets.length || idSet.size} Element(e) ${isRec ? 'in Rezepte' : 'ins Inventar'} verschieben`,
          desc: `Die ausgewählten Elemente werden ${isRec ? 'in die Rezepte' : 'ins Inventar'} verschoben und bleiben hier als Verknüpfung erhalten.`,
          options,
          confirmText: 'Verschieben & verknüpfen',
          onConfirm: async (targetInvId) => {
            const sourceFc = state.folderContents[sourceFolderId];
            if (!sourceFc) return;
            const targets = (sourceFc.board.items || []).filter((it) => idSet.has(it.id) && it.type !== 'ref');
            if (targets.length === 0) {
              await uiAlert('Die ausgewählten Elemente sind bereits Verknüpfungen.');
              return;
            }
            showSyncStatus(`Verschiebe ${targets.length} Element(e) ${isRec ? 'in Rezepte' : 'ins Inventar'}…`, true);
            try {
              for (const it of targets) {
                await moveRawItemBetweenFolders(it, sourceFolderId, targetInvId, true);
              }
              if (state.mode === 'drive') {
                await saveBoardNow(targetInvId, true);
                await saveBoardNow(sourceFolderId, true);
              } else {
                scheduleBoardSave(targetInvId);
                scheduleBoardSave(sourceFolderId);
              }
              state.selectedGalleryIds.clear();
              if (idSet === state.selectedCanvasIds) state.selectedCanvasIds.clear();
              state.gallerySelectMode = false;
              renderMainView();
              showSyncStatus(`✅ ${targets.length} Element(e) ${isRec ? 'in Rezepte' : 'ins Inventar'} verschoben`, true);
              setTimeout(() => showSyncStatus('', false), 2600);
            } catch (err) {
              await uiAlert('Fehler beim Verschieben: ' + err.message, 'Fehler');
            }
          }
        });
      }

      async function bulkMoveItemsToFolder(sourceFolderId) {
        const options = buildFolderOptionList(new Set(), false, new Set([sourceFolderId]));
        if (options.length === 0) {
          await uiAlert('Kein anderer Zielordner vorhanden.');
          return;
        }
        openFolderSelectModal({
          title: `${state.selectedGalleryIds.size} Element(e) verschieben`,
          desc: 'Wähle den Zielordner:',
          options,
          confirmText: 'Verschieben',
          onConfirm: async (targetId) => {
            const sourceFc = state.folderContents[sourceFolderId];
            if (!sourceFc) return;
            const targets = (sourceFc.board.items || []).filter((it) => state.selectedGalleryIds.has(it.id));
            const docTargets = (sourceFc.driveFiles || []).filter((df) => state.selectedGalleryIds.has('doc:' + df.id));
            if (targets.length === 0 && docTargets.length === 0) return;
            showSyncStatus(`Verschiebe ${targets.length + docTargets.length} Element(e)…`, true);
            try {
              for (const it of targets) {
                await moveRawItemBetweenFolders(it, sourceFolderId, targetId, false);
              }
              if (docTargets.length > 0) {
                await ensureFoldersLoaded([targetId]);
                for (const df of docTargets) {
                  if (state.mode === 'drive') await DriveAdapter.moveFile(df.id, sourceFolderId, targetId);
                  sourceFc.driveFiles = (sourceFc.driveFiles || []).filter((x) => x.id !== df.id);
                  if (state.folderContents[targetId]) state.folderContents[targetId].driveFiles.unshift(df);
                }
              }
              if (targets.length > 0) {
                if (state.mode === 'drive') {
                  await saveBoardNow(targetId, true);
                  await saveBoardNow(sourceFolderId, true);
                } else {
                  scheduleBoardSave(targetId);
                  scheduleBoardSave(sourceFolderId);
                }
              }
              state.selectedGalleryIds.clear();
              state.gallerySelectMode = false;
              renderMainView();
              showSyncStatus(`✅ ${targets.length + docTargets.length} Element(e) verschoben`, true);
              setTimeout(() => showSyncStatus('', false), 2600);
            } catch (err) {
              await uiAlert('Fehler beim Verschieben: ' + err.message, 'Fehler');
            }
          }
        });
      }

      function bulkSetItemsStatus(folderId) {
        const options = [
          { value: 'status:idea', label: '💡 Status: Idee' },
          { value: 'status:ordered', label: '📦 Status: Bestellt' },
          { value: 'status:bought', label: '✅ Status: Vorhanden' },
          { value: 'shop:on', label: '🛒 Auf Einkaufsliste setzen' },
          { value: 'shop:off', label: '✕ Von Einkaufsliste entfernen' }
        ];
        openFolderSelectModal({
          title: `Status für ${state.selectedGalleryIds.size} Element(e) ändern`,
          desc: 'Wähle den neuen Status oder die Einkaufslisten-Aktion:',
          options,
          confirmText: 'Übernehmen',
          onConfirm: (actionVal) => {
            const fc = state.folderContents[folderId];
            if (!fc) return;
            const applyToShopping = (shopObj) => {
              const s = shopObj || { enabled: false, price: 0, quantity: 1, status: 'idea' };
              if (actionVal === 'status:idea') s.status = 'idea';
              else if (actionVal === 'status:ordered') s.status = 'ordered';
              else if (actionVal === 'status:bought') s.status = 'bought';
              else if (actionVal === 'shop:on') s.enabled = true;
              else if (actionVal === 'shop:off') s.enabled = false;
              return s;
            };
            for (const raw of (fc.board.items || [])) {
              if (!state.selectedGalleryIds.has(raw.id)) continue;
              raw.shopping = applyToShopping(raw.shopping);
            }
            for (const selId of state.selectedGalleryIds) {
              if (!selId.startsWith('doc:')) continue;
              const docId = selId.slice(4);
              if (!fc.board.docMeta) fc.board.docMeta = {};
              const dm = fc.board.docMeta[docId] || {};
              dm.shopping = applyToShopping(dm.shopping);
              fc.board.docMeta[docId] = dm;
            }
            scheduleBoardSave(folderId);
            state.selectedGalleryIds.clear();
            state.gallerySelectMode = false;
            renderMainView();
          }
        });
      }

      function bulkSetItemsLocation(folderId) {
        const options = [
          { value: '__none__', label: '— Kein Lagerort —' },
          ...state.globalLocations.map((l) => ({ value: l, label: `📍 ${l}` }))
        ];
        openFolderSelectModal({
          title: `Lagerort für ${state.selectedGalleryIds.size} Element(e) setzen`,
          desc: 'Wähle einen Lagerort aus deiner Liste:',
          options,
          confirmText: 'Zuweisen',
          onConfirm: async (locVal) => {
            const nextLoc = locVal === '__none__' ? '' : locVal;
            const fc = state.folderContents[folderId];
            if (!fc) return;
            const touched = new Set([folderId]);
            for (const raw of (fc.board.items || [])) {
              if (!state.selectedGalleryIds.has(raw.id)) continue;
              if (raw.type === 'ref') {
                const res = resolveBoardItem(raw, folderId);
                if (res && res.targetItem) {
                  res.targetItem.location = nextLoc;
                  touched.add(res.targetFolderId);
                }
              } else {
                raw.location = nextLoc;
              }
            }
            for (const fId of touched) scheduleBoardSave(fId);
            state.selectedGalleryIds.clear();
            state.gallerySelectMode = false;
            renderMainView();
          }
        });
      }

      async function removeInventoryRefsAcrossProjects(deletedIds) {
        if (!deletedIds || deletedIds.size === 0) return;
        const projIds = state.folders.filter((f) => !isInventoryFolder(f.id) && !isRecipesFolder(f.id)).map((f) => f.id);
        for (const pId of projIds) {
          if (!state.folderContents[pId] && state.mode === 'drive') {
            try { await loadFolderContent(pId); } catch (e) { continue; }
          }
          const pFc = state.folderContents[pId];
          if (!pFc || !pFc.board || !Array.isArray(pFc.board.items)) continue;
          const before = pFc.board.items.length;
          pFc.board.items = pFc.board.items.filter((it) => !(it.type === 'ref' && deletedIds.has(it.refItemId)) && !(it.kind === 'inventoryRef' && deletedIds.has(it.inventoryId)));
          if (pFc.board.items.length !== before) {
            if (state.mode === 'drive') {
              try { await saveBoardNow(pId, true); } catch (e) { scheduleBoardSave(pId); }
            } else {
              scheduleBoardSave(pId);
            }
          }
        }
      }

      async function bulkDeleteItems(folderId) {
        const fc = state.folderContents[folderId];
        if (!fc) return;
        const targets = (fc.board.items || []).filter((it) => state.selectedGalleryIds.has(it.id));
        const docTargets = (fc.driveFiles || []).filter((df) => state.selectedGalleryIds.has('doc:' + df.id));
        const total = targets.length + docTargets.length;
        if (total === 0) return;
        const isInv = isInventoryFolder(folderId);
        const isRec = isRecipesFolder(folderId);
        const confirmMsg = (isInv || isRec)
          ? `${total} ausgewählte(s) Element(e) wirklich aus ${isRec ? 'den Rezepten' : 'dem Inventar'} löschen? Zugehörige Verknüpfungen in Projekten werden ebenfalls entfernt.`
          : `${total} ausgewählte(s) Element(e) wirklich entfernen/löschen?`;
        if (!(await uiConfirm(confirmMsg, 'Mehrfachauswahl löschen', 'Löschen'))) return;
        if (targets.length > 0) {
          fc.board.items = (fc.board.items || []).filter((it) => !state.selectedGalleryIds.has(it.id));
          scheduleBoardSave(folderId);
          if (isInv || isRec) {
            const deletedOrigIds = new Set(targets.filter((it) => it.type !== 'ref').map((it) => it.id));
            await removeInventoryRefsAcrossProjects(deletedOrigIds);
          }
        }
        if (docTargets.length > 0) {
          fc.driveFiles = (fc.driveFiles || []).filter((df) => !state.selectedGalleryIds.has('doc:' + df.id));
        }
        if (state.mode === 'drive') {
          for (const it of targets) {
            if (it.type !== 'ref' && it.driveFileId) {
              try { await DriveAdapter.trashFile(it.driveFileId); } catch (e) {}
            }
          }
          for (const df of docTargets) {
            try { await DriveAdapter.trashFile(df.id); } catch (e) {}
          }
        }
        state.selectedGalleryIds.clear();
        state.gallerySelectMode = false;
        renderMainView();
      }

      document.getElementById('conflictReloadBtn').addEventListener('click', async () => {
        const fId = state.pendingConflict;
        state.pendingConflict = null;
        closeModal('conflictModal');
        if (fId) await openFolder(fId);
      });

      document.getElementById('conflictOverwriteBtn').addEventListener('click', async () => {
        const fId = state.pendingConflict;
        state.pendingConflict = null;
        closeModal('conflictModal');
        if (fId) await saveBoardNow(fId, true);
      });

      document.querySelectorAll('.view-tab').forEach((tab) => {
        tab.addEventListener('click', () => {
          state.activeView = tab.getAttribute('data-view');
          state.quickView = null;
          saveNavState();
          renderMainView();
        });
      });

      document.querySelectorAll('.nav-item[data-quick]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          state.quickView = btn.getAttribute('data-quick');
          saveNavState();
          renderSidebar();
          closeMobileSidebar();
          const allIds = state.folders.map((f) => f.id);
          if (allIds.some((id) => !state.folderContents[id])) {
            showSyncStatus('Lade alle Projekte für die Übersicht…', true);
            await ensureFoldersLoaded(allIds);
            showSyncStatus('', false);
          }
          renderMainView();
        });
      });

      document.getElementById('searchInput').addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        renderMainView();
      });

      const searchScopeBtn = document.getElementById('searchScopeBtn');
      if (searchScopeBtn) {
        searchScopeBtn.addEventListener('click', async () => {
          state.searchScope = state.searchScope === 'all' ? 'folder' : 'all';
          searchScopeBtn.textContent = state.searchScope === 'all' ? '🌐 Alle' : '📁 Ordner';
          searchScopeBtn.classList.toggle('btn-oak', state.searchScope === 'all');
          if (state.searchScope === 'all') {
            await ensureAllFoldersLoaded();
          }
          renderMainView();
        });
      }

      (function bindTopbarStickyHeight() {
        const topbarEl = document.querySelector('.topbar');
        const viewCont = document.getElementById('viewContainer');
        const lastHeights = { topbar: -1, gallery: -1, canvas: -1 };
        let rafPending = false;
        const measure = () => {
          rafPending = false;
          if (topbarEl) {
            const h = Math.ceil(topbarEl.getBoundingClientRect().height);
            if (h !== lastHeights.topbar) {
              lastHeights.topbar = h;
              document.documentElement.style.setProperty('--topbar-h', `${h}px`);
            }
          }
          const gTb = document.querySelector('.gallery-toolbar');
          if (gTb) {
            const h = Math.ceil(gTb.getBoundingClientRect().height);
            if (h !== lastHeights.gallery) {
              lastHeights.gallery = h;
              document.documentElement.style.setProperty('--gallery-tb-h', `${h}px`);
            }
          }
          const cTb = document.querySelector('.canvas-toolbar');
          if (cTb) {
            const h = Math.ceil(cTb.getBoundingClientRect().height);
            if (h !== lastHeights.canvas) {
              lastHeights.canvas = h;
              document.documentElement.style.setProperty('--canvas-tb-h', `${h}px`);
            }
          }
        };
        const update = () => {
          if (rafPending) return;
          rafPending = true;
          requestAnimationFrame(measure);
        };
        measure();
        if (typeof ResizeObserver !== 'undefined') {
          const ro = new ResizeObserver(update);
          if (topbarEl) ro.observe(topbarEl);
          if (viewCont) ro.observe(viewCont);
        } else {
          window.addEventListener('resize', update);
        }
        if (typeof MutationObserver !== 'undefined' && viewCont) {
          new MutationObserver(update).observe(viewCont, { childList: true });
        }
      })();

      if (!window._galleryPopoverCloseBound) {
        window._galleryPopoverCloseBound = true;
        window.fitPopoverToViewport = (pop, preferRight = false) => {
          if (!pop || pop.classList.contains('hidden')) return;
          const pad = 10;
          const vw = document.documentElement.clientWidth || window.innerWidth;
          pop.style.left = preferRight ? 'auto' : '0';
          pop.style.right = preferRight ? '0' : 'auto';
          const rect = pop.getBoundingClientRect();
          if (preferRight) {
            if (rect.left < pad) {
              pop.style.right = `${Math.round(rect.left - pad)}px`;
            }
            const r2 = pop.getBoundingClientRect();
            if (r2.right > vw - pad) {
              pop.style.right = `${Math.round((parseFloat(pop.style.right) || 0) + (r2.right - (vw - pad)))}px`;
            }
          } else {
            if (rect.right > vw - pad) {
              pop.style.left = `${Math.round((vw - pad) - rect.right)}px`;
            }
            const r2 = pop.getBoundingClientRect();
            if (r2.left < pad) {
              pop.style.left = `${Math.round((parseFloat(pop.style.left) || 0) + (pad - r2.left))}px`;
            }
          }
        };
        window.closeAllAppPopovers = (exceptId = null) => {
          if (exceptId !== 'tagFilterPopover') state.tagDropdownOpen = false;
          if (exceptId !== 'locationFilterPopover') state.locationDropdownOpen = false;
          if (exceptId !== 'todoHiddenPopover') state._todoHiddenPopoverOpen = false;
          ['todoHiddenPopover', 'topbarMorePopover', 'topbarAiPopover', 'canvasOptionsPopover', 'canvasViewMenuPopover', 'galleryCardFieldsPopover', 'selCropPopover'].forEach((pid) => {
            if (pid === exceptId) return;
            const p = document.getElementById(pid);
            if (p) p.classList.add('hidden');
          });
        };
        document.addEventListener('click', () => window.closeAllAppPopovers());
        document.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') {
            window.closeAllAppPopovers();
            const uiDlg = document.getElementById('uiDialogModal');
            if (uiDlg && !uiDlg.classList.contains('hidden')) return;
            const openModals = Array.from(document.querySelectorAll('.modal-backdrop:not(.hidden)')).filter((m) => m.id !== 'uiDialogModal');
            if (openModals.length > 0) {
              closeModal(openModals[openModals.length - 1].id);
            } else {
              const dp = document.getElementById('itemDetailPanel');
              if (dp && !dp.classList.contains('hidden')) closeItemDetailPanel();
            }
          }
        });
        const topMoreBtn = document.getElementById('topbarMoreMenuBtn');
        const topMorePop = document.getElementById('topbarMorePopover');
        if (topMoreBtn && topMorePop) {
          topMoreBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            window.closeAllAppPopovers('topbarMorePopover');
            topMorePop.classList.toggle('hidden');
            if (!topMorePop.classList.contains('hidden')) window.fitPopoverToViewport(topMorePop, true);
          });
          topMorePop.addEventListener('click', (e) => {
            e.stopPropagation();
            if (e.target.closest('.tree-menu-item')) topMorePop.classList.add('hidden');
          });
        }
        const topAiBtn = document.getElementById('topbarAiMenuBtn');
        const topAiPop = document.getElementById('topbarAiPopover');
        if (topAiBtn && topAiPop) {
          topAiBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            window.closeAllAppPopovers('topbarAiPopover');
            topAiPop.classList.toggle('hidden');
            if (!topAiPop.classList.contains('hidden')) window.fitPopoverToViewport(topAiPop, true);
          });
          topAiPop.addEventListener('click', (e) => {
            e.stopPropagation();
            if (e.target.closest('.tree-menu-item')) topAiPop.classList.add('hidden');
          });
        }
      }


      /* ========================================================================
         16. PHASE 3: TO-DOS, EINKAUFSLISTE, BUDGET & SPLIT-VIEW
         ======================================================================== */
      function getSubtreeFolderIds(rootId) {
        const result = [rootId];
        function walk(pid) {
          const order = Array.isArray(state.folderOrder && state.folderOrder[pid]) ? state.folderOrder[pid] : null;
          const idxMap = order && order.length > 0 ? new Map(order.map((id, i) => [id, i])) : null;
          const children = state.folders.filter((f) => (f.parents || []).includes(pid)).slice();
          if (idxMap) {
            children.sort((a, b) => (idxMap.has(a.id) ? idxMap.get(a.id) : Infinity) - (idxMap.has(b.id) ? idxMap.get(b.id) : Infinity));
          }
          for (const ch of children) {
            result.push(ch.id);
            walk(ch.id);
          }
        }
        walk(rootId);
        return result;
      }

      async function ensureFoldersLoaded(folderIds) {
        const missingIds = folderIds.filter((fId) => fId && !state.folderContents[fId]);
        if (missingIds.length === 0) return;

        const loadOne = async (fId) => {
          if (state.folderContents[fId]) return;
          if (state.mode === 'demo') {
            const demo = DemoAdapter.load();
            const f = demo.folders.find((x) => x.id === fId);
            state.folderContents[fId] = {
              board: demo.boards[fId] || createDefaultBoard(f ? f.name : 'Ordner'),
              boardFileId: null,
              modifiedTime: null,
              driveFiles: []
            };
          } else if (state.mode === 'drive' && state.accessToken) {
            try {
              const files = await DriveAdapter.listFolderFiles(fId);
              const boardFile = files.find((f) => f.name === 'board.json');
              const f = state.folders.find((x) => x.id === fId);
              const board = boardFile ? await DriveAdapter.downloadJson(boardFile.id) : createDefaultBoard(f ? f.name : 'Projekt');
              state.folderContents[fId] = {
                board,
                boardFileId: boardFile ? boardFile.id : null,
                modifiedTime: boardFile ? boardFile.modifiedTime : null,
                driveFiles: files.filter((x) => x.name !== 'board.json')
              };
            } catch (e) {
              console.warn('Unterordner konnte nicht geladen werden:', fId, e);
            }
          }
        };

        if (state.mode === 'demo') {
          missingIds.forEach(loadOne);
          return;
        }

        const concurrency = Math.min(5, missingIds.length);
        let cursor = 0;
        const workers = Array.from({ length: concurrency }, async () => {
          while (cursor < missingIds.length) {
            const id = missingIds[cursor++];
            await loadOne(id);
          }
        });
        await Promise.all(workers);
      }

      function collectPlanningData(folderId, includeSubfolders) {
        const ids = includeSubfolders ? getSubtreeFolderIds(folderId) : [folderId];
        const shoppingEntries = [];
        const todoEntries = [];

        for (const fId of ids) {
          const content = state.folderContents[fId];
          if (!content) continue;
          const folder = state.folders.find((f) => f.id === fId);
          const fName = folder ? folder.name : 'Ordner';

          // Verknüpfte Bilder / Bookmarks
          for (const rawItem of (content.board.items || [])) {
            const item = resolveBoardItem(rawItem, fId);
            if (item && item.shopping && item.shopping.enabled) {
              shoppingEntries.push({
                kind: 'item',
                folderId: fId,
                folderName: fName,
                id: item.id,
                title: item.title || 'Ohne Titel',
                url: item.url || item.sourceUrl || '',
                thumbUrl: item.localDataUrl || item.previewImageUrl || '',
                driveFileId: item.driveFileId || '',
                price: Number(item.shopping.price || 0),
                quantity: Number(item.shopping.quantity || 1),
                status: item.shopping.status || 'idea',
                ref: rawItem
              });
            }
          }

          // Freie Text-Einkaufsposten
          for (const mItem of (content.board.manualShoppingItems || [])) {
            shoppingEntries.push({
              kind: 'manual',
              folderId: fId,
              folderName: fName,
              id: mItem.id,
              title: mItem.title,
              url: mItem.url || '',
              thumbUrl: '',
              driveFileId: '',
              price: Number(mItem.price || 0),
              quantity: Number(mItem.quantity || 1),
              status: mItem.status || 'idea',
              ref: mItem
            });
          }

          // To-dos
          for (const td of (content.board.todos || [])) {
            todoEntries.push({ folderId: fId, folderName: fName, ref: td });
          }
        }

        const planned = shoppingEntries.reduce((sum, e) => sum + e.price * e.quantity, 0);
        const spent = shoppingEntries.filter((e) => e.status === 'bought').reduce((sum, e) => sum + e.price * e.quantity, 0);
        return { shoppingEntries, todoEntries, planned, spent };
      }

      async function renderPlanningView(container, statsEl, folderId, mode = 'budget') {
        const content = state.folderContents[folderId];
        if (!content.board.budget) content.board.budget = { limit: 0, currency: 'EUR', includeSubfolders: true };
        if (!Array.isArray(content.board.manualShoppingItems)) content.board.manualShoppingItems = [];
        if (!Array.isArray(content.board.todos)) content.board.todos = [];

        const budget = content.board.budget;
        const subtreeIds = getSubtreeFolderIds(folderId);
        if ((budget.includeSubfolders || mode === 'todos') && subtreeIds.some((id) => !state.folderContents[id])) {
          await ensureFoldersLoaded(subtreeIds);
        }

        const { shoppingEntries, todoEntries, planned, spent } = collectPlanningData(folderId, mode === 'todos' ? true : budget.includeSubfolders);
        const limit = Number(budget.limit || 0);
        const remaining = limit - planned;
        const pct = limit > 0 ? Math.min(100, Math.round((planned / limit) * 100)) : 0;

        if (mode === 'todos') {
          const hiddenSubIds = new Set(Array.isArray(content.board.todoHiddenFolders) ? content.board.todoHiddenFolders : []);
          const allSubfolderObjs = subtreeIds.slice(1).map((id) => state.folders.find((f) => f.id === id)).filter(Boolean);
          const hiddenSubNames = new Set(allSubfolderObjs.filter((f) => hiddenSubIds.has(f.id)).map((f) => f.name.toLowerCase()));
          const subfolderObjs = allSubfolderObjs.filter((f) => !hiddenSubIds.has(f.id));
          const subfolderByName = new Map(subfolderObjs.map((f) => [f.name.toLowerCase(), f]));

          const activeTodoEntries = todoEntries.filter((t) => {
            if (hiddenSubIds.has(t.folderId)) return false;
            t.effectiveCat = (t.ref.category && t.ref.category !== 'Allgemein')
              ? t.ref.category
              : (t.folderId !== folderId ? t.folderName : (t.ref.category || 'Allgemein'));
            if (hiddenSubNames.has(t.effectiveCat.toLowerCase())) return false;
            return true;
          });
          const catList = Array.from(new Set([...subfolderObjs.map((f) => f.name), ...activeTodoEntries.map((t) => t.effectiveCat)]));
          const todoCats = ['Alle', ...catList];
          if (state.todoFilter !== 'Alle' && !catList.includes(state.todoFilter)) state.todoFilter = 'Alle';
          const visibleTodos = state.todoFilter === 'Alle'
            ? activeTodoEntries
            : activeTodoEntries.filter((t) => t.effectiveCat === state.todoFilter);
          const doneTodos = activeTodoEntries.filter((t) => t.ref.done).length;
          const todoPct = activeTodoEntries.length > 0 ? Math.round((doneTodos / activeTodoEntries.length) * 100) : 0;
          statsEl.textContent = `${activeTodoEntries.filter((t) => !t.ref.done).length} offene To-dos`;

          container.innerHTML = `
            <section class="planning-card">
              <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px;">
                <h3 style="margin:0; font-size:1.05rem;">☑️ To-do-Liste</h3>
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  ${allSubfolderObjs.length > 0 ? `
                    <div class="tag-filter-wrap">
                      <button id="toggleTodoHiddenBtn" class="btn btn-sm ${hiddenSubIds.size > 0 ? 'btn-oak' : ''}" type="button" title="Unterprojekte in den To-dos ein-/ausblenden">
                        👁️ Bereiche${hiddenSubIds.size > 0 ? ` (${subfolderObjs.length}/${allSubfolderObjs.length})` : ''} ▾
                      </button>
                      <div id="todoHiddenPopover" class="tag-filter-popover ${state._todoHiddenPopoverOpen ? '' : 'hidden'}">
                        <div style="padding:2px 4px 6px; border-bottom:1px solid var(--border-color); margin-bottom:4px; font-size:0.78rem; font-weight:600;">Sichtbare Unterprojekte</div>
                        ${allSubfolderObjs.map((sf) => `
                          <label class="tag-filter-option">
                            <input type="checkbox" data-todo-vis-folder="${escapeHtml(sf.id)}" ${!hiddenSubIds.has(sf.id) ? 'checked' : ''} />
                            <span>📁 ${escapeHtml(sf.name)}</span>
                          </label>
                        `).join('')}
                      </div>
                    </div>
                  ` : ''}
                  <button id="openTodoGeminiModalBtn" class="btn btn-oak btn-sm" type="button" title="To-dos für Gemini kopieren oder Gemini-Antwort einfügen">🤖 Gemini Export / Import</button>
                  <span style="font-size:0.8rem; color:var(--text-muted); margin-left:4px;">${doneTodos} / ${activeTodoEntries.length} (${todoPct} %)</span>
                </div>
              </div>

              <div class="progress-track" style="margin-bottom:12px;">
                <div class="progress-fill" style="width:${todoPct}%;"></div>
              </div>

              ${catList.length > 0 ? `
                <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(185px, 1fr)); gap:8px; margin-bottom:12px;">
                  ${catList.map((cat) => {
                    const catItems = activeTodoEntries.filter((t) => t.effectiveCat === cat);
                    const catDone = catItems.filter((t) => t.ref.done).length;
                    const catPct = catItems.length > 0 ? Math.round((catDone / catItems.length) * 100) : 0;
                    const isSub = subfolderByName.has(cat.toLowerCase());
                    const isAct = state.todoFilter === cat;
                    return `
                      <button type="button" data-tfilter="${escapeHtml(cat)}" style="text-align:left; padding:8px 10px; border-radius:var(--radius-sm); border:1px solid ${isAct ? 'var(--accent-oak)' : 'var(--border-color)'}; background:${isAct ? 'var(--card-subtle)' : 'var(--bg-color)'}; cursor:pointer;">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; font-size:0.78rem; font-weight:600; margin-bottom:5px; color:var(--text-primary);">
                          <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${isSub ? '📁 ' : ''}${escapeHtml(cat)}</span>
                          <span style="font-size:0.72rem; color:var(--text-muted); flex-shrink:0;">${catDone}/${catItems.length} (${catPct}%)</span>
                        </div>
                        <div class="progress-track" style="height:6px;">
                          <div class="progress-fill" style="width:${catPct}%;"></div>
                        </div>
                      </button>
                    `;
                  }).join('')}
                </div>
              ` : ''}

              <div class="pill-group" style="margin-bottom:12px; flex-wrap:wrap;">
                ${todoCats.map((cat) => `
                  <button class="pill-btn ${state.todoFilter === cat ? 'active' : ''}" data-tfilter="${escapeHtml(cat)}" type="button">${escapeHtml(cat)}</button>
                `).join('')}
              </div>

              <div style="display:flex; gap:8px; margin-bottom:14px; flex-wrap:wrap; align-items:flex-start;">
                <textarea id="newTodoText" class="form-control" rows="2" placeholder="Neue Aufgabe eingeben…" style="flex:2 1 320px; min-width:260px; padding:8px 12px; font-size:0.92rem; resize:vertical;"></textarea>
                <input id="newTodoCat" class="form-control" list="todoCatDatalist" type="text" placeholder="Bereich/Kategorie" value="${state.todoFilter !== 'Alle' ? escapeHtml(state.todoFilter) : ''}" style="flex:0 1 175px; min-width:140px; padding:9px 10px; font-size:0.86rem;" />
                <datalist id="todoCatDatalist">
                  ${catList.map((c) => `<option value="${escapeHtml(c)}"></option>`).join('')}
                </datalist>
                <button id="addTodoBtn" class="btn btn-primary btn-sm" type="button" style="padding:0 14px; font-size:0.9rem;">＋ Hinzufügen</button>
              </div>

              ${visibleTodos.length === 0
                ? '<p style="font-size:0.85rem; color:var(--text-muted); margin:0;">Keine Aufgaben in diesem Filter.</p>'
                : visibleTodos.map((entry) => `
                  <div class="todo-row ${entry.ref.done ? 'done' : ''}" data-todo-id="${entry.ref.id}" data-todo-folder="${entry.folderId}">
                    <input type="checkbox" data-todo-toggle="1" ${entry.ref.done ? 'checked' : ''} />
                    <div style="flex:1; min-width:0;">
                      <div class="todo-text" style="font-size:0.88rem; white-space:pre-line;">${escapeHtml(entry.ref.text)}</div>
                      <div style="font-size:0.72rem; color:var(--text-muted);">
                        ${escapeHtml(entry.effectiveCat)}${entry.folderId !== folderId ? ` · 📁 ${escapeHtml(entry.folderName)}` : ''}
                      </div>
                    </div>
                    <button class="btn-icon" data-todo-edit="1" type="button" title="Bearbeiten">✎</button>
                    <button class="btn-icon" data-todo-del="1" type="button" title="Löschen">🗑</button>
                  </div>
                `).join('')
              }
            </section>
          `;

          const toggleHiddenBtn = document.getElementById('toggleTodoHiddenBtn');
          const hiddenPop = document.getElementById('todoHiddenPopover');
          if (toggleHiddenBtn && hiddenPop) {
            toggleHiddenBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              if (window.closeAllAppPopovers) window.closeAllAppPopovers('todoHiddenPopover');
              state._todoHiddenPopoverOpen = !state._todoHiddenPopoverOpen;
              hiddenPop.classList.toggle('hidden', !state._todoHiddenPopoverOpen);
              if (state._todoHiddenPopoverOpen && window.fitPopoverToViewport) window.fitPopoverToViewport(hiddenPop, true);
            });
            hiddenPop.addEventListener('click', (e) => e.stopPropagation());
            hiddenPop.querySelectorAll('[data-todo-vis-folder]').forEach((cb) => {
              cb.addEventListener('change', () => {
                const sfId = cb.getAttribute('data-todo-vis-folder');
                const set = new Set(Array.isArray(content.board.todoHiddenFolders) ? content.board.todoHiddenFolders : []);
                if (cb.checked) set.delete(sfId);
                else set.add(sfId);
                content.board.todoHiddenFolders = Array.from(set);
                scheduleBoardSave(folderId);
                renderPlanningView(container, statsEl, folderId, 'todos');
              });
            });
          }

          container.querySelectorAll('[data-tfilter]').forEach((b) => {
            b.addEventListener('click', () => {
              const chosen = b.getAttribute('data-tfilter');
              state.todoFilter = (chosen !== 'Alle' && state.todoFilter === chosen && b.tagName === 'BUTTON' && !b.classList.contains('pill-btn')) ? 'Alle' : chosen;
              renderPlanningView(container, statsEl, folderId, 'todos');
            });
          });
          document.getElementById('addTodoBtn').addEventListener('click', () => {
            const text = document.getElementById('newTodoText').value.trim();
            if (!text) return;
            const category = document.getElementById('newTodoCat').value.trim() || 'Allgemein';
            const subTarget = subfolderByName.get(category.toLowerCase());
            const targetFId = subTarget ? subTarget.id : folderId;
            const targetFc = state.folderContents[targetFId] || content;
            if (!Array.isArray(targetFc.board.todos)) targetFc.board.todos = [];
            targetFc.board.todos.push({ id: uid('t'), text, done: false, category });
            scheduleBoardSave(targetFId);
            renderPlanningView(container, statsEl, folderId, 'todos');
          });
          document.getElementById('newTodoText').addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              document.getElementById('addTodoBtn').click();
            }
          });

          document.getElementById('openTodoGeminiModalBtn').addEventListener('click', () => {
            const folderObj = state.folders.find((f) => f.id === folderId);
            const projName = folderObj ? folderObj.name : 'Projekt';
            const payload = {
              project: projName,
              instructions: 'Passe bestehende To-dos an (behalte deren "id", damit sie aktualisiert werden) oder füge neue Einträge im Array "todos" mit { "text": "...", "category": "...", "done": false } hinzu. Verfügbare Bereiche stehen in "categories". WICHTIG: Gib ausschließlich valides JSON zurück! Verwende innerhalb von Textwerten keine unescape-ten doppelten Anführungszeichen (maskiere sie als \\" oder nutze stattdessen einfache Anführungszeichen bzw. „…“).',
              categories: catList,
              todos: activeTodoEntries.map((t) => ({
                id: t.ref.id,
                text: t.ref.text,
                category: t.effectiveCat,
                done: !!t.ref.done
              }))
            };
            const expArea = document.getElementById('todoGeminiExportText');
            const impArea = document.getElementById('todoGeminiImportText');
            if (expArea) expArea.value = JSON.stringify(payload, null, 2);
            if (impArea) impArea.value = '';

            document.getElementById('copyTodoGeminiBtn').onclick = () => {
              if (navigator.clipboard && expArea) navigator.clipboard.writeText(expArea.value);
              showSyncStatus('To-do-JSON für Gemini kopiert!', true);
              setTimeout(() => showSyncStatus('', false), 1800);
            };

            document.getElementById('applyTodoGeminiBtn').onclick = async () => {
              const rawInput = (impArea ? impArea.value : '').trim();
              if (!rawInput) return;
              try {
                const clean = rawInput.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
                const parsed = JSON.parse(clean);
                const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.todos) ? parsed.todos : null);
                if (!list) {
                  await uiAlert('Der Text enthält kein gültiges "todos"-Array.', 'Import-Fehler');
                  return;
                }
                const byId = new Map(todoEntries.map((t) => [t.ref.id, t]));
                const touched = new Set();
                let addedCount = 0;
                let updatedCount = 0;
                for (const row of list) {
                  const text = String(row && row.text ? row.text : '').trim();
                  if (!text) continue;
                  const category = String((row && row.category) || 'Allgemein').trim() || 'Allgemein';
                  const done = !!(row && row.done);
                  if (row.id && byId.has(row.id)) {
                    const ex = byId.get(row.id);
                    ex.ref.text = text;
                    ex.ref.category = category;
                    ex.ref.done = done;
                    touched.add(ex.folderId);
                    updatedCount++;
                  } else {
                    const subTarget = subfolderByName.get(category.toLowerCase());
                    const targetFId = subTarget ? subTarget.id : folderId;
                    const targetFc = state.folderContents[targetFId] || content;
                    if (!Array.isArray(targetFc.board.todos)) targetFc.board.todos = [];
                    targetFc.board.todos.push({ id: uid('t'), text, done, category });
                    touched.add(targetFId);
                    addedCount++;
                  }
                }
                for (const fId of touched) scheduleBoardSave(fId);
                closeModal('todoGeminiModal');
                renderPlanningView(container, statsEl, folderId, 'todos');
                await uiAlert(`✅ Import abgeschlossen:\n• ${addedCount} neue Aufgabe(n) hinzugefügt\n• ${updatedCount} bestehende Aufgabe(n) aktualisiert`, 'Gemini To-do-Import');
              } catch (err) {
                await uiAlert('Ungültiges JSON: ' + err.message, 'Import-Fehler');
              }
            };

            openModal('todoGeminiModal');
          });
          container.querySelectorAll('.todo-row').forEach((row) => {
            const id = row.getAttribute('data-todo-id');
            const fId = row.getAttribute('data-todo-folder');
            const fc = state.folderContents[fId];
            const todo = fc.board.todos.find((t) => t.id === id);
            if (!todo) return;
            row.querySelector('[data-todo-toggle]').addEventListener('change', (e) => {
              todo.done = e.target.checked;
              scheduleBoardSave(fId);
              renderPlanningView(container, statsEl, folderId, 'todos');
            });
            row.querySelector('[data-todo-edit]').addEventListener('click', async () => {
              const res = await uiPromptForm('Aufgabe bearbeiten', [
                { key: 'text', label: 'Aufgabe', type: 'textarea', rows: 4, value: todo.text, required: true },
                { key: 'category', label: 'Bereich / Kategorie', value: todo.category || 'Allgemein' }
              ]);
              if (!res || !res.text.trim()) return;
              todo.text = res.text.trim();
              todo.category = (res.category || '').trim() || 'Allgemein';
              scheduleBoardSave(fId);
              renderPlanningView(container, statsEl, folderId, 'todos');
            });
            row.querySelector('[data-todo-del]').addEventListener('click', () => {
              fc.board.todos = fc.board.todos.filter((t) => t.id !== id);
              scheduleBoardSave(fId);
              renderPlanningView(container, statsEl, folderId, 'todos');
            });
          });
          return;
        }

        // mode === 'budget'
        statsEl.textContent = `${shoppingEntries.length} Einkaufsposten · ${planned.toFixed(2)} € verplant`;
        const visibleShop = state.shopFilter === 'all'
          ? shoppingEntries
          : shoppingEntries.filter((e) => e.status === state.shopFilter);

        container.innerHTML = `
          <section class="planning-card" style="margin-bottom:20px;">
            <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; margin-bottom:14px;">
              <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                <strong style="font-size:1.05rem;">💶 Budget-Rechner</strong>
                <label style="display:inline-flex; align-items:center; gap:6px; font-size:0.82rem; color:var(--text-secondary);">
                  Limit (€):
                  <input id="budgetLimitInput" class="form-control" type="number" min="0" step="10" value="${limit}" style="width:110px; padding:5px 8px;" />
                </label>
              </div>
              <label style="display:inline-flex; align-items:center; gap:6px; font-size:0.84rem; cursor:pointer;">
                <input id="budgetIncludeSubCb" type="checkbox" ${budget.includeSubfolders ? 'checked' : ''} />
                <span>Unterordner mit einrechnen (${subtreeIds.length - 1})</span>
              </label>
            </div>

            <div class="budget-grid">
              <div class="budget-stat">
                <div class="budget-stat-label">Budget-Limit</div>
                <div class="budget-stat-val">${limit.toFixed(2)} €</div>
              </div>
              <div class="budget-stat">
                <div class="budget-stat-label">Verplant (Gesamt)</div>
                <div class="budget-stat-val">${planned.toFixed(2)} €</div>
              </div>
              <div class="budget-stat">
                <div class="budget-stat-label">Ausgegeben (Vorhanden)</div>
                <div class="budget-stat-val">${spent.toFixed(2)} €</div>
              </div>
              <div class="budget-stat">
                <div class="budget-stat-label">Restbudget</div>
                <div class="budget-stat-val ${limit > 0 && remaining < 0 ? 'over' : ''}">
                  ${limit > 0 ? remaining.toFixed(2) + ' €' : '—'}
                </div>
              </div>
            </div>

            ${limit > 0 ? `
              <div class="progress-track">
                <div class="progress-fill ${remaining < 0 ? 'over' : ''}" style="width:${pct}%;"></div>
              </div>
            ` : ''}
          </section>

          <section class="planning-card">
            <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-bottom:12px;">
              <h3 style="margin:0; font-size:1.05rem;">🛒 Einkaufsliste</h3>
              <div class="pill-group">
                <button class="pill-btn ${state.shopFilter === 'all' ? 'active' : ''}" data-sfilter="all" type="button">Alle</button>
                <button class="pill-btn ${state.shopFilter === 'idea' ? 'active' : ''}" data-sfilter="idea" type="button">Idee</button>
                <button class="pill-btn ${state.shopFilter === 'ordered' ? 'active' : ''}" data-sfilter="ordered" type="button">Bestellt</button>
                <button class="pill-btn ${state.shopFilter === 'bought' ? 'active' : ''}" data-sfilter="bought" type="button">Vorhanden</button>
              </div>
            </div>

            <div style="display:flex; gap:6px; margin-bottom:12px; flex-wrap:wrap;">
              <input id="manualShopTitle" class="form-control" type="text" placeholder="Freier Posten (z. B. Servietten)" style="flex:1; min-width:140px;" />
              <input id="manualShopPrice" class="form-control" type="number" step="0.01" min="0" placeholder="€" style="width:80px;" />
              <button id="addManualShopBtn" class="btn btn-oak btn-sm" type="button">＋</button>
            </div>

            ${visibleShop.length === 0
              ? '<p style="font-size:0.85rem; color:var(--text-muted); margin:0;">Noch keine Posten in dieser Ansicht. Klicke in der Galerie bei einem Bild/Bookmark auf „🛒“ oder füge oben einen Posten hinzu.</p>'
              : visibleShop.map((entry) => renderShopRowHtml(entry, entry.folderId !== folderId)).join('')
            }
          </section>
        `;

        hydrateDriveImages(container, { lazy: true });

        document.getElementById('budgetLimitInput').addEventListener('change', (e) => {
          budget.limit = Math.max(0, parseFloat(e.target.value) || 0);
          scheduleBoardSave(folderId);
          renderPlanningView(container, statsEl, folderId, 'budget');
        });
        document.getElementById('budgetIncludeSubCb').addEventListener('change', (e) => {
          budget.includeSubfolders = e.target.checked;
          scheduleBoardSave(folderId);
          renderPlanningView(container, statsEl, folderId, 'budget');
        });

        container.querySelectorAll('[data-sfilter]').forEach((b) => {
          b.addEventListener('click', () => {
            state.shopFilter = b.getAttribute('data-sfilter');
            renderPlanningView(container, statsEl, folderId, 'budget');
          });
        });

        document.getElementById('addManualShopBtn').addEventListener('click', () => {
          const title = document.getElementById('manualShopTitle').value.trim();
          if (!title) return;
          const price = Math.max(0, parseFloat(document.getElementById('manualShopPrice').value) || 0);
          content.board.manualShoppingItems.push({ id: uid('ms'), title, price, quantity: 1, status: 'idea', url: '' });
          scheduleBoardSave(folderId);
          renderPlanningView(container, statsEl, folderId, 'budget');
        });

        bindShopRowEvents(container, shoppingEntries, () => renderPlanningView(container, statsEl, folderId, 'budget'));
      }

      function renderShopRowHtml(entry, showFolderLabel = true) {
        return `
          <div class="shop-row" data-shop-kind="${entry.kind}" data-shop-id="${entry.id}" data-shop-folder="${entry.folderId}">
            ${entry.thumbUrl || entry.driveFileId
              ? `<img class="shop-thumb" src="${escapeHtml(entry.thumbUrl)}" data-drive-img="${entry.driveFileId}" alt="" loading="lazy" />`
              : '<div class="shop-thumb" style="display:flex; align-items:center; justify-content:center;">🛍️</div>'}
            <div style="flex:1; min-width:0;">
              <div style="font-size:0.88rem; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                ${escapeHtml(entry.title)}
                ${entry.url ? `<a href="${escapeHtml(entry.url)}" target="_blank" rel="noopener" title="Shop-Link öffnen">↗</a>` : ''}
              </div>
              <div style="font-size:0.74rem; color:var(--text-muted);">
                ${showFolderLabel ? `📁 ${escapeHtml(entry.folderName)} · ` : ''}${(entry.price * entry.quantity).toFixed(2)} € gesamt
              </div>
            </div>
            <input class="form-control" data-shop-field="price" type="number" step="0.01" min="0" value="${entry.price}" style="width:74px; padding:4px 6px; font-size:0.8rem;" title="Einzelpreis (€)" />
            <input class="form-control" data-shop-field="quantity" type="number" min="1" value="${entry.quantity}" style="width:52px; padding:4px 6px; font-size:0.8rem;" title="Menge" />
            <select class="form-control" data-shop-field="status" style="width:94px; padding:4px 6px; font-size:0.8rem;">
              <option value="idea" ${entry.status === 'idea' ? 'selected' : ''}>Idee</option>
              <option value="ordered" ${entry.status === 'ordered' ? 'selected' : ''}>Bestellt</option>
              <option value="bought" ${entry.status === 'bought' ? 'selected' : ''}>Vorhanden</option>
            </select>
            <button class="btn-icon" data-edit-shop="1" type="button" title="Bearbeiten">✎</button>
            <button class="btn-icon" data-remove-shop="1" type="button" title="Von Einkaufsliste entfernen">✕</button>
          </div>
        `;
      }

      function bindShopRowEvents(container, shoppingEntries, onUpdate) {
        container.querySelectorAll('.shop-row').forEach((row) => {
          const kind = row.getAttribute('data-shop-kind');
          const id = row.getAttribute('data-shop-id');
          const fId = row.getAttribute('data-shop-folder');
          const entry = shoppingEntries.find((e) => e.id === id && e.folderId === fId);
          if (!entry) return;

          row.querySelectorAll('[data-shop-field]').forEach((inp) => {
            inp.addEventListener('change', () => {
              const field = inp.getAttribute('data-shop-field');
              const val = field === 'status' ? inp.value : (field === 'quantity' ? Math.max(1, parseInt(inp.value, 10) || 1) : Math.max(0, parseFloat(inp.value) || 0));
              if (kind === 'item') entry.ref.shopping[field] = val;
              else entry.ref[field] = val;
              scheduleBoardSave(fId);
              onUpdate();
            });
          });

          row.querySelector('[data-edit-shop]').addEventListener('click', async () => {
            if (kind === 'item') {
              openItemDetailPanel(entry.ref);
            } else {
              const res = await uiPromptForm('Einkaufsposten bearbeiten', [
                { key: 'title', label: 'Bezeichnung', value: entry.ref.title, required: true },
                { key: 'url', label: 'Shop-Link / URL (optional)', value: entry.ref.url || '', type: 'url', placeholder: 'https://...' }
              ]);
              if (!res || !res.title.trim()) return;
              entry.ref.title = res.title.trim();
              entry.ref.url = (res.url || '').trim();
              scheduleBoardSave(fId);
              onUpdate();
            }
          });

          row.querySelector('[data-remove-shop]').addEventListener('click', () => {
            if (kind === 'item') {
              entry.ref.shopping.enabled = false;
            } else {
              const fc = state.folderContents[fId];
              fc.board.manualShoppingItems = fc.board.manualShoppingItems.filter((x) => x.id !== id);
            }
            scheduleBoardSave(fId);
            onUpdate();
          });
        });
      }

      function renderGlobalQuickView(container, statsEl, type) {
        const allFolders = Object.keys(state.folderContents);
        if (allFolders.length === 0) {
          container.innerHTML = '<div class="phase-placeholder">Öffne zuerst einen oder mehrere Projektordner, um die globale Übersicht zu sehen.</div>';
          return;
        }

        if (type === 'shopping') {
          const rows = [];
          for (const fId of allFolders) {
            const { shoppingEntries } = collectPlanningData(fId, false);
            rows.push(...shoppingEntries);
          }
          const curFilter = state.shopFilter || 'all';
          const visibleRows = curFilter === 'all' ? rows : rows.filter((r) => r.status === curFilter);
          const total = visibleRows.reduce((s, r) => s + r.price * r.quantity, 0);
          statsEl.textContent = `${visibleRows.length} Posten · Gesamt: ${total.toFixed(2)} €`;
          if (rows.length === 0) {
            container.innerHTML = '<div class="phase-placeholder">Noch keine Einkaufsposten in den geladenen Ordnern.</div>';
            return;
          }
          container.innerHTML = `
            <div class="gallery-toolbar" style="margin-bottom:10px;">
              <div class="pill-group">
                <button class="pill-btn ${curFilter === 'all' ? 'active' : ''}" data-gsfilter="all" type="button">Alle (${rows.length})</button>
                <button class="pill-btn ${curFilter === 'idea' ? 'active' : ''}" data-gsfilter="idea" type="button">💡 Idee</button>
                <button class="pill-btn ${curFilter === 'ordered' ? 'active' : ''}" data-gsfilter="ordered" type="button">📦 Bestellt</button>
                <button class="pill-btn ${curFilter === 'bought' ? 'active' : ''}" data-gsfilter="bought" type="button">✅ Vorhanden</button>
              </div>
            </div>
            <div class="planning-card">
              ${visibleRows.length === 0
                ? '<p style="font-size:0.85rem; color:var(--text-muted); margin:0;">Keine Posten in diesem Filter.</p>'
                : visibleRows.map((r) => renderShopRowHtml(r, true)).join('')}
            </div>
          `;
          hydrateDriveImages(container, { lazy: true });
          container.querySelectorAll('[data-gsfilter]').forEach((b) => {
            b.addEventListener('click', () => {
              state.shopFilter = b.getAttribute('data-gsfilter');
              renderGlobalQuickView(container, statsEl, 'shopping');
            });
          });
          bindShopRowEvents(container, rows, () => renderGlobalQuickView(container, statsEl, 'shopping'));
        } else {
          const openTodos = [];
          for (const fId of allFolders) {
            const { todoEntries } = collectPlanningData(fId, false);
            openTodos.push(...todoEntries.filter((t) => !t.ref.done));
          }
          statsEl.textContent = `${openTodos.length} offene Aufgaben`;
          if (openTodos.length === 0) {
            container.innerHTML = '<div class="phase-placeholder">Alle Aufgaben in den geladenen Ordnern sind erledigt!</div>';
            return;
          }
          container.innerHTML = `
            <div class="planning-card">
              ${openTodos.map((t) => `
                <div class="todo-row">
                  <input type="checkbox" data-qt-id="${t.ref.id}" data-qt-folder="${t.folderId}" />
                  <div style="flex:1;">
                    <div class="todo-text">${escapeHtml(t.ref.text)}</div>
                    <div style="font-size:0.74rem; color:var(--text-muted);">📁 ${escapeHtml(t.folderName)} · ${escapeHtml(t.ref.category || 'Allgemein')}</div>
                  </div>
                </div>
              `).join('')}
            </div>
          `;
          container.querySelectorAll('[data-qt-id]').forEach((cb) => {
            cb.addEventListener('change', () => {
              const fc = state.folderContents[cb.getAttribute('data-qt-folder')];
              const td = fc.board.todos.find((x) => x.id === cb.getAttribute('data-qt-id'));
              if (td) {
                td.done = cb.checked;
                scheduleBoardSave(cb.getAttribute('data-qt-folder'));
                renderGlobalQuickView(container, statsEl, 'todos');
              }
            });
          });
        }
      }

      function renderSplitPlanningPanel(panelEl, folderId) {
        const content = state.folderContents[folderId];
        const { shoppingEntries, todoEntries, planned } = collectPlanningData(folderId, false);
        const limit = Number((content.board.budget && content.board.budget.limit) || 0);

        panelEl.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <strong style="font-size:0.95rem;">📋 Kurzplanung</strong>
            <span style="font-size:0.78rem; color:var(--text-muted);">${planned.toFixed(2)} € ${limit > 0 ? '/ ' + limit + ' €' : ''}</span>
          </div>

          <div style="font-size:0.76rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); margin:10px 0 6px;">Einkaufsliste (${shoppingEntries.length})</div>
          ${shoppingEntries.length === 0
            ? '<p style="font-size:0.8rem; color:var(--text-muted); margin:0;">Keine Posten.</p>'
            : shoppingEntries.map((e) => `
              <div style="display:flex; justify-content:space-between; gap:6px; font-size:0.82rem; padding:4px 0; border-bottom:1px solid var(--border-color);">
                <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(e.title)}</span>
                <strong style="white-space:nowrap;">${(e.price * e.quantity).toFixed(2)} €</strong>
              </div>
            `).join('')}

          <div style="font-size:0.76rem; font-weight:700; text-transform:uppercase; color:var(--text-muted); margin:14px 0 6px;">To-dos (${todoEntries.filter((t) => !t.ref.done).length} offen)</div>
          ${todoEntries.length === 0
            ? '<p style="font-size:0.8rem; color:var(--text-muted); margin:0;">Keine Aufgaben.</p>'
            : todoEntries.map((t) => `
              <label style="display:flex; align-items:center; gap:6px; font-size:0.82rem; padding:4px 0; cursor:pointer;">
                <input type="checkbox" data-split-todo="${t.ref.id}" ${t.ref.done ? 'checked' : ''} />
                <span style="${t.ref.done ? 'text-decoration:line-through; color:var(--text-muted);' : ''}">${escapeHtml(t.ref.text)}</span>
              </label>
            `).join('')}
        `;

        panelEl.querySelectorAll('[data-split-todo]').forEach((cb) => {
          cb.addEventListener('change', () => {
            const td = content.board.todos.find((x) => x.id === cb.getAttribute('data-split-todo'));
            if (td) {
              td.done = cb.checked;
              scheduleBoardSave(folderId);
              renderSplitPlanningPanel(panelEl, folderId);
            }
          });
        });
      }
