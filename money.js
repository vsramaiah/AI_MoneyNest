(function (root) {
  function parseMoneyInput(value) {
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) throw new TypeError('Invalid money amount');
      return value;
    }
    if (typeof value !== 'string' || !value.trim()) throw new TypeError('Invalid money amount');
    const input = value.trim();
    const grouped = /^-?\d{1,2}(?:,\d{2})*,\d{3}(?:\.\d*)?$/.test(input);
    const plain = /^-?\d+(?:\.\d*)?$/.test(input);
    if (!grouped && !plain) throw new TypeError('Invalid money amount');
    const number = Number(input.replace(/,/g, ''));
    if (!Number.isFinite(number)) throw new TypeError('Invalid money amount');
    return number;
  }

  function formatMoneyInput(value) {
    const input = String(value ?? '').replace(/,/g, '').replace(/[^\d.\-]/g, '');
    const negative = input.startsWith('-');
    const unsigned = input.replace(/-/g, '');
    const decimalIndex = unsigned.indexOf('.');
    const whole = (decimalIndex < 0 ? unsigned : unsigned.slice(0, decimalIndex)).replace(/\D/g, '');
    const fraction = decimalIndex < 0 ? null : unsigned.slice(decimalIndex + 1).replace(/\D/g, '');
    const groupedWhole = whole.length > 3
      ? `${whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${whole.slice(-3)}`
      : whole;
    return `${negative ? '-' : ''}${groupedWhole}${fraction === null ? '' : `.${fraction}`}`;
  }

  function toPaise(rupees) {
    const number = parseMoneyInput(rupees);
    let paise;
    if (typeof rupees === 'string') {
      const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(rupees.trim().replace(/,/g, ''));
      if (!match) throw new TypeError('Money strings may contain at most two decimal places');
      const absolute = BigInt(match[2]) * 100n + BigInt((match[3] || '').padEnd(2, '0') || '0');
      const signed = match[1] ? -absolute : absolute;
      if (signed > BigInt(Number.MAX_SAFE_INTEGER) || signed < BigInt(Number.MIN_SAFE_INTEGER)) throw new RangeError('Money amount is outside the safe range');
      paise = Number(signed);
    } else {
      paise = Math.round(number * 100);
    }
    if (!Number.isSafeInteger(paise)) throw new RangeError('Money amount is outside the safe range');
    return paise;
  }

  function fromPaise(paise) {
    if (!Number.isSafeInteger(paise)) throw new TypeError('Money must be an integer number of paise');
    return paise / 100;
  }

  function decimalPaise(paise) {
    if (!Number.isSafeInteger(paise)) throw new TypeError('Money must be an integer number of paise');
    const absolute = BigInt(Math.abs(paise));
    return (paise < 0 ? '-' : '') + (absolute / 100n).toString() + '.' + (absolute % 100n).toString().padStart(2, '0');
  }

  function transferEffect(transfer) {
    if (transfer?.kind === 'own') return 0;
    const direction = String(transfer?.direction || '').trim().toLowerCase();
    return direction === 'receive' ? 1 : direction === 'sent' ? -1 : 0;
  }

  function formatMoney(paise) {
    if (!Number.isSafeInteger(paise)) throw new TypeError('Money must be an integer number of paise');
    const absolute = BigInt(Math.abs(paise));
    const whole = (absolute / 100n).toLocaleString('en-IN');
    const fraction = absolute % 100n;
    return (paise < 0 ? '−' : '') + '₹' + whole + (fraction ? '.' + fraction.toString().padStart(2, '0') : '');
  }

  function formatMoneyCompact(paise) {
    const value = fromPaise(paise);
    const amount = Math.abs(value);
    const sign = value < 0 ? '−' : '';
    if (amount >= 99500) return sign + '₹' + (amount / 100000).toFixed(1).replace(/\.0$/, '') + 'L';
    if (amount >= 10000) return sign + '₹' + Math.round(amount / 1000) + 'k';
    if (amount >= 1000) return sign + '₹' + (amount / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
    return formatMoney(paise);
  }

  function formatCompactAmount(amount) {
    const value = Number(amount);
    if (!Number.isFinite(value)) throw new TypeError('Invalid amount');
    const absolute = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    const units = [{ value: 1000, suffix: 'K' }, { value: 1000000, suffix: 'M' }, { value: 1000000000, suffix: 'B' }, { value: 1000000000000, suffix: 'T' }];
    let unitIndex = -1;
    for (let index = units.length - 1; index >= 0; index--) {
      if (absolute >= units[index].value) {
        unitIndex = index;
        break;
      }
    }
    if (unitIndex >= 0) {
      let rounded = Math.floor(absolute / units[unitIndex].value * 10 + 0.5) / 10;
      if (rounded >= 1000 && unitIndex < units.length - 1) {
        unitIndex++;
        rounded = Math.floor(absolute / units[unitIndex].value * 10 + 0.5) / 10;
      }
      return `${sign}${rounded.toFixed(1).replace(/\.0$/, '')}${units[unitIndex].suffix}`;
    }
    return `${sign}${absolute.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  }

  function formatCalendarAmount(paise, type = 'neutral') {
    if (!Number.isSafeInteger(paise)) throw new TypeError('Money must be an integer number of paise');
    const sign = type === 'expense' ? '−' : type === 'income' ? '+' : '';
    return sign + '₹' + formatCompactAmount(Math.abs(fromPaise(paise)));
  }

  function migrateMoneyState(source, supportedSchema = root?.MoneyNestLocalStore?.SUPPORTED_SCHEMA) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) throw new TypeError('Invalid state');
    const version = source.schemaVersion ?? source.schema ?? 4;
    if (source.schema !== undefined && source.schemaVersion !== undefined && source.schema !== source.schemaVersion) throw new RangeError('Conflicting state formats');
    if (!Number.isInteger(supportedSchema) || !Number.isInteger(version) || version < 1 || version > supportedSchema) throw new RangeError('Unsupported state format');
    const convert = value => {
      if (version < 5) return toPaise(value);
      if (!Number.isSafeInteger(value)) throw new TypeError('Invalid paise amount');
      return value;
    };
    const convertRecord = (record, kind) => {
      const result = { ...record };
      const field = kind === 'purchase' ? 'total' : 'amount';
      if (result[field] !== undefined) result[field] = convert(result[field]);
      if (kind === 'purchase') {
        if (Array.isArray(result.items)) result.items = result.items.map(item => ({ ...item, ...(item.price === undefined || item.price === '' ? {} : { price: convert(item.price) }) }));
        if (result.entryDetails && result.entryDetails.price !== undefined && result.entryDetails.price !== '') result.entryDetails = { ...result.entryDetails, price: convert(result.entryDetails.price) };
      }
      if (kind === 'transfer') {
        result.kind = version < 5 ? 'person' : result.kind ?? 'person';
        if (!['person', 'own'].includes(result.kind)) throw new TypeError('Invalid transfer kind');
      }
      return result;
    };
    const convertMap = map => Object.fromEntries(Object.entries(map || {}).map(([key, value]) => [key, convert(value)]));
    const result = { ...source, schema: Math.max(5, version) };
    for (const [field, kind] of [['purchases', 'purchase'], ['expenses', 'expense'], ['incomes', 'income'], ['transfers', 'transfer']]) {
      if (Array.isArray(source[field])) result[field] = source[field].map(record => convertRecord(record, kind));
    }
    if (source.monthlyBudgets) result.monthlyBudgets = convertMap(source.monthlyBudgets);
    if (source.catBudgetsByMonth) result.catBudgetsByMonth = Object.fromEntries(Object.entries(source.catBudgetsByMonth).map(([key, map]) => [key, convertMap(map)]));
    if (source.budget !== undefined) result.budget = convert(source.budget);
    if (source.catBudgets) result.catBudgets = convertMap(source.catBudgets);
    if (Array.isArray(source.reminders)) result.reminders = source.reminders.map(reminder => ({ ...reminder, ...(reminder.amount === undefined ? {} : { amount: convert(reminder.amount) }) }));
    if (Array.isArray(source.favorites)) result.favorites = source.favorites.map(favorite => ({ ...favorite, record: convertRecord(favorite.record, favorite.type) }));
    if (source.schemaVersion !== undefined) result.schemaVersion = Math.max(5, version);
    return result;
  }

  const api = { toPaise, fromPaise, decimalPaise, formatMoney, formatMoneyCompact, formatCompactAmount, formatCalendarAmount, formatMoneyInput, parseMoneyInput, transferEffect, migrateMoneyState };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.MoneyNestMoney = api;
})(typeof window === 'undefined' ? null : window);
