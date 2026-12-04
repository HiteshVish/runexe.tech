type InvoiceClientConfig = {
  country?: string;
  gstLookup?: boolean;
};

type CountryPreset = {
  mode?: string;
  currency?: string;
  tax?: string;
  rate?: number;
  label?: string;
  regLabel?: string;
};

declare global {
  interface Window {
    INVOICE_CONFIG?: InvoiceClientConfig;
  }
}

export function initInvoiceApp() {
(function () {
  'use strict';

  const cfg: InvoiceClientConfig = window.INVOICE_CONFIG || {};
  interface Field extends HTMLElement {
    value: string;
    checked: boolean;
    files: FileList | null;
    disabled: boolean;
    name: string;
    placeholder: string;
    type: string;
    src: string;
    options: HTMLOptionsCollection;
    add(option: HTMLOptionElement): void;
    contentDocument: Document | null;
  }
  type RowValues = Record<string, string | number | undefined>;
  type GstAddress = { label: string; short: string; address: string };
  type GstRecord = {
    gstin: string;
    legal_name: string;
    trade_name?: string;
    status?: string;
    type?: string;
    constitution?: string;
    registration_date?: string;
    cancellation_date?: string;
    address?: string;
    state_code?: string;
    addresses?: GstAddress[];
  };
  type ClientIssue = { message: string; section: string; field?: string; row?: number };
  type LookupResult = { ok?: boolean; notFound?: boolean; message?: string; data?: Record<string, string> };
  type SamplePreset = {
    fields: Record<string, string>;
    items?: RowValues[];
    radios?: Record<string, string>;
    accent?: string;
    currency?: string;
  };
  type SavedProfile = {
    fields: Record<string, string>;
    radios: Record<string, string>;
    accent: string;
    logo?: string;
    signature?: string;
  };
  const $ = function (s: string, r?: ParentNode): Field {
    return (r || document).querySelector(s) as Field;
  };
  const $$ = function (s: string, r?: ParentNode): Field[] {
    return Array.from((r || document).querySelectorAll<Field>(s));
  };

  const formNode = document.getElementById('invoiceForm');
  const rowNode = document.getElementById('rowTemplate');
  if (!(formNode instanceof HTMLFormElement) || !(rowNode instanceof HTMLTemplateElement)) return;
  const form = formNode;
  const itemsBody = $('#itemsBody');
  const rowTpl = rowNode;
  const PROFILE_KEY = 'runexe-invoice-profile';
  const LAST_NO_KEY = 'runexe-invoice-last-number';
  const PAGE_WIDTH_PX = 794;

  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  $('.logo-light').style.display = isDark ? 'none' : 'block';
  $('.logo-dark').style.display = isDark ? 'block' : 'none';

  /* Starting defaults by visitor country (from the server's IP lookup). Currencies must exist in CURRENCIES. */
  const COUNTRY_PRESETS: Record<string, CountryPreset> = {
    IN: { mode: 'in_gst', currency: 'INR' },
    HK: { mode: 'no_tax', currency: 'HKD' },
    US: { mode: 'no_tax', currency: 'USD', regLabel: 'EIN' },
    AE: { currency: 'AED', tax: 'VAT', rate: 5, label: 'TRN' },
    SA: { tax: 'VAT', rate: 15, label: 'VAT No.' },
    BH: { tax: 'VAT', rate: 10, label: 'VAT No.' },
    OM: { tax: 'VAT', rate: 5, label: 'VAT No.' },
    GB: { currency: 'GBP', tax: 'VAT', rate: 20, label: 'VAT No.' },
    CH: { currency: 'EUR', tax: 'VAT', rate: 8.1, label: 'VAT No.' },
    NO: { currency: 'EUR', tax: 'VAT', rate: 25, label: 'VAT No.' },
    SG: { currency: 'SGD', tax: 'GST', rate: 9, label: 'GST Reg. No.' },
    AU: { currency: 'AUD', tax: 'GST', rate: 10, label: 'ABN' },
    NZ: { tax: 'GST', rate: 15, label: 'GST No.' },
    CA: { currency: 'CAD', tax: 'GST', rate: 5, label: 'GST/HST No.' },
    CN: { currency: 'CNY', tax: 'VAT', rate: 13, label: 'Tax ID' },
    JP: { tax: 'Consumption Tax', rate: 10, label: 'Registration No.' },
    MY: { tax: 'SST', rate: 8, label: 'SST No.' },
    TH: { tax: 'VAT', rate: 7, label: 'Tax ID' },
    PH: { tax: 'VAT', rate: 12, label: 'TIN' },
    ZA: { tax: 'VAT', rate: 15, label: 'VAT No.' }
  };
  const EU_VAT_RATES: Record<string, number> = {
    AT: 20, BE: 21, BG: 20, CY: 19, CZ: 21, DE: 19, DK: 25, EE: 24, ES: 21, FI: 25.5, FR: 20, GR: 24, HR: 25, HU: 27,
    IE: 23, IT: 22, LT: 21, LU: 17, LV: 21, MT: 18, NL: 21, PL: 23, PT: 23, RO: 21, SE: 25, SI: 22, SK: 23
  };
  const COUNTRY_NAMES: Record<string, string> = { HK: 'Hong Kong', MO: 'Macau', TW: 'Taiwan' };

  function geoPreset(code?: string) {
    if (!code) return null;
    const p: CountryPreset = COUNTRY_PRESETS[code]
      || (EU_VAT_RATES[code] !== undefined ? { currency: 'EUR', tax: 'VAT', rate: EU_VAT_RATES[code], label: 'VAT No.' } : {});
    let name = COUNTRY_NAMES[code];
    if (!name) {
      try { name = new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || ''; } catch { name = ''; }
    }
    if (!name || name === code) return null;
    return {
      name: name,
      mode: p.mode || (p.tax ? 'custom_tax' : 'no_tax'),
      currency: p.currency || 'USD',
      tax: p.tax, rate: p.rate, label: p.label, regLabel: p.regLabel
    };
  }

  const GEO = geoPreset(cfg.country);

  const MODE_DEFAULTS: Record<string, { currency?: string; taxIdLabel?: string; country?: string }> = {
    no_tax:     { currency: GEO ? GEO.currency : 'HKD', taxIdLabel: (GEO && GEO.regLabel) || 'Business Registration No.', country: GEO ? GEO.name : 'Hong Kong' },
    in_gst:     { currency: 'INR' },
    in_export:  { currency: 'USD' },
    custom_tax: { currency: GEO ? GEO.currency : 'USD', taxIdLabel: (GEO && GEO.label) || 'VAT No.', country: GEO && GEO.tax ? GEO.name : '' }
  };

  /** Country-specific field values that form.reset() would otherwise put back to the Hong Kong defaults. */
  function applyGeoFields() {
    if (!GEO) return;
    $('#seller_country').value = GEO.name;
    $('#buyer_country').placeholder = 'e.g. ' + (GEO.name || '');
    if (GEO.tax) {
      $('#tax_name').value = GEO.tax;
      $('#default_rate_custom').value = String(GEO.rate ?? '');
      $('#default_rate_custom').dataset.prev = String(GEO.rate);
    }
  }

  function applyGeoDefaults() {
    if (!GEO) return;
    const modeInput = form.querySelector('input[name="mode"][value="' + GEO.mode + '"]');
    if (modeInput instanceof HTMLInputElement) modeInput.checked = true;
    applyGeoFields();
    const note = $('#geoNote');
    const what = GEO.mode === 'in_gst' ? 'India GST, INR'
      : (GEO.tax ? GEO.tax + ' ' + GEO.rate + '%, ' + GEO.currency : 'no tax, ' + GEO.currency);
    $('span', note).textContent = 'Set up for ' + GEO.name + ' (' + what + ') based on your location. You can change any of it.';
    note.hidden = false;
  }

  const STATES: Record<string, string> = {};
  $$('#seller_state option').forEach(function (o) {
    if (o instanceof HTMLOptionElement && o.value) STATES[o.value] = (o.textContent || '').replace(/^\d+ - /, '');
  });

  function checkedValue(name: string): string {
    const input = form.querySelector<HTMLInputElement>('input[name="' + name + '"]:checked');
    return input ? input.value : '';
  }
  function mode() { return checkedValue('mode'); }
  function exportType() { return checkedValue('export_type'); }
  function taxesOn() { const m = mode(); return m !== 'no_tax' && !(m === 'in_export' && exportType() === 'lut'); }
  function defaultRate() {
    const m = mode();
    if (m === 'custom_tax') return $('#default_rate_custom').value;
    if (m === 'in_gst' || (m === 'in_export' && exportType() === 'igst')) return $('#default_rate_gst').value;
    return '';
  }

  /* ---------------- Visibility by mode ---------------- */

  function applyVisibility() {
    const m = mode();
    const et = exportType();
    $$('[data-modes], [data-export], [data-gst-rate]').forEach(function (el) {
      let show = true;
      if (el.dataset.modes) show = el.dataset.modes.split(' ').indexOf(m) !== -1;
      if (show && el.dataset.export) show = el.dataset.export === et;
      if (show && el.hasAttribute('data-gst-rate')) show = !(m === 'in_export' && et === 'lut');
      if (show && el.classList.contains('tax-col-cell')) show = taxesOn();
      el.hidden = !show;
    });
    $$('.tax-col-label, [data-f="tax_rate"]').forEach(function (el) {
      const cell = el.closest('td, th');
      if (cell instanceof HTMLElement && !taxesOn()) cell.hidden = true;
    });
    $$('input, select, textarea', form).forEach(function (el) {
      if (el.type === 'hidden' || el.hasAttribute('data-file')) return;
      el.disabled = !!el.closest('[hidden]');
    });
    updateLabels();
  }

  function updateLabels() {
    const m = mode();
    const label = $('#tax_id_label').value.trim() || (m === 'no_tax' ? 'Business Registration No.' : 'VAT No.');
    $('.tax-id-label').textContent = label;
    $('.buyer-tax-id-label').textContent = m === 'in_export' ? 'Client tax ID' : 'Client ' + label;
    const taxName = m === 'custom_tax' ? ($('#tax_name').value.trim() || 'Tax') : 'GST';
    $('.tax-col-label').textContent = taxName + ' %';
  }

  function onModeChange() {
    const d = MODE_DEFAULTS[mode()];
    $('#currency').value = d?.currency || '';
    if (d.taxIdLabel) $('#tax_id_label').value = d.taxIdLabel;
    if (d.country !== undefined && !$('#seller_country').value.trim()) $('#seller_country').value = d.country;
    fillEmptyRates();
    applyVisibility();
    updateSupplyHint();
    refreshLookups();
  }

  /* ---------------- Line items ---------------- */

  function round2(n: number) { return Math.round((n + Number.EPSILON) * 100) / 100; }

  function formatAmount(n: number) {
    const cur = $('#currency').value;
    return n.toLocaleString(cur === 'INR' ? 'en-IN' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function autoGrow(el: HTMLElement) {
    el.style.height = 'auto';
    el.style.height = Math.max(38, el.scrollHeight + 2) + 'px';
  }

  function renumberRows() {
    $$('.item-row', itemsBody).forEach(function (row, i) {
      $$('[data-f]', row).forEach(function (el) { el.name = 'items[' + i + '][' + (el.dataset.f || '') + ']'; });
    });
  }

  function updateRowAmount(row: ParentNode) {
    const qty = parseFloat($('[data-f="qty"]', row).value) || 0;
    const price = parseFloat($('[data-f="price"]', row).value) || 0;
    const disc = Math.min(100, Math.max(0, parseFloat($('[data-f="discount"]', row).value) || 0));
    const gross = round2(qty * price);
    $('.row-amount', row).textContent = formatAmount(round2(gross - round2(gross * disc / 100)));
  }

  function addRow(values?: RowValues, focus?: boolean) {
    const frag = rowTpl.content.cloneNode(true) as DocumentFragment;
    const row = frag.querySelector('.item-row') as Field;
    $$('[data-modes]', row).forEach(function (td) {
      if (td.querySelector('[data-f="tax_rate"]')) td.classList.add('tax-col-cell');
    });
    const rate = $('[data-f="tax_rate"]', row);
    rate.value = defaultRate();
    Object.keys(values || {}).forEach(function (k) {
      const el = $('[data-f="' + k + '"]', row);
      if (el && values && values[k] != null) el.value = String(values[k]);
    });
    itemsBody.appendChild(row);
    renumberRows();
    applyVisibility();
    updateRowAmount(row);
    autoGrow($('[data-f="description"]', row));
    if (focus) $('[data-f="description"]', row).focus();
    return row;
  }

  function setRows(list?: RowValues[]) {
    itemsBody.innerHTML = '';
    (list && list.length ? list : [{}]).forEach(function (v) { addRow(v); });
  }

  function fillEmptyRates() {
    const rate = defaultRate();
    $$('[data-f="tax_rate"]', itemsBody).forEach(function (el) { if (el.value === '') el.value = rate; });
  }

  itemsBody.addEventListener('input', function (e) {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    const row = target.closest('.item-row');
    if (!row) return;
    if (target.dataset.f === 'description') autoGrow(target);
    updateRowAmount(row);
  });

  itemsBody.addEventListener('click', function (e) {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    if (!target.closest('[data-remove-row]')) return;
    const rows = $$('.item-row', itemsBody);
    const row = target.closest('.item-row');
    if (!row) return;
    if (rows.length === 1) {
      $$('[data-f]', row).forEach(function (el) { el.value = el.dataset.f === 'qty' ? '1' : (el.dataset.f === 'tax_rate' ? defaultRate() : ''); });
      updateRowAmount(row);
    } else {
      row.remove();
      renumberRows();
    }
    schedulePreview();
  });

  $('#addItemBtn').addEventListener('click', function () { addRow({}, true); schedulePreview(); });

  $$('.default-rate').forEach(function (el) {
    el.dataset.prev = el.value;
    el.addEventListener('change', function () {
      const prev = el.dataset.prev;
      $$('[data-f="tax_rate"]', itemsBody).forEach(function (r) { if (r.value === '' || r.value === prev) r.value = el.value; });
      el.dataset.prev = el.value;
    });
  });

  /* ---------------- GSTIN (offline check + optional lookup) ---------------- */

  const GSTIN_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  function gstinError(g: string) {
    if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return 'Format should look like 27AAPFU0939F1ZV';
    if (!STATES[g.slice(0, 2)]) return 'Unknown state code ' + g.slice(0, 2);
    let sum = 0;
    for (let i = 0; i < 14; i++) {
      const p = GSTIN_CHARS.indexOf(g[i]) * ((i % 2) + 1);
      sum += Math.floor(p / 36) + (p % 36);
    }
    if (GSTIN_CHARS[(36 - (sum % 36)) % 36] !== g[14]) return 'Check digit does not match — please re-check for typos';
    return null;
  }

  let posAuto = true;

  function handleGstin(input: Field) {
    const party = input.dataset.party;
    const hint = $('.gstin-hint[data-party="' + party + '"]');
    const g = input.value.toUpperCase().replace(/\s+/g, '');
    if (input.value !== g) input.value = g;
    hint.className = 'hint gstin-hint';
    if (!g) { hint.textContent = (window.INVOICE_CONFIG || {}).gstLookup ? 'Enter a GSTIN to prefill name and address' : ''; return; }
    if (g.length < 15) { hint.textContent = (15 - g.length) + ' more characters'; return; }
    const err = gstinError(g);
    if (err) { hint.textContent = err; hint.classList.add('err'); return; }
    const code = g.slice(0, 2);
    hint.textContent = 'Valid · ' + STATES[code] + ' (' + code + ')';
    hint.classList.add('ok');
    const pan = $('#' + party + '_pan');
    if (pan && (!pan.value || pan.dataset.auto === '1')) { pan.value = g.slice(2, 12); pan.dataset.auto = '1'; }
    const state = $('#' + party + '_state');
    if (state) state.value = code;
    if (party === 'buyer') syncPlaceOfSupply();
    updateSupplyHint();
    handlePin(party);
  }

  function syncPlaceOfSupply() {
    const buyerState = $('#buyer_state').value;
    if (posAuto && buyerState) $('#place_of_supply').value = buyerState;
    updateSupplyHint();
  }

  function updateSupplyHint() {
    const hint = $('#supplyHint');
    const seller = $('#seller_state').value;
    const pos = $('#place_of_supply').value;
    hint.className = 'hint';
    if (mode() !== 'in_gst' || !seller || !pos) {
      hint.textContent = 'Filled from the client\'s GSTIN or state. Decides CGST + SGST vs IGST.';
      return;
    }
    hint.textContent = seller === pos
      ? 'Same state as you, so CGST + SGST will be charged.'
      : 'Different state from yours (' + STATES[seller] + '), so IGST will be charged.';
    hint.classList.add('ok');
  }

  $$('.gstin').forEach(function (el) { el.addEventListener('input', function () { handleGstin(el); }); });
  $('#buyer_state').addEventListener('change', syncPlaceOfSupply);
  $('#seller_state').addEventListener('change', updateSupplyHint);
  $('#place_of_supply').addEventListener('change', function () { posAuto = false; updateSupplyHint(); });
  $$('#seller_pan, #buyer_pan').forEach(function (el) { el.addEventListener('input', function () { el.dataset.auto = '0'; }); });

  /* ---------------- GST prefill ---------------- */

  const gstResults: Record<string, GstRecord> = {};
  const gstAutoTried: Record<string, boolean> = {};

  function gstCard(party?: string) { return $('.gst-card[data-party="' + (party || '') + '"]'); }

  function renderGstCard(party: string, d: GstRecord) {
    const card = gstCard(party);
    card.dataset.gstin = d.gstin;
    $('.gst-card-name', card).textContent = d.legal_name;
    const badge = $('.gst-badge', card);
    const active = !d.status || /^active$/i.test(d.status);
    badge.textContent = d.status || 'Unknown';
    badge.className = 'gst-badge ' + (active ? 'ok' : 'err');
    $('.gst-card-meta', card).textContent = [d.type, d.constitution, d.registration_date ? 'Registered ' + d.registration_date : '']
      .filter(Boolean).join(' · ');
    const warn = $('.gst-card-warn', card);
    warn.hidden = active;
    warn.textContent = active ? '' : 'This GST registration is ' + (d.status || 'unknown').toLowerCase()
      + (d.cancellation_date ? ' (since ' + d.cancellation_date + ')' : '') + '. Check with the business before issuing a GST invoice.';

    const nameSel = $('.gst-name-choice', card);
    nameSel.innerHTML = '';
    [['legal', 'Legal name: ' + d.legal_name], ['trade', 'Trade name: ' + d.trade_name]].forEach(function (o, i) {
      if (i === 1 && (!d.trade_name || d.trade_name === d.legal_name)) return;
      nameSel.add(new Option(o[1], o[0]));
    });
    const nameChoice = nameSel.closest('.gst-choice');
    if (nameChoice instanceof HTMLElement) nameChoice.hidden = nameSel.options.length < 2;

    const addrSel = $('.gst-address-choice', card);
    addrSel.innerHTML = '';
    (d.addresses || []).forEach(function (a, i) { addrSel.add(new Option(a.label + ' · ' + a.short, String(i))); });
    const addressChoice = addrSel.closest('.gst-choice');
    if (addressChoice instanceof HTMLElement) addressChoice.hidden = addrSel.options.length < 2;
    const current = $('#' + party + '_address').value;
    const match = (d.addresses || []).findIndex(function (a) { return a.address === current; });
    if (match >= 0) addrSel.value = String(match);
    const name = $('#' + party + '_name').value;
    nameSel.value = name && name === d.trade_name && d.trade_name !== d.legal_name ? 'trade' : 'legal';
    card.hidden = false;
  }

  function applyGst(party: string, d: GstRecord, overwrite?: boolean) {
    const name = $('#' + party + '_name');
    const address = $('#' + party + '_address');
    if (overwrite || !name.value.trim()) name.value = d.legal_name;
    if (d.address && (overwrite || !address.value.trim())) address.value = d.address;
    if (d.state_code) $('#' + party + '_state').value = d.state_code;
    if (party === 'buyer') syncPlaceOfSupply();
    handlePin(party);
    renderGstCard(party, d);
    const hint = $('.gstin-hint[data-party="' + party + '"]');
    hint.textContent = 'Prefilled from GST records · ' + STATES[d.gstin.slice(0, 2)] + ' (' + d.gstin.slice(0, 2) + ')';
    hint.className = 'hint gstin-hint ok';
    schedulePreview();
  }

  function lookupGst(party?: string, auto?: boolean) {
    if (!party) return;
    const input = $('#' + party + '_tax_id');
    const hint = $('.gstin-hint[data-party="' + party + '"]');
    const btn = $('.gst-fetch[data-party="' + party + '"]');
    const g = input.value.trim().toUpperCase();
    const err = gstinError(g);
    if (err) { hint.textContent = err; hint.className = 'hint gstin-hint err'; return; }
    if (gstResults[g]) { applyGst(party, gstResults[g], !auto); return; }
    btn.disabled = true;
    btn.textContent = 'Looking up…';
    hint.textContent = 'Looking up GST records…';
    hint.className = 'hint gstin-hint';
    fetch('/api/invoice/gst-lookup?gstin=' + encodeURIComponent(g), { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.json(); })
      .then(function (res: GstRecord & { ok?: boolean; message?: string; data?: GstRecord }) {
        if (!res.ok || !res.data) throw new Error(res.message || 'Lookup failed');
        if (input.value.trim().toUpperCase() !== g) return;
        gstResults[g] = res.data;
        applyGst(party, res.data, !auto);
      })
      .catch(function (e: unknown) { hint.textContent = e instanceof Error ? e.message : 'Lookup failed'; hint.className = 'hint gstin-hint err'; })
      .finally(function () { btn.disabled = false; btn.textContent = 'Prefill'; });
  }

  function maybeAutoPrefill(input: Field) {
    if (!(window.INVOICE_CONFIG || {}).gstLookup) return;
    const party = input.dataset.party;
    const g = input.value;
    const card = gstCard(party);
    if (card.dataset.gstin !== g) card.hidden = true;
    if (g.length !== 15 || gstinError(g) || gstAutoTried[party + g]) return;
    if ($('#' + party + '_name').value.trim() && $('#' + party + '_address').value.trim()) return;
    gstAutoTried[party + g] = true;
    lookupGst(party, true);
  }

  $$('.gstin').forEach(function (el) { el.addEventListener('input', function () { maybeAutoPrefill(el); }); });
  $$('.gst-fetch').forEach(function (btn) {
    btn.addEventListener('click', function () { lookupGst(btn.dataset.party, false); });
  });
  $$('.gst-card').forEach(function (card) {
    const party = card.dataset.party;
    $('.gst-name-choice', card).addEventListener('change', function (e) {
      const choice = e.target;
      if (!(choice instanceof HTMLSelectElement)) return;
      const d = gstResults[card.dataset.gstin || ''];
      if (!d) return;
      $('#' + party + '_name').value = choice.value === 'trade' ? (d.trade_name || '') : d.legal_name;
      schedulePreview();
    });
    $('.gst-address-choice', card).addEventListener('change', function (e) {
      const choice = e.target;
      if (!(choice instanceof HTMLSelectElement)) return;
      const d = gstResults[card.dataset.gstin || ''];
      const address = d?.addresses?.[Number(choice.value)];
      if (!address) return;
      $('#' + party + '_address').value = address.address;
      handlePin(party);
      schedulePreview();
    });
  });

  /* ---------------- IFSC, PIN code & EU VAT lookups ---------------- */

  const lookupCache: Record<string, Promise<LookupResult>> = {};

  function lookup(type: string, q: string): Promise<LookupResult> {
    const key = type + ':' + q;
    if (!lookupCache[key]) {
      lookupCache[key] = fetch('/api/invoice/lookup?type=' + type + '&q=' + encodeURIComponent(q), { headers: { Accept: 'application/json' } })
        .then(function (r) {
          return r.json().then(function (res) {
            res.notFound = r.status === 404;
            if (!res.ok && !res.notFound) delete lookupCache[key];
            return res;
          });
        })
        .catch(function () {
          delete lookupCache[key];
          return { ok: false, message: 'Lookup is not available right now.' };
        });
    }
    return lookupCache[key];
  }

  function debounce(fn: () => void, ms: number) {
    let t: ReturnType<typeof setTimeout> | undefined;
    return function () { clearTimeout(t); t = setTimeout(fn, ms); };
  }

  function isShown(el: Element) { return !el.closest('[hidden]'); }

  const IFSC_HINT = 'Bank name fills in from the IFSC';

  function handleIfsc() {
    const input = $('#bank_ifsc');
    const hint = $('#ifscHint');
    const code = input.value.toUpperCase().replace(/\s+/g, '');
    if (input.value !== code) input.value = code;
    hint.className = 'hint';
    if (!code) { hint.textContent = IFSC_HINT; return; }
    if (code.length < 11) { hint.textContent = (11 - code.length) + (code.length === 10 ? ' more character' : ' more characters'); return; }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(code)) {
      hint.textContent = 'IFSC should look like HDFC0000060';
      hint.classList.add('err');
      return;
    }
    hint.textContent = 'Looking up bank…';
    lookup('ifsc', code).then(function (res) {
      if (input.value !== code) return;
      if (!res.ok || !res.data) { hint.textContent = res.message || ''; hint.className = 'hint err'; return; }
      const d = res.data;
      const branch = /branch/i.test(d.branch) ? d.branch : d.branch + ' Branch';
      const bankName = $('#bank_name');
      if (!bankName.value.trim() || bankName.dataset.auto === '1') {
        bankName.value = d.bank + ', ' + branch;
        bankName.dataset.auto = '1';
      }
      const swift = $('#bank_swift');
      if (d.swift && !swift.value.trim() && isShown(swift)) swift.value = d.swift;
      hint.textContent = d.bank + ' · ' + branch + (d.city ? ', ' + d.city : '');
      hint.className = 'hint ok';
      schedulePreview();
    });
  }

  const PIN_MODES: Record<string, string[]> = { seller: ['in_gst', 'in_export'], buyer: ['in_gst'], ship: ['in_gst'] };

  function findPin(text: string) {
    const re = /(?<!\d)([1-9]\d{2}) ?(\d{3})(?!\d)/g;
    let m, last = null;
    while ((m = re.exec(text))) last = { pin: m[1] + m[2], index: m.index };
    return last;
  }

  function addPlaceToAddress(party: string | undefined, parts: string[]) {
    if (!party) return;
    const address = $('#' + party + '_address');
    const at = findPin(address.value);
    if (!at) return;
    const before = address.value.slice(0, at.index).replace(/[ \t]+$/, '');
    const sep = !before || /\n$/.test(before) ? '' : (/,$/.test(before) ? ' ' : ', ');
    address.value = before + sep + parts.join(', ') + ' ' + address.value.slice(at.index);
    handlePin(party);
    schedulePreview();
  }

  function handlePin(party?: string) {
    if (!party) return;
    const hint = $('.pin-hint[data-party="' + party + '"]');
    const address = $('#' + party + '_address');
    hint.className = 'hint pin-hint';
    hint.textContent = '';
    if (PIN_MODES[party].indexOf(mode()) === -1) return;
    const at = findPin(address.value);
    if (!at) return;
    const pin = at.pin;
    lookup('pincode', pin).then(function (res) {
      const now = findPin(address.value);
      if (!now || now.pin !== pin) return;
      if (!res.ok) {
        if (res.notFound) {
          hint.textContent = 'PIN ' + pin + ' was not found. Please check it.';
          hint.classList.add('err');
        }
        return;
      }
      const d = res.data;
      if (!d) return;
      const place = d.district + ', ' + d.state;
      const stateSel = $('#' + party + '_state');
      if (d.state_code && stateSel) {
        if (!stateSel.value) {
          stateSel.value = d.state_code;
          if (party === 'buyer') syncPlaceOfSupply(); else updateSupplyHint();
          schedulePreview();
        } else if (stateSel.value !== d.state_code) {
          hint.textContent = 'PIN ' + pin + ' is in ' + place + ', but the state selected is ' + STATES[stateSel.value] + '.';
          hint.classList.add('err');
          return;
        }
      }
      hint.textContent = 'PIN ' + pin + ' · ' + place;
      hint.classList.add('ok');
      const text = address.value.toLowerCase();
      if (text.indexOf(d.state.toLowerCase()) === -1) {
        const parts = [d.district, d.state].filter(function (p) { return p && text.indexOf(p.toLowerCase()) === -1; });
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hint-btn';
        btn.textContent = 'Add “' + parts.join(', ') + '” to address';
        btn.addEventListener('click', function () { addPlaceToAddress(party, parts); });
        hint.appendChild(btn);
      }
    });
  }

  const EU_COUNTRIES: Record<string, string> = {
    AT: 'Austria', BE: 'Belgium', BG: 'Bulgaria', CY: 'Cyprus', CZ: 'Czech Republic', DE: 'Germany', DK: 'Denmark',
    EE: 'Estonia', EL: 'Greece', GR: 'Greece', ES: 'Spain', FI: 'Finland', FR: 'France', HR: 'Croatia', HU: 'Hungary',
    IE: 'Ireland', IT: 'Italy', LT: 'Lithuania', LU: 'Luxembourg', LV: 'Latvia', MT: 'Malta', NL: 'Netherlands',
    PL: 'Poland', PT: 'Portugal', RO: 'Romania', SE: 'Sweden', SI: 'Slovenia', SK: 'Slovakia', XI: 'United Kingdom'
  };

  function handleVat(party?: string) {
    if (!party) return;
    const input = $('#' + party + '_tax_id_intl');
    const hint = $('.vat-hint[data-party="' + party + '"]');
    const q = input.value.toUpperCase().replace(/[\s.\-]/g, '');
    hint.className = 'hint vat-hint';
    hint.textContent = '';
    const cc = q.slice(0, 2);
    if (!EU_COUNTRIES[cc] || !/^[A-Z]{2}[0-9A-Z]{8,13}$/.test(q) || !isShown(input)) return;
    hint.textContent = 'Checking EU VAT number…';
    lookup('vat', q).then(function (res) {
      if (input.value.toUpperCase().replace(/[\s.\-]/g, '') !== q) return;
      if (!res.ok || !res.data) { hint.textContent = res.message || ''; return; }
      const d = res.data;
      if (!d.valid) {
        hint.textContent = 'Not a valid EU VAT number (checked with EU VIES)';
        hint.classList.add('err');
        return;
      }
      hint.textContent = 'Valid EU VAT number' + (d.name ? ' · ' + d.name : '');
      hint.classList.add('ok');
      const name = $('#' + party + '_name');
      const address = $('#' + party + '_address');
      const country = $('#' + party + '_country');
      if (d.name && !name.value.trim()) name.value = d.name;
      if (d.address && !address.value.trim()) address.value = d.address;
      if (country && !country.value.trim()) country.value = EU_COUNTRIES[cc];
      schedulePreview();
    });
  }

  function refreshLookups() {
    handleIfsc();
    Object.keys(PIN_MODES).forEach(handlePin);
    ['seller', 'buyer'].forEach(handleVat);
  }

  $('#bank_ifsc').addEventListener('input', handleIfsc);
  $('#bank_name').addEventListener('input', function (e) {
    if (e.target instanceof HTMLElement) e.target.dataset.auto = '0';
  });
  $$('.pin-input').forEach(function (el) {
    el.addEventListener('input', debounce(function () { handlePin(el.dataset.party); }, 600));
  });
  Object.keys(PIN_MODES).forEach(function (party) {
    $('#' + party + '_state').addEventListener('change', function () { handlePin(party); });
  });
  $$('.vat-input').forEach(function (el) {
    el.addEventListener('input', debounce(function () { handleVat(el.dataset.party); }, 700));
  });

  /* ---------------- Logo & signature images ---------------- */

  function setImage(kind: string, dataUrl: string) {
    const zone = $('.drop[data-image="' + kind + '"]');
    $('#' + kind + '_data').value = dataUrl || '';
    const img = $('img', zone);
    img.hidden = !dataUrl;
    img.src = dataUrl || '';
    $('[data-remove]', zone).hidden = !dataUrl;
    $('.drop-text', zone).hidden = !!dataUrl;
  }

  function readImage(kind: string, file?: File) {
    if (!file) return;
    if (!/^image\/(png|jpeg)$/.test(file.type)) { alert('Please choose a PNG or JPG image.'); return; }
    if (file.size > 2 * 1024 * 1024) { alert('Please choose an image of 2 MB or less.'); return; }
    const reader = new FileReader();
    reader.onload = function () {
      if (typeof reader.result === 'string') downscale(reader.result, file.type, function (dataUrl) { setImage(kind, dataUrl); schedulePreview(); });
    };
    reader.readAsDataURL(file);
  }

  function downscale(dataUrl: string, type: string, done: (url: string) => void) {
    const MAX = 1000;
    const img = new Image();
    img.onload = function () {
      const scale = Math.min(1, MAX / Math.max(img.width, img.height));
      if (scale === 1) { done(dataUrl); return; }
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      done(canvas.toDataURL(type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.9));
    };
    img.onerror = function () { alert('That image could not be read.'); };
    img.src = dataUrl;
  }

  $$('.drop').forEach(function (zone) {
    const kind = zone.dataset.image;
    const input = $('[data-file="' + kind + '"]');
    zone.addEventListener('click', function (e) {
      if (e.target instanceof Element && e.target.closest('[data-remove]')) { setImage(kind || '', ''); input.value = ''; schedulePreview(); return; }
      input.click();
    });
    zone.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
    ['dragenter', 'dragover'].forEach(function (t) { zone.addEventListener(t, function (e) { e.preventDefault(); zone.classList.add('dragover'); }); });
    ['dragleave', 'drop'].forEach(function (t) { zone.addEventListener(t, function (e) { e.preventDefault(); zone.classList.remove('dragover'); }); });
    zone.addEventListener('drop', function (e) {
      const file = e.dataTransfer?.files[0];
      if (file) readImage(kind || '', file);
    });
    input.addEventListener('change', function () { readImage(kind || '', input.files?.[0]); });
  });

  /* ---------------- Dates ---------------- */

  function applyPaymentTerms() {
    const days = $('#payment_terms').value;
    const date = $('#invoice_date').value;
    if (days === '' || !date) return;
    const d = new Date(date + 'T00:00:00');
    d.setDate(d.getDate() + parseInt(days, 10));
    const pad = function (n: number) { return String(n).padStart(2, '0'); };
    $('#due_date').value = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  $('#payment_terms').addEventListener('change', applyPaymentTerms);
  $('#invoice_date').addEventListener('change', applyPaymentTerms);

  /* ---------------- Design ---------------- */

  function setAccent(color?: string) {
    if (!color) return;
    color = color.toUpperCase();
    $('#accent').value = color;
    $('#accentPicker').value = color;
    $('#tplGrid').style.setProperty('--accent', color);
    $$('.swatch').forEach(function (s) { s.classList.toggle('active', s.dataset.color === color); });
  }
  $$('.swatch').forEach(function (s) { s.addEventListener('click', function () { setAccent(s.dataset.color); schedulePreview(); }); });
  $('#accentPicker').addEventListener('input', function (e) {
    if (e.target instanceof HTMLInputElement) setAccent(e.target.value);
    schedulePreview();
  });

  /* ---------------- Ship to ---------------- */

  $('#ship_enabled').addEventListener('change', function (e) {
    if (!(e.target instanceof HTMLInputElement)) return;
    $('#shipFields').hidden = !e.target.checked;
    applyVisibility();
  });

  /* ---------------- Live preview ---------------- */

  const frameNode = document.getElementById('previewFrame');
  if (!(frameNode instanceof HTMLIFrameElement)) return;
  const frame = frameNode;
  const stage = $('#previewStage');
  const scroller = $('#previewScroll');
  const statusEl = $('#previewStatus');
  let previewTimer: number | null = null;
  let previewSeq = 0;
  let lastErrors: string[] = [];
  let lastIssues: ClientIssue[] = [];
  let issueDescIds = new Map<ClientIssue, string>();
  let formRevision = 0;
  let formRevisionAtPreview = -1;
  const ISSUE_SECTION_ORDER = ['invoice', 'seller', 'buyer', 'items', 'tax', 'files'];
  const ISSUE_SECTION_LABELS: Record<string, string> = {
    invoice: 'Invoice details',
    seller: 'Your business',
    buyer: 'Client',
    items: 'Line items',
    tax: 'Tax & compliance',
    files: 'Uploads',
  };

  function fitPreview() {
    const doc = frame.contentDocument;
    if (!doc || !doc.documentElement) return;
    const h = doc.documentElement.scrollHeight;
    frame.style.height = h + 'px';
    const scale = Math.min(1, (scroller.clientWidth - 28) / PAGE_WIDTH_PX);
    stage.style.width = PAGE_WIDTH_PX + 'px';
    stage.style.transform = 'scale(' + scale + ')';
    stage.style.marginBottom = -(h * (1 - scale)) + 'px';
    stage.style.marginRight = -(PAGE_WIDTH_PX * (1 - scale)) + 'px';
  }
  frame.addEventListener('load', fitPreview);
  window.addEventListener('resize', fitPreview);

  function normalizeIssues(issues: ClientIssue[] | undefined, errors: string[] | undefined): ClientIssue[] {
    if (issues && issues.length) return issues;
    return (errors || []).map(function (msg) {
      return { message: msg, section: 'invoice' };
    });
  }

  function resolveIssueTarget(issue?: ClientIssue | null) {
    if (!issue) return null;
    const field = issue.field;
    if (issue.section === 'items') {
      const rows = $$('.item-row', itemsBody);
      const row = issue.row ? rows[issue.row - 1] : rows[0];
      if (row && field) {
        const inRow = $('[data-f="' + field + '"]', row);
        if (inRow) return inRow;
      }
      if (row) return $('[data-f="description"]', row) || row;
      return $('[data-f="description"]', itemsBody);
    }
    if (field === 'logo') return $('[data-file="logo"]') || $('#logoBtn');
    if (field === 'signature') return $('[data-file="signature"]') || $('#signatureBtn');
    if (field) {
      const el = $('#' + field);
      if (el) return el;
    }
    return null;
  }

  function focusIssue(issue?: ClientIssue | null) {
    const el = resolveIssueTarget(issue);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (typeof el.focus === 'function') {
      try { el.focus({ preventScroll: true }); } catch { el.focus(); }
    }
  }

  function syncFieldHighlights(issues: ClientIssue[]) {
    $$('.field-invalid', form).forEach(function (el) {
      el.classList.remove('field-invalid');
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-describedby');
    });
    const described = new Map<HTMLElement, string[]>();
    issues.forEach(function (issue) {
      const el = resolveIssueTarget(issue);
      const id = issueDescIds.get(issue);
      if (!el || !el.classList || !id) return;
      const ids = described.get(el) || [];
      ids.push(id);
      described.set(el, ids);
      el.classList.add('field-invalid');
      el.setAttribute('aria-invalid', 'true');
    });
    described.forEach(function (ids, el) {
      el.setAttribute('aria-describedby', ids.join(' '));
    });
  }

  function appendIssueRow(list: HTMLElement, issue: ClientIssue) {
    const li = document.createElement('li');
    li.className = 'issues-item';
    li.setAttribute('role', 'listitem');
    const msg = document.createElement('span');
    msg.className = 'issues-item-msg';
    const descId = issueDescIds.get(issue);
    if (descId) msg.id = descId;
    msg.textContent = issue.message;
    li.appendChild(msg);
    if (resolveIssueTarget(issue)) {
      const fix = document.createElement('button');
      fix.type = 'button';
      fix.className = 'issues-fix';
      fix.textContent = 'Fix';
      fix.addEventListener('click', function () { focusIssue(issue); });
      li.appendChild(fix);
    }
    list.appendChild(li);
  }

  function renderIssues(issues: ClientIssue[]) {
    const normalized = normalizeIssues(issues, lastErrors);
    lastIssues = normalized;
    issueDescIds = new Map(normalized.map(function (issue, index) {
      return [issue, 'issue-msg-' + index];
    }));
    const box = $('#issues');
    const groups = $('#issuesGroups');
    const dock = $('#issuesDock');
    const dockList = $('#issuesDockList');
    const dockCount = $('#issuesDockCount');
    groups.innerHTML = '';
    dockList.innerHTML = '';
    const bySection: Record<string, ClientIssue[]> = {};
    normalized.forEach(function (issue) {
      const sec = issue.section || 'invoice';
      if (!bySection[sec]) bySection[sec] = [];
      bySection[sec].push(issue);
    });
    ISSUE_SECTION_ORDER.forEach(function (sec) {
      const list = bySection[sec];
      if (!list || !list.length) return;
      const wrap = document.createElement('div');
      wrap.className = 'issues-group';
      wrap.setAttribute('role', 'group');
      wrap.setAttribute('aria-label', ISSUE_SECTION_LABELS[sec] || sec);
      const title = document.createElement('p');
      title.className = 'issues-group-title';
      title.textContent = ISSUE_SECTION_LABELS[sec] || sec;
      wrap.appendChild(title);
      const ul = document.createElement('ul');
      ul.className = 'issues-group-list';
      list.forEach(function (issue) { appendIssueRow(ul, issue); });
      wrap.appendChild(ul);
      groups.appendChild(wrap);
    });
    normalized.slice(0, 8).forEach(function (issue) {
      const row = document.createElement('div');
      row.className = 'issues-dock-item';
      const text = document.createElement('span');
      text.textContent = issue.message;
      row.appendChild(text);
      if (resolveIssueTarget(issue)) {
        const fix = document.createElement('button');
        fix.type = 'button';
        fix.className = 'issues-fix';
        fix.textContent = 'Fix';
        fix.addEventListener('click', function () { focusIssue(issue); });
        row.appendChild(fix);
      }
      dockList.appendChild(row);
    });
    if (normalized.length > 8) {
      const more = document.createElement('div');
      more.className = 'issues-dock-item';
      more.textContent = '…and ' + (normalized.length - 8) + ' more in the list above.';
      dockList.appendChild(more);
    }
    const n = normalized.length;
    box.hidden = n === 0;
    dock.hidden = n === 0;
    if (dockCount) dockCount.textContent = n ? String(n) : '';
    syncFieldHighlights(normalized);
    if (n === 1) statusEl.textContent = '1 thing to fix';
    else if (n > 1) statusEl.textContent = n + ' things to fix';
    else statusEl.textContent = 'Up to date';
  }

  function applyPreviewPayload(res: {
    errors?: string[];
    issues?: ClientIssue[];
    html?: string;
    totals?: { subtotal?: string; tax?: string; grand_total?: string; balance_due?: string };
  }) {
    frame.srcdoc = res.html || '';
    lastErrors = res.errors || [];
    formRevisionAtPreview = formRevision;
    const totals = res.totals;
    $('#tSubtotal').textContent = totals?.subtotal || '';
    $('#tTax').textContent = totals?.tax || '';
    $('#tGrand').textContent = totals?.grand_total || '';
    $('#tBalance').textContent = totals?.balance_due || '';
    $('#tBalanceRow').hidden = !(parseFloat($('#amount_paid').value) > 0);
    renderIssues(res.issues || []);
    return lastErrors;
  }

  function isPreviewFresh() {
    return !previewTimer && formRevision === formRevisionAtPreview;
  }

  function ensurePreviewForDownload() {
    if (isPreviewFresh()) {
      return Promise.resolve({
        errors: lastErrors.slice(),
        issues: lastIssues.slice(),
      });
    }
    if (previewTimer) window.clearTimeout(previewTimer);
    previewTimer = null;
    statusEl.textContent = 'Updating…';
    return runPreview().then(function (errors) {
      if (errors === null) return null;
      return { errors: lastErrors.slice(), issues: lastIssues.slice() };
    });
  }

  function runPreview() {
    const seq = ++previewSeq;
    statusEl.textContent = 'Updating…';
    return fetch('/api/invoice/preview', { method: 'POST', body: new FormData(form) })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (seq !== previewSeq) return lastErrors;
        if (!res.ok) throw new Error((res.errors || ['Preview failed'])[0]);
        applyPreviewPayload(res);
        return lastErrors;
      })
      .catch(function (e: unknown) {
        if (seq === previewSeq) statusEl.textContent = e instanceof Error ? e.message : 'Preview unavailable';
        return null;
      });
  }

  function schedulePreview() {
    if (previewTimer) window.clearTimeout(previewTimer);
    statusEl.textContent = 'Updating…';
    previewTimer = window.setTimeout(runPreview, 450);
  }

  function fieldTarget(event: Event): Field | null {
    return event.target instanceof HTMLElement ? event.target as Field : null;
  }

  function onFormInput(e: Event) {
    formRevision += 1;
    fieldTarget(e)?.classList.remove('field-invalid');
    schedulePreview();
  }

  form.addEventListener('input', onFormInput);
  form.addEventListener('change', function (e) {
    formRevision += 1;
    const target = fieldTarget(e);
    target?.classList.remove('field-invalid');
    if (target?.name === 'mode') onModeChange();
    if (target?.name === 'export_type') { fillEmptyRates(); applyVisibility(); }
    if (target?.id === 'tax_id_label' || target?.id === 'tax_name') updateLabels();
    if (target?.id === 'currency') $$('.item-row', itemsBody).forEach(updateRowAmount);
    schedulePreview();
  });

  /* ---------------- Profile (this device only) ---------------- */

  const PROFILE_IDS = ['tax_name', 'tax_id_label', 'default_rate_custom', 'default_rate_gst', 'lut_arn', 'currency',
    'payment_terms', 'seller_name', 'seller_tax_id', 'seller_tax_id_intl', 'seller_pan', 'seller_state',
    'seller_country', 'seller_address', 'seller_email', 'seller_phone', 'seller_website', 'bank_account_name',
    'bank_name', 'bank_account_number', 'bank_ifsc', 'bank_upi', 'bank_code', 'bank_branch', 'bank_swift',
    'bank_iban', 'bank_fps', 'terms'];
  const PROFILE_RADIOS = ['mode', 'export_type', 'template'];

  function saveProfile() {
    if (!$('#rememberProfile').checked) return;
    const p: SavedProfile = { fields: {}, radios: {}, accent: $('#accent').value };
    PROFILE_IDS.forEach(function (id) { p.fields[id] = $('#' + id).value; });
    PROFILE_RADIOS.forEach(function (n) { p.radios[n] = checkedValue(n); });
    const logo = $('#logo_data').value;
    const sig = $('#signature_data').value;
    if (logo.length < 1500000) p.logo = logo;
    if (sig.length < 1000000) p.signature = sig;
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); }
    catch { delete p.logo; delete p.signature; try { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch {} }
  }

  function loadProfile() {
    let p: SavedProfile | null;
    try { p = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null') as SavedProfile | null; } catch { p = null; }
    if (!p) return false;
    Object.keys(p.radios || {}).forEach(function (n) {
      const r = form.querySelector('input[name="' + n + '"][value="' + p.radios[n] + '"]');
      if (r instanceof HTMLInputElement) r.checked = true;
    });
    Object.keys(p.fields || {}).forEach(function (id) { const el = $('#' + id); if (el) el.value = p.fields[id]; });
    if (p.accent) setAccent(p.accent);
    if (p.logo) setImage('logo', p.logo);
    if (p.signature) setImage('signature', p.signature);
    $$('.default-rate').forEach(function (el) { el.dataset.prev = el.value; });
    return true;
  }

  $('#rememberProfile').addEventListener('change', function (e) {
    const box = e.target;
    if (box instanceof HTMLInputElement && !box.checked) { try { localStorage.removeItem(PROFILE_KEY); } catch { /* storage can be blocked */ } }
  });

  function nextInvoiceNumber(last?: string) {
    const m = /^(.*?)(\d+)(\D*)$/.exec(last || '');
    if (!m) return '';
    const n = String(parseInt(m[2], 10) + 1);
    return m[1] + n.padStart(m[2].length, '0') + m[3];
  }

  /* ---------------- Download ---------------- */

  const downloadStatusEl = $('#downloadStatus');

  function setDownloadStatus(message: string, tone?: string) {
    if (!downloadStatusEl) return;
    if (!message) {
      downloadStatusEl.hidden = true;
      downloadStatusEl.textContent = '';
      downloadStatusEl.classList.remove('is-warn', 'is-ok');
      return;
    }
    downloadStatusEl.hidden = false;
    downloadStatusEl.textContent = message;
    downloadStatusEl.classList.remove('is-warn', 'is-ok');
    if (tone) downloadStatusEl.classList.add(tone);
  }

  function parsePdfErrorBody(text: string, contentType: string): { errors: string[]; issues: ClientIssue[] } {
    let errors: string[] = [];
    let issues: ClientIssue[] = [];
    if ((contentType || '').indexOf('application/json') !== -1) {
      try {
        const data = JSON.parse(text);
        if (data && Array.isArray(data.errors)) errors = data.errors;
        if (data && Array.isArray(data.issues)) {
          issues = data.issues.filter((item: unknown): item is ClientIssue => {
            return !!item && typeof item === 'object' && typeof (item as ClientIssue).message === 'string';
          });
        }
      } catch {}
    }
    if (!errors.length && text) {
      const liRe = /<li[^>]*>([^<]+)<\/li>/gi;
      let m;
      while ((m = liRe.exec(text))) errors.push(m[1].trim());
    }
    if (!errors.length && text) {
      const plain = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (plain) errors = [plain.slice(0, 240)];
    }
    return { errors: errors, issues: issues };
  }

  function focusFirstInvalidField() {
    if (lastIssues.length) focusIssue(lastIssues[0]);
  }

  function filenameFromDisposition(header: string | null, fallback: string) {
    const match = /filename="([^"]+)"/.exec(header || '');
    return (match && match[1]) || fallback || 'invoice.pdf';
  }

  function savePdfFileAnchor(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name || 'invoice.pdf';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function savePdfViaIframe() {
    const prevTarget = form.target;
    form.target = 'pdfDownloadFrame';
    form.submit();
    form.target = prevTarget || '';
  }

  function savePdfBlob(blob: Blob, name: string) {
    const savePicker = (window as Window & {
      showSaveFilePicker?: (options: {
        suggestedName: string;
        types: Array<{ description: string; accept: Record<string, string[]> }>;
      }) => Promise<{ createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }> }>;
    }).showSaveFilePicker;
    if (typeof savePicker === 'function') {
      return savePicker({
        suggestedName: name,
        types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }],
      }).then(function (handle) {
        return handle.createWritable().then(function (writable) {
          return writable.write(blob).then(function () { return writable.close(); });
        });
      }).then(function () {
        setDownloadStatus('PDF saved.', 'is-ok');
        return true;
      }).catch(function (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return false;
        savePdfFileAnchor(blob, name);
        return true;
      });
    }
    savePdfFileAnchor(blob, name);
    setDownloadStatus('If the download did not start, check your browser’s download bar or pop-up settings.', 'is-warn');
    return Promise.resolve(true);
  }

  function fetchInvoicePdf(): Promise<{ ok: true; blob: Blob; name: string } | { ok: false; errors: string[]; issues: ClientIssue[] }> {
    return fetch('/api/invoice/pdf', {
      method: 'POST',
      headers: { Accept: 'application/pdf, application/json' },
      body: new FormData(form),
    }).then(function (r) {
      const type = r.headers.get('Content-Type') || '';
      if (r.ok && type.indexOf('application/pdf') !== -1) {
        const name = filenameFromDisposition(r.headers.get('Content-Disposition'), 'invoice.pdf');
        return r.blob().then(function (blob) { return { ok: true, blob: blob, name: name }; });
      }
      return r.text().then(function (text) {
        const parsed = parsePdfErrorBody(text, type);
        return { ok: false, errors: parsed.errors, issues: parsed.issues };
      });
    });
  }

  $('#downloadBtn').addEventListener('click', function (event) {
    const btn = event.currentTarget;
    if (!(btn instanceof HTMLButtonElement)) return;
    setDownloadStatus('');
    ensurePreviewForDownload().then(function (bundle) {
      if (bundle === null) {
        setDownloadStatus('Could not reach the server. Please try again.', 'is-warn');
        return;
      }
      if (bundle.errors.length) {
        lastErrors = bundle.errors;
        renderIssues(bundle.issues);
        const n = bundle.errors.length;
        setDownloadStatus(
          n === 1
            ? 'Fix 1 item below, then download again.'
            : 'Fix ' + n + ' items below, then download again.',
          'is-warn'
        );
        const dock = $('#issuesDock');
        if (dock) dock.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        focusFirstInvalidField();
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Preparing PDF…';
      return fetchInvoicePdf()
        .then(function (result) {
          if (!result.ok) {
            lastErrors = result.errors || ['The PDF could not be generated.'];
            lastIssues = normalizeIssues(result.issues, lastErrors);
            renderIssues(lastIssues);
            setDownloadStatus(lastErrors[0] || 'The PDF could not be generated.', 'is-warn');
            if (typeof console !== 'undefined' && console.error) {
              console.error('Invoice PDF error', lastErrors);
            }
            return;
          }
          return savePdfBlob(result.blob, result.name).then(function (saved) {
            if (!saved) {
              setDownloadStatus('Download cancelled.', 'is-warn');
              return;
            }
            saveProfile();
            try { localStorage.setItem(LAST_NO_KEY, $('#invoice_number').value.trim()); } catch {}
            if (!downloadStatusEl || downloadStatusEl.classList.contains('is-warn')) {
              setDownloadStatus('PDF ready — check your downloads folder.', 'is-ok');
            }
          }).catch(function () {
            savePdfViaIframe();
            setDownloadStatus('PDF is being prepared in the background. Check your downloads folder.', 'is-ok');
            saveProfile();
            try { localStorage.setItem(LAST_NO_KEY, $('#invoice_number').value.trim()); } catch {}
          });
        })
        .catch(function () {
          savePdfViaIframe();
          setDownloadStatus('Generating PDF via form submit — check your downloads folder.', 'is-ok');
        })
        .then(function () {
          btn.disabled = false;
          btn.textContent = 'Download PDF';
        });
    }).catch(function () {
      setDownloadStatus('Something went wrong. Please try again.', 'is-warn');
    }).then(function () {
      btn.disabled = false;
      btn.textContent = 'Download PDF';
    });
  });

  /* ---------------- Samples & reset ---------------- */

  const SAMPLES: Record<string, SamplePreset> = {
    no_tax: {
      fields: {
        seller_name: 'Harbour Lane Trading Ltd', seller_tax_id_intl: '71234567', seller_country: 'Hong Kong',
        seller_address: 'Unit 1203, 12/F, Wing On Centre\n111 Connaught Road Central, Sheung Wan',
        seller_email: 'accounts@harbourlane.hk', seller_phone: '+852 2123 4567', seller_website: 'www.harbourlane.hk',
        buyer_name: 'Pacific Crest Retail Ltd', buyer_country: 'Hong Kong',
        buyer_address: '18/F, Times Square Tower 2\n1 Matheson Street, Causeway Bay', buyer_email: 'ap@pacificcrest.hk',
        bank_account_name: 'Harbour Lane Trading Ltd', bank_name: 'HSBC Hong Kong', bank_account_number: '123-456789-001',
        bank_code: '004', bank_swift: 'HSBCHKHHHKH', bank_fps: '1234567',
        notes: 'Thank you for your business!', terms: 'Payment due within 15 days by bank transfer or FPS.\nPlease quote the invoice number with your payment.'
      },
      items: [
        { description: 'Brand identity design\nLogo, colour palette and typography guide', qty: 1, unit: 'project', price: 18000 },
        { description: 'Website landing page (responsive)', qty: 1, unit: 'page', price: 12500 },
        { description: 'Content updates', qty: 6, unit: 'hrs', price: 650, discount: 10 }
      ]
    },
    in_gst: {
      fields: {
        seller_name: 'Apex Cyber Dynamics Pvt Ltd', seller_tax_id: '27AAPFU0939F1ZV',
        seller_address: 'Unit 402, Trade Tower, Bandra Kurla Complex\nMumbai, Maharashtra 400051',
        seller_email: 'billing@apexcyber.in', seller_phone: '+91 98200 94821',
        buyer_name: 'Vanguard Solutions LLP', buyer_tax_id: '29AAGCB7383J1Z4',
        buyer_address: '840 Tech Park, Whitefield\nBengaluru, Karnataka 560066', buyer_email: 'accounts@vanguard.in',
        bank_account_name: 'Apex Cyber Dynamics Pvt Ltd', bank_name: 'HDFC Bank', bank_account_number: '50200049281049',
        bank_ifsc: 'HDFC0000060', bank_upi: 'apexcyber@hdfcbank',
        terms: 'Payment due within 15 days.\nInterest @ 18% p.a. on delayed payments.'
      },
      items: [
        { description: 'Cloud architecture consulting', hsn: '998313', qty: 1, unit: 'nos', price: 85000, tax_rate: 18 },
        { description: 'DevSecOps implementation', hsn: '998314', qty: 40, unit: 'hrs', price: 1500, tax_rate: 18 }
      ]
    },
    in_export: {
      fields: {
        seller_name: 'RunExe Technology', seller_tax_id: '27AAPFU0939F1ZV', lut_arn: 'AD270326000123X',
        seller_address: 'Office 12, Hinjewadi Phase 1\nPune, Maharashtra 411057', seller_email: 'info@runexe.tech',
        buyer_name: 'Harbour Lane Trading Ltd', buyer_country: 'Hong Kong', buyer_tax_id_intl: '71234567',
        buyer_address: 'Unit 1203, Wing On Centre\n111 Connaught Road Central, Sheung Wan',
        bank_account_name: 'RunExe Technology', bank_name: 'ICICI Bank', bank_account_number: '000405123456',
        bank_ifsc: 'ICIC0000004', bank_swift: 'ICICINBBCTS',
        terms: 'Payment due within 30 days by SWIFT transfer. Bank charges are borne by the client.'
      },
      items: [
        { description: 'Custom inventory web application — milestone 2', hsn: '998314', qty: 1, unit: 'milestone', price: 4800 },
        { description: 'Cloud hosting & maintenance (monthly)', hsn: '998315', qty: 3, unit: 'months', price: 350 }
      ]
    },
    custom_tax: {
      currency: 'AED',
      fields: {
        seller_name: 'Gulf Bright Supplies LLC', seller_tax_id_intl: '100234567800003', seller_country: 'United Arab Emirates',
        tax_name: 'VAT', tax_id_label: 'TRN', default_rate_custom: '5',
        seller_address: 'Office 804, Al Moosa Tower 2\nSheikh Zayed Road, Dubai', seller_email: 'sales@gulfbright.ae',
        buyer_name: 'Oasis Hospitality FZE', buyer_country: 'United Arab Emirates',
        buyer_address: 'Plot 22, Jebel Ali Free Zone, Dubai',
        bank_account_name: 'Gulf Bright Supplies LLC', bank_name: 'Emirates NBD', bank_iban: 'AE070331234567890123456',
        bank_swift: 'EBILAEAD'
      },
      items: [
        { description: 'Commercial coffee machine', qty: 2, unit: 'pcs', price: 6200, tax_rate: 5 },
        { description: 'Installation & training', qty: 1, unit: 'job', price: 900, tax_rate: 5 }
      ]
    }
  };

  $('#sampleBtn').addEventListener('click', function () {
    const m = mode();
    const s = SAMPLES[m];
    const modeSettings = ['tax_name', 'tax_id_label', 'default_rate_custom', 'seller_country'];
    Object.keys(SAMPLES).forEach(function (k) {
      Object.keys(SAMPLES[k].fields).forEach(function (id) {
        const el = $('#' + id);
        if (el && !(id in s.fields) && modeSettings.indexOf(id) === -1) el.value = '';
      });
    });
    Object.keys(s.fields).forEach(function (id) { const el = $('#' + id); if (el) el.value = s.fields[id] || ''; });
    $('#currency').value = s.currency || (m === 'in_export' ? 'USD' : MODE_DEFAULTS[m].currency || 'USD');
    if (!$('#invoice_number').value) $('#invoice_number').value = 'INV-' + new Date().getFullYear() + '-001';
    posAuto = true;
    setRows(s.items);
    $$('.gst-card').forEach(function (c) { c.hidden = true; c.dataset.gstin = ''; });
    $('#bank_name').dataset.auto = '0';
    $$('.gstin').forEach(handleGstin);
    applyPaymentTerms();
    applyVisibility();
    updateSupplyHint();
    refreshLookups();
    schedulePreview();
  });

  $('#clearBtn').addEventListener('click', function () {
    if (!confirm('Clear all fields? Your saved business profile stays on this device.')) return;
    const keep = { mode: mode(), template: checkedValue('template'), accent: $('#accent').value };
    form.reset();
    const keptMode = form.querySelector('input[name="mode"][value="' + keep.mode + '"]');
    const keptTemplate = form.querySelector('input[name="template"][value="' + keep.template + '"]');
    if (keptMode instanceof HTMLInputElement) keptMode.checked = true;
    if (keptTemplate instanceof HTMLInputElement) keptTemplate.checked = true;
    setAccent(keep.accent);
    setImage('logo', '');
    setImage('signature', '');
    applyGeoFields();
    $$('.gst-card').forEach(function (c) { c.hidden = true; c.dataset.gstin = ''; });
    $('#bank_name').dataset.auto = '0';
    $$('.gstin').forEach(handleGstin);
    $('#shipFields').hidden = true;
    posAuto = true;
    onModeChange();
    setRows([]);
    applyPaymentTerms();
    schedulePreview();
  });

  /* ---------------- Init ---------------- */

  const hadProfile = loadProfile();
  setAccent($('#accent').value);
  let lastNo = null;
  try { lastNo = localStorage.getItem(LAST_NO_KEY); } catch {}
  if (lastNo) {
    $('#invoice_number').value = nextInvoiceNumber(lastNo);
  }
  if (!hadProfile) {
    applyGeoDefaults();
    onModeChange();
  }
  setRows([]);
  applyVisibility();
  $$('.gstin').forEach(handleGstin);
  applyPaymentTerms();
  updateSupplyHint();
  refreshLookups();
  runPreview();
})();

return () => {};
}
