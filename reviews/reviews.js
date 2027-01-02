// The reviews page: reviews floating by, and the form for leaving one. Its HTML and styles are
// in the site's index.html (id="reviews"), which loads this the first time the page is opened.
// The reviews themselves are kept on Cloudflare: see relay/reviews.js.
const SERVER = (['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://localhost:8790' : 'https://beefkart-relay.amglad.workers.dev') + '/reviews';
// Where each review floats, from the top (0) to the bottom (1). They take turns
const HEIGHTS = [0.15, 0.8, 0.4, 1, 0, 0.6, 0.25, 0.9, 0.5, 0.05, 0.7];
const TILT = 2.5, BOB = 6; // how far they tilt (degrees) and bob (pixels), each way

// What someone sees when they try to give fewer than five stars. One after the other, then around again
const DENIED = ['this action could not be completed', 'requires administrator access', 'error: not enough stars', 'this incident has been reported to the cow'];

const wrap = (x, size) => ((x % size) + size) % size;
const make = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text }); // (plain text only, so a review can't put code on the page)

// Talks to the server. Gives up after 15 seconds
const ask = async (path = '', options = {}) => {
  const answer = await fetch(SERVER + path, { ...options, signal: AbortSignal.timeout(15000) });
  if (!answer.ok) throw Object.assign(new Error(`reviews: ${answer.status}`), { status: answer.status });
  return answer;
};

