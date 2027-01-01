const CATS = {phone:['📱','جوالات'],wallet:['👛','محافظ'],keys:['🔑','مفاتيح'],watch:['⌚','ساعات'],audio:['🎧','سماعات'],bag:['🎒','حقائب'],docs:['📄','وثائق وأوراق'],other:['📦','أغراض أخرى']};
const CITIES = ['الرياض','جدة','مكة المكرمة','المدينة المنورة','الدمام','الخبر','الطائف','تبوك','أبها','بريدة','حائل','جازان','نجران','الأحساء','ينبع'];
const TYPES = {lost:'مفقود',found:'موجود'};

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
let ads = [], me = null, profile = null, visitors = null;

/* يعد كل متصفح مرة واحدة */
async function countVisit() {
  let seen = false;
  try { seen = !!localStorage.getItem('wynha_seen'); } catch {}
  const { data, error } = await db.rpc('visit', { is_new: !seen });
  if (error) return;
  visitors = data;
  try { localStorage.setItem('wynha_seen', '1'); } catch {}
  const el = document.getElementById('visitors');
  if (el) { el.textContent = '👁 عدد الزوار: ' + data; el.hidden = false; }
}

/* ينفذ طلب قاعدة البيانات ويعرض الخطأ للمستخدم */
async function run(query) {
  const { data, error } = await query;
  if (error) { toast(error.code === '23514' ? 'تأكد من البيانات، ولا تكتب أرقاماً طويلة أو روابط' : 'تعذّر تنفيذ الطلب'); throw error; }
  return data;
}

async function load() {
  me = (await db.auth.getSession()).data.session?.user.id || null;
  profile = me ? await run(db.from('profiles').select('*').eq('id', me).maybeSingle()) : null;
  const info = me && !profile && (await db.auth.getSession()).data.session.user.user_metadata;
  if (info?.first) {
    const row = { id: me, first: info.first, last: info.last, email: info.email };
    const res = await db.from('profiles').upsert({ ...row, username: info.username });
    if (res.error) await run(db.from('profiles').upsert(row)); // الاسم محجوز: يختار غيره من صفحة حسابه
    profile = res.error ? row : info;
  }
  const list = cols => db.from('ads').select(cols).order('created_at', { ascending: false });
  let res = await list('id,user_id,type,cat,title,desc,city,area,date,img,created_at,returned,username');
  if (res.error) res = await list('*'); // قبل تشغيل features.sql
  if (res.error) throw res.error;
  ads = res.data
    .map(a => ({ ...a, created: Date.parse(a.created_at), mine: a.user_id === me }));
}

async function signIn() {
  if (me) return;
  me = (await run(db.auth.signInAnonymously())).user.id;
}

