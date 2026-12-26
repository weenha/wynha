const CATS = {phone:['📱','جوالات'],wallet:['👛','محافظ'],keys:['🔑','مفاتيح'],watch:['⌚','ساعات'],audio:['🎧','سماعات'],bag:['🎒','حقائب'],docs:['📄','وثائق وأوراق'],other:['📦','أغراض أخرى']};
const CITIES = ['الرياض','جدة','مكة المكرمة','المدينة المنورة','الدمام','الخبر','الطائف','تبوك','أبها','بريدة','حائل','جازان','نجران','الأحساء','ينبع'];
const TYPES = {lost:'مفقود',found:'موجود'};

/* طبقة البيانات: استبدل هذه الدوال لاحقاً بطلبات إلى قاعدة بيانات */
const store = {
  read(k, d) { try { return JSON.parse(localStorage.getItem('wynha_' + k)) ?? d; } catch { return d; } },
  write(k, v) { try { localStorage.setItem('wynha_' + k, JSON.stringify(v)); return true; } catch { toast('تعذّر الحفظ، جرّب صورة أصغر'); return false; } }
};

const seed = [
  ['lost','phone','آيفون أسود بغطاء شفاف','خلف الغطاء ملصق صغير. فقدته بعد صلاة المغرب.','الرياض','العليا','2026-12-24'],
  ['found','keys','مفاتيح سيارة بميدالية جلد','وجدتها قرب مواقف الحديقة. صف الميدالية لاستلامها.','جدة','الروضة','2026-12-23'],
  ['lost','wallet','محفظة جلدية بنية','فيها بطاقات شخصية، وأرجو ممن وجدها التواصل.','الدمام','الشاطئ','2026-12-21'],
  ['found','audio','سماعات لاسلكية بيضاء','العلبة عليها خدش. وجدتها في مقهى.','الخبر','العقربية','2026-12-20'],
  ['found','bag','حقيبة ظهر رمادية','فيها دفاتر دراسية. اذكر محتوياتها لاستلامها.','أبها','المنسك','2026-12-18'],
  ['lost','watch','ساعة يد فضية','لها قيمة عائلية، مينا أزرق وسوار معدني.','مكة المكرمة','العزيزية','2026-12-15']
].map(([type,cat,title,desc,city,area,date], i) => ({id:'demo' + i,type,cat,title,desc,city,area,date,img:'',mine:false,created:Date.parse(date),messages:[]}));

