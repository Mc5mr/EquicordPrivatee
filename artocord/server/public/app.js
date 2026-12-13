/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const $ = id => document.getElementById(id);
let csrf = '', licenses = [], busy = false;
const labels = { active: 'نشط', unused: 'غير مستخدم', expired: 'منتهٍ', revoked: 'ملغى' };
function message(value) { $('message').textContent = value; }
async function api(path, options = {}) {
    const response = await fetch('/admin/api/' + path, { credentials: 'same-origin', ...options,
        headers: { 'Content-Type': 'application/json', 'X-Artocord-CSRF': csrf, ...options.headers } });
    const result = await response.json();
    if (!response.ok) { if (response.status === 401 && path !== 'login') view(false); throw Error(response.status === 429 ? 'محاولات كثيرة. انتظر دقيقة ثم جرّب.' : response.status === 401 ? 'بيانات الدخول غير صحيحة أو انتهت الجلسة.' : 'تعذر إكمال الطلب: ' + result.error); }
    return result;
}
function view(authenticated) { $('login').hidden = authenticated; $('dashboard').hidden = !authenticated; $('logout').hidden = !authenticated; if (!authenticated) { licenses = []; csrf = ''; $('rows').replaceChildren(); $('codes').value = ''; $('new-codes').hidden = true; } }
function date(value) { return value == null ? '—' : new Date(value).toLocaleString('ar-SA', { dateStyle: 'medium', timeStyle: 'short', calendar: 'gregory' }); }
function render() {
    $('active').textContent = licenses.filter(l => l.status === 'active').length;
    $('unused').textContent = licenses.filter(l => l.status === 'unused').length;
    $('ended').textContent = licenses.filter(l => ['expired', 'revoked'].includes(l.status)).length;
    const query = $('search').value.trim().toLowerCase(), rows = licenses.filter(l => [l.id, l.label].some(x => x.toLowerCase().includes(query)));
    $('rows').replaceChildren(); $('empty').hidden = licenses.length > 0;
    for (const license of rows) {
        const tr = document.createElement('tr');
        const cell = text => { const td = document.createElement('td'); td.textContent = text; tr.append(td); return td; };
        const who = cell(license.label || 'بدون ملاحظة'), small = document.createElement('small'); small.textContent = license.id; who.append(small);
        const status = document.createElement('span'); status.className = 'status ' + license.status; status.textContent = labels[license.status]; cell('').append(status);
        cell(date(license.activated)); cell(date(license.expires)); cell(license.device ? license.device.slice(0, 12) + '…' : 'غير مرتبط');
        const actions = cell(''); actions.className = 'actions';
        for (const [action, title] of [['copy','نسخ'],['renew','تجديد 30 يومًا'],['reset-device','تعيين الجهاز'],['revoke','إلغاء']]) {
            const button = document.createElement('button'); button.type = 'button'; button.textContent = title;
            if (action === 'revoke') button.className = 'danger';
            button.addEventListener('click', () => run(async () => {
                if (action === 'reset-device' && !confirm('فك ارتباط الجهاز الحالي؟ سيحتاج المشترك لتفعيل الرمز مجددًا، وتبقى مدة الاشتراك الحالية كما هي.')) return;
                if (action === 'revoke' && !confirm('إلغاء هذا الاشتراك؟')) return;
                const result = await api('licenses/' + license.id + '/' + action, { method: 'POST', body: '{}' });
                if (action === 'copy') { await navigator.clipboard.writeText(result.code); message('تم نسخ الرمز.'); }
                else { await refresh(); message('تم تنفيذ الإجراء.'); }
            })); actions.append(button);
        }
        $('rows').append(tr);
    }
}
async function refresh() { licenses = (await api('licenses')).licenses; render(); }
async function run(task) { if (busy) return; busy = true; document.querySelectorAll('button').forEach(b => b.disabled = true); try { await task(); } catch (e) { message(e.message); } finally { busy = false; document.querySelectorAll('button').forEach(b => b.disabled = false); } }
$('login-form').addEventListener('submit', event => { event.preventDefault(); run(async () => { const value = await api('login', { method: 'POST', body: JSON.stringify({ password: $('password').value }) }); $('password').value = ''; csrf = value.csrf; view(true); await refresh(); message(''); }); });
$('create-form').addEventListener('submit', event => { event.preventDefault(); run(async () => { const result = await api('licenses', { method: 'POST', body: JSON.stringify({ count: Number($('count').value), label: $('label').value }) }); $('codes').value = result.licenses.map(l => l.code).join('\n'); $('new-codes').hidden = false; await refresh(); message('تم إنشاء الرموز. لم تبدأ مدة الاشتراك بعد.'); }); });
$('copy-all').addEventListener('click', () => run(async () => { await navigator.clipboard.writeText($('codes').value); message('تم نسخ الرموز.'); }));
$('search').addEventListener('input', render); $('refresh').addEventListener('click', () => run(refresh));
$('logout').addEventListener('click', () => run(async () => { await api('logout', { method: 'POST', body: '{}' }); view(false); message('تم تسجيل الخروج.'); }));
run(async () => { try { csrf = (await api('session')).csrf; view(true); await refresh(); } catch { view(false); } });
