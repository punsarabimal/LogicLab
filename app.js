/**
 * LogicLab — Main Application Controller
 * Coordinates Tab Navigation, Sandbox UI, Number Converter UI, and PWA Offline Lifecycle.
 */

(function (global) {
  'use strict';

  const KEYPAD_KEYS = [
    'A', 'B', 'C', '⌫',
    'D', 'E', 'F', 'AC',
    '7', '8', '9', '.',
    '4', '5', '6', '00',
    '1', '2', '3', '0'
  ];

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 2400);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ========================================================================
     Tab Navigation
     ======================================================================== */
  function initTabs(sandbox) {
    const tabBtns = document.querySelectorAll('[data-tab]');
    const panels = {
      sandbox: document.getElementById('tab-sandbox'),
      converter: document.getElementById('tab-converter')
    };

    function switchTab(target) {
      tabBtns.forEach((btn) => {
        const active = btn.dataset.tab === target;
        btn.classList.toggle('is-active', active);
        if (btn.hasAttribute('aria-selected')) {
          btn.setAttribute('aria-selected', String(active));
        }
      });

      Object.entries(panels).forEach(([key, panel]) => {
        if (panel) panel.classList.toggle('is-active', key === target);
      });

      if (target === 'sandbox' && sandbox) {
        requestAnimationFrame(() => sandbox.refreshLayout());
      }
    }

    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
  }

  /* ========================================================================
     Number System Converter Controller
     ======================================================================== */
  function initConverter() {
    const convState = {
      fromBase: 10,
      toBase: 2,
      rawValue: '45',
      lastConversion: null
    };

    const inputEl = document.getElementById('conv-input');
    const clearBtn = document.getElementById('conv-clear-btn');
    const errorEl = document.getElementById('conv-error');
    const baseTagEl = document.getElementById('input-base-tag');
    const keypadEl = document.getElementById('smart-keypad');
    const keypadCollapseEl = document.getElementById('keypad-collapse');
    const toggleKeypadBtn = document.getElementById('toggle-keypad-btn');
    const stepsModalEl = document.getElementById('steps-modal');
    const stepsBackdropEl = document.getElementById('steps-backdrop');
    const closeStepsBtn = document.getElementById('close-steps-btn');
    const breakdownSubEl = document.getElementById('breakdown-subtitle');
    const breakdownBodyEl = document.getElementById('breakdown-body');

    const baseBtns = document.querySelectorAll('.base-btn[data-from-base]');
    const targetPills = document.querySelectorAll('.target-pill[data-to-base]');
    const resultCards = document.querySelectorAll('.result-card[data-result-base]');

    function renderKeypad() {
      const validCharsForBase = new Set(
        '0123456789ABCDEF'.slice(0, convState.fromBase).split('')
      );

      keypadEl.innerHTML = KEYPAD_KEYS.map((key) => {
        const isDanger = key === 'AC';
        const isAction = key === '⌫' || key === '.' || key === '00';
        const enabled = key === '⌫' || key === 'AC' || key === '.' || key === '00' || validCharsForBase.has(key);
        const cls = isDanger ? 'key-danger' : (isAction ? 'key-action' : '');
        return `<button type="button" class="key-btn ${cls}" data-key="${key}" ${enabled ? '' : 'disabled'}>${key}</button>`;
      }).join('');

      keypadEl.querySelectorAll('.key-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const k = btn.dataset.key;
          if (k === '⌫') {
            inputEl.value = inputEl.value.slice(0, -1);
          } else if (k === 'AC') {
            inputEl.value = '';
          } else if (k === '.') {
            if (!inputEl.value.includes('.')) {
              inputEl.value = (inputEl.value || '0') + '.';
            }
          } else {
            inputEl.value += k;
          }
          convState.rawValue = inputEl.value;
          updateConverter();
          inputEl.focus();
        });
      });
    }

    function openStepsModal(toBase) {
      if (typeof toBase === 'number') {
        setTargetBase(toBase);
      } else {
        renderBreakdown();
      }
      if (stepsModalEl) {
        stepsModalEl.hidden = false;
      }
    }

    function closeStepsModal() {
      if (stepsModalEl) {
        stepsModalEl.hidden = true;
      }
    }

    if (toggleKeypadBtn && keypadCollapseEl) {
      const savedPref = localStorage.getItem('logiclab_keypad_visible');
      const initialVisible = savedPref !== 'false';
      keypadCollapseEl.hidden = !initialVisible;
      toggleKeypadBtn.setAttribute('aria-expanded', String(initialVisible));
      toggleKeypadBtn.textContent = initialVisible ? 'Hide Keypad' : 'Show Keypad';

      toggleKeypadBtn.addEventListener('click', () => {
        const nextVisible = keypadCollapseEl.hidden;
        keypadCollapseEl.hidden = !nextVisible;
        toggleKeypadBtn.setAttribute('aria-expanded', String(nextVisible));
        toggleKeypadBtn.textContent = nextVisible ? 'Hide Keypad' : 'Show Keypad';
        try {
          localStorage.setItem('logiclab_keypad_visible', String(nextVisible));
        } catch (_) {}
      });
    }

    if (closeStepsBtn) {
      closeStepsBtn.addEventListener('click', closeStepsModal);
    }
    if (stepsBackdropEl) {
      stepsBackdropEl.addEventListener('click', closeStepsModal);
    }
    global.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && stepsModalEl && !stepsModalEl.hidden) {
        closeStepsModal();
      }
    });

    function setSourceBase(base, keepValue = true) {
      convState.fromBase = base;
      baseBtns.forEach((b) => b.classList.toggle('is-active', Number(b.dataset.fromBase) === base));
      baseTagEl.textContent = global.NumberConverter.BASE_META[base].short;

      // Ensure target breakdown base differs from source base for usefulness
      if (convState.toBase === base) {
        convState.toBase = base === 10 ? 2 : 10;
      }
      if (!keepValue) {
        inputEl.value = '';
        convState.rawValue = '';
      }
      renderKeypad();
      updateConverter();
    }

    function setTargetBase(toBase) {
      convState.toBase = toBase;
      targetPills.forEach((p) => p.classList.toggle('is-active', Number(p.dataset.toBase) === toBase));
      resultCards.forEach((c) => c.classList.toggle('is-selected-target', Number(c.dataset.resultBase) === toBase));
      renderBreakdown();
    }

    function renderStepBlock(step) {
      if (step.kind === 'identity') {
        return `
          <div class="step-block">
            <div class="step-block-title"><span>${escapeHtml(step.title)}</span><span class="step-badge">Direct</span></div>
            <div class="step-summary-banner">${escapeHtml(step.summary)}</div>
          </div>
        `;
      }

      if (step.kind === 'repeated-division') {
        const rowsHtml = step.divRows.map((r, idx) => `
          <tr>
            <td>${escapeHtml(r.dividend)} ÷ ${r.divisor}</td>
            <td>${escapeHtml(r.quotient)}</td>
            <td><span class="rem-pill">${r.remainder}${r.remainder >= 10 ? ` (${r.digit})` : ''}</span></td>
            <td>${idx === 0 ? 'LSB (bottom)' : (idx === step.divRows.length - 1 ? 'MSB (top)' : '')}</td>
          </tr>
        `).join('');

        let fracHtml = '';
        if (step.fracSteps && step.fracSteps.length > 0) {
          const fRows = step.fracSteps.map((f) => `
            <tr>
              <td>${f.before} × ${f.base}</td>
              <td>${f.product}</td>
              <td><span class="rem-pill">${f.digitVal}${f.digitVal >= 10 ? ` (${f.digit})` : ''}</span></td>
            </tr>
          `).join('');
          fracHtml = `
            <div class="step-block" style="margin-top: 10px;">
              <div class="step-block-title">
                <span>Fractional Part: Repeated Multiplication by ${step.targetBase}</span>
                <span class="step-badge">Read Top → Bottom</span>
              </div>
              <div class="calc-table-wrap">
                <table class="calc-table">
                  <thead><tr><th>Operation</th><th>Product</th><th>Integer Digit</th></tr></thead>
                  <tbody>${fRows}</tbody>
                </table>
              </div>
              <div class="step-summary-banner">Fractional result: <code>.${escapeHtml(step.fracResult)}</code></div>
            </div>
          `;
        }

        return `
          <div class="step-block">
            <div class="step-block-title">
              <span>Repeated Division by ${step.targetBase} (${escapeHtml(step.targetName)})</span>
              <span class="step-badge">Read Remainders ↑</span>
            </div>
            <div class="calc-table-wrap">
              <table class="calc-table">
                <thead>
                  <tr>
                    <th>Division</th>
                    <th>Quotient</th>
                    <th>Remainder</th>
                    <th>Position</th>
                  </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
              </table>
            </div>
            <div class="step-summary-banner">
              Reading remainders from bottom (MSB) to top (LSB):
              <code>${escapeHtml(step.intResult)}</code><sub>${step.targetBase}</sub>
              ${step.fracResult ? `→ Full value: <code>${escapeHtml(step.finalResult)}</code><sub>${step.targetBase}</sub>` : ''}
            </div>
          </div>
          ${fracHtml}
        `;
      }

      if (step.kind === 'positional-expansion') {
        const cardsHtml = step.terms.map((t) => `
          <div class="term-box">
            <div class="term-formula">${escapeHtml(t.digitChar)} × ${step.fromBase}<sup>${t.power}</sup></div>
            <div class="term-weight">${t.digitVal} × ${escapeHtml(t.weightStr)}</div>
            <div class="term-val">= ${escapeHtml(t.contribStr)}</div>
          </div>
        `).join('');

        const sumLine = step.terms.map((t) => t.contribStr).join(' + ');

        return `
          <div class="step-block">
            <div class="step-block-title">
              <span>Positional Weight Expansion (Base ${step.fromBase} → Base 10)</span>
              <span class="step-badge">Powers of ${step.fromBase}</span>
            </div>
            <div class="expansion-grid">${cardsHtml}</div>
            <div class="step-summary-banner">
              Sum all terms: ${escapeHtml(sumLine)} = <code>${escapeHtml(step.finalResult)}</code><sub>10</sub>
            </div>
          </div>
        `;
      }

      if (step.kind === 'binary-grouping') {
        const isToGroup = step.direction === 'bin-to-group';
        const title = isToGroup
          ? `${step.groupSize}-Bit Binary Grouping (Binary → ${step.targetName})`
          : `${step.fromName} Digit Expansion (${step.fromName} → ${step.groupSize}-Bit Binary)`;

        const intBoxes = step.intGroups.map((g) => `
          <div class="group-box">
            <div class="group-bits">${isToGroup ? escapeHtml(g.bits) : escapeHtml(g.digit)}</div>
            <div class="group-arrow">↓</div>
            <div class="group-digit">${isToGroup ? escapeHtml(g.digit) : escapeHtml(g.bits)}</div>
          </div>
        `).join('');

        const fracBoxes = step.fracGroups.length > 0
          ? `<div style="margin-top:10px;">
               <div class="section-label">Fractional Groups (Pad Right)</div>
               <div class="group-grid">
                 ${step.fracGroups.map((g) => `
                   <div class="group-box">
                     <div class="group-bits">${isToGroup ? escapeHtml(g.bits) : escapeHtml(g.digit)}</div>
                     <div class="group-arrow">↓</div>
                     <div class="group-digit">${isToGroup ? escapeHtml(g.digit) : escapeHtml(g.bits)}</div>
                   </div>
                 `).join('')}
               </div>
             </div>`
          : '';

        const padNote = isToGroup && step.padLeftCount > 0
          ? ` (padded ${step.padLeftCount} leading zero${step.padLeftCount > 1 ? 's' : ''} on the left)`
          : '';

        return `
          <div class="step-block">
            <div class="step-block-title">
              <span>${escapeHtml(title)}</span>
              <span class="step-badge">${step.groupSize === 3 ? '4-2-1 Rule' : '8-4-2-1 Rule'}</span>
            </div>
            <div class="group-grid">${intBoxes}</div>
            ${fracBoxes}
            <div class="step-summary-banner">
              Combined result${padNote}: <code>${escapeHtml(step.finalResult)}</code><sub>${isToGroup ? step.targetBase : 2}</sub>
            </div>
          </div>
        `;
      }

      return '';
    }

    function renderBreakdown() {
      const conv = convState.lastConversion;
      const metaFrom = global.NumberConverter.BASE_META[convState.fromBase];
      const metaTo = global.NumberConverter.BASE_META[convState.toBase];

      breakdownSubEl.textContent = `Showing ${metaFrom.name} (Base ${metaFrom.base}) → ${metaTo.name} (Base ${metaTo.base}) method`;

      if (!conv || !conv.valid) {
        breakdownBodyEl.innerHTML = '<div class="empty-hint">Enter a valid number above to inspect the step-by-step calculation breakdown.</div>';
        return;
      }

      const steps = global.NumberConverter.buildStepBreakdown(conv, convState.toBase);
      breakdownBodyEl.innerHTML = steps.map(renderStepBlock).join('');
    }

    function updateConverter() {
      const conv = global.NumberConverter.convertAll(inputEl.value, convState.fromBase);
      convState.lastConversion = conv;

      if (!conv.valid) {
        if (!conv.empty) {
          errorEl.textContent = conv.error;
          errorEl.hidden = false;
        } else {
          errorEl.hidden = true;
        }
        [2, 8, 10, 16].forEach((b) => {
          document.getElementById(`res-${b}`).textContent = '—';
        });
        document.getElementById('res-2-meta').textContent = 'Waiting for input';
      } else {
        errorEl.hidden = true;
        const binFormatted = global.NumberConverter.formatBinaryGrouped(conv.results[2]);
        document.getElementById('res-2').textContent = binFormatted;
        document.getElementById('res-8').textContent = conv.results[8];
        document.getElementById('res-10').textContent = conv.results[10];
        document.getElementById('res-16').textContent = conv.results[16];

        const bitCount = conv.results[2].replace('.', '').length;
        document.getElementById('res-2-meta').textContent = `${bitCount} bit${bitCount === 1 ? '' : 's'}`;
      }

      setTargetBase(convState.toBase);
    }

    baseBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextBase = Number(btn.dataset.fromBase);
        // Convert existing valid output into the newly selected source base seamlessly!
        if (convState.lastConversion && convState.lastConversion.valid) {
          inputEl.value = convState.lastConversion.results[nextBase];
        }
        setSourceBase(nextBase, true);
      });
    });

    targetPills.forEach((pill) => {
      pill.addEventListener('click', () => setTargetBase(Number(pill.dataset.toBase)));
    });

    resultCards.forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.copy-btn')) return;
        openStepsModal(Number(card.dataset.resultBase));
      });
    });

    document.querySelectorAll('[data-view-steps-base]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openStepsModal(Number(btn.dataset.viewStepsBase));
      });
    });

    document.querySelectorAll('.copy-btn[data-copy-base]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const b = Number(btn.dataset.copyBase);
        const conv = convState.lastConversion;
        if (!conv || !conv.valid) return;
        const text = conv.results[b];
        try {
          await navigator.clipboard.writeText(text);
          showToast(`Copied ${global.NumberConverter.BASE_META[b].name}: ${text}`);
        } catch (_) {
          showToast(`${global.NumberConverter.BASE_META[b].name}: ${text}`);
        }
      });
    });

    document.querySelectorAll('.example-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const val = chip.dataset.exVal;
        const base = Number(chip.dataset.exBase);
        inputEl.value = val;
        setSourceBase(base, true);
      });
    });

    inputEl.addEventListener('input', () => {
      const upper = inputEl.value.toUpperCase();
      if (inputEl.value !== upper) inputEl.value = upper;
      convState.rawValue = upper;
      updateConverter();
    });

    clearBtn.addEventListener('click', () => {
      inputEl.value = '';
      convState.rawValue = '';
      updateConverter();
      inputEl.focus();
    });

    setSourceBase(10, true);
  }

  /* ========================================================================
     PWA Service Worker & Offline / Install Status
     ======================================================================== */
  function initPWA() {
    const offlinePill = document.getElementById('offline-pill');
    const offlineText = document.getElementById('offline-pill-text');
    const installBtn = document.getElementById('install-app-btn');

    function refreshConnectivity() {
      const online = navigator.onLine;
      offlinePill.classList.toggle('is-offline-mode', !online);
      offlineText.textContent = online ? 'Offline Ready' : 'Offline Mode';
    }

    window.addEventListener('online', () => {
      refreshConnectivity();
      showToast('Back online');
    });
    window.addEventListener('offline', () => {
      refreshConnectivity();
      showToast('Running offline from cache');
    });
    refreshConnectivity();

    let deferredPrompt = null;
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      installBtn.hidden = false;
    });

    installBtn.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      deferredPrompt = null;
      installBtn.hidden = true;
      if (choice && choice.outcome === 'accepted') {
        showToast('LogicLab installed!');
      }
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      installBtn.hidden = true;
      showToast('LogicLab installed!');
    });

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {
          // Registration may fail on file:// protocol; works on http(s) & localhost
        });
      });
    }
  }

  /* ========================================================================
     Bootstrap
     ======================================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    const sandbox = global.SandboxUI.createSandboxController({
      viewport: document.getElementById('canvas-viewport'),
      stage: document.getElementById('canvas-stage'),
      wireSvg: document.getElementById('wire-svg'),
      nodeLayer: document.getElementById('node-layer'),
      wireActionBar: document.getElementById('wire-action-bar'),
      deleteWireBtn: document.getElementById('delete-wire-btn'),
      simStatusBadge: document.getElementById('sim-status-badge'),
      zoomLabel: document.getElementById('zoom-label'),
      exprList: document.getElementById('expr-list'),
      truthTableWrap: document.getElementById('truth-table-wrap')
    }, showToast);

    sandbox.init();

    // Palette add buttons
    document.querySelectorAll('[data-add-gate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sandbox.addNode(btn.dataset.addGate);
      });
    });

    // Presets & Clear & Zoom
    const presetSelect = document.getElementById('preset-select');
    presetSelect.addEventListener('change', () => {
      sandbox.loadPreset(presetSelect.value);
    });

    document.getElementById('clear-canvas-btn').addEventListener('click', () => {
      sandbox.clearCanvas();
    });

    document.getElementById('zoom-in-btn').addEventListener('click', () => sandbox.zoomIn());
    document.getElementById('zoom-out-btn').addEventListener('click', () => sandbox.zoomOut());
    document.getElementById('zoom-fit-btn').addEventListener('click', () => sandbox.fitToView());

    // Mobile Truth Table drawer toggle
    const inspectorPanel = document.getElementById('inspector-panel');
    const toggleInspectorBtn = document.getElementById('toggle-inspector-btn');
    const closeInspectorBtn = document.getElementById('close-inspector-btn');

    function setInspectorOpen(open) {
      inspectorPanel.classList.toggle('is-open', open);
      toggleInspectorBtn.setAttribute('aria-expanded', String(open));
    }

    toggleInspectorBtn.addEventListener('click', () => {
      setInspectorOpen(!inspectorPanel.classList.contains('is-open'));
    });

    closeInspectorBtn.addEventListener('click', () => setInspectorOpen(false));

    initTabs(sandbox);
    initConverter();
    initPWA();
  });
})(window);
