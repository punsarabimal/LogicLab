/**
 * LogicLab — Logic Gate Simulation Engine
 * Pure, zero-dependency module for digital logic gates and truth tables.
 * Supports: INPUT, OUTPUT, AND, OR, NOT, NAND, NOR, XOR, XNOR
 */

(function (global) {
  'use strict';

  const GATE_DEFS = {
    INPUT: {
      type: 'INPUT',
      name: 'Input',
      category: 'io',
      inputs: 0,
      outputs: 1,
      description: 'Toggleable binary source (0 / 1)'
    },
    OUTPUT: {
      type: 'OUTPUT',
      name: 'Output',
      category: 'io',
      inputs: 1,
      outputs: 0,
      description: 'Logic probe / LED indicator'
    },
    AND: {
      type: 'AND',
      name: 'AND',
      category: 'basic',
      inputs: 2,
      outputs: 1,
      formula: 'A · B',
      description: 'Output is 1 only when all inputs are 1',
      eval: (a, b) => (a & b)
    },
    OR: {
      type: 'OR',
      name: 'OR',
      category: 'basic',
      inputs: 2,
      outputs: 1,
      formula: 'A + B',
      description: 'Output is 1 when at least one input is 1',
      eval: (a, b) => (a | b)
    },
    NOT: {
      type: 'NOT',
      name: 'NOT',
      category: 'basic',
      inputs: 1,
      outputs: 1,
      formula: "A'",
      description: 'Inverter — flips 0 to 1 and 1 to 0',
      eval: (a) => (a ^ 1)
    },
    NAND: {
      type: 'NAND',
      name: 'NAND',
      category: 'universal',
      inputs: 2,
      outputs: 1,
      formula: "(A · B)'",
      description: 'Universal gate — inverted AND',
      eval: (a, b) => ((a & b) ^ 1)
    },
    NOR: {
      type: 'NOR',
      name: 'NOR',
      category: 'universal',
      inputs: 2,
      outputs: 1,
      formula: "(A + B)'",
      description: 'Universal gate — inverted OR',
      eval: (a, b) => ((a | b) ^ 1)
    },
    XOR: {
      type: 'XOR',
      name: 'XOR',
      category: 'derived',
      inputs: 2,
      outputs: 1,
      formula: 'A ⊕ B',
      description: 'Exclusive OR — 1 when inputs differ',
      eval: (a, b) => (a ^ b)
    },
    XNOR: {
      type: 'XNOR',
      name: 'XNOR',
      category: 'derived',
      inputs: 2,
      outputs: 1,
      formula: '(A ⊕ B)\'',
      description: 'Exclusive NOR — 1 when inputs match',
      eval: (a, b) => ((a ^ b) ^ 1)
    }
  };

  /**
   * Returns crisp IEEE/ANSI SVG markup for a logic gate symbol.
   * ViewBox is 0 0 80 48.
   */
  function getGateSymbolSVG(type) {
    const stroke = 'currentColor';
    switch (type) {
      case 'AND':
        return `<svg viewBox="0 0 80 48" class="gate-svg" aria-hidden="true">
          <line x1="4" y1="15" x2="22" y2="15" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
          <line x1="4" y1="33" x2="22" y2="33" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M22 7 H42 C56 7 64 14.5 64 24 C64 33.5 56 41 42 41 H22 Z" fill="rgba(255,255,255,0.03)" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
          <line x1="64" y1="24" x2="76" y2="24" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
        </svg>`;
      case 'NAND':
        return `<svg viewBox="0 0 80 48" class="gate-svg" aria-hidden="true">
          <line x1="4" y1="15" x2="20" y2="15" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
          <line x1="4" y1="33" x2="20" y2="33" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M20 7 H39 C52 7 59 14.5 59 24 C59 33.5 52 41 39 41 H20 Z" fill="rgba(255,255,255,0.03)" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
          <circle cx="64" cy="24" r="4.2" fill="#1C1C1E" stroke="${stroke}" stroke-width="2.5"/>
          <line x1="68.5" y1="24" x2="77" y2="24" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
        </svg>`;
      case 'OR':
        return `<svg viewBox="0 0 80 48" class="gate-svg" aria-hidden="true">
          <line x1="4" y1="15" x2="23" y2="15" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
          <line x1="4" y1="33" x2="23" y2="33" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M18 7 C25 16 25 32 18 41 H37 C50 41 59 33 65 24 C59 15 50 7 37 7 Z" fill="rgba(255,255,255,0.03)" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
          <line x1="65" y1="24" x2="76" y2="24" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
        </svg>`;
      case 'NOR':
        return `<svg viewBox="0 0 80 48" class="gate-svg" aria-hidden="true">
          <line x1="4" y1="15" x2="21" y2="15" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
          <line x1="4" y1="33" x2="21" y2="33" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M16 7 C23 16 23 32 16 41 H34 C47 41 55 33 60 24 C55 15 47 7 34 7 Z" fill="rgba(255,255,255,0.03)" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
          <circle cx="65" cy="24" r="4.2" fill="#1C1C1E" stroke="${stroke}" stroke-width="2.5"/>
          <line x1="69.5" y1="24" x2="77" y2="24" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
        </svg>`;
      case 'XOR':
        return `<svg viewBox="0 0 80 48" class="gate-svg" aria-hidden="true">
          <line x1="4" y1="15" x2="18" y2="15" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
          <line x1="4" y1="33" x2="18" y2="33" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M14 7 C21 16 21 32 14 41" fill="none" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M21 7 C28 16 28 32 21 41 H38 C50 41 59 33 65 24 C59 15 50 7 38 7 Z" fill="rgba(255,255,255,0.03)" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
          <line x1="65" y1="24" x2="76" y2="24" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
        </svg>`;
      case 'XNOR':
        return `<svg viewBox="0 0 80 48" class="gate-svg" aria-hidden="true">
          <line x1="4" y1="15" x2="17" y2="15" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
          <line x1="4" y1="33" x2="17" y2="33" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M13 7 C20 16 20 32 13 41" fill="none" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M20 7 C27 16 27 32 20 41 H35 C47 41 55 33 60 24 C55 15 47 7 35 7 Z" fill="rgba(255,255,255,0.03)" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
          <circle cx="65" cy="24" r="4.2" fill="#1C1C1E" stroke="${stroke}" stroke-width="2.5"/>
          <line x1="69.5" y1="24" x2="77" y2="24" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
        </svg>`;
      case 'NOT':
        return `<svg viewBox="0 0 80 48" class="gate-svg" aria-hidden="true">
          <line x1="6" y1="24" x2="22" y2="24" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M22 9 L55 24 L22 39 Z" fill="rgba(255,255,255,0.03)" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>
          <circle cx="60" cy="24" r="4.2" fill="#1C1C1E" stroke="${stroke}" stroke-width="2.5"/>
          <line x1="64.5" y1="24" x2="75" y2="24" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>
        </svg>`;
      default:
        return '';
    }
  }

  /**
   * Evaluate all nodes and wires cleanly with fixed-point iteration and oscillation guard.
   * @param {Array} nodes
   * @param {Array} wires - { id, fromNodeId, toNodeId, toPin }
   * @param {Object} inputOverrides - optional { [nodeId]: 0 | 1 }
   */
  function evaluateCircuit(nodes, wires, inputOverrides) {
    const nodeMap = new Map();
    const values = new Map();
    const inputPinState = new Map(); // `${nodeId}:${pin}` -> { value, connected }

    for (const node of nodes) {
      nodeMap.set(node.id, node);
      if (node.type === 'INPUT') {
        const val = (inputOverrides && node.id in inputOverrides)
          ? (inputOverrides[node.id] ? 1 : 0)
          : (node.value ? 1 : 0);
        values.set(node.id, val);
      } else {
        values.set(node.id, 0);
      }
    }

    // Map incoming wire per (toNodeId, toPin)
    const incoming = new Map();
    for (const wire of wires) {
      incoming.set(`${wire.toNodeId}:${wire.toPin}`, wire);
    }

    const maxPasses = Math.max(4, nodes.length * 2 + 2);
    let changed = true;
    let pass = 0;

    while (changed && pass < maxPasses) {
      changed = false;
      pass++;
      for (const node of nodes) {
        if (node.type === 'INPUT') continue;
        const def = GATE_DEFS[node.type];
        if (!def) continue;

        const pinVals = [];
        for (let p = 0; p < def.inputs; p++) {
          const w = incoming.get(`${node.id}:${p}`);
          const connected = Boolean(w && nodeMap.has(w.fromNodeId));
          const val = connected ? (values.get(w.fromNodeId) || 0) : 0;
          pinVals.push(val);
          inputPinState.set(`${node.id}:${p}`, { value: val, connected });
        }

        let nextVal = 0;
        if (node.type === 'OUTPUT') {
          nextVal = pinVals[0] || 0;
        } else if (def.inputs === 1) {
          nextVal = def.eval(pinVals[0] || 0);
        } else if (def.inputs === 2) {
          nextVal = def.eval(pinVals[0] || 0, pinVals[1] || 0);
        }

        if (values.get(node.id) !== nextVal) {
          values.set(node.id, nextVal);
          changed = true;
        }
      }
    }

    const wireValues = new Map();
    for (const wire of wires) {
      wireValues.set(wire.id, values.get(wire.fromNodeId) || 0);
    }

    return {
      nodeValues: values,
      wireValues,
      inputPinState,
      oscillating: changed
    };
  }

  /**
   * Order input nodes naturally by label (A, B, C...) then coordinates.
   */
  function sortInputNodes(list) {
    return [...list].sort((a, b) => {
      const la = (a.label || '').trim();
      const lb = (b.label || '').trim();
      if (la && lb && la !== lb) {
        return la.localeCompare(lb, undefined, { numeric: true });
      }
      if (a.y !== b.y) return a.y - b.y;
      return a.x - b.x;
    });
  }

  /**
   * Order output nodes top-to-bottom (y, then x) to match circuit diagram layout
   * (e.g., Sum above Carry in Half Adder).
   */
  function sortOutputNodes(list) {
    return [...list].sort((a, b) => {
      if (Math.abs(a.y - b.y) > 8) return a.y - b.y;
      if (a.x !== b.x) return a.x - b.x;
      return (a.label || '').localeCompare(b.label || '', undefined, { numeric: true });
    });
  }

  /**
   * Generate a readable Boolean expression for a given node.
   */
  function buildExpressionForNode(nodeId, nodeMap, incoming, visiting) {
    const node = nodeMap.get(nodeId);
    if (!node) return '?';
    if (node.type === 'INPUT') {
      return node.label || 'X';
    }
    if (visiting.has(nodeId)) {
      return '[Loop]';
    }
    visiting.add(nodeId);

    const getPinExpr = (pin) => {
      const w = incoming.get(`${nodeId}:${pin}`);
      if (!w || !nodeMap.has(w.fromNodeId)) return '0';
      return buildExpressionForNode(w.fromNodeId, nodeMap, incoming, visiting);
    };

    let expr = '?';
    if (node.type === 'OUTPUT') {
      const w = incoming.get(`${nodeId}:0`);
      expr = (w && nodeMap.has(w.fromNodeId))
        ? buildExpressionForNode(w.fromNodeId, nodeMap, incoming, visiting)
        : '—';
    } else if (node.type === 'NOT') {
      const a = getPinExpr(0);
      const wrap = a.length > 1 && !/^[A-Za-z0-9_]+$/.test(a);
      expr = wrap ? `(${a})'` : `${a}'`;
    } else {
      const a = getPinExpr(0);
      const b = getPinExpr(1);
      const wrapIfComplex = (s) => (/[+·⊕]/.test(s) && !(s.startsWith('(') && s.endsWith(')'))) ? `(${s})` : s;
      const wa = wrapIfComplex(a);
      const wb = wrapIfComplex(b);
      switch (node.type) {
        case 'AND': expr = `${wa} · ${wb}`; break;
        case 'OR': expr = `${a} + ${b}`; break;
        case 'NAND': expr = `(${wa} · ${wb})'`; break;
        case 'NOR': expr = `(${a} + ${b})'`; break;
        case 'XOR': expr = `${wa} ⊕ ${wb}`; break;
        case 'XNOR': expr = `(${wa} ⊕ ${wb})'`; break;
        default: expr = '?';
      }
    }

    visiting.delete(nodeId);
    return expr;
  }

  /**
   * Build Sum-of-Products (SOP) expression from truth table rows for <= 4 inputs.
   */
  function buildSOPFromRows(inputs, rows, outputIdx) {
    if (inputs.length === 0 || inputs.length > 4) return null;
    const minterms = [];
    for (const row of rows) {
      if (row.outputValues[outputIdx] === 1) {
        const terms = row.inputValues.map((v, i) => {
          const name = inputs[i].label || `X${i + 1}`;
          return v === 1 ? name : `${name}'`;
        });
        minterms.push(terms.join('·'));
      }
    }
    if (minterms.length === 0) return '0';
    if (minterms.length === rows.length) return '1';
    return minterms.join(' + ');
  }

  /**
   * Auto-generate complete Truth Table for the current circuit.
   */
  function generateTruthTable(nodes, wires) {
    const inputs = sortInputNodes(nodes.filter((n) => n.type === 'INPUT'));
    const outputs = sortOutputNodes(nodes.filter((n) => n.type === 'OUTPUT'));

    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const incoming = new Map();
    for (const w of wires) {
      incoming.set(`${w.toNodeId}:${w.toPin}`, w);
    }

    const expressions = outputs.map((out) => ({
      id: out.id,
      label: out.label || 'F',
      expr: buildExpressionForNode(out.id, nodeMap, incoming, new Set())
    }));

    if (inputs.length === 0 || outputs.length === 0) {
      return {
        inputs,
        outputs,
        rows: [],
        expressions,
        currentKey: '',
        truncated: false,
        status: inputs.length === 0 ? 'no-inputs' : 'no-outputs'
      };
    }

    const maxInputs = 6;
    const effectiveCount = Math.min(inputs.length, maxInputs);
    const truncated = inputs.length > maxInputs;
    const totalRows = 1 << effectiveCount;
    const rows = [];

    for (let mask = 0; mask < totalRows; mask++) {
      const overrides = {};
      const inputValues = [];
      for (let i = 0; i < inputs.length; i++) {
        let bit = 0;
        if (i < effectiveCount) {
          bit = (mask >> (effectiveCount - 1 - i)) & 1;
        } else {
          bit = inputs[i].value ? 1 : 0;
        }
        overrides[inputs[i].id] = bit;
        inputValues.push(bit);
      }

      const sim = evaluateCircuit(nodes, wires, overrides);
      const outputValues = outputs.map((out) => sim.nodeValues.get(out.id) || 0);
      rows.push({
        inputValues,
        outputValues,
        key: inputValues.join('')
      });
    }

    // Add SOP if <= 4 inputs
    expressions.forEach((item, idx) => {
      item.sop = buildSOPFromRows(inputs, rows, idx);
    });

    const currentKey = inputs.map((inp) => (inp.value ? 1 : 0)).join('');

    return {
      inputs,
      outputs,
      rows,
      expressions,
      currentKey,
      truncated,
      status: 'ok'
    };
  }

  /**
   * Built-in Circuit Presets
   */
  const PRESETS = {
    'half-adder': {
      name: 'Half Adder',
      subtitle: 'Sum = A ⊕ B, Carry = A · B',
      nodes: [
        { id: 'in-a', type: 'INPUT', label: 'A', value: 1, x: 60, y: 110 },
        { id: 'in-b', type: 'INPUT', label: 'B', value: 1, x: 60, y: 250 },
        { id: 'g-xor', type: 'XOR', label: 'XOR', value: 0, x: 270, y: 100 },
        { id: 'g-and', type: 'AND', label: 'AND', value: 0, x: 270, y: 240 },
        { id: 'out-s', type: 'OUTPUT', label: 'S', value: 0, x: 490, y: 110 },
        { id: 'out-c', type: 'OUTPUT', label: 'C', value: 0, x: 490, y: 250 }
      ],
      wires: [
        { id: 'w1', fromNodeId: 'in-a', toNodeId: 'g-xor', toPin: 0 },
        { id: 'w2', fromNodeId: 'in-b', toNodeId: 'g-xor', toPin: 1 },
        { id: 'w3', fromNodeId: 'in-a', toNodeId: 'g-and', toPin: 0 },
        { id: 'w4', fromNodeId: 'in-b', toNodeId: 'g-and', toPin: 1 },
        { id: 'w5', fromNodeId: 'g-xor', toNodeId: 'out-s', toPin: 0 },
        { id: 'w6', fromNodeId: 'g-and', toNodeId: 'out-c', toPin: 0 }
      ]
    },
    'de-morgan': {
      name: "De Morgan's Law",
      subtitle: "Verify (A + B)' = A' · B'",
      nodes: [
        { id: 'in-a', type: 'INPUT', label: 'A', value: 0, x: 50, y: 160 },
        { id: 'in-b', type: 'INPUT', label: 'B', value: 1, x: 50, y: 290 },
        { id: 'g-nor', type: 'NOR', label: 'NOR', value: 0, x: 290, y: 90 },
        { id: 'g-na', type: 'NOT', label: 'NOT', value: 0, x: 220, y: 215 },
        { id: 'g-nb', type: 'NOT', label: 'NOT', value: 0, x: 220, y: 325 },
        { id: 'g-and', type: 'AND', label: 'AND', value: 0, x: 380, y: 270 },
        { id: 'out-lhs', type: 'OUTPUT', label: 'LHS', value: 0, x: 560, y: 100 },
        { id: 'out-rhs', type: 'OUTPUT', label: 'RHS', value: 0, x: 560, y: 280 }
      ],
      wires: [
        { id: 'w1', fromNodeId: 'in-a', toNodeId: 'g-nor', toPin: 0 },
        { id: 'w2', fromNodeId: 'in-b', toNodeId: 'g-nor', toPin: 1 },
        { id: 'w3', fromNodeId: 'g-nor', toNodeId: 'out-lhs', toPin: 0 },
        { id: 'w4', fromNodeId: 'in-a', toNodeId: 'g-na', toPin: 0 },
        { id: 'w5', fromNodeId: 'in-b', toNodeId: 'g-nb', toPin: 0 },
        { id: 'w6', fromNodeId: 'g-na', toNodeId: 'g-and', toPin: 0 },
        { id: 'w7', fromNodeId: 'g-nb', toNodeId: 'g-and', toPin: 1 },
        { id: 'w8', fromNodeId: 'g-and', toNodeId: 'out-rhs', toPin: 0 }
      ]
    },
    'nand-xor': {
      name: 'XOR via NANDs',
      subtitle: 'Universal gate construction (4 NANDs)',
      nodes: [
        { id: 'in-a', type: 'INPUT', label: 'A', value: 1, x: 40, y: 110 },
        { id: 'in-b', type: 'INPUT', label: 'B', value: 0, x: 40, y: 270 },
        { id: 'n1', type: 'NAND', label: 'NAND', value: 0, x: 200, y: 185 },
        { id: 'n2', type: 'NAND', label: 'NAND', value: 0, x: 365, y: 95 },
        { id: 'n3', type: 'NAND', label: 'NAND', value: 0, x: 365, y: 275 },
        { id: 'n4', type: 'NAND', label: 'NAND', value: 0, x: 530, y: 185 },
        { id: 'out-f', type: 'OUTPUT', label: 'F', value: 0, x: 695, y: 195 }
      ],
      wires: [
        { id: 'w1', fromNodeId: 'in-a', toNodeId: 'n1', toPin: 0 },
        { id: 'w2', fromNodeId: 'in-b', toNodeId: 'n1', toPin: 1 },
        { id: 'w3', fromNodeId: 'in-a', toNodeId: 'n2', toPin: 0 },
        { id: 'w4', fromNodeId: 'n1', toNodeId: 'n2', toPin: 1 },
        { id: 'w5', fromNodeId: 'n1', toNodeId: 'n3', toPin: 0 },
        { id: 'w6', fromNodeId: 'in-b', toNodeId: 'n3', toPin: 1 },
        { id: 'w7', fromNodeId: 'n2', toNodeId: 'n4', toPin: 0 },
        { id: 'w8', fromNodeId: 'n3', toNodeId: 'n4', toPin: 1 },
        { id: 'w9', fromNodeId: 'n4', toNodeId: 'out-f', toPin: 0 }
      ]
    },
    'majority': {
      name: '3-Input Majority',
      subtitle: 'F = (A · B) + (C · (A + B))',
      nodes: [
        { id: 'in-a', type: 'INPUT', label: 'A', value: 1, x: 45, y: 70 },
        { id: 'in-b', type: 'INPUT', label: 'B', value: 1, x: 45, y: 195 },
        { id: 'in-c', type: 'INPUT', label: 'C', value: 0, x: 45, y: 320 },
        { id: 'g-ab', type: 'AND', label: 'AND', value: 0, x: 240, y: 80 },
        { id: 'g-aob', type: 'OR', label: 'OR', value: 0, x: 240, y: 205 },
        { id: 'g-c', type: 'AND', label: 'AND', value: 0, x: 410, y: 265 },
        { id: 'g-out', type: 'OR', label: 'OR', value: 0, x: 565, y: 165 },
        { id: 'out-f', type: 'OUTPUT', label: 'F', value: 0, x: 720, y: 175 }
      ],
      wires: [
        { id: 'w1', fromNodeId: 'in-a', toNodeId: 'g-ab', toPin: 0 },
        { id: 'w2', fromNodeId: 'in-b', toNodeId: 'g-ab', toPin: 1 },
        { id: 'w3', fromNodeId: 'in-a', toNodeId: 'g-aob', toPin: 0 },
        { id: 'w4', fromNodeId: 'in-b', toNodeId: 'g-aob', toPin: 1 },
        { id: 'w5', fromNodeId: 'g-aob', toNodeId: 'g-c', toPin: 0 },
        { id: 'w6', fromNodeId: 'in-c', toNodeId: 'g-c', toPin: 1 },
        { id: 'w7', fromNodeId: 'g-ab', toNodeId: 'g-out', toPin: 0 },
        { id: 'w8', fromNodeId: 'g-c', toNodeId: 'g-out', toPin: 1 },
        { id: 'w9', fromNodeId: 'g-out', toNodeId: 'out-f', toPin: 0 }
      ]
    },
    'starter': {
      name: 'Blank Starter',
      subtitle: 'A, B inputs & F output ready to wire',
      nodes: [
        { id: 'in-a', type: 'INPUT', label: 'A', value: 1, x: 70, y: 120 },
        { id: 'in-b', type: 'INPUT', label: 'B', value: 0, x: 70, y: 250 },
        { id: 'out-f', type: 'OUTPUT', label: 'F', value: 0, x: 480, y: 185 }
      ],
      wires: []
    }
  };

  function clonePreset(key) {
    const p = PRESETS[key] || PRESETS['half-adder'];
    return {
      name: p.name,
      subtitle: p.subtitle,
      nodes: p.nodes.map((n) => ({ ...n })),
      wires: p.wires.map((w) => ({ ...w }))
    };
  }

  global.LogicEngine = {
    GATE_DEFS,
    PRESETS,
    getGateSymbolSVG,
    evaluateCircuit,
    generateTruthTable,
    clonePreset
  };
})(window);
