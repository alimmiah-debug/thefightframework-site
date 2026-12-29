/* The Fight Framework: cookie consent and Google Analytics 4 (Consent Mode v2).
   GA4 loads ONLY after the visitor clicks Accept. Nothing is requested from Google before consent. */
(function () {
  'use strict';

  /* GA4 Measurement ID (property 571578271) */
  var GA_MEASUREMENT_ID = 'G-ZYM0JQ7QGC';

  var STORAGE_KEY = 'ff_cookie_consent';
  var CONSENT_VERSION = 1;
  var isPlaceholder = !/^G-[A-Z0-9]+$/.test(GA_MEASUREMENT_ID) || /^G-X+$/.test(GA_MEASUREMENT_ID);
  var gaLoaded = false;

  function log(msg) {
    if (window.console && console.info) console.info('[FF consent] ' + msg);
  }

  /* Consent Mode v2 defaults: everything denied before anything else runs. */
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;
  gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'denied',
    wait_for_update: 500
  });

  function readChoice() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      return obj && (obj.choice === 'accepted' || obj.choice === 'rejected') ? obj.choice : null;
    } catch (e) { return null; }
  }

  function saveChoice(choice) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ choice: choice, version: CONSENT_VERSION, date: new Date().toISOString() }));
    } catch (e) { /* storage unavailable: the banner will show again next visit */ }
  }

  function loadGA() {
    gtag('consent', 'update', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied'
    });
    log('consent update: analytics_storage granted; ad_storage, ad_user_data and ad_personalization stay denied.');
    if (isPlaceholder) {
      log('Measurement ID is the placeholder ' + GA_MEASUREMENT_ID + ', so gtag.js is not loaded and no Google request is made.');
      return;
    }
    if (gaLoaded) return;
    gaLoaded = true;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA_MEASUREMENT_ID);
    document.head.appendChild(s);
    gtag('js', new Date());
    gtag('config', GA_MEASUREMENT_ID, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false
    });
    log('gtag.js loaded for ' + GA_MEASUREMENT_ID + ' (Google signals off, ad personalisation off).');
  }

  function deleteGACookies() {
    var names = document.cookie.split(';').map(function (c) { return c.split('=')[0].trim(); })
      .filter(function (n) { return n === '_ga' || n.indexOf('_ga_') === 0 || n === '_gid' || n.indexOf('_gat') === 0; });
    var host = window.location.hostname;
    var parts = host.split('.');
    var domains = [''];
    for (var i = 0; i < parts.length - 1; i++) {
      var d = parts.slice(i).join('.');
      domains.push(d, '.' + d);
    }
    var paths = ['/'];
    var segs = window.location.pathname.split('/');
    if (segs.length > 2 && segs[1]) paths.push('/' + segs[1]);
    names.forEach(function (n) {
      domains.forEach(function (d) {
        paths.forEach(function (p) {
          document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; path=' + p + (d ? '; domain=' + d : '');
        });
      });
    });
    var left = document.cookie.split(';').map(function (c) { return c.split('=')[0].trim(); })
      .filter(function (n) { return n === '_ga' || n.indexOf('_ga_') === 0; });
    log(names.length ? 'Deleted Google Analytics cookies: ' + names.join(', ') + (left.length ? ' (still present: ' + left.join(', ') + ')' : '') : 'No Google Analytics cookies to delete.');
  }

  /* ---------- Banner ---------- */
  var banner = null;
  var lastFocus = null;

  function policyHref() {
    var el = document.currentScript || document.querySelector('script[src*="consent.js"]');
    var src = el ? el.getAttribute('src') : 'consent.js';
    return src.replace(/consent\.js.*$/, '') + 'cookies.html';
  }
  var POLICY_HREF = policyHref();

  function buildBanner() {
    if (banner) return banner;
    banner = document.createElement('div');
    banner.className = 'cookie-banner';
    banner.id = 'cookie-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-modal', 'false');
    banner.setAttribute('aria-labelledby', 'cookie-banner-title');
    banner.setAttribute('aria-describedby', 'cookie-banner-text');
    banner.setAttribute('tabindex', '-1');
    banner.hidden = true;
    banner.innerHTML =
      '<div class="cookie-banner__inner">' +
        '<div class="cookie-banner__copy">' +
          '<p class="cookie-banner__title" id="cookie-banner-title">Cookies on The Fight Framework</p>' +
          '<p class="cookie-banner__text" id="cookie-banner-text"><span class="cookie-banner__long">We\'d like to use analytics cookies (Google Analytics) to understand how the site is used. We\'ll only use them if you say yes. You can change your choice at any time in Cookie settings.</span> <span class="cookie-banner__short">Analytics cookies? Only if you accept.</span> <a href="' + POLICY_HREF + '">Cookie Policy</a></p>' +
        '</div>' +
        '<div class="cookie-banner__actions">' +
          '<button type="button" class="cookie-banner__btn" data-cookie-accept>Accept</button>' +
          '<button type="button" class="cookie-banner__btn" data-cookie-reject>Reject</button>' +
        '</div>' +
      '</div>';
    var skip = document.querySelector('a.skip');
    if (skip && skip.parentNode === document.body) document.body.insertBefore(banner, skip.nextSibling);
    else document.body.insertBefore(banner, document.body.firstChild);
    banner.querySelector('[data-cookie-accept]').addEventListener('click', accept);
    banner.querySelector('[data-cookie-reject]').addEventListener('click', reject);
    return banner;
  }

  function showBanner(moveFocus) {
    buildBanner();
    banner.hidden = false;
    document.documentElement.classList.add('cookie-banner-open');
    if (moveFocus) {
      lastFocus = document.activeElement;
      banner.focus({ preventScroll: true });
    }
    log('Cookie banner shown.');
  }

  function hideBanner(returnFocus) {
    if (!banner) return;
    banner.hidden = true;
    document.documentElement.classList.remove('cookie-banner-open');
    if (returnFocus && lastFocus && typeof lastFocus.focus === 'function' && document.contains(lastFocus)) {
      lastFocus.focus({ preventScroll: true });
    }
    lastFocus = null;
  }

  function accept() {
    saveChoice('accepted');
    log('Visitor chose Accept.');
    loadGA();
    hideBanner(true);
  }

  function reject() {
    var previous = readChoice();
    saveChoice('rejected');
    log('Visitor chose Reject.');
    gtag('consent', 'update', {
      analytics_storage: 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied'
    });
    if (previous === 'accepted' || gaLoaded) {
      log('Consent withdrawn.');
      deleteGACookies();
      if (gaLoaded) { window.location.reload(); return; }
    } else {
      deleteGACookies();
    }
    hideBanner(true);
  }

  function init() {
    var choice = readChoice();
    log('Consent Mode v2 default: all storage denied. Stored choice: ' + (choice || 'none') + '.');
    if (choice === 'accepted') {
      loadGA();
    } else {
      if (choice === 'rejected') deleteGACookiesQuiet();
      if (!choice) showBanner(false);
    }
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-cookie-settings]') : null;
      if (!t) return;
      e.preventDefault();
      log('Cookie settings opened from the footer.');
      showBanner(true);
    });
  }

  function deleteGACookiesQuiet() {
    if (/(^|;\s*)_ga/.test(document.cookie)) deleteGACookies();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
