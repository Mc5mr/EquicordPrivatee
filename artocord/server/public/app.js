/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const $ = id => document.getElementById(id);
let cloudUpdates=false;
let csrf = '', licenses = [], busy = false, offset = 0, total = 0, search = '';
const pageSize = 50, labels = { active: 'نشط', unused: 'غير مستخدم', expired: 'منتهٍ', revoked: 'ملغى' };
function message(value) { $('message').textContent = value; }
const updateErrors={
 github_token_invalid:'صيغة المفتاح غير صحيحة. الصق مفتاح GitHub الكامل الذي يبدأ بـ github_pat_.',
 github_token_rejected:'رفض GitHub المفتاح (401). تأكد أنك نسخت المفتاح نفسه كاملًا وأنه لم ينتهِ أو يُلغَ.',
 github_repository_denied:'المفتاح لا يصل إلى Mc5mr/EquicordPrivate (404). راجع المستودع المختار ومالك الموارد في إعدادات المفتاح.',
 github_api_denied:'رفض GitHub صلاحية الطلب (403). راجع صلاحيات المفتاح وأي موافقة معلّقة في GitHub.',
 github_unavailable:'تعذر اتصال الخادم بـ GitHub. انتظر قليلًا ثم أعد المحاولة.',
 update_source_save_failed:'وصل الخادم إلى GitHub، لكن تعذر حفظ المفتاح مشفرًا. يحتاج خادم الاشتراكات إلى إصلاح.',
 github_access_denied:'تعذر ربط GitHub. هذا الخادم يستخدم رسالة الخطأ القديمة؛ طبّق تحديث تصحيح اللوحة أولًا.'
};
function updateFeedback(text,error=false){const node=$('update-source-status');node.textContent=text;node.setAttribute('role',error?'alert':'status');node.dataset.error=String(error);}

