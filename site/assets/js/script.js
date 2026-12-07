// Чистка 74 — химчистка мебели — общий скрипт сайта
(function () {
  'use strict';

  // Правило висячих слов (Мильчин): короткие предлоги, союзы и частицы
  // не остаются в конце строки — после них неразрывный пробел.
  var HANG = /(^|[^0-9A-Za-zА-Яа-яЁё\-])(а|и|в|во|к|ко|о|об|обо|от|с|со|у|я|за|из|изо|на|над|до|не|ни|но|да|же|для|без|или|при|про|под|что|как|это|то|так|уже|чем|по|через|перед|между|после|чтобы|ведь|лишь|даже|если|когда|где|тут|там|вот|мы|вы|он|она|оно|они|мой|наш|ваш|их|его|её) (?=\S)/gi;
  function typoText(t) {
    var prev;
    do { prev = t; t = t.replace(HANG, '$1$2\u00a0'); } while (t !== prev);
    return t.replace(/ (же|ли|ль|бы|б)(?![0-9A-Za-zА-Яа-яЁё])/gi, '\u00a0$1')
            .replace(/ (—|–)/g, '\u00a0$1')
            .replace(/(\d) (?=(₽|шт|м²|%))/g, '$1\u00a0');
  }
  function typograf(root) {
    if (!root) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n;
    while ((n = w.nextNode())) { var v = typoText(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; }
  }

  // Мобильное меню
  var burger = document.querySelector('[data-burger]');
  var mobileNav = document.querySelector('[data-mobile-nav]');
  if (burger && mobileNav) {
    burger.addEventListener('click', function () {
      var isOpen = mobileNav.classList.toggle('open');
      burger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      document.body.style.overflow = isOpen ? 'hidden' : '';
    });
    // Закрывать меню при клике по ссылке
    mobileNav.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () {
        mobileNav.classList.remove('open');
        document.body.style.overflow = '';
      });
    });
  }

  // Текущий год в футере
  document.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });

  // Кнопка «Оставить заявку» на карточке вида — подставляем его в комментарий формы
  document.querySelectorAll('[data-order-item]:not([data-popup-order])').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var comment = document.querySelector('#f-comment');
      if (comment) comment.value = btn.getAttribute('data-order-item') + '. ' + comment.value.replace(/^[^.]*\. /, '');
    });
  });

  // Запрет масштабирования щипком (Safari на iPhone игнорирует user-scalable=no)
  ['gesturestart', 'gesturechange'].forEach(function (ev) {
    document.addEventListener(ev, function (e) { e.preventDefault(); }, { passive: false });
  });
  document.addEventListener('touchmove', function (e) {
    if (e.touches && e.touches.length > 1) e.preventDefault();
  }, { passive: false });

  // Всплывающее окно с формой заявки: «Вызвать мастера» и «Оставить заявку»
  var orderModal = document.getElementById('order-modal');
  if (orderModal) {
    var lastFocus = null;
    var openModal = function () {
      lastFocus = document.activeElement;
      orderModal.hidden = false;
      document.documentElement.classList.add('modal-open');
      var first = orderModal.querySelector('input[name="name"]');
      if (first) setTimeout(function () { first.focus(); }, 50);
    };
    var closeModal = function () {
      orderModal.hidden = true;
      document.documentElement.classList.remove('modal-open');
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    };
    document.querySelectorAll('[data-popup-order]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        orderModal.querySelector('[name="comment"]').value = btn.getAttribute('data-order-item') || '';
        openModal();
      });
    });
    orderModal.addEventListener('click', function (e) {
      if (e.target.closest('[data-modal-close]')) closeModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !orderModal.hidden) closeModal();
    });
  }

  // Отправка заявок: POST на /lead.php (основной хостинг) → Telegram-бот.
  // Если сервер не ответил (например, сайт открыт с GitHub Pages), показываем
  // кнопки Telegram и MAX; текст заявки копируется, клиенту остаётся вставить.
  var FALLBACK_CHATS = [['ВКонтакте', 'https://vk.com/chistka74']];
  var LEAD_LABELS = { service: 'Услуга', details: 'Что чистим', price: 'Предварительно', name: 'Имя', phone: 'Телефон', comment: 'Комментарий', source: 'Источник' };

  function sendLead(data, successBox, form) {
    data.source = trafficSource() || '';
    data.page = location.pathname;
    var hp = form && form.querySelector('[name="website"]');
    if (hp) data.website = hp.value;
    var btn = form && form.querySelector('[type="submit"]');
    if (btn) { btn.disabled = true; btn.setAttribute('data-label', btn.textContent); btn.textContent = 'Отправляем…'; }

    function done(ok) {
      if (btn) { btn.disabled = false; btn.textContent = btn.getAttribute('data-label'); }
      if (!successBox) return;
      successBox.classList.add('show');
      if (ok) {
        // После успешной отправки — на страницу благодарности (сначала отдаём цель в Метрику)
        goal('lead_form', { form: data.form }, function () { location.href = '/spasibo'; });
        successBox.textContent = 'Спасибо! Мы свяжемся с вами, чтобы уточнить детали и рассчитать стоимость.';
        if (form && form.hasAttribute('data-order-form')) form.reset();
      } else {
        var lines = [data.form];
        Object.keys(LEAD_LABELS).forEach(function (k) { if (data[k]) lines.push(LEAD_LABELS[k] + ': ' + data[k]); });
        var text = lines.join('\n');
        successBox.innerHTML = 'Для расчёта стоимости напишите нам во ВКонтакте. Текст заявки скопируем, останется вставить его в чат:' +
          FALLBACK_CHATS.map(function (c) {
            return '<a class="btn btn-primary btn-block" style="margin-top:10px" target="_blank" rel="noopener" href="' + c[1] + '">Написать в ' + c[0] + '</a>';
          }).join('');
        successBox.querySelectorAll('a').forEach(function (a) {
          a.addEventListener('click', function () {
            try { if (navigator.clipboard) navigator.clipboard.writeText(text); } catch (err) {}
          });
        });
      }
      typograf(successBox);
    }

    done(false);
  }

  // Невидимое поле-ловушка для спам-ботов в каждой форме
  function addHoneypot(form) {
    if (form.querySelector('[name="website"]')) return;
    var hp = document.createElement('input');
    hp.type = 'text'; hp.name = 'website'; hp.tabIndex = -1; hp.autocomplete = 'off';
    hp.setAttribute('aria-hidden', 'true');
    hp.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;opacity:0';
    form.appendChild(hp);
  }

  function phoneOk(phone) {
    if (phone.value.replace(/\D/g, '').length < 10) {
      phone.focus();
      phone.setCustomValidity('Укажите корректный номер телефона');
      phone.reportValidity();
      return false;
    }
    phone.setCustomValidity('');
    return true;
  }

  document.querySelectorAll('[data-order-form]').forEach(function (form) {
    addHoneypot(form);
    form.addEventListener('submit', function (e) {
      e.preventDefault();

      var name = form.querySelector('[name="name"]');
      var phone = form.querySelector('[name="phone"]');
      var service = form.querySelector('[name="service"]');
      var comment = form.querySelector('[name="comment"]');

      if (phone && !phoneOk(phone)) return;

      sendLead({
        form: 'Заявка с сайта',
        name: name ? name.value : '',
        phone: phone ? phone.value : '',
        service: service ? service.value : '',
        comment: comment ? comment.value : ''
      }, form.parentElement.querySelector('.form-success'), form);
    });
  });


  // Калькулятор стоимости (квиз). Конфигурация с ценами приходит из data-quiz.
  document.querySelectorAll('[data-quiz]').forEach(function (root) {
    var cfg = JSON.parse(root.getAttribute('data-quiz'));
    var items = {};
    cfg.items.forEach(function (it) { items[it.id] = it; });
    function fresh() { return { item: null, option: null, qty: 4, area: 15, leather: false, cushions: null, cushionQty: 2, stains: false, odor: false }; }
    var st = fresh(), ex = cfg.extras;
    var step = 0;

    function rub(n) { return n.toLocaleString('ru-RU') + ' ₽'; }
    function range(a, b) { return a === b ? 'от ' + rub(a) : 'от ' + a.toLocaleString('ru-RU') + ' до ' + rub(b); }
    function r10(n) { return Math.round(n / 10) * 10; }
    function steps() {
      var it = items[st.item];
      var list = ['item'];
      if (!it) return list;
      if (it.kind !== 'fixed') list.push('detail');
      if (it.kind !== 'area') list.push('material');
      if (it.cushions) list.push('cushions');
      list.push('dirt', 'result');
      return list;
    }
    function price() {
      var it = items[st.item], p = 0;
      if (it.kind === 'options') p = it.options[st.option][1];
      if (it.kind === 'fixed') p = it.price;
      if (it.kind === 'qty') {
        p = (st.leather ? it.leather_unit : it.unit) * st.qty;
        if (st.qty >= 12) p *= 0.85; else if (st.qty >= 6) p *= 0.9;
      }
      if (it.kind === 'area') p = Math.max(it.unit * st.area, it.min);
      if (st.leather && it.kind !== 'qty') p *= 1.5;
      var lo = p, hi = p;
      [['cushion', st.cushions === 'clean' ? st.cushionQty : 0], ['stains', st.stains ? 1 : 0], ['odor', st.odor ? 1 : 0]].forEach(function (e) {
        lo += ex[e[0]][0] * e[1]; hi += ex[e[0]][1] * e[1];
      });
      return [r10(lo), r10(hi)];
    }
    function summary() {
      var it = items[st.item], parts = [it.kind === 'options' ? it.label + ': ' + it.options[st.option][0].toLowerCase() : it.label];
      if (it.kind === 'qty') parts.push(st.qty + ' шт');
      if (it.kind === 'area') parts.push(st.area + ' м²');
      if (it.kind !== 'area') parts.push(st.leather ? 'кожа / экокожа' : 'ткань');
      if (st.cushions === 'clean') parts.push('съёмные подушки: ' + st.cushionQty + ' шт');
      if (st.cushions === 'self') parts.push('чехлы подушек клиент стирает сам');
      if (st.stains) parts.push('сложные пятна');
      if (st.odor) parts.push('запах');
      return parts.join(', ');
    }
    function choice(label, sub, active, attrs, iconSvg) {
      return '<button type="button" class="quiz-opt' + (active ? ' active' : '') + '" ' + attrs + '>' +
        (iconSvg ? '<span class="quiz-opt-icon">' + iconSvg + '</span>' : '') +
        '<span class="quiz-opt-label">' + label + '</span>' + (sub ? '<span class="quiz-opt-sub">' + sub + '</span>' : '') + '</button>';
    }
    function render() {
      var list = steps(), name = list[step], it = items[st.item], html = '';
      var total = name === 'item' ? 4 : list.length - 1;
      var shown = Math.min(step + 1, total);
      html += '<div class="quiz-progress"><div class="quiz-progress-bar" style="width:' + (name === 'result' ? 100 : (step / total) * 100) + '%"></div></div>';
      html += '<div class="quiz-step-num">' + (name === 'result' ? 'Готово!' : 'Шаг ' + shown + ' из ' + total) + '</div>';
      if (name === 'item') {
        html += '<h3>Что нужно почистить?</h3><div class="quiz-opts">';
        cfg.items.forEach(function (x) { html += choice(x.label, '', st.item === x.id, 'data-item="' + x.id + '"', x.icon_svg); });
        html += '</div>';
      } else if (name === 'detail') {
        html += '<h3>' + it.question + '</h3>';
        if (it.kind === 'options') {
          html += '<div class="quiz-opts quiz-opts-list">';
          it.options.forEach(function (o, i) { html += choice(o[0], 'от ' + rub(o[1]), st.option === i, 'data-option="' + i + '"'); });
          html += '</div>';
        } else {
          var isQty = it.kind === 'qty';
          html += '<div class="quiz-number"><button type="button" class="quiz-step-btn" data-delta="-1">−</button>' +
            '<input type="number" min="1" max="' + (isQty ? 100 : 1000) + '" value="' + (isQty ? st.qty : st.area) + '" data-num>' +
            '<button type="button" class="quiz-step-btn" data-delta="1">+</button><span>' + (isQty ? 'шт' : 'м²') + '</span></div>';
          html += '<p class="quiz-hint">' + (isQty ? 'Стоимость комплекта уточним по фото.' : 'Минимальный заказ ' + rub(it.min) + '.') + '</p>';
          html += '<div class="quiz-nav"><button type="button" class="btn btn-ghost" data-back>Назад</button><button type="button" class="btn btn-primary" data-next>Далее</button></div>';
        }
      } else if (name === 'material') {
        html += '<h3>Из чего обивка?</h3><div class="quiz-opts quiz-opts-list">' +
          choice('Ткань', 'велюр, рогожка, флок и другие', !st.leather && st._mat, 'data-leather="0"') +
          choice('Кожа или экокожа', it.kind === 'qty' ? 'от ' + rub(it.leather_unit) + ' за стул' : '+50% к стоимости', st.leather, 'data-leather="1"') + '</div>';
      } else if (name === 'cushions') {
        html += '<h3>Есть ли съёмные подушки на спинке?</h3><div class="quiz-opts quiz-opts-list">' +
          choice('Нет', 'подушки не снимаются', st.cushions === 'no', 'data-cushions="no"') +
          choice('Да, почистить со всех сторон', '+' + ex.cushion[0] + '–' + ex.cushion[1] + ' ₽ за подушку', st.cushions === 'clean', 'data-cushions="clean"') +
          choice('Да, постираю чехлы сам', 'бесплатно', st.cushions === 'self', 'data-cushions="self"') + '</div>';
        if (st.cushions === 'clean') {
          html += '<p class="quiz-hint">Сколько подушек?</p><div class="quiz-number"><button type="button" class="quiz-step-btn" data-delta="-1">−</button>' +
            '<input type="number" min="1" max="20" value="' + st.cushionQty + '" data-num>' +
            '<button type="button" class="quiz-step-btn" data-delta="1">+</button><span>шт</span></div>' +
            '<div class="quiz-nav"><button type="button" class="btn btn-ghost" data-back>Назад</button><button type="button" class="btn btn-primary" data-next>Далее</button></div>';
        }
      } else if (name === 'dirt') {
        html += '<h3>Что нужно убрать?</h3><p class="quiz-hint">Можно выбрать несколько вариантов.</p><div class="quiz-opts quiz-opts-list">' +
          choice('Сложные пятна', 'клей, лак, ручка и др.<br>+' + ex.stains[0] + '–' + ex.stains[1].toLocaleString('ru-RU') + ' ₽', st.stains, 'data-toggle="stains"') +
          choice('Запах', 'моча, рвота и др.<br>+' + ex.odor[0] + '–' + ex.odor[1].toLocaleString('ru-RU') + ' ₽', st.odor, 'data-toggle="odor"') + '</div>' +
          '<div class="quiz-nav"><button type="button" class="btn btn-ghost" data-back>Назад</button><button type="button" class="btn btn-primary" data-next>' + (st.stains || st.odor ? 'Рассчитать' : 'Только общая чистка') + '</button></div>';
      } else {
        var p = price();
        html += '<h3>Предварительная стоимость</h3><div class="quiz-summary">' + summary() + '</div>' +
          '<div class="quiz-price"><span class="quiz-price-old">' + range(p[0], p[1]) + '</span><span class="quiz-price-new">' + range(r10(p[0] * 0.85), r10(p[1] * 0.85)) + '</span></div>' +
          '<p class="quiz-hint">Цена со скидкой 15% по промокоду СТАРТ. Финальную стоимость менеджер рассчитает по реальным фотографиям вашей мебели.</p>' +
          '<form class="quiz-form" data-quiz-form><div class="form-row">' +
          '<div class="field"><label>Имя</label><input name="name" type="text" placeholder="Как к вам обращаться" required></div>' +
          '<div class="field"><label>Телефон</label><input name="phone" type="tel" placeholder="+7 (___) ___-__-__" required></div></div>' +
          '<label class="consent"><input type="checkbox" name="consent" checked required> <span>Я согласен (-а) с <a href="politika-konfidencialnosti" target="_blank">политикой конфиденциальности в отношении пользовательских данных</a> и даю свое <a href="soglasie-na-obrabotku-personalnyh-dannyh" target="_blank">согласие на обработку персональных данных</a></span></label>' +
          '<div class="form-gift">Промокод СТАРТ — скидка 15%</div>' +
          '<button type="submit" class="btn btn-primary btn-block">Отправить заявку</button>' +
          '<div class="form-success"></div></form>' +
          '<button type="button" class="quiz-restart" data-restart>Пересчитать</button>';
      }
      if (name !== 'item' && name !== 'result' && html.indexOf('data-back') < 0) {
        html += '<div class="quiz-nav"><button type="button" class="btn btn-ghost" data-back>Назад</button></div>';
      }
      root.innerHTML = html;
      typograf(root);
      bindTel(root);
      root.querySelectorAll('form').forEach(addHoneypot);
    }
    function next() { step = Math.min(step + 1, steps().length - 1); render(); }

    root.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-item')) {
        if (st.item !== b.getAttribute('data-item')) { st.option = null; }
        st.item = b.getAttribute('data-item'); next();
      } else if (b.hasAttribute('data-cushions')) {
        st.cushions = b.getAttribute('data-cushions');
        if (st.cushions === 'clean') render(); else next();
      } else if (b.hasAttribute('data-option')) { st.option = +b.getAttribute('data-option'); next(); }
      else if (b.hasAttribute('data-leather')) { st.leather = b.getAttribute('data-leather') === '1'; st._mat = true; next(); }
      else if (b.hasAttribute('data-toggle')) { var k = b.getAttribute('data-toggle'); st[k] = !st[k]; render(); }
      else if (b.hasAttribute('data-delta')) {
        var inp = root.querySelector('[data-num]');
        inp.value = Math.max(1, (+inp.value || 0) + (+b.getAttribute('data-delta'))); readNum();
      }
      else if (b.hasAttribute('data-next')) { readNum(); next(); }
      else if (b.hasAttribute('data-back')) { step = Math.max(0, step - 1); render(); }
      else if (b.hasAttribute('data-restart')) { st = fresh(); step = 0; render(); }
    });
    function readNum() {
      var inp = root.querySelector('[data-num]');
      if (!inp) return;
      var v = Math.max(1, Math.round(+inp.value || 1));
      if (steps()[step] === 'cushions') st.cushionQty = Math.min(v, 20);
      else if (items[st.item].kind === 'qty') st.qty = v; else st.area = v;
    }
    root.addEventListener('submit', function (e) {
      e.preventDefault();
      var form = e.target, phone = form.querySelector('[name="phone"]');
      if (!phoneOk(phone)) return;
      var p = price();
      sendLead({
        form: 'Заявка из калькулятора',
        details: summary(),
        price: range(p[0], p[1]) + ', со скидкой 15%: ' + range(r10(p[0] * 0.85), r10(p[1] * 0.85)),
        name: form.querySelector('[name="name"]').value,
        phone: phone.value
      }, form.querySelector('.form-success'), form);
    });

    if (cfg.preselect && items[cfg.preselect]) { st.item = cfg.preselect; step = 1; }
    render();
  });

  // Форматирование телефона по мере ввода: +7 (___) ___-__-__
  function bindTel(scope) {
  scope.querySelectorAll('input[type="tel"]:not([data-tel-bound])').forEach(function (input) {
    input.setAttribute('data-tel-bound', '');
    input.addEventListener('input', function () {
      input.setCustomValidity('');
      var digits = input.value.replace(/\D/g, '').replace(/^7/, '').replace(/^8/, '');
      digits = digits.substring(0, 10);
      var out = '+7';
      if (digits.length > 0) out += ' (' + digits.substring(0, 3);
      if (digits.length >= 3) out += ') ' + digits.substring(3, 6);
      if (digits.length >= 6) out += '-' + digits.substring(6, 8);
      if (digits.length >= 8) out += '-' + digits.substring(8, 10);
      input.value = out;
    });
  });
  }
  bindTel(document);

  // Клики по телефону и мессенджерам — цели в Метрике
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href');
    if (/^tel:/.test(href)) goal('call_click');
    else if (/t\.me|telegram|max\.ru/i.test(href)) goal('messenger_click');
  });

  // Закрывать открытые FAQ-аккордеоны при открытии нового в той же группе (по желанию можно убрать)
  document.querySelectorAll('.faq-list').forEach(function (list) {
    var items = list.querySelectorAll('details.faq-item');
    items.forEach(function (item) {
      item.addEventListener('toggle', function () {
        if (item.open) {
          items.forEach(function (other) {
            if (other !== item) other.open = false;
          });
        }
      });
    });
  });

  // Отзывы: карусель на телефоне (свайп и кнопки)
  document.querySelectorAll('[data-rv]').forEach(function (track) {
    var wrap = track.parentElement;
    var prev = wrap.querySelector('[data-rv-prev]'), next = wrap.querySelector('[data-rv-next]'), count = wrap.querySelector('[data-rv-count]');
    var cards = track.children;
    function step() { return cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : track.clientWidth; }
    function update() {
      var i = Math.round(track.scrollLeft / step());
      if (count) count.textContent = Math.min(i + 1, cards.length) + ' / ' + cards.length;
      if (prev) prev.disabled = track.scrollLeft < 5;
      if (next) next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 5;
    }
    if (prev) prev.addEventListener('click', function () { track.scrollBy({ left: -step(), behavior: 'smooth' }); });
    if (next) next.addEventListener('click', function () { track.scrollBy({ left: step(), behavior: 'smooth' }); });
    track.addEventListener('scroll', function () { window.requestAnimationFrame(update); }, { passive: true });
    window.addEventListener('resize', update);
    update();
  });
  // ===================================================================
  // UTM-метки, баннер cookie и счётчики (Яндекс Метрика)
  // Номера счётчиков задаются в generate.py (ANALYTICS) → window.SITE_ANALYTICS.
  // Метрика запускается сразу, кроме тех, кто отказался в окне cookie.
  // ===================================================================
  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (err) { return null; }
  }

  // Первое касание: запоминаем метки из адреса, чтобы приложить к заявке
  (function () {
    try {
      var q = new URLSearchParams(location.search), keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'], parts = [];
      keys.forEach(function (k) { if (q.get(k)) parts.push(k.replace('utm_', '') + '=' + q.get(k)); });
      if (q.get('yclid')) parts.push('Яндекс Директ');
      if (q.get('gclid')) parts.push('Google Ads');
      if (!parts.length && document.referrer && document.referrer.indexOf(location.host) === -1) {
        parts.push('переход с ' + new URL(document.referrer).host);
      }
      if (parts.length && !sessionStorage.getItem('lead_src')) sessionStorage.setItem('lead_src', parts.join(', '));
    } catch (err) {}
  })();
  function trafficSource() {
    try { return sessionStorage.getItem('lead_src'); } catch (err) { return null; }
  }

  var CFG = window.SITE_ANALYTICS || {};
  var analyticsOn = false;

  // cb (необязательно) вызывается после того, как Метрика приняла цель, но не позже чем через 1,2 с
  function goal(name, params, cb) {
    var called = false;
    function fire() { if (!called && cb) { called = true; cb(); } }
    if (!analyticsOn) { fire(); return; }
    if (CFG.ga && window.gtag) window.gtag('event', name, params || {});
    if (CFG.ym && window.ym) {
      window.ym(+CFG.ym, 'reachGoal', name, params || {}, fire);
      setTimeout(fire, 1200);
    } else fire();
  }

  // Сам код счётчиков стоит в <head> каждой страницы (generate.py → analytics_config)
  function startAnalytics() {
    if (window.siteStartAnalytics) window.siteStartAnalytics();
    analyticsOn = !!window.siteAnalyticsOn;
  }

  function cookieBanner() {
    if (document.querySelector('.cookie-banner')) return;
    var box = document.createElement('div');
    box.className = 'cookie-banner';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Файлы cookie');
    box.innerHTML =
      '<p>Сайт использует файлы cookie и Яндекс Метрику, чтобы работать лучше. ' +
      'Подробнее — в <a href="politika-konfidencialnosti#cookies">политике конфиденциальности</a>.</p>' +
      '<div class="cookie-actions"><button type="button" class="btn btn-primary btn-sm" data-cookie="all">Хорошо</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-cookie="necessary">Отказаться от аналитики</button></div>';
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-cookie]');
      if (!b) return;
      var v = b.getAttribute('data-cookie');
      store('cookie_consent', v);
      box.remove();
      if (v === 'all') startAnalytics();
    });
    typograf(box);
    document.body.appendChild(box);
  }

  document.querySelectorAll('[data-cookie-reset]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      try { localStorage.removeItem('cookie_consent'); } catch (err) {}
      cookieBanner();
    });
  });

  // Окно показывается всем, пока посетитель не сделал выбор,
  // даже если коды счётчиков ещё не вставлены.
  // Метрика работает у всех, кроме тех, кто нажал «Отказаться от аналитики»
  // (отказ действует со следующей страницы).
  var consent = store('cookie_consent');
  if (consent !== 'necessary') startAnalytics();
  if (CFG.ym && consent !== 'all' && consent !== 'necessary') cookieBanner();
})();