const filters = {q:'',cat:'',city:'',type:'',sort:'new'};
const app = document.getElementById('app');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const today = () => new Date().toLocaleDateString('en-CA');
const fmt = d => new Date(d).toLocaleDateString('ar-SA-u-ca-gregory', {day:'numeric',month:'long',year:'numeric'});
const opts = (list, sel, first) => (first ? `<option value="">${first}</option>` : '') + list.map(([v,t]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${t}</option>`).join('');
const catOpts = (s, f) => opts(Object.entries(CATS).map(([k,v]) => [k,v[1]]), s, f);
const cityOpts = (s, f) => opts(CITIES.map(c => [c,c]), s, f);
const pic = a => `<div class="pic">${a.img ? `<img src="${esc(a.img)}" alt="${esc(a.title)}">` : CATS[a.cat][0]}</div>`;
const tag = a => a.returned ? '<span class="tag found">رجع لصاحبه ✓</span>' : `<span class="tag ${a.type}">${TYPES[a.type]}</span>`;
const card = a => `<a class="card" href="#ad-${a.id}">${pic(a)}<div class="body">${tag(a)}<h3>${esc(a.title)}</h3><small>${esc(a.city)}، ${esc(a.area)}</small><small>${fmt(a.created)}</small>${a.username ? `<small class="user" dir="ltr">@${esc(a.username)}</small>` : ''}</div></a>`;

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

/* البحث عن المستخدمين، حتى من لم ينشر */
async function findUsers() {
  const term = filters.q.trim(), box = document.getElementById('users');
  box.innerHTML = '';
  if (term.replace(/^@+/, '').length < 2) return;
  const { data } = await db.rpc('search_users', { term });
  if (!data?.length || term !== filters.q.trim() || !box.isConnected) return;
  box.innerHTML = data.map(u => `<button class="userchip" data-user="${esc(u.username)}"><bdi>@${esc(u.username)}</bdi><small>${u.ads ? 'إعلاناته: ' + u.ads : 'ما نشر بعد'}</small></button>`).join('');
  if (!document.querySelector('#list .card')) document.getElementById('noRes').innerHTML = '';
}

function results() {
  const q = filters.q.trim();
  const list = ads.filter(a => (!q || (q[0] === '@' ? (a.username || '').toLowerCase().includes(q.slice(1).toLowerCase()) : (a.title + ' ' + a.desc + ' ' + a.area + ' ' + (a.username || '')).toLowerCase().includes(q.toLowerCase()))) && ['cat','city','type','area'].every(k => !filters[k] || a[k] === filters[k]))
    .sort((a,b) => (b.created - a.created) * (filters.sort === 'new' ? 1 : -1));
  const none = list.length ? '' : `<div class="empty">ما لقينا إعلاناً مطابقاً. غيّر البحث أو <a class="btn sky" href="#new-lost">أبلغ عن غرضك</a></div>`;
  // مع أي بحث أو فلتر تظهر الرسالة تحت مربع البحث
  const searching = q || filters.cat || filters.city || filters.type || filters.area;
  const box = document.getElementById('noRes');
  box.innerHTML = searching ? none : '';
  document.getElementById('list').innerHTML = list.map(card).join('') || (searching ? '' : '<div class="empty">ما فيه إعلانات بعد. <a class="btn sky" href="#new">أضف أول إعلان</a></div>');
  if (searching && none) box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  findUsers();
}

function home() {
  app.innerHTML = `
  <section class="hero"><h1>ضاع منك شيء؟ خلّنا نساعدك تلقاه</h1>
    <input data-f="q" type="search" placeholder="ابحث: آيفون، محفظة، أو @اسم المستخدم" aria-label="بحث" value="${esc(filters.q)}">
    <div id="users" class="row"></div>
    <div id="noRes" role="status"></div>
    ${ads.some(a => a.returned) ? `<p class="returned">🤝 أغراض رجعت لأصحابها: ${ads.filter(a => a.returned).length}</p>` : ''}
    <p id="visitors" ${visitors === null ? 'hidden' : ''}>👁 عدد الزوار: ${visitors}</p>
    <div class="row"><a class="btn sky" href="#new-lost">أبلغ عن شيء مفقود</a><a class="btn ghost" href="#new-found">أبلغ عن شيء وجدته</a></div>
  </section>
  <h2>التصنيفات</h2>
  <div class="cats">${Object.entries(CATS).map(([k,v]) => `<button data-cat="${k}" class="${filters.cat === k ? 'on' : ''}"><span>${v[0]}<img src="cat-${k}.jpg" alt="" onerror="this.remove()"></span>${v[1]}</button>`).join('')}</div>
  <h2>أحدث الإعلانات</h2>
  <div class="row">
    <select data-f="type" aria-label="النوع">${opts(Object.entries(TYPES), filters.type, 'كل الأنواع')}</select>
    <select data-f="city" aria-label="المدينة">${cityOpts(filters.city, 'كل المدن')}</select>
    <select data-f="area" aria-label="الحي">${opts([...new Set(ads.filter(a => !filters.city || a.city === filters.city).map(a => a.area))].map(v => [esc(v), esc(v)]), esc(filters.area), 'كل الأحياء')}</select>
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
      <small>تنبيه: لا تحوّل أي مبلغ لاستلام غرضك، وسلّم واستلم في مكان عام.</small>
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
    <label id="imgBox" ${a.cat === 'docs' ? 'hidden' : ''}>صورة الغرض (بدون وجوه أو هويات أو لوحات)<input type="file" name="photo" accept="image/*" multiple><small>تقدر تختار حتى 4 صور</small></label>
    <label>المدينة<select name="city" required>${cityOpts(a.city, 'اختر')}</select></label>
    <label>الحي (لا تكتب العنوان الدقيق)<input name="area" required maxlength="30" value="${esc(a.area)}"></label>
    ${dateFields(a.date)}
    <p class="note">وسيلة التواصل: رسائل داخل الموقع، فلا يظهر رقمك لأحد.</p>
    <label class="check"><input type="checkbox" required>أتعهد بأن الإعلان صحيح وأن الصورة لا تحوي بيانات شخصية.</label>
    <button class="btn">${a.id ? 'حفظ التعديلات' : 'نشر الإعلان'}</button>
  </form>`;
}

async function mine() {
  const msgs = me ? await run(db.from('messages').select('*').order('created_at')) : [];
  const reports = me ? await run(db.from('reports').select('*').eq('reporter', me)) : [];
  const list = ads.filter(a => a.mine);
  const sent = msgs.filter(m => m.sender === me);
  app.innerHTML = `<h1>إعلاناتي</h1><p><button class="btn ghost" data-act="notify">فعّل إشعارات الرسائل</button></p><div class="grid">${list.map(a => `<div>${card(a)}
    <div class="row"><a class="btn" href="#edit-${a.id}">تعديل</a><button class="btn red" data-act="del" data-id="${a.id}">حذف</button></div>
    ${msgs.filter(m => m.ad_id === a.id && m.sender !== me).map(m => `<form class="form note answer" data-id="${m.id}"><p>رسالة: ${esc(m.body)}</p>
      <textarea name="reply" required maxlength="400" aria-label="ردك">${esc(m.reply)}</textarea><button class="btn sky">رد</button></form>`).join('')}</div>`).join('') || '<div class="empty">ما عندك إعلانات بعد. <a class="btn" href="#new">أضف إعلانك الأول</a></div>'}</div>
    ${sent.length ? `<h2>رسائلي</h2>${sent.map(m => `<p class="note">رسالتك: ${esc(m.body)}<br>الرد: ${esc(m.reply || 'ما وصل رد بعد')}</p>`).join('')}` : ''}
    ${reports.length ? `<h2>بلاغاتي</h2>${reports.map(r => `<p class="note">بلاغك: ${esc(r.reason)}<br>الرد: ${esc(r.reply || 'ما وصل رد بعد')}</p>`).join('')}` : ''}`;
}

function account() {
  app.innerHTML = profile ? `<div class="form"><h1>هلا ${esc(profile.first)} ${esc(profile.last)}</h1><p>${esc(profile.email)}</p><form id="uname" class="form"><label>اسم المستخدم (تقدر تغيره مرة كل 4 أيام)<input name="username" required maxlength="30" dir="ltr" autocapitalize="off" autocomplete="off" value="${esc(profile.username)}"></label><button class="btn sky">حفظ اسم المستخدم</button></form><button class="btn ghost" data-act="logout">تسجيل الخروج</button><a href="#delete">حذف حسابي</a></div>`
  : `<form id="signin" class="form"><h1>تسجيل الدخول</h1>
    <label>الإيميل<input name="email" type="email" required autocomplete="email"></label>
    <label>كلمة المرور<input name="password" type="password" required autocomplete="current-password"></label>
    <button class="btn">دخول</button><a href="#forgot">نسيت كلمة المرور؟</a></form>
    <form id="account" class="form"><h2>ما عندك حساب؟ سجل جديد</h2>
    <label>اسم المستخدم (4 حروف إنجليزية ثم رقمين، مثل abcd12)<input name="username" required maxlength="30" dir="ltr" autocapitalize="off" autocomplete="off"></label>
    <label>الاسم<input name="first" required maxlength="30" autocomplete="given-name"></label>
    <label>اسم العائلة<input name="last" required maxlength="30" autocomplete="family-name"></label>
    <label>الإيميل<input name="email" type="email" required maxlength="100" autocomplete="email"></label>
    <label>كلمة المرور (8 خانات على الأقل)<input name="password" type="password" required minlength="8" autocomplete="new-password"></label>
    <label class="check"><input type="checkbox" name="agree"><span>قرأت <a href="#privacy" target="_blank"><u>سياسة الخصوصية</u></a> وأوافق عليها</span></label>
    <p id="agreeWarn" class="warn" role="alert" hidden>⚠️ لازم تضغط على علامة الصح وتوافق على سياسة الخصوصية قبل التسجيل.</p>
    <button class="btn sky">إنشاء حساب</button></form>`;
}

function privacy() {
  const parts = [
    ['مقدمة', ['نحترم خصوصيتك في «وينها؟». هذه السياسة توضح البيانات التي نجمعها، وسبب جمعها، ومن يطلع عليها، وحقوقك فيها. اقرأها كاملة قبل إنشاء حسابك، وإذا لم توافق عليها فلا تسجل.']],
    ['البيانات التي تقدمها', ['بيانات الحساب: الاسم، واسم العائلة، والإيميل، وكلمة المرور (تُحفظ مشفرة).', 'بيانات الإعلان: العنوان، والوصف، والتصنيف، والمدينة، والحي، وتاريخ الفقد أو العثور، وصورة الغرض.', 'الرسائل التي ترسلها لأصحاب الإعلانات وردودهم، والبلاغات وردود الإدارة عليها.']],
    ['بيانات تقنية', ['يحفظ متصفحك بيانات الجلسة على جهازك ليبقى دخولك مستمراً.', 'عند فتح الموقع قد تسجل الجهات المستضيفة والمزودة للملفات (GitHub و Supabase و Google Fonts و jsDelivr) بيانات تقنية مثل عنوان الإنترنت ونوع المتصفح.']],
    ['لماذا نجمعها', ['لإنشاء حسابك وإدارة إعلاناتك.', 'لتمكين التواصل بين من فقد غرضاً ومن وجده.', 'لمتابعة البلاغات ومنع الاحتيال والإساءة.', 'لا نبيع بياناتك ولا نؤجرها.']],
    ['من يطلع عليها', ['الإعلانات وصورها والمدينة والحي عامة يراها أي زائر. واسم المستخدم عام ويمكن البحث عنه حتى لو لم تنشر.', 'الرسالة تظهر لمرسلها ولصاحب الإعلان.', 'إذا فعّلت الإشعارات نحفظ رمز اشتراك جهازك، وتمر الإشعارات عبر خدمة متصفحك.', 'البلاغات يطلع عليها المشرفون، والأسماء والإيميلات يطلع عليها مدير الموقع.', 'مدير الموقع يقدر تقنياً يطلع على البيانات المحفوظة، ومنها الرسائل.', 'قد نشارك ما يلزم مع الجهات المختصة إذا أوجبت الأنظمة ذلك.']],
    ['مكان الحفظ ومدته', ['تُحفظ البيانات لدى Supabase على خوادم في أيرلندا، أي خارج المملكة العربية السعودية.', 'تبقى البيانات ما دام حسابك قائماً أو إلى أن تطلب حذفها. وقد تبقى البلاغات لمتابعة الإساءة.']],
    ['الحماية', ['نستخدم الاتصال المشفر وصلاحيات تحد من الوصول للبيانات، لكن لا توجد خدمة على الإنترنت آمنة بنسبة كاملة.', 'اختر كلمة مرور قوية لا تستخدمها في مكان آخر، ولا تشاركها مع أحد.', 'لا يتم حالياً التحقق من ملكية الإيميل، فلا تعتمد على الاسم وحده لمعرفة من يراسلك.']],
    ['ما يُمنع نشره', ['صور الهويات والجوازات والبطاقات البنكية والوثائق الحساسة.', 'أرقام الجوال والهوية والحسابات، والعنوان الدقيق.', 'الإعلانات الكاذبة أو المضللة، وطلب المال مقابل تسليم غرض. ويحق لنا حذف أي إعلان مخالف.']],
    ['سلامتك', ['لا تحوّل أي مبلغ لاستلام غرضك.', 'اطلب من المطالب بالغرض علامة تثبت ملكيته، وسلّم واستلم في مكان عام.', 'الموقع وسيط للإعلان، ولا يضمن صحة الإعلانات أو هوية المستخدمين.']],
    ['حقوقك', ['لك أن تعرف كيف تُستخدم بياناتك، وتطلب الاطلاع عليها أو تصحيحها أو حذفها، وتسحب موافقتك، وفق نظام حماية البيانات الشخصية السعودي.', 'تقدر تعدل وتحذف إعلاناتك بنفسك من «إعلاناتي»، وتحذف حسابك من <a href="#delete">صفحة حذف الحساب</a>.', 'ولك تقديم شكوى للهيئة السعودية للبيانات والذكاء الاصطناعي (سدايا).']],
    ['صغار السن', ['من عمره أقل من 18 سنة يستخدم الموقع بموافقة ولي أمره.']],
    ['تحديث السياسة', ['قد نعدل هذه السياسة، وننشر النسخة الجديدة في هذه الصفحة.']],
    ['التواصل', ['لأي استفسار أو طلب يخص بياناتك راسلنا على <a href="mailto:idv96433@gmail.com">idv96433@gmail.com</a> ونسعى للرد خلال 30 يوماً.']]
  ];
  app.innerHTML = `<div class="form"><h1>سياسة الخصوصية</h1>${parts.map(([t, ps], i) => `<div><h3>${i + 1}. ${t}</h3>${ps.map(p => `<p>${p}</p>`).join('')}</div>`).join('')}</div>`;
}

function deletion() {
  app.innerHTML = `<div class="form"><h1>حذف الحساب في «وينها؟»</h1>
    <p>عند الحذف نمسح نهائياً: حسابك واسمك وإيميلك، وإعلاناتك وصورها، والرسائل التي أرسلتها والواردة على إعلاناتك. وتبقى البلاغات بدون ربطها بك، لمتابعة الإساءة.</p>
    ${profile ? `<p>حسابك الحالي: ${esc(profile.email)}</p><button class="btn red" data-act="erase">حذف حسابي نهائياً</button>`
    : '<p>سجل دخولك ثم ارجع لهذه الصفحة واضغط زر الحذف.</p><a class="btn" href="#login">تسجيل الدخول</a>'}
    <p>ما تقدر تدخل؟ أرسل طلب الحذف من إيميلك المسجل إلى <a href="mailto:idv96433@gmail.com">idv96433@gmail.com</a></p></div>`;
}

async function extras(a) {
  const side = app.querySelector('.detail > div:last-child');
  const url = location.href.split('#')[0] + '#ad-' + a.id;
  const text = `${TYPES[a.type]}: ${a.title}، ${a.city} - ${a.area}\n${url}`;
  side.insertAdjacentHTML('beforeend', `<div class="row extra"><a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">مشاركة بواتساب</a>
    ${a.mine ? `<button class="btn sky" data-act="returned" data-id="${a.id}">${a.returned ? 'إعادة فتح الإعلان' : 'رجع لصاحبه ✓'}</button>` : ''}</div>`);
  if (a.username) side.querySelector('h1').insertAdjacentHTML('afterend', `<button class="btn ghost" dir="ltr" data-user="${esc(a.username)}" title="كل إعلاناته">@${esc(a.username)}</button>`);
  if (a.returned) app.querySelector('#contact')?.replaceWith('الغرض رجع لصاحبه، والإعلان مقفل.');
  const { data } = await db.from('ads').select('imgs').eq('id', a.id).maybeSingle();
  const main = app.querySelector('.detail .pic');
  if (!data?.imgs?.length || !main?.isConnected) return;
  const wrap = document.createElement('div');
  main.before(wrap); wrap.append(main);
  wrap.insertAdjacentHTML('beforeend', `<div class="thumbs">${[a.img, ...data.imgs].map((src, i) => `<button data-src="${esc(src)}" aria-label="صورة ${i + 1}"><img src="${esc(src)}" alt=""></button>`).join('')}</div>`);
}

/* تنبيه الرسائل الجديدة أثناء فتح الموقع */
let unread = 0;
async function checkMessages(seenNow) {
  const link = document.querySelector('nav a[href="#mine"]');
  if (!me) { link.removeAttribute('data-n'); unread = 0; return; }
  const { data } = await db.from('messages').select('ad_id,sender,created_at');
  if (!data) return;
  const incoming = data.filter(m => m.sender !== me && ads.some(a => a.id === m.ad_id && a.mine));
  const key = 'wynha_seen_msgs_' + me;
  let seen = '';
  try {
    if (seenNow) localStorage.setItem(key, incoming.map(m => m.created_at).sort().pop() || '');
    seen = localStorage.getItem(key) || '';
  } catch {}
  const n = incoming.filter(m => m.created_at > seen).length;
  if (n > unread) {
    toast('وصلتك رسالة جديدة. افتح «إعلاناتي»');
    try { if (Notification.permission === 'granted') new Notification('وينها؟', { body: 'وصلتك رسالة جديدة', icon: 'icon-192.png' }); } catch {}
  }
  unread = n;
  if (n) link.dataset.n = n; else link.removeAttribute('data-n');
}
setInterval(() => checkMessages(location.hash === '#mine'), 45000);

function verifyForm(email) {
  app.innerHTML = `<form id="otp" class="form" data-id="${esc(email)}"><h1>تأكيد الإيميل</h1>
    <p>أرسلنا رمز تحقق إلى ${esc(email)}. إذا ما وصل، شيك على البريد المزعج.</p>
    <label>رمز التحقق<input name="token" required inputmode="numeric" autocomplete="one-time-code" maxlength="10"></label>
    <button class="btn sky">تأكيد</button><button type="button" class="btn ghost" data-act="resend" data-id="${esc(email)}">إعادة إرسال الرمز</button></form>`;
}

async function usernameOk(name, email) {
  const state = await run(db.rpc('check_username', { name, mail: email }));
  if (state === 'format') toast('اسم المستخدم: 4 حروف إنجليزية ثم رقمين، مثل abcd12');
  if (state === 'taken') toast('اسم المستخدم محجوز، اختر غيره');
  return state === 'ok';
}

function forgotForm() {
  app.innerHTML = `<form id="forgot" class="form"><h1>نسيت كلمة المرور</h1>
    <label>إيميل حسابك<input name="email" type="email" required autocomplete="email"></label>
    <button class="btn sky">أرسل الرمز</button></form>`;
}

function resetForm(email) {
  app.innerHTML = `<form id="reset" class="form" data-id="${esc(email)}"><h1>كلمة مرور جديدة</h1>
    <p>إذا الإيميل مسجل عندنا، بيوصلك رمز على ${esc(email)}. شيك على البريد المزعج.</p>
    <label>الرمز<input name="token" required inputmode="numeric" autocomplete="one-time-code" maxlength="10"></label>
    <label>كلمة المرور الجديدة (8 خانات على الأقل)<input name="password" type="password" required minlength="8" autocomplete="new-password"></label>
    <button class="btn sky">تغيير كلمة المرور</button></form>`;
}

/* إشعارات الجوال */
const PUSH_KEY = 'BA9TzbO4k74HdDL0eceBhpdqrmhijNxbHB7dYdxrPrfrDFeg9-Br8cuD6rJYfflaeq3q9P_MVrekU1WxAM1Q93U';
const ping = (id, kind) => db.functions.invoke('notify', { body: { id, kind } }).catch(console.error);

async function enablePush() {
  if (!(await db.auth.getSession()).data.session) { location.hash = 'login'; return toast('سجل دخولك أول، ثم فعّل الإشعارات'); }
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return toast('جهازك أو متصفحك ما يدعم الإشعارات');
  if (await Notification.requestPermission() !== 'granted') return toast('الإشعارات مرفوضة. فعّلها من إعدادات الجهاز');
  await navigator.serviceWorker.register('sw.js');
  const reg = await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(PUSH_KEY.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const pushSub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await run(db.rpc('save_push', { s: pushSub.toJSON() }));
  toast('تم تفعيل الإشعارات');
}

async function dropPush() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const pushSub = await reg?.pushManager.getSubscription();
    if (pushSub) await db.from('push_subs').delete().eq('endpoint', pushSub.endpoint);
  } catch (e) { console.error(e); }
}

function route() {
  const hash = location.hash.slice(1), cut = hash.indexOf('-');
  const page = cut < 0 ? hash : hash.slice(0, cut), arg = cut < 0 ? '' : hash.slice(cut + 1);
  const a = ads.find(x => x.id === arg);
  document.getElementById('userLink').textContent = profile ? profile.username || profile.first : 'تسجيل الدخول';
  if (page === 'privacy') privacy();
  else if (page === 'forgot') forgotForm();
  else if (page === 'delete') deletion();
  else if (page === 'login' || (page === 'new' && !profile)) account();
  else if (page === 'ad' && a) { detail(a); extras(a); }
  else if (page === 'edit' && a?.mine) form(a.type, a);
  else if (page === 'new') form(arg || 'lost');
  else if (page === 'mine') mine();
  else home();
  checkMessages(page === 'mine');
  const current = ['mine', 'new', 'login', 'privacy'].includes(page) ? page : page === '' || page === 'home' ? 'home' : '';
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
  const f = e.target, d = Object.fromEntries(new FormData(f)), id = f.dataset.id;
  const btn = f.querySelector('button:not([type=button])');
  if (!['account', 'signin', 'otp', 'uname', 'forgot', 'reset'].includes(f.id)) {
    const error = unsafe([d.msg, d.reply, d.title, d.desc, d.area].filter(Boolean).join(' | '));
    if (error) return toast(error);
  }
  if (f.id === 'account' && !d.agree) {
    document.getElementById('agreeWarn').hidden = false;
    return toast('وافق على سياسة الخصوصية أول');
  }
  btn.disabled = true;
  try {
    if (f.id === 'signin') {
      const { error } = await db.auth.signInWithPassword(d);
      if (error?.code === 'email_not_confirmed') { await db.auth.resend({ type: 'signup', email: d.email }); return verifyForm(d.email); }
      if (error) return toast('الإيميل أو كلمة المرور غير صحيحة');
      await load(); route(); toast('تم تسجيل الدخول');
    } else if (f.id === 'account') {
      const { password, agree, ...info } = d;
      info.username = info.username.trim();
      if (!await usernameOk(info.username, info.email)) return;
      const { data, error } = await db.auth.signUp({ email: info.email, password, options: { data: info } });
      if (error) return toast(error.code === 'user_already_exists' ? 'هذا الإيميل مسجل، استخدم «دخول»' : 'تعذّر إنشاء الحساب، جرب كلمة مرور أقوى');
      if (!data.session) return verifyForm(info.email);
      me = data.user.id;
      await run(db.from('profiles').upsert({ id: me, ...info }));
      await load(); route(); toast('تم إنشاء حسابك');
    } else if (f.id === 'forgot') {
      const { error } = await db.auth.resetPasswordForEmail(d.email);
      if (error) return toast('تعذّر الإرسال الآن، حاول بعد قليل');
      resetForm(d.email);
    } else if (f.id === 'reset') {
      if (!f.dataset.verified) {
        const { error } = await db.auth.verifyOtp({ email: id, token: d.token.trim(), type: 'recovery' });
        if (error) return toast('الرمز غير صحيح أو انتهت صلاحيته');
        f.dataset.verified = '1'; // الرمز يستخدم مرة واحدة
      }
      const { error } = await db.auth.updateUser({ password: d.password });
      if (error) return toast('اختر كلمة مرور أقوى ومختلفة عن السابقة');
      await load(); location.hash = 'home'; toast('تم تغيير كلمة المرور');
    } else if (f.id === 'uname') {
      const name = d.username.trim();
      if (!await usernameOk(name, profile.email)) return;
      if (name === profile.username) return toast('هذا اسمك الحالي');
      const { error } = await db.from('profiles').update({ username: name }).eq('id', me);
      if (error) {
        if (!error.message.includes('username_wait')) return toast('تعذّر حفظ الاسم');
        const next = new Date(Date.parse(profile.username_changed_at) + 4 * 864e5);
        return toast('تقدر تغير اسمك بعد ' + next.toLocaleString('ar-SA-u-ca-gregory', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }));
      }
      await load(); route(); toast('تم حفظ اسم المستخدم');
    } else if (f.id === 'otp') {
      const { error } = await db.auth.verifyOtp({ email: id, token: d.token.trim(), type: 'email' });
      if (error) return toast('الرمز غير صحيح أو انتهت صلاحيته');
      await load(); location.hash = 'home'; route(); toast('تم تأكيد إيميلك');
    } else if (f.id === 'contact') {
      if (!profile) { location.hash = 'login'; return toast('سجل دخولك أول'); }
      const sent = await run(db.from('messages').insert({ ad_id: id, body: d.msg.trim() }).select('id').single());
      ping(sent.id, 'message');
      f.reset(); toast('وصلت رسالتك. تلقى الرد في «إعلاناتي»');
    } else if (f.classList.contains('answer')) {
      await run(db.from('messages').update({ reply: d.reply.trim() }).eq('id', id));
      ping(id, 'reply');
      toast('وصل ردك');
    } else {
      const old = ads.find(a => a.id === id);
      const pad = n => String(n).padStart(2, '0');
      d.date = `${d.year}-${pad(d.month)}-${pad(d.day)}`;
      if (new Date(d.year, d.month - 1, d.day).getDate() !== Number(d.day)) return toast('هذا اليوم غير موجود في الشهر المختار');
      if (d.date > today()) return toast('التاريخ لا يمكن أن يكون في المستقبل');
      delete d.day; delete d.month; delete d.year;
      const files = new FormData(f).getAll('photo').filter(x => x.size);
      if (files.length > 4) return toast('أقصى عدد 4 صور');
      delete d.photo;
      const row = { ...d };
      if (d.cat === 'docs') Object.assign(row, { img: '' }, old?.imgs || old ? { imgs: [] } : {});
      else if (files.length) {
        const [first, ...rest] = await Promise.all(files.map(shrink));
        row.img = first;
        if (rest.length || old) row.imgs = rest;
      }
      const saved = await run((old ? db.from('ads').update(row).eq('id', id) : db.from('ads').insert(row)).select('id').single());
      await load(); location.hash = 'ad-' + saved.id; toast(old ? 'حُفظت التعديلات' : 'نُشر الإعلان');
    }
  } catch (err) { console.error(err); }
  finally { btn.disabled = false; }
});

app.addEventListener('input', e => {
  if (e.target.name === 'agree') document.getElementById('agreeWarn').hidden = e.target.checked;
  const k = e.target.dataset.f;
  if (k === 'city') { filters.city = e.target.value; filters.area = ''; home(); return; }
  if (k) { filters[k] = k === 'area' ? e.target.selectedOptions[0].value : e.target.value; results(); }
  if (e.target.name === 'cat') document.getElementById('imgBox').hidden = e.target.value === 'docs';
});

app.addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b) return;
  const { cat, act, id } = b.dataset;
  if (cat) { filters.cat = filters.cat === cat ? '' : cat; home(); }
  if (b.dataset.src) app.querySelector('.detail .pic img').src = b.dataset.src;
  if (act === 'returned') {
    const ad = ads.find(x => x.id === id);
    await run(db.from('ads').update({ returned: !ad.returned }).eq('id', id));
    await load(); route(); toast(ad.returned ? 'أعيد فتح الإعلان' : 'الحمد لله! تم إقفال الإعلان');
  }
  if (act === 'notify') { try { await enablePush(); } catch (err) { console.error(err); toast('تعذّر تفعيل الإشعارات'); } }
  if (act === 'resend') {
    const { error } = await db.auth.resend({ type: 'signup', email: id });
    toast(error ? 'انتظر دقيقة ثم حاول' : 'أرسلنا رمزاً جديداً');
  }
  if (b.dataset.user) { Object.assign(filters, {q:'@' + b.dataset.user, cat:'', city:'', type:'', area:''}); if (['', '#home'].includes(location.hash)) home(); else location.hash = 'home'; }
  if (act === 'reset') { Object.assign(filters, {area:'',q:'',cat:'',city:'',type:'',sort:'new'}); home(); }
  if (act === 'logout' && confirm('تبغى تسجل خروج؟')) {
    await dropPush(); await db.auth.signOut(); await load(); route();
  }
  if (act === 'erase' && confirm('حذف الحساب نهائي ولا يمكن التراجع عنه. متأكد؟')) {
    await run(db.rpc('delete_me'));
    await db.auth.signOut({ scope: 'local' }); await load(); location.hash = 'home'; toast('تم حذف حسابك');
  }
  if (act === 'del' && confirm('تحذف الإعلان نهائياً؟')) {
    await run(db.from('ads').delete().eq('id', id));
    await load(); location.hash = 'mine'; route(); toast('حُذف الإعلان');
  }
  if (act === 'report') {
    const reason = prompt('ما سبب البلاغ؟')?.trim();
    if (!reason) return;
    await signIn();
    await run(db.from('reports').insert({ ad_id: id, ad_title: ads.find(a => a.id === id).title, reason: reason.slice(0, 400) }));
    toast('وصل البلاغ للإدارة');
  }
});

addEventListener('hashchange', route);
app.innerHTML = '<div class="empty">جاري التحميل...</div>';
countVisit().catch(console.error);
load().then(route).catch(err => { console.error(err); app.innerHTML = '<div class="empty">تعذّر الاتصال. حدّث الصفحة بعد قليل.</div>'; });
