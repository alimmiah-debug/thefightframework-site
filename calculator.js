
/* "What you could be losing" calculator. Plain JavaScript.
   Works only in the visitor's browser: no tracking, no network calls, no storage. */
(function () {
  var form = document.getElementById('calc-form');
  if (!form) return;
  var ids = { missed: 'calc-missed', join: 'calc-join', price: 'calc-price', months: 'calc-months' };
  var el = {};
  for (var k in ids) el[k] = document.getElementById(ids[k]);
  var outMonth = document.getElementById('calc-month');
  var outYear = document.getElementById('calc-year');
  var outLife = document.getElementById('calc-life');
  var lifeRow = document.getElementById('calc-life-row');
  var status = document.getElementById('calc-status');
  var error = document.getElementById('calc-error');
  var gbpWhole = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: 0, maximumFractionDigits: 0 });
  var gbpPence = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var DASH = '\u2013';

  function money(n) {
    n = Math.round(n * 100) / 100;
    return n % 1 === 0 ? gbpWhole.format(n) : gbpPence.format(n);
  }
  // Returns { state: 'empty' | 'bad' | 'ok', value: number }
  function read(input) {
    var raw = String(input.value).trim();
    if (raw === '') return { state: input.validity && input.validity.badInput ? 'bad' : 'empty' };
    var n = Number(raw);
    if (!isFinite(n)) return { state: 'bad' };
    return { state: 'ok', value: n };
  }
  function clearResults(msg) {
    outMonth.textContent = DASH;
    outYear.textContent = DASH;
    outLife.textContent = DASH;
    lifeRow.hidden = true;
    status.textContent = msg;
  }
  function update() {
    var names = { missed: 'missed calls or enquiries a month', join: 'percentage who would normally join', price: 'monthly membership price', months: 'average months a member stays' };
    var v = {}, problems = [];
    ['missed', 'join', 'price', 'months'].forEach(function (key) {
      var r = read(el[key]);
      el[key].removeAttribute('aria-invalid');
      if (r.state === 'bad') { problems.push('Please enter ' + names[key] + ' as a number.'); el[key].setAttribute('aria-invalid', 'true'); }
      else if (r.state === 'ok' && r.value < 0) { problems.push('Please enter ' + names[key] + ' as 0 or more.'); el[key].setAttribute('aria-invalid', 'true'); }
      v[key] = r;
    });
    if (v.join.state === 'ok' && v.join.value > 100) {
      v.join.value = 100;
      el.join.value = '100';
    }
    if (problems.length) {
      error.textContent = problems.join(' ');
      error.hidden = false;
      clearResults('Check the numbers you entered.');
      return;
    }
    error.hidden = true;
    error.textContent = '';
    var required = ['missed', 'join', 'price'];
    var missing = required.filter(function (key) { return v[key].state === 'empty'; });
    if (missing.length) {
      clearResults(missing.length === 3 ? 'Enter your numbers to see an estimate.' : 'Fill in the first three fields to see an estimate.');
      return;
    }
    var month = v.missed.value * (v.join.value / 100) * v.price.value;
    outMonth.textContent = money(month);
    outYear.textContent = money(month * 12);
    if (v.months.state === 'ok') {
      outLife.textContent = money(month * v.months.value);
      lifeRow.hidden = false;
    } else {
      lifeRow.hidden = true;
      outLife.textContent = DASH;
    }
    status.textContent = 'Estimate based only on the numbers you enter.';
  }
  ['input', 'change'].forEach(function (ev) { form.addEventListener(ev, update); });
  form.addEventListener('submit', function (e) { e.preventDefault(); update(); });
  update();
})();