/* Нижнее меню: показываем, когда на экране появляется блок услуг */
(function () {
  var bar = document.querySelector('.sticky-cta-home');
  if (!bar) return;
  var heroActions = document.querySelector('.hero-cta-row');
  var ticking = false;
  function update() {
    ticking = false;
    var maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    var show = maxScroll <= 1 || (heroActions
      ? heroActions.getBoundingClientRect().bottom <= 0 || window.scrollY >= maxScroll - 1
      : window.scrollY >= Math.min(120, maxScroll / 2));
    bar.classList.toggle('is-visible', show);
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  window.addEventListener('resize', update);
  update();

})();

/* Плавное появление блоков при прокрутке (на всех страницах, кроме юридических).
   Прячем только то, что ниже первого экрана: главный экран и всё видимое
   сразу не трогаем, без JS и при «уменьшить движение» анимации нет. */
(function () {
  if (document.querySelector('.legal')) return;
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var selectors = [
    '.home-bento .bento-head',
    '.bento-grid > *', '.svc-grid > *', '.tech-steps > *', '.tech-media-grid > *',
    '.ba-grid > *', '.geo-grid > *',
    '.quiz-intro', '.home-quiz .quiz',
    '.home-reviews .rv-grid', '.home-order .bento-panel', '.faq-list',
    '.pc-grid > *', '.b2b-doc-grid > *', '.b2b-discount', '.bento-prose',
    '.related-list', '.sm-grid > *', '.section > .container > *'
  ];
  var els = document.querySelectorAll(selectors.join(','));
  var fold = window.innerHeight;

  var io = new IntersectionObserver(function (entries) {
    var batch = 0;
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      var el = e.target;
      io.unobserve(el);
      el.style.transitionDelay = Math.min(batch++, 5) * 80 + 'ms';
      el.classList.add('is-in');
      // После появления убираем классы, чтобы не мешать hover-эффектам карточек
      setTimeout(function () {
        el.classList.remove('reveal', 'is-in');
        el.style.transitionDelay = '';
      }, 1200);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

  Array.prototype.forEach.call(els, function (el) {
    if (el.closest('.hero, .reveal')) return; // главный экран и вложенные блоки не трогаем
    if (el.getBoundingClientRect().top < fold) return; // уже на экране — не прячем
    el.classList.add('reveal');
    io.observe(el);
  });
})();