let ads = store.read('ads', seed);
const filters = {q:'',cat:'',city:'',type:'',sort:'new'};
const app = document.getElementById('app');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const today = () => new Date().toLocaleDateString('en-CA');
const fmt = d => new Date(d).toLocaleDateString('ar-SA-u-ca-gregory', {day:'numeric',month:'long',year:'numeric'});
const opts = (list, sel, first) => (first ? `<option value="">${first}</option>` : '') + list.map(([v,t]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${t}</option>`).join('');
const catOpts = (s, f) => opts(Object.entries(CATS).map(([k,v]) => [k,v[1]]), s, f);
const cityOpts = (s, f) => opts(CITIES.map(c => [c,c]), s, f);
const pic = a => `<div class="pic">${a.img ? `<img src="${esc(a.img)}" alt="${esc(a.title)}">` : CATS[a.cat][0]}</div>`;
const tag = a => `<span class="tag ${a.type}">${TYPES[a.type]}</span>`;
const card = a => `<a class="card" href="#ad-${a.id}">${pic(a)}<div class="body">${tag(a)}<h3>${esc(a.title)}</h3><small>${esc(a.city)}، ${esc(a.area)}</small><small>${fmt(a.created)}</small></div></a>`;

/* يمنع الأرقام الطويلة (جوال، هوية، آيبان) والروابط وطلبات المال */
function unsafe(text) {
  const t = text.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  if (/\d(?:[\s\-.]*\d){7,}/.test(t)) return 'احذف أرقام الجوال أو الهوية أو الحساب';
  if (/https?:|www\.|@/i.test(t)) return 'الروابط والبريد غير مسموحة';
  if (/حو[ّ]?ل|تحويل|عربون|آيبان|ايبان|رسوم/.test(t)) return 'طلبات المال غير مسموحة';
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.className = 'show';
  clearTimeout(toast.t); toast.t = setTimeout(() => el.className = '', 3000);
}

function results() {
  const q = filters.q.trim();
  const list = ads.filter(a => (!q || (a.title + ' ' + a.desc + ' ' + a.area).includes(q)) && ['cat','city','type'].every(k => !filters[k] || a[k] === filters[k]))
    .sort((a,b) => (b.created - a.created) * (filters.sort === 'new' ? 1 : -1));
  const none = list.length ? '' : `<div class="empty">ما لقينا إعلاناً مطابقاً. غيّر البحث أو <a class="btn sky" href="#new-lost">أبلغ عن غرضك</a></div>`;
  // عند البحث تظهر الرسالة تحت مربع البحث، ومع الفلاتر وحدها تبقى مكان الإعلانات
  document.getElementById('noRes').innerHTML = q ? none : '';
  document.getElementById('list').innerHTML = list.map(card).join('') || (q ? '' : none);
}

function home() {
  app.innerHTML = `
  <section class="hero"><h1>ضاع منك شيء؟ خلّنا نساعدك تلقاه</h1>
    <input data-f="q" type="search" placeholder="ابحث: آيفون، محفظة، مفاتيح..." aria-label="بحث" value="${esc(filters.q)}">
    <div id="noRes" role="status"></div>
    <div class="row"><a class="btn sky" href="#new-lost">أبلغ عن شيء مفقود</a><a class="btn ghost" href="#new-found">أبلغ عن شيء وجدته</a></div>
  </section>
  <h2>التصنيفات</h2>
  <div class="cats">${Object.entries(CATS).map(([k,v]) => `<button data-cat="${k}" class="${filters.cat === k ? 'on' : ''}"><span>${v[0]}</span>${v[1]}</button>`).join('')}</div>
  <h2>أحدث الإعلانات</h2>
  <div class="row">
    <select data-f="type" aria-label="النوع">${opts(Object.entries(TYPES), filters.type, 'كل الأنواع')}</select>
    <select data-f="city" aria-label="المدينة">${cityOpts(filters.city, 'كل المدن')}</select>
    <select data-f="sort" aria-label="الترتيب">${opts([['new','الأحدث'],['old','الأقدم']], filters.sort)}</select>
    <button class="btn ghost" data-act="reset">مسح الفلاتر</button>
  </div>
  <div class="grid" id="list"></div>`;
  results();
}

function detail(a) {
  app.innerHTML = `<a href="#home">رجوع للرئيسية</a>
  <div class="detail">${pic(a)}<div>
    ${tag(a)}<h1>${esc(a.title)}</h1><p>${esc(a.desc)}</p>
    <p>الموقع التقريبي: ${esc(a.city)}، حي ${esc(a.area)}\nتاريخ ${a.type === 'lost' ? 'الفقد' : 'العثور'}: ${fmt(a.date)}\nتاريخ الإعلان: ${fmt(a.created)}</p>
    ${a.mine ? `<div class="row"><a class="btn" href="#edit-${a.id}">تعديل</a><button class="btn red" data-act="del" data-id="${a.id}">حذف</button></div>` : `
    <form id="contact" class="form" data-id="${a.id}">
      <label>رسالتك لصاحب الإعلان<textarea name="msg" required maxlength="400" placeholder="صف علامة تثبت معرفتك بالغرض"></textarea></label>
      <button class="btn sky">تواصل مع صاحب الإعلان</button>
    </form>
    <p><button class="btn ghost" data-act="report" data-id="${a.id}">الإبلاغ عن إعلان مخالف</button></p>`}
  </div></div>`;
}

/* ثلاث قوائم بدل خانة التاريخ الأصلية لأن نصها العربي يظهر معكوساً في بعض المتصفحات */
function dateFields(date = '') {
  const [y, m, d] = date.split('-').map(Number), now = new Date().getFullYear();
  const range = (from, to) => Array.from({length:to - from + 1}, (_, i) => [from + i, from + i]);
  const months = Array.from({length:12}, (_, i) => [i + 1, new Date(2000, i, 1).toLocaleDateString('ar-SA-u-ca-gregory', {month:'long'})]);
  const years = [...new Set([now, now - 1, y || now])].sort((a, b) => b - a).map(v => [v, v]);
  const list = (name, items, sel, first) => `<select name="${name}" required aria-label="${first}">${opts(items, sel, first)}</select>`;
  return `<div>تاريخ الفقد أو العثور<div class="row">${list('day', range(1, 31), d, 'اليوم')}${list('month', months, m, 'الشهر')}${list('year', years, y, 'السنة')}</div></div>`;
}

function form(type, a = {}) {
  app.innerHTML = `<form id="adForm" class="form" data-id="${a.id || ''}">
    <h1>${a.id ? 'تعديل الإعلان' : 'إعلان جديد'}</h1>
    <label>عنوان الإعلان<input name="title" required maxlength="60" value="${esc(a.title)}"></label>
    <label>نوع الإعلان<select name="type">${opts(Object.entries(TYPES), a.type || type)}</select></label>
    <label>تصنيف الغرض<select name="cat" required>${catOpts(a.cat, 'اختر')}</select></label>
    <label>وصف الغرض<textarea name="desc" required maxlength="600" rows="4">${esc(a.desc)}</textarea></label>
    <label id="imgBox" ${a.cat === 'docs' ? 'hidden' : ''}>صورة الغرض (بدون وجوه أو هويات أو لوحات)<input type="file" name="photo" accept="image/*"></label>
    <label>المدينة<select name="city" required>${cityOpts(a.city, 'اختر')}</select></label>
    <label>الحي (لا تكتب العنوان الدقيق)<input name="area" required maxlength="30" value="${esc(a.area)}"></label>
    ${dateFields(a.date)}
    <p class="note">وسيلة التواصل: رسائل داخل الموقع، فلا يظهر رقمك لأحد.</p>
    <label class="check"><input type="checkbox" required>أتعهد بأن الإعلان صحيح وأن الصورة لا تحوي بيانات شخصية.</label>
    <button class="btn">${a.id ? 'حفظ التعديلات' : 'نشر الإعلان'}</button>
  </form>`;
}

function mine() {
  const list = ads.filter(a => a.mine);
  const replies = store.read('reports', []).filter(r => r.reply);
  app.innerHTML = `${replies.length ? `<h2>ردود الإدارة على بلاغاتك</h2>${replies.map(r => `<p class="note">بلاغك: ${esc(r.reason)}<br>الرد: ${esc(r.reply)}</p>`).join('')}` : ''}<h1>إعلاناتي</h1><div class="grid">${list.map(a => `<div>${card(a)}
    <div class="row"><a class="btn" href="#edit-${a.id}">تعديل</a><button class="btn red" data-act="del" data-id="${a.id}">حذف</button></div>
    ${a.messages.map(m => `<p class="note">رسالة: ${esc(m)}</p>`).join('')}</div>`).join('') || '<div class="empty">ما عندك إعلانات بعد. <a class="btn" href="#new">أضف إعلانك الأول</a></div>'}</div>`;
}

function account() {
  const u = store.read('user', null);
  app.innerHTML = u ? `<div class="form"><h1>هلا ${esc(u.first)} ${esc(u.last)}</h1><p>${esc(u.email)}</p><button class="btn red" data-act="logout">تسجيل الخروج</button></div>`
  : `<form id="account" class="form"><h1>تسجيل الدخول</h1>
    <label>الاسم<input name="first" required maxlength="30" autocomplete="given-name"></label>
    <label>اسم العائلة<input name="last" required maxlength="30" autocomplete="family-name"></label>
    <label>الإيميل<input name="email" type="email" required autocomplete="email"></label>
    <button class="btn">تسجيل</button></form>`;
}

function route() {
  const [page, arg] = location.hash.slice(1).split('-');
  const a = ads.find(x => x.id === arg);
  const user = store.read('user', null);
  document.getElementById('userLink').textContent = user ? user.first : 'تسجيل الدخول';
  if (page === 'login' || (page === 'new' && !user)) account();
  else if (page === 'ad' && a) detail(a);
  else if (page === 'edit' && a?.mine) form(a.type, a);
  else if (page === 'new') form(arg || 'lost');
  else if (page === 'mine') mine();
  else home();
  const current = ['mine', 'new', 'login'].includes(page) ? page : page === '' || page === 'home' ? 'home' : '';
  document.querySelectorAll('nav a').forEach(l => l.toggleAttribute('aria-current', l.hash === '#' + current));
  scrollTo(0, 0);
}

/* تصغير الصورة قبل حفظها (ويزيل بيانات الموقع المضمنة فيها) */
async function shrink(file) {
  const bmp = await createImageBitmap(file), s = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
  const c = Object.assign(document.createElement('canvas'), {width:bmp.width * s, height:bmp.height * s});
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .7);
}

app.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, d = Object.fromEntries(new FormData(f)), old = ads.find(a => a.id === f.dataset.id);
  if (f.id === 'account') {
    if (!store.write('user', d)) return;
    if (location.hash.startsWith('#new')) route(); else location.hash = 'home';
    return toast('تم تسجيل الدخول');
  }
  const error = unsafe([d.msg, d.title, d.desc, d.area].filter(Boolean).join(' | '));
  if (error) return toast(error);
  if (f.id === 'contact') {
    old.messages.push(d.msg.trim());
    if (store.write('ads', ads)) { f.reset(); toast('حُفظت رسالتك على هذا الجهاز ولم تُرسل بعد'); }
    return;
  }
  const pad = n => String(n).padStart(2, '0');
  d.date = `${d.year}-${pad(d.month)}-${pad(d.day)}`;
  if (new Date(d.year, d.month - 1, d.day).getDate() !== Number(d.day)) return toast('هذا اليوم غير موجود في الشهر المختار');
  if (d.date > today()) return toast('التاريخ لا يمكن أن يكون في المستقبل');
  delete d.day; delete d.month; delete d.year;
  let img = old?.img || '';
  try { if (d.photo?.size) img = await shrink(d.photo); } catch { return toast('تعذّرت قراءة الصورة'); }
  delete d.photo;
  if (d.cat === 'docs') img = '';
  const ad = {created:Date.now(), messages:[], ...old, ...d, id:old?.id || 'a' + Date.now(), img, mine:true};
  const next = old ? ads.map(a => a === old ? ad : a) : [ad, ...ads];
  if (!store.write('ads', next)) return;
  ads = next; location.hash = 'ad-' + ad.id; toast(old ? 'حُفظت التعديلات' : 'نُشر الإعلان');
});

app.addEventListener('input', e => {
  const k = e.target.dataset.f;
  if (k) { filters[k] = e.target.value; results(); }
  if (e.target.name === 'cat') document.getElementById('imgBox').hidden = e.target.value === 'docs';
});

app.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const {cat, act, id} = b.dataset;
  if (cat) { filters.cat = filters.cat === cat ? '' : cat; home(); }
  if (act === 'logout') { try { localStorage.removeItem('wynha_user'); } catch {} route(); }
  if (act === 'reset') { Object.assign(filters, {q:'',cat:'',city:'',type:'',sort:'new'}); home(); }
  if (act === 'del' && confirm('تحذف الإعلان نهائياً؟')) {
    ads = ads.filter(a => a.id !== id); store.write('ads', ads);
    location.hash = 'mine'; route(); toast('حُذف الإعلان');
  }
  if (act === 'report') {
    const reason = prompt('ما سبب البلاغ؟');
    if (reason?.trim()) { store.write('reports', [...store.read('reports', []), {id, reason, date:Date.now()}]); toast('حُفظ البلاغ على هذا الجهاز'); }
  }
});

// حفظ البيانات لتقرأها صفحة الإدارة، ومتابعة ما تحذفه
store.write('ads', ads);
addEventListener('storage', () => { ads = store.read('ads', ads); });
addEventListener('hashchange', route);
route();
