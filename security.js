(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PaydayPathSecurity = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const FREQUENCIES = ['Weekly', 'Biweekly', 'Twice monthly', 'Monthly', 'Irregular'];
  const ACCOUNT_KINDS = ['Secured card', 'Credit card', 'Credit-builder loan', 'Other installment loan'];
  const COLLECTIONS = ['transactions', 'bills', 'goals', 'credit', 'scoreNotes', 'creditPayments'];

  function isRecord(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function isCanonicalUuidV4(value) {
    return typeof value === 'string' && UUID_V4.test(value);
  }

  function generateUuidV4(usedIds, cryptoProvider) {
    const used = usedIds instanceof Set ? usedIds : new Set();
    const provider = arguments.length >= 2
      ? cryptoProvider
      : (typeof globalThis !== 'undefined' ? globalThis.crypto : null);

    if (!provider || (typeof provider.randomUUID !== 'function' && typeof provider.getRandomValues !== 'function')) {
      throw new Error('Secure UUID generation is unavailable; import or record creation was stopped.');
    }

    for (let attempt = 0; attempt < 10; attempt += 1) {
      let candidate;
      if (typeof provider.randomUUID === 'function') {
        candidate = provider.randomUUID();
      } else {
        const bytes = new Uint8Array(16);
        provider.getRandomValues(bytes);
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        const hex = Array.from(bytes, function (byte) {
          return byte.toString(16).padStart(2, '0');
        }).join('');
        candidate = [
          hex.slice(0, 8),
          hex.slice(8, 12),
          hex.slice(12, 16),
          hex.slice(16, 20),
          hex.slice(20)
        ].join('-');
      }

      if (typeof candidate === 'string') candidate = candidate.toLowerCase();
      if (isCanonicalUuidV4(candidate) && !used.has(candidate)) return candidate;
    }

    throw new Error('Secure UUID generation did not produce a unique canonical UUID v4.');
  }

  function createRecordId(records) {
    const used = records instanceof Set
      ? new Set(records)
      : new Set((Array.isArray(records) ? records : []).map(function (record) {
          return record && record.id;
        }).filter(Boolean));
    return generateUuidV4(used);
  }

  function isNumericValue(value) {
    return (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) &&
      Number.isFinite(Number(value));
  }

  function isNonNegativeNumber(value) {
    return isNumericValue(value) && Number(value) >= 0;
  }

  function isPositiveNumber(value) {
    return isNumericValue(value) && Number(value) > 0;
  }

  function isValidDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(value + 'T00:00:00.000Z');
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }

  function validName(value, max) {
    return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
  }

  function validTransaction(record) {
    return isRecord(record) &&
      validName(record.name, 60) &&
      ['Income', 'Expense'].includes(record.type) &&
      isPositiveNumber(record.amount) &&
      isValidDate(record.date) &&
      (record.category === undefined || typeof record.category === 'string');
  }

  function validBill(record) {
    return isRecord(record) &&
      validName(record.name, 60) &&
      isPositiveNumber(record.amount) &&
      isValidDate(record.date) &&
      (record.paid === undefined || typeof record.paid === 'boolean');
  }

  function validGoal(record) {
    return isRecord(record) &&
      validName(record.name, 50) &&
      isPositiveNumber(record.target) &&
      (record.saved === undefined || isNonNegativeNumber(record.saved));
  }

  function validCredit(record) {
    return isRecord(record) &&
      validName(record.name, 50) &&
      isNonNegativeNumber(record.balance) &&
      (record.limit === undefined || isNonNegativeNumber(record.limit)) &&
      (record.kind === undefined || ACCOUNT_KINDS.includes(record.kind)) &&
      (record.due === undefined || record.due === '' || isValidDate(record.due)) &&
      (record.paid === undefined || typeof record.paid === 'boolean');
  }

  function validScoreNote(record) {
    return isRecord(record) && Number.isInteger(Number(record.score)) && Number(record.score) >= 300 && Number(record.score) <= 850 && Number.isInteger(Number(record.target)) && Number(record.target) >= 300 && Number(record.target) <= 850 && isValidDate(record.date);
  }

  function validCreditPayment(record) {
    return isRecord(record) && validName(record.accountName, 50) && isPositiveNumber(record.amount) && isValidDate(record.date) && ['Paid', 'Scheduled', 'Missed'].includes(record.status) && (record.note === undefined || (typeof record.note === 'string' && record.note.length <= 120));
  }

  function validateBackupStructure(raw) {
    if (!isRecord(raw)) throw new Error('Backup data must be a JSON object.');

    const recognized = ['income', 'frequency', 'alloc', 'transactions', 'bills', 'goals', 'credit', 'scoreNotes', 'creditPayments', 'habits'];
    if (!recognized.some(function (key) { return Object.prototype.hasOwnProperty.call(raw, key); })) {
      throw new Error('Backup does not contain a recognized Payday Path data field.');
    }

    if (raw.income !== undefined && !isNonNegativeNumber(raw.income)) {
      throw new Error('Backup income is invalid.');
    }
    if (raw.frequency !== undefined && !FREQUENCIES.includes(raw.frequency)) {
      throw new Error('Backup pay frequency is invalid.');
    }
    if (raw.alloc !== undefined) {
      if (!isRecord(raw.alloc)) throw new Error('Backup allocation data is invalid.');
      ['bills', 'essentials', 'savings'].forEach(function (key) {
        if (raw.alloc[key] !== undefined && !isNonNegativeNumber(raw.alloc[key])) {
          throw new Error('Backup allocation amount is invalid.');
        }
      });
    }

    const validators = {
      transactions: validTransaction,
      bills: validBill,
      goals: validGoal,
      credit: validCredit,
      scoreNotes: validScoreNote,
      creditPayments: validCreditPayment
    };
    COLLECTIONS.forEach(function (key) {
      if (raw[key] === undefined) return;
      if (!Array.isArray(raw[key]) || !raw[key].every(validators[key])) {
        throw new Error('Backup ' + key + ' collection is invalid.');
      }
    });

    if (raw.habits !== undefined &&
      (!Array.isArray(raw.habits) || raw.habits.length > 4 ||
       !raw.habits.every(function (value) { return typeof value === 'boolean'; }))) {
      throw new Error('Backup habits checklist is invalid.');
    }

    return true;
  }

  function cloneData(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function freshData() {
    return {
      income: 4000,
      frequency: 'Monthly',
      alloc: { bills: 1800, essentials: 650, savings: 300 },
      transactions: [],
      bills: [],
      goals: [{
        id: generateUuidV4(new Set()),
        name: 'Emergency Fund',
        target: 2000,
        saved: 500
      }],
      credit: [],
      scoreNotes: [],
      creditPayments: [],
      habits: [false, false, false, false]
    };
  }

  function numberOr(value, fallback) {
    return isNonNegativeNumber(value) ? Number(value) : fallback;
  }

  function textValue(value, max) {
    return typeof value === 'string' ? value.slice(0, max) : '';
  }

  function assignId(record, usedIds, regenerateIds) {
    let id = record.id;
    if (regenerateIds || !isCanonicalUuidV4(id) || usedIds.has(id)) {
      id = generateUuidV4(usedIds);
    }
    usedIds.add(id);
    return id;
  }

  function normalizeData(raw, options) {
    const settings = options || {};
    const regenerateIds = settings.regenerateIds === true;
    const data = freshData();
    if (!isRecord(raw)) return data;

    data.income = numberOr(raw.income, data.income);
    data.frequency = FREQUENCIES.includes(raw.frequency) ? raw.frequency : data.frequency;

    if (isRecord(raw.alloc)) {
      data.alloc = {
        bills: numberOr(raw.alloc.bills, data.alloc.bills),
        essentials: numberOr(raw.alloc.essentials, data.alloc.essentials),
        savings: numberOr(raw.alloc.savings, data.alloc.savings)
      };
    }

    const normalizers = {
      transactions: function (record, id) {
        return {
          id: id,
          name: textValue(record.name, 60),
          type: record.type,
          amount: Number(record.amount),
          category: textValue(record.category, 40),
          date: record.date
        };
      },
      bills: function (record, id) {
        return {
          id: id,
          name: textValue(record.name, 60),
          amount: Number(record.amount),
          date: record.date,
          paid: record.paid === true
        };
      },
      goals: function (record, id) {
        return {
          id: id,
          name: textValue(record.name, 50),
          target: Number(record.target),
          saved: numberOr(record.saved, 0)
        };
      },
      credit: function (record, id) {
        return {
          id: id,
          name: textValue(record.name, 50),
          kind: ACCOUNT_KINDS.includes(record.kind) ? record.kind : 'Other installment loan',
          balance: Number(record.balance),
          limit: numberOr(record.limit, 0),
          due: isValidDate(record.due) ? record.due : '',
          paid: record.paid === true
        };
      },
      scoreNotes: function (record, id) {
        return { id: id, score: Number(record.score), target: Number(record.target), date: record.date };
      },
      creditPayments: function (record, id) {
        return { id: id, accountName: textValue(record.accountName, 50), amount: Number(record.amount), date: record.date, status: record.status, note: textValue(record.note, 120) };
      }
    };
    const validators = {
      transactions: validTransaction,
      bills: validBill,
      goals: validGoal,
      credit: validCredit,
      scoreNotes: validScoreNote,
      creditPayments: validCreditPayment
    };

    COLLECTIONS.forEach(function (key) {
      if (!Array.isArray(raw[key])) return;
      const usedIds = new Set();
      data[key] = raw[key].filter(validators[key]).map(function (record) {
        return normalizers[key](record, assignId(record, usedIds, regenerateIds));
      });
    });

    if (Array.isArray(raw.habits)) {
      data.habits = [0, 1, 2, 3].map(function (index) {
        return raw.habits[index] === true;
      });
    }

    return data;
  }

  function parseBackupText(text) {
    const parsed = JSON.parse(text);
    let raw = parsed;

    if (isRecord(parsed) &&
      (Object.prototype.hasOwnProperty.call(parsed, 'format') ||
       Object.prototype.hasOwnProperty.call(parsed, 'version'))) {
      if (parsed.format !== 'payday-path-backup' || parsed.version !== 1 ||
          !Object.prototype.hasOwnProperty.call(parsed, 'data')) {
        throw new Error('Unsupported or invalid Payday Path backup version.');
      }
      raw = parsed.data;
    }

    validateBackupStructure(raw);
    return normalizeData(raw, { regenerateIds: true });
  }

  function persistData(storage, key, nextData, previousData) {
    try {
      storage.setItem(key, JSON.stringify(nextData));
      return { ok: true, data: nextData, error: null };
    } catch (error) {
      return { ok: false, data: cloneData(previousData), error: error };
    }
  }

  function removeRecordById(records, id) {
    return records.filter(function (record) {
      return record && record.id !== id;
    });
  }

  function escapeHtmlText(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });
  }

  function escapeHtmlAttribute(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character];
    });
  }

  return {
    ACCOUNT_KINDS: ACCOUNT_KINDS.slice(),
    COLLECTIONS: COLLECTIONS.slice(),
    createRecordId: createRecordId,
    escapeHtmlAttribute: escapeHtmlAttribute,
    escapeHtmlText: escapeHtmlText,
    freshData: freshData,
    generateUuidV4: generateUuidV4,
    isCanonicalUuidV4: isCanonicalUuidV4,
    normalizeData: normalizeData,
    parseBackupText: parseBackupText,
    persistData: persistData,
    removeRecordById: removeRecordById,
    validateBackupStructure: validateBackupStructure,
    cloneData: cloneData
  };
});
