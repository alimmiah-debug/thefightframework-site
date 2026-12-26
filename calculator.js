/* "What you could be losing" calculator. Plain JavaScript.
   Works only in the visitor's browser: no tracking, no network calls, no storage. */
(function () {
  var form = document.getElementById('calc-form');
  if (!form) return;
  var ids = { missed: 'calc-missed', join: 'calc-join', price: 'calc-price', weekly: 'calc-weekly' };
  var names = { missed: 'missed calls or enquiries a month', join: 'percentage who would normally become clients', price: 'price per session', weekly: 'sessions per client per week' };
  var el = {};
  for (var k in ids) el[k] = document.getElementById(ids[k]);
  var weeksInputs = form.ownerDocument.querySelectorAll('input[name="calc-weeks"]');
  var out = {
    month: document.getElementById('calc-month'),
    year: document.getElementById('calc-year'),
    pkg: document.getElementById('calc-pkg'),
    pkgs: document.getElementById('calc-pkgs')
  };
  var weeksLabel = document.getElementById('calc-weeks-label');
  var status = document.getElementById('calc-status');
  var error = document.getElementById('calc-error');
  var gbp = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });
  var DASH = '\u2013';
  var WEEKS_PER_MONTH = 4.33;

  function money(n) { return gbp.format(Math.round(n)); }
  function read(input) {
    var raw = String(input.value).trim();
    if (raw === '') return { state: input.validity && input.validity.badInput ? 'bad' : 'empty' };
    var n = Number(raw);
    if (!isFinite(n)) return { state: 'bad' };
    return { state: 'ok', value: n };
  }
  function weeks() {
    for (var i = 0; i < weeksInputs.length; i++) if (weeksInputs[i].checked) return Number(weeksInputs[i].value) || 12;
    return 12;
  }
  function clearResults(msg) {
    for (var key in out) out[key].textContent = DASH;
    status.textContent = msg;
  }
  function update() {
    var v = {}, problems = [];
    ['missed', 'join', 'price', 'weekly'].forEach(function (key) {
      var r = read(el[key]);
      el[key].removeAttribute('aria-invalid');
      if (r.state === 'bad') { problems.push('Please enter ' + names[key] + ' as a number.'); el[key].setAttribute('aria-invalid', 'true'); }
      else if (r.state === 'ok' && r.value < 0) { problems.push('Please enter ' + names[key] + ' as 0 or more.'); el[key].setAttribute('aria-invalid', 'true'); }
      v[key] = r;
    });
    if (v.join.state === 'ok' && v.join.value > 100) { v.join.value = 100; el.join.value = '100'; }
    var w = weeks();
    weeksLabel.textContent = String(w);
    if (problems.length) {
      error.textContent = problems.join(' ');
      error.hidden = false;
      clearResults('Check the numbers you entered.');
      return;
    }
    error.hidden = true;
    error.textContent = '';
    var keys = ['missed', 'join', 'price', 'weekly'];
    var missing = keys.filter(function (key) { return v[key].state === 'empty'; });
    if (missing.length) {
      clearResults(missing.length === 3 && v.weekly.state === 'ok' ? 'Enter your numbers to see an estimate.' : 'Fill in all four fields to see an estimate.');
      return;
    }
    var clients = v.missed.value * (v.join.value / 100);
    var perClientMonth = v.price.value * v.weekly.value * WEEKS_PER_MONTH;
    var month = clients * perClientMonth;
    var pkg = v.price.value * v.weekly.value * w;
    out.month.textContent = money(month);
    out.year.textContent = money(month * 12);
    out.pkg.textContent = money(pkg);
    out.pkgs.textContent = money(clients * pkg);
    status.textContent = 'Estimate based only on the numbers you enter.';
  }
  ['input', 'change'].forEach(function (ev) {
    form.addEventListener(ev, update);
    for (var i = 0; i < weeksInputs.length; i++) weeksInputs[i].addEventListener(ev, update);
  });
  form.addEventListener('submit', function (e) { e.preventDefault(); update(); });
  update();
})();
