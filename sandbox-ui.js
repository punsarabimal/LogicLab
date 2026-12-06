/**
 * LogicLab — Interactive Logic Gate Sandbox UI Controller
 * Handles pointer dragging, pan/zoom, tap-or-drag wiring, live signal animation,
 * auto-generated Truth Tables, Boolean expressions, and circuit presets.
 */

(function (global) {
  'use strict';

  const STORAGE_KEY = 'logiclab_sandbox_v1';

  const NODE_DIMENSIONS = {
    INPUT: { width: 118, height: 68 },
    OUTPUT: { width: 118, height: 68 },
    GATE: { width: 138, height: 86 }
  };

  function getNodeSize(type) {
    if (type === 'INPUT') return NODE_DIMENSIONS.INPUT;
    if (type === 'OUTPUT') return NODE_DIMENSIONS.OUTPUT;
    return NODE_DIMENSIONS.GATE;
  }

  function getPinPosition(node, kind, pinIndex) {
    const size = getNodeSize(node.type);
    const def = global.LogicEngine.GATE_DEFS[node.type];
    if (kind === 'out') {
      return {
        x: node.x + size.width,
        y: node.y + size.height / 2
      };
    }
    const count = def ? def.inputs : 1;
    if (count === 1) {
      return {
        x: node.x,
        y: node.y + size.height / 2
      };
    }
    // 2 inputs: spaced cleanly at 32% and 68% height
    const offset = pinIndex === 0 ? size.height * 0.32 : size.height * 0.68;
    return {
      x: node.x,
      y: node.y + offset
    };
  }

  function buildBezierPath(x1, y1, x2, y2) {
    const dx = Math.abs(x2 - x1);
    const curve = Math.max(44, Math.min(160, dx * 0.55));
    const c1x = x1 + curve;
    const c2x = x2 - curve;
    return `M ${x1} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${x2} ${y2}`;
  }

  function createSandboxController(elements, onToast) {
    const state = {
      nodes: [],
      wires: [],
      panX: 20,
      panY: 20,
      scale: 1,
      selectedNodeId: null,
      selectedWireId: null,
      pendingPort: null, // { nodeId, kind: 'in'|'out', pinIndex }
      dragWire: null,    // { fromX, fromY, toX, toY, sourcePort }
      sim: null,
      nextIdCounter: 1,
      truthCollapsedMobile: false
    };

    let dragOp = null; // { mode: 'node'|'pan'|'wire', ... }

    function uid(prefix) {
      state.nextIdCounter += 1;
      return `${prefix}-${Date.now().toString(36)}-${state.nextIdCounter}`;
    }

    function nextInputLabel() {
      const used = new Set(state.nodes.filter((n) => n.type === 'INPUT').map((n) => n.label));
      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      for (const ch of letters) {
        if (!used.has(ch)) return ch;
      }
      return `X${used.size + 1}`;
    }

    function nextOutputLabel() {
      const used = new Set(state.nodes.filter((n) => n.type === 'OUTPUT').map((n) => n.label));
      const candidates = ['F', 'Y', 'Q', 'S', 'C', 'Z', 'G', 'H'];
      for (const ch of candidates) {
        if (!used.has(ch)) return ch;
      }
      return `F${used.size + 1}`;
    }

    function saveState() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          nodes: state.nodes,
          wires: state.wires,
          panX: state.panX,
          panY: state.panY,
          scale: state.scale
        }));
      } catch (_) {
        // Ignore storage quota errors
      }
    }

    function loadInitialState() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed.nodes) && Array.isArray(parsed.wires) && parsed.nodes.length > 0) {
            state.nodes = parsed.nodes;
            state.wires = parsed.wires;
            state.panX = typeof parsed.panX === 'number' ? parsed.panX : 20;
            state.panY = typeof parsed.panY === 'number' ? parsed.panY : 20;
            state.scale = typeof parsed.scale === 'number' ? parsed.scale : 1;
            return;
          }
        }
      } catch (_) {
        // Fallback to preset
      }
      loadPreset('half-adder', false);
    }

    function screenToWorld(clientX, clientY) {
      const rect = elements.viewport.getBoundingClientRect();
      return {
        x: (clientX - rect.left - state.panX) / state.scale,
        y: (clientY - rect.top - state.panY) / state.scale
      };
    }

    function applyTransform() {
      elements.stage.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.scale})`;
      if (elements.zoomLabel) {
        elements.zoomLabel.textContent = `${Math.round(state.scale * 100)}%`;
      }
    }

    function fitToView() {
      if (state.nodes.length === 0) {
        state.panX = 24;
        state.panY = 24;
        state.scale = 1;
        applyTransform();
        saveState();
        return;
      }
      const rect = elements.viewport.getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20) return;

      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const n of state.nodes) {
        const sz = getNodeSize(n.type);
        minX = Math.min(minX, n.x);
        minY = Math.min(minY, n.y);
        maxX = Math.max(maxX, n.x + sz.width);
        maxY = Math.max(maxY, n.y + sz.height);
      }

      const pad = 44;
      const contentW = Math.max(120, maxX - minX + pad * 2);
      const contentH = Math.max(120, maxY - minY + pad * 2);
      const nextScale = Math.max(0.45, Math.min(1.15, Math.min(rect.width / contentW, rect.height / contentH)));
      state.scale = Number(nextScale.toFixed(2));
      state.panX = (rect.width - (maxX - minX) * state.scale) / 2 - minX * state.scale;
      state.panY = (rect.height - (maxY - minY) * state.scale) / 2 - minY * state.scale;
      applyTransform();
      saveState();
    }

    function evaluateAndRender() {
      state.sim = global.LogicEngine.evaluateCircuit(state.nodes, state.wires);
      renderNodes();
      renderWires();
      renderTruthTable();
      renderOscillationBadge();
      saveState();
    }

    function renderOscillationBadge() {
      if (!elements.simStatusBadge) return;
      if (state.sim && state.sim.oscillating) {
        elements.simStatusBadge.textContent = 'Feedback Loop';
        elements.simStatusBadge.classList.add('is-warning');
      } else {
        elements.simStatusBadge.textContent = 'Live Signal';
        elements.simStatusBadge.classList.remove('is-warning');
      }
    }

    function renderWires() {
      const svg = elements.wireSvg;
      const fragments = [];

      for (const wire of state.wires) {
        const fromNode = state.nodes.find((n) => n.id === wire.fromNodeId);
        const toNode = state.nodes.find((n) => n.id === wire.toNodeId);
        if (!fromNode || !toNode) continue;

        const p1 = getPinPosition(fromNode, 'out', 0);
        const p2 = getPinPosition(toNode, 'in', wire.toPin);
        const d = buildBezierPath(p1.x, p1.y, p2.x, p2.y);
        const val = state.sim ? (state.sim.wireValues.get(wire.id) || 0) : 0;
        const isHigh = val === 1;
        const isSelected = state.selectedWireId === wire.id;

        fragments.push(`
          <g class="wire-group ${isHigh ? 'is-high' : 'is-low'} ${isSelected ? 'is-selected' : ''}" data-wire-id="${wire.id}">
            <path class="wire-glow" d="${d}"></path>
            <path class="wire-base" d="${d}"></path>
            ${isHigh ? `<path class="wire-flow" d="${d}"></path>` : ''}
            <path class="wire-hit" d="${d}" data-wire-id="${wire.id}"></path>
          </g>
        `);
      }

      if (state.dragWire) {
        const d = buildBezierPath(
          state.dragWire.fromX,
          state.dragWire.fromY,
          state.dragWire.toX,
          state.dragWire.toY
        );
        fragments.push(`<path class="wire-preview" d="${d}"></path>`);
      }

      svg.innerHTML = fragments.join('');

      // Position floating delete wire action if a wire is selected
      if (elements.wireActionBar) {
        const selWire = state.wires.find((w) => w.id === state.selectedWireId);
        if (selWire) {
          const fromNode = state.nodes.find((n) => n.id === selWire.fromNodeId);
          const toNode = state.nodes.find((n) => n.id === selWire.toNodeId);
          if (fromNode && toNode) {
            const p1 = getPinPosition(fromNode, 'out', 0);
            const p2 = getPinPosition(toNode, 'in', selWire.toPin);
            const midX = ((p1.x + p2.x) / 2) * state.scale + state.panX;
            const midY = ((p1.y + p2.y) / 2) * state.scale + state.panY;
            elements.wireActionBar.style.left = `${midX}px`;
            elements.wireActionBar.style.top = `${midY}px`;
            elements.wireActionBar.hidden = false;
          } else {
            elements.wireActionBar.hidden = true;
          }
        } else {
          elements.wireActionBar.hidden = true;
        }
      }
    }

    function renderNodes() {
      const layer = elements.nodeLayer;
      layer.innerHTML = '';

      for (const node of state.nodes) {
        const def = global.LogicEngine.GATE_DEFS[node.type];
        if (!def) continue;

        const size = getNodeSize(node.type);
        const nodeVal = state.sim ? (state.sim.nodeValues.get(node.id) || 0) : 0;
        const isHigh = nodeVal === 1;
        const isSelected = state.selectedNodeId === node.id;

        const el = document.createElement('div');
        el.className = `gate-node type-${node.type.toLowerCase()} ${isHigh ? 'is-high' : 'is-low'} ${isSelected ? 'is-selected' : ''}`;
        el.dataset.nodeId = node.id;
        el.style.left = `${node.x}px`;
        el.style.top = `${node.y}px`;
        el.style.width = `${size.width}px`;
        el.style.height = `${size.height}px`;

        // Delete button (shown on selected or hover)
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'node-delete-btn';
        delBtn.title = 'Remove component';
        delBtn.setAttribute('aria-label', `Remove ${node.label || node.type}`);
        delBtn.innerHTML = '×';
        delBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          removeNode(node.id);
        });
        el.appendChild(delBtn);

        // Input pins
        for (let p = 0; p < def.inputs; p++) {
          const pinState = state.sim ? state.sim.inputPinState.get(`${node.id}:${p}`) : null;
          const pinHigh = pinState && pinState.value === 1;
          const pinConnected = pinState && pinState.connected;
          const isPending = state.pendingPort &&
            state.pendingPort.nodeId === node.id &&
            state.pendingPort.kind === 'in' &&
            state.pendingPort.pinIndex === p;

          const pinBtn = document.createElement('button');
          pinBtn.type = 'button';
          pinBtn.className = `port port-in ${def.inputs === 1 ? 'pin-center' : (p === 0 ? 'pin-top' : 'pin-bottom')} ${pinHigh ? 'is-high' : ''} ${pinConnected ? 'is-connected' : 'is-floating'} ${isPending ? 'is-pending' : ''}`;
          pinBtn.dataset.nodeId = node.id;
          pinBtn.dataset.kind = 'in';
          pinBtn.dataset.pinIndex = String(p);
          pinBtn.title = pinConnected ? 'Input pin (connected)' : 'Input pin (tap or drag to wire)';
          pinBtn.setAttribute('aria-label', `${node.label || node.type} input ${p + 1}`);
          el.appendChild(pinBtn);
        }

        // Output pin
        if (def.outputs > 0) {
          const isPendingOut = state.pendingPort &&
            state.pendingPort.nodeId === node.id &&
            state.pendingPort.kind === 'out';

          const outBtn = document.createElement('button');
          outBtn.type = 'button';
          outBtn.className = `port port-out ${isHigh ? 'is-high' : ''} ${isPendingOut ? 'is-pending' : ''}`;
          outBtn.dataset.nodeId = node.id;
          outBtn.dataset.kind = 'out';
          outBtn.dataset.pinIndex = '0';
          outBtn.title = 'Output pin (tap or drag to wire)';
          outBtn.setAttribute('aria-label', `${node.label || node.type} output`);
          el.appendChild(outBtn);
        }

        // Node inner body
        const body = document.createElement('div');
        body.className = 'node-body';

        if (node.type === 'INPUT') {
          const labelBtn = document.createElement('button');
          labelBtn.type = 'button';
          labelBtn.className = 'io-label-btn';
          labelBtn.textContent = node.label || 'A';
          labelBtn.title = 'Tap to rename input';
          labelBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
          labelBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            promptRenameNode(node.id);
          });

          const toggleBtn = document.createElement('button');
          toggleBtn.type = 'button';
          toggleBtn.className = `io-toggle-btn ${isHigh ? 'is-on' : 'is-off'}`;
          toggleBtn.setAttribute('aria-pressed', String(isHigh));
          toggleBtn.innerHTML = `<span class="io-bit">${nodeVal}</span><span class="io-state-text">${isHigh ? 'HIGH' : 'LOW'}</span>`;
          toggleBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
          toggleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleInputNode(node.id);
          });

          body.appendChild(labelBtn);
          body.appendChild(toggleBtn);
        } else if (node.type === 'OUTPUT') {
          const labelBtn = document.createElement('button');
          labelBtn.type = 'button';
          labelBtn.className = 'io-label-btn';
          labelBtn.textContent = node.label || 'F';
          labelBtn.title = 'Tap to rename output';
          labelBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
          labelBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            promptRenameNode(node.id);
          });

          const led = document.createElement('div');
          led.className = `output-led ${isHigh ? 'is-on' : 'is-off'}`;
          led.innerHTML = `<span class="led-dot"></span><span class="io-bit">${nodeVal}</span>`;

          body.appendChild(labelBtn);
          body.appendChild(led);
        } else {
          body.innerHTML = `
            <div class="gate-header">
              <span class="gate-title">${def.name}</span>
              <span class="gate-out-pill ${isHigh ? 'is-on' : ''}">${nodeVal}</span>
            </div>
            <div class="gate-symbol-wrap">${global.LogicEngine.getGateSymbolSVG(node.type)}</div>
          `;
        }

        el.appendChild(body);
        layer.appendChild(el);
      }
    }

    function renderTruthTable() {
      const result = global.LogicEngine.generateTruthTable(state.nodes, state.wires);

      // Boolean Expressions
      if (elements.exprList) {
        if (result.expressions.length === 0) {
          elements.exprList.innerHTML = '<div class="empty-hint">Add an Output node to see its Boolean expression.</div>';
        } else {
          elements.exprList.innerHTML = result.expressions.map((item) => `
            <div class="expr-card">
              <div class="expr-main">
                <span class="expr-out-name">${escapeHtml(item.label)}</span>
                <span class="expr-eq">=</span>
                <code class="expr-formula">${escapeHtml(item.expr)}</code>
              </div>
              ${item.sop ? `<div class="expr-sop">SOP: <code>${escapeHtml(item.sop)}</code></div>` : ''}
            </div>
          `).join('');
        }
      }

      // Truth Table Grid
      if (!elements.truthTableWrap) return;

      if (result.status === 'no-inputs') {
        elements.truthTableWrap.innerHTML = '<div class="empty-hint">Add at least one <strong>Input</strong> node to generate a Truth Table.</div>';
        return;
      }
      if (result.status === 'no-outputs') {
        elements.truthTableWrap.innerHTML = '<div class="empty-hint">Add at least one <strong>Output</strong> node to generate a Truth Table.</div>';
        return;
      }

      const thInputs = result.inputs.map((inp) => `<th class="tt-in">${escapeHtml(inp.label || 'X')}</th>`).join('');
      const thOutputs = result.outputs.map((out) => `<th class="tt-out">${escapeHtml(out.label || 'F')}</th>`).join('');

      const rowsHtml = result.rows.map((row) => {
        const isActive = row.key === result.currentKey;
        const inCells = row.inputValues.map((v) => `<td class="tt-val ${v ? 'is-one' : 'is-zero'}">${v}</td>`).join('');
        const outCells = row.outputValues.map((v) => `<td class="tt-val tt-out-cell ${v ? 'is-one' : 'is-zero'}">${v}</td>`).join('');
        return `<tr class="tt-row ${isActive ? 'is-active-row' : ''}" data-bits="${row.key}" title="Tap to apply this input state">${inCells}${outCells}</tr>`;
      }).join('');

      elements.truthTableWrap.innerHTML = `
        ${result.truncated ? '<div class="tt-warning">Showing combinations for first 6 inputs (64 rows).</div>' : ''}
        <div class="tt-scroll">
          <table class="truth-table">
            <thead>
              <tr>${thInputs}${thOutputs}</tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      `;

      // Allow tapping any row in Truth Table to test that input combination on canvas
      elements.truthTableWrap.querySelectorAll('.tt-row').forEach((tr) => {
        tr.addEventListener('click', () => {
          const bits = tr.dataset.bits || '';
          result.inputs.forEach((inp, idx) => {
            if (idx < bits.length) {
              const target = state.nodes.find((n) => n.id === inp.id);
              if (target) target.value = bits[idx] === '1' ? 1 : 0;
            }
          });
          evaluateAndRender();
        });
      });
    }

    function toggleInputNode(nodeId) {
      const node = state.nodes.find((n) => n.id === nodeId);
      if (!node || node.type !== 'INPUT') return;
      node.value = node.value ? 0 : 1;
      evaluateAndRender();
    }

    function promptRenameNode(nodeId) {
      const node = state.nodes.find((n) => n.id === nodeId);
      if (!node) return;
      const current = node.label || '';
      const next = global.prompt(`Rename ${node.type === 'INPUT' ? 'Input' : 'Output'} label:`, current);
      if (next !== null) {
        const clean = next.trim().slice(0, 6);
        if (clean) {
          node.label = clean;
          evaluateAndRender();
        }
      }
    }

    function removeNode(nodeId) {
      state.nodes = state.nodes.filter((n) => n.id !== nodeId);
      state.wires = state.wires.filter((w) => w.fromNodeId !== nodeId && w.toNodeId !== nodeId);
      if (state.selectedNodeId === nodeId) state.selectedNodeId = null;
      if (state.pendingPort && state.pendingPort.nodeId === nodeId) state.pendingPort = null;
      evaluateAndRender();
    }

    function deleteSelectedWire() {
      if (!state.selectedWireId) return;
      state.wires = state.wires.filter((w) => w.id !== state.selectedWireId);
      state.selectedWireId = null;
      evaluateAndRender();
    }

    function connectPorts(portA, portB) {
      if (!portA || !portB) return false;
      if (portA.nodeId === portB.nodeId) {
        onToast && onToast('Cannot connect a node directly to itself');
        return false;
      }
      let outPort = null;
      let inPort = null;
      if (portA.kind === 'out' && portB.kind === 'in') {
        outPort = portA;
        inPort = portB;
      } else if (portA.kind === 'in' && portB.kind === 'out') {
        outPort = portB;
        inPort = portA;
      } else {
        onToast && onToast('Connect an output pin (right) to an input pin (left)');
        return false;
      }

      // Replace any existing wire going into this input pin
      state.wires = state.wires.filter(
        (w) => !(w.toNodeId === inPort.nodeId && w.toPin === inPort.pinIndex)
      );

      state.wires.push({
        id: uid('w'),
        fromNodeId: outPort.nodeId,
        toNodeId: inPort.nodeId,
        toPin: inPort.pinIndex
      });

      state.pendingPort = null;
      state.selectedWireId = null;
      evaluateAndRender();
      return true;
    }

    function addNode(type) {
      const def = global.LogicEngine.GATE_DEFS[type];
      if (!def) return;
      const rect = elements.viewport.getBoundingClientRect();
      const centerWorld = screenToWorld(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2
      );
      const size = getNodeSize(type);
      const jitter = (state.nodes.length % 5) * 18 - 36;
      const x = Math.round((centerWorld.x - size.width / 2 + jitter) / 10) * 10;
      const y = Math.round((centerWorld.y - size.height / 2 + jitter) / 10) * 10;

      const label = type === 'INPUT'
        ? nextInputLabel()
        : type === 'OUTPUT'
          ? nextOutputLabel()
          : def.name;

      const newNode = {
        id: uid(type.toLowerCase()),
        type,
        label,
        value: type === 'INPUT' ? 0 : 0,
        x,
        y
      };

      state.nodes.push(newNode);
      state.selectedNodeId = newNode.id;
      state.selectedWireId = null;
      evaluateAndRender();
    }

    function loadPreset(presetKey, showToast = true) {
      const preset = global.LogicEngine.clonePreset(presetKey);
      state.nodes = preset.nodes;
      state.wires = preset.wires;
      state.selectedNodeId = null;
      state.selectedWireId = null;
      state.pendingPort = null;
      evaluateAndRender();
      requestAnimationFrame(() => fitToView());
      if (showToast && onToast) {
        onToast(`Loaded ${preset.name}`);
      }
    }

    function clearCanvas() {
      state.nodes = [];
      state.wires = [];
      state.selectedNodeId = null;
      state.selectedWireId = null;
      state.pendingPort = null;
      evaluateAndRender();
      if (onToast) onToast('Canvas cleared');
    }

    function setZoom(nextScale) {
      const rect = elements.viewport.getBoundingClientRect();
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      const clamped = Math.max(0.45, Math.min(1.8, Number(nextScale.toFixed(2))));
      const ratio = clamped / state.scale;
      state.panX = cx - (cx - state.panX) * ratio;
      state.panY = cy - (cy - state.panY) * ratio;
      state.scale = clamped;
      applyTransform();
      renderWires();
      saveState();
    }

    // Attach pointer & interaction listeners
    function bindEvents() {
      const vp = elements.viewport;

      vp.addEventListener('pointerdown', (e) => {
        // Ignore clicks on floating canvas UI overlays (wire action bar, zoom controls, badges)
        if (e.target.closest('.wire-action-bar, .zoom-controls, .canvas-top-badges')) {
          return;
        }

        // 1. Check if clicking/tapping a port pin
        const portBtn = e.target.closest('.port');
        if (portBtn) {
          e.stopPropagation();
          const portInfo = {
            nodeId: portBtn.dataset.nodeId,
            kind: portBtn.dataset.kind,
            pinIndex: Number(portBtn.dataset.pinIndex || 0)
          };
          const node = state.nodes.find((n) => n.id === portInfo.nodeId);
          if (!node) return;
          const pos = getPinPosition(node, portInfo.kind, portInfo.pinIndex);

          vp.setPointerCapture(e.pointerId);
          dragOp = {
            mode: 'wire',
            pointerId: e.pointerId,
            startClientX: e.clientX,
            startClientY: e.clientY,
            portInfo,
            moved: false
          };
          state.dragWire = {
            fromX: pos.x,
            fromY: pos.y,
            toX: pos.x,
            toY: pos.y,
            sourcePort: portInfo
          };
          return;
        }

        // 2. Check if clicking/tapping a wire hit target
        const wireHit = e.target.closest('.wire-hit');
        if (wireHit) {
          e.stopPropagation();
          const wireId = wireHit.dataset.wireId;
          state.selectedWireId = (state.selectedWireId === wireId) ? null : wireId;
          state.selectedNodeId = null;
          state.pendingPort = null;
          renderNodes();
          renderWires();
          return;
        }

        // 3. Check if dragging a gate node
        const nodeEl = e.target.closest('.gate-node');
        if (nodeEl) {
          const nodeId = nodeEl.dataset.nodeId;
          const node = state.nodes.find((n) => n.id === nodeId);
          if (!node) return;

          state.selectedNodeId = nodeId;
          state.selectedWireId = null;
          state.pendingPort = null;
          renderNodes();
          renderWires();

          vp.setPointerCapture(e.pointerId);
          dragOp = {
            mode: 'node',
            pointerId: e.pointerId,
            nodeId,
            startClientX: e.clientX,
            startClientY: e.clientY,
            origX: node.x,
            origY: node.y
          };
          return;
        }

        // 4. Otherwise pan the canvas background
        state.selectedNodeId = null;
        state.selectedWireId = null;
        if (state.pendingPort) {
          state.pendingPort = null;
          renderNodes();
        }
        renderWires();

        vp.setPointerCapture(e.pointerId);
        dragOp = {
          mode: 'pan',
          pointerId: e.pointerId,
          startClientX: e.clientX,
          startClientY: e.clientY,
          origPanX: state.panX,
          origPanY: state.panY
        };
      });

      vp.addEventListener('pointermove', (e) => {
        if (!dragOp || dragOp.pointerId !== e.pointerId) return;

        if (dragOp.mode === 'node') {
          const node = state.nodes.find((n) => n.id === dragOp.nodeId);
          if (!node) return;
          const dx = (e.clientX - dragOp.startClientX) / state.scale;
          const dy = (e.clientY - dragOp.startClientY) / state.scale;
          node.x = Math.round((dragOp.origX + dx) / 6) * 6;
          node.y = Math.round((dragOp.origY + dy) / 6) * 6;
          const el = elements.nodeLayer.querySelector(`[data-node-id="${node.id}"]`);
          if (el) {
            el.style.left = `${node.x}px`;
            el.style.top = `${node.y}px`;
          }
          renderWires();
        } else if (dragOp.mode === 'pan') {
          state.panX = dragOp.origPanX + (e.clientX - dragOp.startClientX);
          state.panY = dragOp.origPanY + (e.clientY - dragOp.startClientY);
          applyTransform();
          renderWires();
        } else if (dragOp.mode === 'wire') {
          const dist = Math.hypot(e.clientX - dragOp.startClientX, e.clientY - dragOp.startClientY);
          if (dist > 6) dragOp.moved = true;
          const world = screenToWorld(e.clientX, e.clientY);
          if (state.dragWire) {
            state.dragWire.toX = world.x;
            state.dragWire.toY = world.y;
            renderWires();
          }
        }
      });

      function endPointer(e) {
        if (!dragOp || dragOp.pointerId !== e.pointerId) return;
        const op = dragOp;
        dragOp = null;

        if (vp.hasPointerCapture(e.pointerId)) {
          vp.releasePointerCapture(e.pointerId);
        }

        if (op.mode === 'node' || op.mode === 'pan') {
          saveState();
        } else if (op.mode === 'wire') {
          state.dragWire = null;
          if (op.moved) {
            // Check what port is under release point
            const hitEl = document.elementFromPoint(e.clientX, e.clientY);
            const targetPortEl = hitEl ? hitEl.closest('.port') : null;
            if (targetPortEl) {
              const targetPort = {
                nodeId: targetPortEl.dataset.nodeId,
                kind: targetPortEl.dataset.kind,
                pinIndex: Number(targetPortEl.dataset.pinIndex || 0)
              };
              connectPorts(op.portInfo, targetPort);
            } else {
              renderWires();
            }
          } else {
            // Tap-to-connect workflow for effortless mobile wiring
            if (!state.pendingPort) {
              state.pendingPort = op.portInfo;
              renderNodes();
              renderWires();
              onToast && onToast('Now tap the target pin to connect');
            } else if (
              state.pendingPort.nodeId === op.portInfo.nodeId &&
              state.pendingPort.kind === op.portInfo.kind &&
              state.pendingPort.pinIndex === op.portInfo.pinIndex
            ) {
              state.pendingPort = null;
              renderNodes();
              renderWires();
            } else {
              connectPorts(state.pendingPort, op.portInfo);
            }
          }
        }
      }

      vp.addEventListener('pointerup', endPointer);
      vp.addEventListener('pointercancel', endPointer);

      // Wheel zoom
      vp.addEventListener('wheel', (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.08 : 0.92;
        const nextScale = Math.max(0.45, Math.min(1.8, state.scale * factor));
        const rect = vp.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const ratio = nextScale / state.scale;
        state.panX = mx - (mx - state.panX) * ratio;
        state.panY = my - (my - state.panY) * ratio;
        state.scale = nextScale;
        applyTransform();
        renderWires();
        saveState();
      }, { passive: false });

      // Keyboard delete support
      global.addEventListener('keydown', (e) => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) {
          return;
        }
        if (e.key === 'Delete' || e.key === 'Backspace') {
          if (state.selectedWireId) {
            deleteSelectedWire();
          } else if (state.selectedNodeId) {
            removeNode(state.selectedNodeId);
          }
        } else if (e.key === 'Escape') {
          state.pendingPort = null;
          state.selectedWireId = null;
          state.selectedNodeId = null;
          renderNodes();
          renderWires();
        }
      });

      if (elements.deleteWireBtn) {
        elements.deleteWireBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          deleteSelectedWire();
        });
      }
    }

    function escapeHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function init() {
      bindEvents();
      loadInitialState();
      applyTransform();
      evaluateAndRender();
      requestAnimationFrame(() => fitToView());
    }

    return {
      init,
      addNode,
      loadPreset,
      clearCanvas,
      fitToView,
      zoomIn: () => setZoom(state.scale + 0.15),
      zoomOut: () => setZoom(state.scale - 0.15),
      refreshLayout: () => {
        applyTransform();
        renderWires();
      }
    };
  }

  global.SandboxUI = {
    createSandboxController
  };
})(window);
