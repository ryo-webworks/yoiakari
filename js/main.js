// 演出の有効化（html.motion）は index.html の <head> のインラインスクリプトで行う

function initMobileNav() {
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('global-nav');
  if (!toggle || !nav) return;

  function setOpen(open) {
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'メニューを閉じる' : 'メニューを開く');
  }

  toggle.addEventListener('click', function () {
    setOpen(!nav.classList.contains('is-open'));
  });

  nav.addEventListener('click', function (e) {
    if (e.target.closest('a')) setOpen(false);
  });

  window.addEventListener('resize', function () {
    if (window.innerWidth >= 768) setOpen(false);
  });
}

function initMenuTabs() {
  var tabs = Array.prototype.slice.call(document.querySelectorAll('[data-tab]'));
  var panels = Array.prototype.slice.call(document.querySelectorAll('[data-panel]'));
  if (tabs.length === 0 || panels.length === 0) return;

  function select(name, focus) {
    tabs.forEach(function (tab) {
      var on = tab.getAttribute('data-tab') === name;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      if (on && focus) tab.focus();
    });
    panels.forEach(function (panel) {
      panel.hidden = panel.getAttribute('data-panel') !== name;
    });
  }

  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () {
      select(tab.getAttribute('data-tab'), false);
    });
    tab.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      var next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      select(next.getAttribute('data-tab'), true);
    });
  });
}

function initDemoForms() {
  var forms = document.querySelectorAll('form[data-demo-form]');
  if (forms.length === 0) return;

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // 予約日は今日以降だけ選べる（ローカル時間で計算）
  var now = new Date();
  var today = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
  Array.prototype.forEach.call(document.querySelectorAll('input[type="date"]'), function (d) {
    d.min = today;
  });

  Array.prototype.forEach.call(forms, function (form) {
    // JSが動くときだけ送信ボタンを有効にする（JSなしだと個人情報がURLに出てしまうため）
    var submitBtn = form.querySelector('.form-submit');
    if (submitBtn) submitBtn.disabled = false;

    // 電話かメール、どちらか1つは必須
    var either = Array.prototype.slice.call(form.querySelectorAll('[data-contact-either]'));
    function checkEither() {
      if (either.length === 0) return;
      var any = either.some(function (el) { return el.value.trim() !== ''; });
      either.forEach(function (el) { el.setCustomValidity(''); });
      if (!any) either[0].setCustomValidity('電話番号かメールアドレスのどちらかを入力してください');
    }
    either.forEach(function (el) {
      el.addEventListener('input', checkEither);
      el.addEventListener('change', checkEither);
    });
    checkEither();

    // submit は入力チェックを通ったときだけ発火する。送信はせず、完了表示だけ出す
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var done = form.parentNode.querySelector('.form-done');
      form.hidden = true;
      if (done) {
        done.hidden = false;
        done.focus();
      }
    });
  });
}

// 昼から夜へ：スクロール量から --p（0〜1）を出して #daynight に渡す
function initDayNight() {
  var section = document.getElementById('daynight');
  if (!section || !document.documentElement.classList.contains('motion')) return;
  var sticky = section.querySelector('.daynight-sticky') || section;

  var sectionTop = 0;
  var range = 1;
  var lastP = '';
  var ticking = false;

  // 位置と高さは読み込み時とリサイズ時だけ測る（毎フレーム測らない）
  function measure() {
    sectionTop = section.getBoundingClientRect().top + window.scrollY;
    range = Math.max(section.offsetHeight - sticky.offsetHeight, 1);
  }

  function update() {
    ticking = false;
    var p = (window.scrollY - sectionTop) / range;
    p = Math.min(Math.max(p, 0), 1).toFixed(3);
    if (p === lastP) return;
    lastP = p;
    section.style.setProperty('--p', p);
  }

  function requestUpdate() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(update);
  }

  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', function () {
    measure();
    requestUpdate();
  }, { passive: true });
  window.addEventListener('load', function () {
    measure();
    update();
  });

  measure();
  update();
}

// ふわっと表示：画面に入ったら .is-visible を付ける（1回だけ）
function initReveal() {
  var items = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
  if (items.length === 0) return;

  function showAll() {
    items.forEach(function (el) { el.classList.add('is-visible'); });
  }

  if (!document.documentElement.classList.contains('motion')) {
    showAll();
    return;
  }
  if (!('IntersectionObserver' in window)) {
    showAll();
    return;
  }

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -10% 0px' });

  items.forEach(function (el) { observer.observe(el); });
}

// コンセプトの画像：スクロールに合わせて枠の中で少しだけ上下に動かす（視差）
// 画面の近くにある行だけ計算し、img には --py（最大±24px）を渡す
function initConceptParallax() {
  var rows = Array.prototype.slice.call(document.querySelectorAll('#concept .concept-point'));
  if (rows.length === 0 || !document.documentElement.classList.contains('motion')) return;
  if (!('IntersectionObserver' in window)) return;

  var MAX = 24;
  var active = [];
  var ticking = false;

  function update() {
    ticking = false;
    var vh = window.innerHeight;
    active.forEach(function (row) {
      var rect = row.getBoundingClientRect();
      // 行の中心が画面の中心にあるとき0、画面の下端／上端に近づくほど±1
      var p = (rect.top + rect.height / 2 - vh / 2) / (vh / 2 + rect.height / 2);
      p = Math.min(Math.max(p, -1), 1);
      row.style.setProperty('--py', (-p * MAX).toFixed(1) + 'px');
    });
  }

  function requestUpdate() {
    if (ticking || active.length === 0) return;
    ticking = true;
    window.requestAnimationFrame(update);
  }

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      var i = active.indexOf(entry.target);
      if (entry.isIntersecting && i === -1) active.push(entry.target);
      if (!entry.isIntersecting && i !== -1) active.splice(i, 1);
    });
    requestUpdate();
  }, { rootMargin: '100px 0px' });

  rows.forEach(function (row) { observer.observe(row); });
  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate, { passive: true });
}

document.addEventListener('DOMContentLoaded', function () {
  initMobileNav();
  initMenuTabs();
  initDemoForms();
  initDayNight();
  initReveal();
  initConceptParallax();
});