async function api(path, options = {}) {
    const response = await fetch('/admin/api/' + path, { credentials: 'same-origin', signal: AbortSignal.timeout(15000), ...options,
        headers: { 'Content-Type': 'application/json', 'X-Artocord-CSRF': csrf, ...options.headers } });
    const result = await response.json();
    if (!response.ok) {
        if (response.status === 401 && path !== 'login') view(false);
        throw Error(response.status === 429 ? 'محاولات كثيرة. انتظر دقيقة ثم جرّب.'
            : response.status === 401 ? 'بيانات الدخول غير صحيحة أو انتهت الجلسة.' : updateErrors[result.error] || 'تعذر إكمال الطلب: ' + result.error);
    }
    return result;
}
function controls() {
    document.querySelectorAll('button').forEach(b => b.disabled = busy);
    $('previous').disabled = busy || offset === 0;
    $('next').disabled = busy || offset + pageSize >= total;
}
function view(authenticated) {
    $('login').hidden = authenticated; $('dashboard').hidden = !authenticated; $('logout').hidden = !authenticated;
    if (!authenticated) {
        $('github-release-token').value='';$('update-service').hidden=true;licenses = []; csrf = ''; offset = total = 0; search = ''; $('search').value = '';
        $('rows').replaceChildren(); $('codes').value = ''; $('new-codes').hidden = true;
        $('service-address').value = ''; $('service-note').textContent = '';
    }
}
function date(value) { return value == null ? '—' : new Date(value).toLocaleString('ar-SA', { dateStyle: 'medium', timeStyle: 'short', calendar: 'gregory' }); }
function showCopy(text, title) {
    $('codes-title').textContent = title; $('codes').value = text; $('new-codes').hidden = false;
}
async function copyText(text) {
    try { await navigator.clipboard.writeText(text); message('تم النسخ.'); }
    catch { showCopy(text, 'نص جاهز للنسخ'); $('codes').focus(); $('codes').select(); message('تعذر النسخ التلقائي. النص محدد؛ اضغط Ctrl+C لنسخه.'); }
}
function render(summary) {
    if (summary) for (const id of ['active', 'unused', 'ended']) $(id).textContent = summary[id];
    $('rows').replaceChildren();
    $('empty').hidden = total > 0;
    $('empty').textContent = search ? 'لا توجد تراخيص مطابقة للبحث.' : 'ما فيه تراخيص حتى الآن. أنشئ أول رمز من الأعلى.';
    $('page-status').textContent = total ? (offset + 1) + '–' + Math.min(offset + licenses.length, total) + ' من ' + total : '0';
    for (const license of licenses) {
        const tr = document.createElement('tr');
        const cell = text => { const td = document.createElement('td'); td.textContent = text; tr.append(td); return td; };
        const who = cell(license.label || 'بدون ملاحظة'), small = document.createElement('small'); small.textContent = license.id; who.append(small);
        const status = document.createElement('span'); status.className = 'status ' + license.status; status.textContent = labels[license.status]; cell('').append(status);
        cell(date(license.activated)); cell(date(license.expires)); cell(license.device ? license.device.slice(0, 12) + '…' : 'غير مرتبط');
        const actions = cell(''); actions.className = 'actions';
        for (const [action, title] of [['copy','نسخ'],...(cloudUpdates?[['installer','نسخ النسخة والرمز']]:[]),['renew','تجديد 30 يومًا'],['reset-device','تعيين الجهاز'],['revoke','إلغاء']]) {
            const button = document.createElement('button'); button.type = 'button'; button.textContent = title;
            if (action === 'revoke') button.className = 'danger';
            button.addEventListener('click', () => run(async () => {
                if (action === 'reset-device' && !confirm('فك ارتباط الجهاز الحالي؟ سيحتاج المشترك لتفعيل الرمز مجددًا، وتبقى مدة الاشتراك الحالية كما هي.')) return;
                if (action === 'revoke' && !confirm('إلغاء هذا الاشتراك؟')) return;
                const result = await api('licenses/' + license.id + '/' + action, { method: 'POST', body: '{}' });
                if(action==='installer'){await copyText('تحميل artocord:\n'+result.url+'\n\nرمز الاشتراك:\n'+result.code+'\n\nالسورس المرافق:\n'+result.sourceUrl);return;}
                if (action === 'copy') await copyText(result.code);
                else { await refresh(); message('تم تنفيذ الإجراء.'); }
            }));
            actions.append(button);
        }
        $('rows').append(tr);
    }
    controls();
}
async function refresh() {
    const result = await api('licenses?' + new URLSearchParams({ offset, limit: pageSize, search }));
    licenses = result.licenses; total = result.total; render(result.summary);
}
async function status() {
    const value = await api('status');
    $('service-address').value = value.publicUrl;
    $('service-note').textContent = value.localOnly
        ? 'هذا العنوان يعمل على جهاز الخادم فقط. تشغيل الاشتراكات على أجهزة الناس يحتاج عنوان HTTPS عامًا ثابتًا.'
        : 'أرسل للمشترك عنوان التفعيل أعلاه والرمز فقط. أبقِ كلمة الإدارة والمفاتيح خاصة.';
}
async function updateSourceStatus(){try{const value=await api('update-source');cloudUpdates=!!value.connected;$('update-service').hidden=!value.available;updateFeedback(value.connected?'مصدر التحديثات مربوط. تظهر الإصدارات المنشورة للمشتركين تلقائيًا.':'لم يتم ربط مصدر التحديثات بعد.');}catch{$('update-service').hidden=true;}}
async function dashboard() { view(true); await status(); await updateSourceStatus(); await refresh(); }
async function run(task) {
    if (busy) return; busy = true; controls();
    try { await task(); }
    catch (error) { message(error.message); }
    finally { busy = false; controls(); }
}
$('login-form').addEventListener('submit', event => { event.preventDefault(); run(async () => {
    const value = await api('login', { method: 'POST', body: JSON.stringify({ password: $('password').value }) });
    $('password').value = ''; csrf = value.csrf; await dashboard(); message('');
}); });
$('create-form').addEventListener('submit', event => { event.preventDefault(); run(async () => {
    const result = await api('licenses', { method: 'POST', body: JSON.stringify({ count: Number($('count').value), label: $('label').value }) });
    showCopy(result.licenses.map(l => l.code).join('\n'), 'الرموز الجديدة');
    offset = 0; search = ''; $('search').value = ''; await refresh(); message('تم إنشاء الرموز. لم تبدأ مدة الاشتراك بعد.');
}); });
$('copy-all').addEventListener('click', () => run(() => copyText($('codes').value)));
$('copy-address').addEventListener('click', () => run(() => copyText($('service-address').value)));
$('search-form').addEventListener('submit', event => { event.preventDefault(); run(async () => { search = $('search').value.trim(); offset = 0; await refresh(); }); });
$('previous').addEventListener('click', () => run(async () => { const previous = offset; offset = Math.max(0, offset - pageSize); try { await refresh(); } catch (error) { offset = previous; throw error; } }));
$('next').addEventListener('click', () => run(async () => { const previous = offset; offset += pageSize; try { await refresh(); } catch (error) { offset = previous; throw error; } }));
$('refresh').addEventListener('click', () => run(refresh));
$('logout').addEventListener('click', () => run(async () => { await api('logout', { method: 'POST', body: '{}' }); view(false); message('تم تسجيل الخروج.'); }));
run(async () => { try { csrf = (await api('session')).csrf; await dashboard(); } catch { view(false); } });

$('update-source-form').addEventListener('submit',event=>{
 event.preventDefault();void run(async()=>{
  const input=$('github-release-token'),button=$('update-source-form').querySelector('button'),title=button.textContent;
  updateFeedback('جارٍ التحقق من المفتاح وربط التحديثات…');button.textContent='جارٍ الربط…';
  try{
   const value=await api('update-source',{method:'POST',body:JSON.stringify({token:input.value.trim()})});
   if(!value.connected)throw Error('لم يؤكد الخادم حفظ المفتاح.');
   cloudUpdates=true;updateFeedback('تم ربط مصدر التحديثات بنجاح. افتح Updater داخل artocord للتحقق من 162.');message('تم ربط التحديثات الخاصة.');
   await refresh();
  }catch(error){updateFeedback(error.message,true);message(error.message);}
  finally{input.value='';button.textContent=title;}
 });
});
