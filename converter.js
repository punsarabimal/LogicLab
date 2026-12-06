/**
 * LogicLab — Real-Time Number System Converter & Step-by-Step Breakdown Engine
 * Supports Binary (2), Octal (8), Decimal (10), Hexadecimal (16) with BigInt integers + fractional support.
 */

(function (global) {
  'use strict';

  const BASE_META = {
    2: { base: 2, name: 'Binary', short: 'BIN', sub: '2', pattern: /^[01]+(\.[01]+)?$/, allowedDesc: '0 and 1' },
    8: { base: 8, name: 'Octal', short: 'OCT', sub: '8', pattern: /^[0-7]+(\.[0-7]+)?$/, allowedDesc: '0–7' },
    10: { base: 10, name: 'Decimal', short: 'DEC', sub: '10', pattern: /^[0-9]+(\.[0-9]+)?$/, allowedDesc: '0–9' },
    16: { base: 16, name: 'Hexadecimal', short: 'HEX', sub: '16', pattern: /^[0-9A-Fa-f]+(\.[0-9A-Fa-f]+)?$/, allowedDesc: '0–9 and A–F' }
  };

  const HEX_DIGITS = '0123456789ABCDEF';

  function sanitizeInput(raw) {
    return String(raw || '').trim().replace(/\s+/g, '').toUpperCase();
  }

  function validateInput(raw, base) {
    const clean = sanitizeInput(raw);
    if (!clean) return { valid: false, empty: true, clean: '', error: '' };
    const meta = BASE_META[base];
    if (!meta) return { valid: false, empty: false, clean, error: 'Unsupported base' };
    if (!meta.pattern.test(clean)) {
      return {
        valid: false,
        empty: false,
        clean,
        error: `Invalid ${meta.name} number. Allowed digits: ${meta.allowedDesc} (and optional decimal point).`
      };
    }
    return { valid: true, empty: false, clean, error: '' };
  }

  /**
   * Parse an integer string in a given base (2, 8, 10, 16) into a BigInt.
   */
  function parseIntegerToBigInt(intStr, base) {
    const b = BigInt(base);
    let acc = 0n;
    for (const ch of intStr) {
      const d = BigInt(HEX_DIGITS.indexOf(ch));
      acc = acc * b + d;
    }
    return acc;
  }

  /**
   * Convert a BigInt >= 0 to string in target base.
   */
  function bigIntToBase(num, base) {
    if (num === 0n) return '0';
    const b = BigInt(base);
    let n = num;
    let out = '';
    while (n > 0n) {
      const rem = Number(n % b);
      out = HEX_DIGITS[rem] + out;
      n = n / b;
    }
    return out;
  }

  /**
   * Convert fractional string in fromBase to exact float
   */
  function parseFractionToFloat(fracStr, fromBase) {
    if (!fracStr) return 0;
    let val = 0;
    let weight = 1 / fromBase;
    for (const ch of fracStr) {
      val += HEX_DIGITS.indexOf(ch) * weight;
      weight /= fromBase;
    }
    return val;
  }

  function floatFractionToBase(fracVal, toBase, maxDigits = 8) {
    if (!fracVal || fracVal === 0) return { str: '', steps: [] };
    let f = fracVal;
    let out = '';
    const steps = [];
    for (let i = 0; i < maxDigits && f > 1e-12; i++) {
      const product = f * toBase;
      const intPart = Math.floor(product + 1e-12);
      const nextF = Math.max(0, product - intPart);
      steps.push({
        before: Number(f.toFixed(6)),
        base: toBase,
        product: Number(product.toFixed(6)),
        digit: HEX_DIGITS[intPart],
        digitVal: intPart
      });
      out += HEX_DIGITS[intPart];
      f = nextF;
    }
    // Trim trailing zeros if any
    out = out.replace(/0+$/, '');
    return { str: out, steps };
  }

  /**
   * Convert a valid input string in fromBase into all 4 bases.
   */
  function convertAll(raw, fromBase) {
    const check = validateInput(raw, fromBase);
    if (!check.valid) return check;

    const [intPartRaw, fracPartRaw = ''] = check.clean.split('.');
    const intBig = parseIntegerToBigInt(intPartRaw || '0', fromBase);
    const fracFloat = parseFractionToFloat(fracPartRaw, fromBase);

    const results = {};
    for (const targetBase of [2, 8, 10, 16]) {
      const intOut = bigIntToBase(intBig, targetBase);
      let fracOut = '';
      if (fracPartRaw) {
        if (targetBase === fromBase) {
          fracOut = fracPartRaw.replace(/0+$/, '');
        } else if (targetBase === 10) {
          fracOut = fracFloat.toFixed(10).replace(/^0\./, '').replace(/0+$/, '');
        } else {
          fracOut = floatFractionToBase(fracFloat, targetBase, 8).str;
        }
      }
      results[targetBase] = fracOut ? `${intOut}.${fracOut}` : intOut;
    }

    return {
      valid: true,
      empty: false,
      clean: check.clean,
      fromBase,
      intPartRaw,
      fracPartRaw,
      intBig,
      fracFloat,
      results
    };
  }

  /**
   * Generate step-by-step Decimal -> targetBase breakdown (Repeated Division + Optional Multiplication)
   */
  function buildFromDecimalSteps(intBig, fracFloat, targetBase) {
    const b = BigInt(targetBase);
    const divRows = [];
    if (intBig === 0n) {
      divRows.push({ dividend: '0', divisor: targetBase, quotient: '0', remainder: 0, digit: '0' });
    } else {
      let n = intBig;
      while (n > 0n) {
        const q = n / b;
        const r = Number(n % b);
        divRows.push({
          dividend: n.toString(),
          divisor: targetBase,
          quotient: q.toString(),
          remainder: r,
          digit: HEX_DIGITS[r]
        });
        n = q;
      }
    }

    const intResult = divRows.map((r) => r.digit).reverse().join('');
    const fracCalc = fracFloat > 0 ? floatFractionToBase(fracFloat, targetBase, 8) : { str: '', steps: [] };

    return {
      kind: 'repeated-division',
      targetBase,
      targetName: BASE_META[targetBase].name,
      divRows,
      intResult,
      fracSteps: fracCalc.steps,
      fracResult: fracCalc.str,
      finalResult: fracCalc.str ? `${intResult}.${fracCalc.str}` : intResult
    };
  }

  /**
   * Generate step-by-step SourceBase -> Decimal breakdown (Positional Weight Expansion)
   */
  function buildToDecimalSteps(intPartRaw, fracPartRaw, fromBase) {
    const terms = [];
    const len = intPartRaw.length;
    let totalInt = 0n;
    const bBig = BigInt(fromBase);

    for (let i = 0; i < len; i++) {
      const ch = intPartRaw[i];
      const digitVal = HEX_DIGITS.indexOf(ch);
      const power = len - 1 - i;
      const weight = bBig ** BigInt(power);
      const contrib = BigInt(digitVal) * weight;
      totalInt += contrib;
      terms.push({
        digitChar: ch,
        digitVal,
        power,
        weightStr: weight.toString(),
        contribStr: contrib.toString(),
        isFraction: false
      });
    }

    let totalFrac = 0;
    for (let j = 0; j < fracPartRaw.length; j++) {
      const ch = fracPartRaw[j];
      const digitVal = HEX_DIGITS.indexOf(ch);
      const power = -(j + 1);
      const weight = Math.pow(fromBase, power);
      const contrib = digitVal * weight;
      totalFrac += contrib;
      terms.push({
        digitChar: ch,
        digitVal,
        power,
        weightStr: `1/${Math.pow(fromBase, j + 1)}`,
        contribStr: Number(contrib.toFixed(6)).toString(),
        isFraction: true
      });
    }

    const fracStr = totalFrac > 0 ? totalFrac.toFixed(10).replace(/^0\./, '').replace(/0+$/, '') : '';
    const finalResult = fracStr ? `${totalInt.toString()}.${fracStr}` : totalInt.toString();

    return {
      kind: 'positional-expansion',
      fromBase,
      fromName: BASE_META[fromBase].name,
      terms,
      finalResult
    };
  }

  /**
   * Generate 3-bit (Octal) or 4-bit (Hex) Binary Grouping steps
   */
  function buildBinaryGroupingSteps(binStr, targetBase) {
    const groupSize = targetBase === 8 ? 3 : 4;
    const [intRaw, fracRaw = ''] = binStr.split('.');

    const padLen = (groupSize - (intRaw.length % groupSize)) % groupSize;
    const paddedInt = '0'.repeat(padLen) + intRaw;
    const intGroups = [];
    for (let i = 0; i < paddedInt.length; i += groupSize) {
      const bits = paddedInt.slice(i, i + groupSize);
      const val = parseInt(bits, 2);
      intGroups.push({ bits, digit: HEX_DIGITS[val], val });
    }

    const fracGroups = [];
    if (fracRaw) {
      const fPad = (groupSize - (fracRaw.length % groupSize)) % groupSize;
      const paddedFrac = fracRaw + '0'.repeat(fPad);
      for (let i = 0; i < paddedFrac.length; i += groupSize) {
        const bits = paddedFrac.slice(i, i + groupSize);
        const val = parseInt(bits, 2);
        fracGroups.push({ bits, digit: HEX_DIGITS[val], val });
      }
    }

    const intOut = intGroups.map((g) => g.digit).join('').replace(/^0+(?=\d|[A-F])/, '') || '0';
    const fracOut = fracGroups.map((g) => g.digit).join('').replace(/0+$/, '');

    return {
      kind: 'binary-grouping',
      direction: 'bin-to-group',
      groupSize,
      targetBase,
      targetName: BASE_META[targetBase].name,
      padLeftCount: padLen,
      intGroups,
      fracGroups,
      finalResult: fracOut ? `${intOut}.${fracOut}` : intOut
    };
  }

  /**
   * Generate Octal/Hex -> Binary expansion (each digit -> 3 or 4 bits)
   */
  function buildExpandToBinarySteps(srcStr, fromBase) {
    const groupSize = fromBase === 8 ? 3 : 4;
    const [intRaw, fracRaw = ''] = srcStr.split('.');

    const intGroups = [...intRaw].map((ch) => {
      const val = HEX_DIGITS.indexOf(ch);
      return { digit: ch, val, bits: val.toString(2).padStart(groupSize, '0') };
    });

    const fracGroups = [...fracRaw].map((ch) => {
      const val = HEX_DIGITS.indexOf(ch);
      return { digit: ch, val, bits: val.toString(2).padStart(groupSize, '0') };
    });

    const intOut = intGroups.map((g) => g.bits).join('').replace(/^0+(?=[01])/, '') || '0';
    const fracOut = fracGroups.map((g) => g.bits).join('').replace(/0+$/, '');

    return {
      kind: 'binary-grouping',
      direction: 'group-to-bin',
      groupSize,
      fromBase,
      fromName: BASE_META[fromBase].name,
      intGroups,
      fracGroups,
      finalResult: fracOut ? `${intOut}.${fracOut}` : intOut
    };
  }

  /**
   * Build complete step-by-step explanation cards for a conversion from fromBase -> toBase.
   */
  function buildStepBreakdown(conversion, toBase) {
    if (!conversion || !conversion.valid) return [];
    const { fromBase, clean, intPartRaw, fracPartRaw, intBig, fracFloat, results } = conversion;

    if (fromBase === toBase) {
      return [{
        kind: 'identity',
        title: `Same Base (${BASE_META[fromBase].name})`,
        summary: `${clean} in Base ${fromBase} remains ${results[toBase]}.`
      }];
    }

    // 1. Decimal -> Bin/Oct/Hex
    if (fromBase === 10) {
      return [buildFromDecimalSteps(intBig, fracFloat, toBase)];
    }

    // 2. Bin/Oct/Hex -> Decimal
    if (toBase === 10) {
      return [buildToDecimalSteps(intPartRaw, fracPartRaw, fromBase)];
    }

    // 3. Binary -> Octal or Hex (Direct 3-bit / 4-bit grouping)
    if (fromBase === 2 && (toBase === 8 || toBase === 16)) {
      return [buildBinaryGroupingSteps(clean, toBase)];
    }

    // 4. Octal or Hex -> Binary (Direct 3-bit / 4-bit expansion)
    if ((fromBase === 8 || fromBase === 16) && toBase === 2) {
      return [buildExpandToBinarySteps(clean, fromBase)];
    }

    // 5. Octal <-> Hex (2-step method via Binary grouping)
    if ((fromBase === 8 && toBase === 16) || (fromBase === 16 && toBase === 8)) {
      const step1 = buildExpandToBinarySteps(clean, fromBase);
      const step2 = buildBinaryGroupingSteps(results[2], toBase);
      return [step1, step2];
    }

    return [];
  }

  /**
   * Format grouped binary string for display readability (e.g. 1111 1111)
   */
  function formatBinaryGrouped(binStr) {
    const [intP, fracP] = String(binStr).split('.');
    const padded = intP.replace(/\B(?=(\d{4})+(?!\d))/g, ' ');
    return fracP ? `${padded}.${fracP}` : padded;
  }

  global.NumberConverter = {
    BASE_META,
    validateInput,
    convertAll,
    buildStepBreakdown,
    formatBinaryGrouped
  };
})(window);