export function mount(section) {
  const find = (selector) => section.querySelector(selector);
  const wall = find('.wall'), writing = find('.writing'), area = find('.floating'), note = find('.note'), form = find('form');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let owner = null; // Mitch's key, in Mitch's own browsers
  try { owner = localStorage.getItem('reviews-owner'); } catch { /* this browser doesn't save anything */ }

  // ---- What can be reviewed: everything on the homepage with a data-review ----
  const things = new Map([...document.querySelectorAll('.object[data-review]')].map((object) =>
    [object.dataset.review, object.dataset.title || object.textContent.trim() || object.getAttribute('aria-label')]));
  for (const [what, title] of things) form.what.add(new Option(title, what));

  // ---- The floating reviews. They move like the homepage's objects do ----
  let reviews = null; // newest first
  let items = [];
  let offset = 0, loop = 0, margin = 0, cruise = 0, speed = 0; // the same as in the homepage's carousel

  const build = () => {
    items = reviews.map((review, n) => {
      const el = make('li', 'review');
      el.append(make('h2', '', things.get(review.what) || review.what.replaceAll('-', ' ')), make('p', 'given', '⭐️⭐️⭐️⭐️⭐️'), make('p', '', review.text), make('p', 'who', `- ${review.name}`));
      if (owner) {
        const button = make('button', 'delete', 'delete');
        button.type = 'button';
        button.addEventListener('click', () => sure(find('#sure-delete'), () => remove(review)));
        el.append(button);
      }
      return { el, height: HEIGHTS[n % HEIGHTS.length], time: n * 2.3, swing: 5 + n % 5 / 2 };
    });
    area.replaceChildren(...items.map((item) => item.el));
    note.textContent = items.length ? '' : 'no reviews yet';
    loop = 0;
    layout();
  };

  const layout = () => {
    const wide = area.clientWidth, tall = area.clientHeight;
    if (!wide || !items.length) return; // not showing
    const before = loop;
    // Longer reviews get wider boxes. One that's still too tall for the screen gets
    // wider again, and then smaller text
    let tight = items.map((item, n) => {
      const width = Math.min(wide * 0.84, 170 + Math.min(170, reviews[n].text.length * 0.9));
      item.el.style.fontSize = '';
      item.el.style.width = width + 'px';
      return { item, width, font: 16 };
    });
    const room = (width) => tall - 2 * edge(width);
    while (tight.length) {
      const heights = tight.map(({ item }) => item.el.offsetHeight); // (all measured at once, which is much quicker)
      tight = tight.filter((t, n) => heights[n] > room(t.width) && t.font > 8);
      for (const t of tight) {
        if (t.width < Math.min(wide * 0.9, 640)) t.item.el.style.width = (t.width = Math.min(wide * 0.9, 640, t.width * 1.2)) + 'px';
        else t.item.el.style.fontSize = (t.font -= 1) + 'px';
      }
    }
    for (const item of items) Object.assign(item, { width: item.el.offsetWidth, tall: item.el.offsetHeight });
    for (const item of items) item.el.style.top = edge(item.width) + item.height * Math.max(0, room(item.width) - item.tall) + 'px';

    // The homepage's pace and spacing, which go by its widest object
    const home = Math.max(...[...document.querySelectorAll('.sky .item')].map((el) => el.offsetWidth));
    margin = Math.max(...items.map((item) => item.width)) * 1.25;
    const sum = items.reduce((total, item) => total + item.width, 0);
    const gap = Math.max(home * 0.4, (wide + margin * 1.2 - sum) / items.length);
    let x = 0;
    for (const item of items) { item.start = x; x += item.width + gap; }
    loop = x;
    cruise = calm ? 0 : -home / 6;
    if (before) offset *= loop / before;
    else { offset = margin + (wide - items[0].width) / 2; speed = cruise; } // begin with the newest in the middle
    show();
  };
  // Space a box needs above and below for its tilting and bobbing
  const edge = (width) => width / 2 * Math.sin(TILT * Math.PI / 180) + BOB + 4;

  const show = () => {
    const wide = area.clientWidth;
    for (const item of items) {
      const x = wrap(item.start + offset, loop) - margin, away = x > wide + 40;
      if (away && item.away) continue; // waiting off screen: nothing to update
      item.away = away;
      const swing = calm ? 0 : -Math.cos(Math.PI * item.time / item.swing); // -1 to 1 and back
      item.el.style.transform = `translate(${x}px, ${swing * BOB}px) rotate(${swing * TILT}deg)`;
    }
  };

  let running = false, lastFrame = 0;
  const frame = (now) => {
    if (!running) return;
    const passed = Math.min(Math.max(now - lastFrame, 0), 50) / 1000;
    lastFrame = now;
    if (!finger && !section.querySelector('dialog[open]')) {
      speed += (cruise - speed) * (1 - Math.exp(-passed / 0.5));
      offset += speed * passed;
    }
    for (const item of items) item.time += passed;
    if (items.length) show();
    requestAnimationFrame(frame);
  };
  const run = (on) => {
    if (on && !running) { lastFrame = performance.now(); requestAnimationFrame(frame); }
    running = on;
  };

  // Swipe, drag, scroll sideways or use the arrow keys, as on the homepage
  let finger = null, swiped = false;
  area.addEventListener('pointerdown', (event) => {
    swiped = false;
    if (!event.isPrimary || event.button !== 0) return;
    speed = 0;
    finger = { id: event.pointerId, startX: event.clientX, trail: [[event.timeStamp, event.clientX]] };
  });
  area.addEventListener('pointermove', (event) => {
    if (event.pointerId !== finger?.id) return;
    const x = event.clientX;
    if (!swiped) {
      if (Math.abs(x - finger.startX) < 12) return;
      swiped = true;
      area.setPointerCapture(finger.id);
      finger.trail = [[event.timeStamp, x]];
      return;
    }
    offset += x - finger.trail.at(-1)[1];
    finger.trail.push([event.timeStamp, x]);
    finger.trail = finger.trail.filter(([time]) => event.timeStamp - time < 100);
  });
  const letGo = (event) => {
    if (event.pointerId !== finger?.id) return;
    if (swiped) {
      const [time, x] = finger.trail[0];
      const seconds = Math.max(event.timeStamp - time, 16) / 1000;
      speed = Math.max(-1600, Math.min(1600, 0.8 * (finger.trail.at(-1)[1] - x) / seconds));
    }
    finger = null;
  };
  addEventListener('pointerup', letGo);
  addEventListener('pointercancel', letGo);
  area.addEventListener('click', (event) => { if (swiped && event.detail) event.stopPropagation(); }, true); // a swipe, not a click
  area.addEventListener('wheel', (event) => {
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) offset -= event.deltaX;
  }, { passive: true });
  section.addEventListener('keydown', (event) => {
    if (wall.hidden || section.querySelector('dialog[open]')) return;
    if (event.key === 'ArrowLeft') speed = 900;
    if (event.key === 'ArrowRight') speed = -900;
  });
  new ResizeObserver(layout).observe(area);

  const load = async () => {
    if (!reviews) note.textContent = 'getting the reviews...';
    try {
      const fresh = await (await ask()).json();
      if (JSON.stringify(fresh) === JSON.stringify(reviews)) return;
      reviews = fresh;
      build();
    } catch (error) {
      console.error(error);
      if (!reviews) note.textContent = "the reviews didn't load. try again in a bit.";
    }
  };

  // ---- "are you sure" boxes. `action` runs on yes, and the box closes if it works ----
  const sure = (dialog, action) => {
    const [no, yes] = dialog.querySelectorAll('button'), problem = dialog.querySelector('.problem');
    problem.textContent = '';
    no.onclick = () => dialog.close();
    dialog.oncancel = (event) => { if (yes.disabled) event.preventDefault(); }; // (the Escape key) not halfway through
    yes.onclick = async () => {
      no.disabled = yes.disabled = true;
      problem.textContent = '';
      try {
        await action();
        dialog.close();
      } catch (error) {
        console.error(error);
        problem.textContent = error.status === 429 ? "that's a lot of reviews. try again in an hour." : "that didn't work. try again?";
      }
      no.disabled = yes.disabled = false;
    };
    dialog.showModal();
  };

  const remove = async (review) => {
    await ask(`/${review.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${owner}` } });
    reviews = reviews.filter((other) => other !== review);
    build();
  };

  // ---- Leaving a review ----
  // The form is its own step in the browser's history, so "back" goes to the reviews
  const view = () => {
    const open = !!history.state?.form;
    if (writing.hidden === !open) return;
    writing.hidden = !open;
    wall.hidden = open;
    for (const dialog of section.querySelectorAll('dialog[open]')) dialog.close();
    run(!open);
    // (Not on a phone, where the keyboard would jump up and cover half the form)
    if (open) { if (!matchMedia('(pointer: coarse)').matches) form.name.focus({ preventScroll: true }); }
    else { layout(); find('.leave').focus({ preventScroll: true }); }
  };
  addEventListener('popstate', () => { if (section.classList.contains('shown')) view(); });
  find('.leave').addEventListener('click', () => {
    history.pushState({ ...history.state, form: true }, '');
    view();
  });
  writing.querySelector('.back').addEventListener('click', () => history.back());

  const count = () => { find('.count span').textContent = form.text.value.length; };
  form.text.addEventListener('input', count);
  // Only spaces counts as empty. (This runs before the browser checks that it's all filled in)
  form.querySelector('.pill').addEventListener('click', () => {
    for (const box of [form.name, form.text]) box.value = box.value.trim();
    count();
  });
  // The stars. Pick fewer than five and they go out for a moment, then come back on
  const rating = find('.rating'), stars = [...rating.children], denied = find('.denied');
  let tries = 0, relight = 0;
  stars.forEach((star, n) => star.addEventListener('click', () => {
    clearTimeout(relight);
    rating.classList.remove('no');
    stars.forEach((other, k) => other.classList.toggle('off', k > n));
    denied.textContent = '';
    if (n === 4) return;
    relight = setTimeout(() => {
      for (const other of stars) other.classList.remove('off');
      rating.classList.add('no');
      denied.textContent = DENIED[tries++ % DENIED.length];
    }, 350);
  }));

  let id = null; // the same one if it has to be sent again, so it can't be posted twice
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    sure(find('#sure-send'), async () => {
      id ??= crypto.randomUUID();
      const review = { id, name: form.name.value, what: form.what.value, text: form.text.value };
      const saved = await (await ask('', { method: 'POST', body: JSON.stringify(review) })).json();
      reviews = [saved, ...(reviews || []).filter((other) => other.id !== saved.id)];
      build(); // it'll be in the middle of the screen
      id = null;
      form.reset();
      count();
      denied.textContent = '';
      if (history.state?.form) history.back();
    });
  });

  return {
    open() { view(); run(wall.hidden === false); load(); },
    close() { run(false); for (const dialog of section.querySelectorAll('dialog[open]')) dialog.close(); },
  };
}
