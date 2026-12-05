const SUPABASE_URL = 'https://nyaoxgpxscbpsgwtcvfj.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_TwlyySqjvksGrs0tAvzCtA_RyANuiZ_';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let appData = { users: [], seasons: [], subseasons: [], directors: [], sessions: [] };
let currentUser = null;
let currentViewingUserId = null;
let wheelRotation = 0;
let isSpinning = false;
let lightPhase = 0;
let ratingContext = { sessionId: null, userId: null, filmKey: null };
let linkContext = { sessionId: null };

// Обновил словарь: добавил 'jura' на всякий случай
const RU_NAMES = { 'kirill': 'Кирилл', 'snezhana': 'Снежана', 'karina': 'Карина', 'german': 'Герман', 'alex': 'Алексей', 'alexey': 'Алексей', 'lilya': 'Лиля', 'lilia': 'Лиля', 'lily': 'Лиля', 'yura': 'Юра', 'yuri': 'Юра', 'yuriy': 'Юра', 'jura': 'Юра', 'pasha': 'Паша', 'pavel': 'Паша', 'egor': 'Егор', 'artem': 'Артём' };
const AVATAR_MAP = { 'kirill': './avatars/kirill.png', 'snezhana': './avatars/snezhana.png', 'karina': './avatars/karina.png', 'german': './avatars/german.png', 'alex': './avatars/alex.png', 'alexey': './avatars/alex.png', 'lilya': './avatars/lilya.png', 'lilia': './avatars/lilya.png', 'lily': './avatars/lilya.png', 'yura': './avatars/yura.png', 'yuri': './avatars/yura.png', 'yuriy': './avatars/yura.png', 'jura': './avatars/yura.png', 'pasha': './avatars/pasha.png', 'pavel': './avatars/pasha.png', 'egor': './avatars/egor.png', 'artem': './avatars/artem.png' };
const DIRECTOR_INFO = { 'Фриц Ланг': 'Немецкий экспрессионизм, нуар. Классик.', 'Фридрих Вильгельм Мурнау': 'Немецкий экспрессионизм. Изящный визуал.', 'Федерико Феллини': 'Итальянский неореализм, сюрреализм. 4 «Оскара».', 'Андрей Тарковский': 'Поэтическое кино, философский реализм.', 'Стэнли Кубрик': 'Педант, перфекционист. Все жанры.', 'Акира Куросава': 'Японская классика, самурайское кино.', 'Альфред Хичкок': 'Король саспенса.', 'Чарли Чаплин': 'Немая комедия, трагикомедия.', 'Билли Уайлдер': 'Нуар, комедия, драма. 6 «Оскаров».', 'Кристофер Нолан': 'Блокбастеры, нелинейность.', 'Квентин Тарантино': 'Постмодернизм, криминал.', 'Жан-Люк Годар': 'Французская новая волна.', 'Ингмар Бергман': 'Скандинавская драма, экзистенциализм.' };

function getRuName(u) { if (!u) return 'Гость'; const l = u.split('@')[0].toLowerCase(); return RU_NAMES[l] || l.charAt(0).toUpperCase() + l.slice(1); }
function getAvatarUrl(u) { if (!u) return null; const l = u.split('@')[0].toLowerCase(); return AVATAR_MAP[l] || null; }
function getHeaderAvatarHtml(u) { const url = getAvatarUrl(u.username); return url ? `<img src="${url}" alt="${getRuName(u.username)}">` : `<div class="w-full h-full flex items-center justify-center text-2xl bg-gray-100">${u.avatar || '👤'}</div>`; }
function safeLucide() { if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons(); }
function getDirectorInfo(name) { return DIRECTOR_INFO[name] || null; }

async function loadData() {
    const [users, seasons, subseasons, directors, sessions] = await Promise.all([
        sb.from('profiles').select('*'), sb.from('seasons').select('*').order('id'), sb.from('subseasons').select('*').order('id'),
        sb.from('directors').select('*').order('id'), sb.from('sessions').select('*').order('id', { ascending: false }),
    ]);
    appData.users = users.data || []; appData.seasons = seasons.data || []; appData.subseasons = subseasons.data || []; appData.directors = directors.data || []; appData.sessions = sessions.data || [];
    appData.sessions.forEach(s => { s.ratings = {}; s.comments = {}; });
    if (appData.sessions.length === 0) return;
    const ids = appData.sessions.map(s => s.id);
    const [allRatings, allComments] = await Promise.all([
        sb.from('ratings').select('*').in('session_id', ids), sb.from('comments').select('*').in('session_id', ids),
    ]);
    const byId = new Map(appData.sessions.map(s => [s.id, s]));
    (allRatings.data || []).forEach(r => { const s = byId.get(r.session_id); if (!s) return; if (!s.ratings[r.user_id]) s.ratings[r.user_id] = {}; s.ratings[r.user_id][r.film_key] = r.score; });
    (allComments.data || []).forEach(c => { const s = byId.get(c.session_id); if (!s) return; if (!s.comments[c.user_id]) s.comments[c.user_id] = {}; s.comments[c.user_id][c.film_key] = c.content; });
}

async function login(e) {
    e.preventDefault();
    const usernameInput = document.getElementById('login-username'); const passwordInput = document.getElementById('login-password');
    const errorEl = document.getElementById('login-error'); const btn = document.getElementById('login-submit');
    const username = usernameInput.value.trim().toLowerCase(); const password = passwordInput.value; const email = `${username}@local.net`;
    errorEl.classList.add('hidden'); btn.disabled = true; btn.innerText = 'Входим...';
    try {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const profile = appData.users.find(u => u.id === data.user.id);
        if (!profile) { await sb.auth.signOut(); throw new Error('Профиль не найден.'); }
        currentUser = profile;
        document.getElementById('login-screen').classList.add('hidden'); document.getElementById('login-screen').classList.remove('flex');
        document.getElementById('app-screen').classList.remove('hidden');
        document.getElementById('user-avatar-container').innerHTML = getHeaderAvatarHtml(currentUser);
        document.getElementById('user-name').innerText = getRuName(currentUser.username);
        
        // ЗДЕСЬ ПРОВЕРКА НА АДМИНА: удаляем кнопку из HTML, если не админ
        const resetBtn = document.getElementById('reset-wheel-btn');
        const addBtn = document.getElementById('add-session-btn');
        const spinBtn = document.getElementById('spin-btn');
        
        if (currentUser.role === 'admin') {
            if(resetBtn) resetBtn.classList.remove('hidden');
            if(addBtn) addBtn.classList.remove('hidden');
            if(spinBtn) spinBtn.classList.remove('hidden');
        } else {
            if(resetBtn) resetBtn.remove();
            if(addBtn) addBtn.remove();
            if(spinBtn) spinBtn.remove();
        }
        
        showTab('home');
    } catch (err) { errorEl.innerText = 'Ошибка: ' + err.message; errorEl.classList.remove('hidden'); }
    finally { btn.disabled = false; btn.innerText = 'Войти'; }
}

async function logout() {
    try { await sb.auth.signOut(); } catch (e) { console.error(e); }
    currentUser = null; currentViewingUserId = null;
    document.getElementById('app-screen').classList.add('hidden');
    document.getElementById('login-screen').classList.remove('hidden'); document.getElementById('login-screen').classList.add('flex');
    document.getElementById('login-username').value = ''; document.getElementById('login-password').value = ''; document.getElementById('login-error').classList.add('hidden');
    location.reload(); // Перезагружаем страницу, чтобы вернуть кнопки на место при новом входе
}

function showTab(tab, targetUserId = null) {
    document.getElementById('tab-home').classList.add('hidden'); document.getElementById('tab-profile').classList.add('hidden');
    document.getElementById('nav-home').className = 'nav-link text-gray-500 hover:text-gray-900 transition';
    document.getElementById('nav-profile').className = 'nav-link text-gray-500 hover:text-gray-900 transition';
    if (tab === 'home') {
        document.getElementById('tab-home').classList.remove('hidden'); document.getElementById('nav-home').className = 'nav-link active text-gray-900';
        renderHome(); drawWheel(); renderHallOfFame();
    }
    if (tab === 'profile') {
        document.getElementById('tab-profile').classList.remove('hidden'); document.getElementById('nav-profile').className = 'nav-link active text-gray-900';
        currentViewingUserId = targetUserId || currentUser.id;
        renderProfile();
    }
}

function renderHome() {
    const theadUsers = document.getElementById('th-users'); const tbody = document.getElementById('home-table-body');
    let thHtml = '<div class="flex justify-center gap-4">';
    appData.users.forEach(u => {
        const shortName = getRuName(u.username);
        thHtml += `<div class="w-20 text-center flex flex-col items-center gap-1 group cursor-pointer" onclick="showTab('profile', '${u.id}')">
            <div class="transition-transform group-hover:scale-110 header-avatar-card">${getHeaderAvatarHtml(u)}</div>
            <div class="text-[10px] text-gray-500 group-hover:text-black uppercase tracking-widest font-bold truncate w-full" title="${shortName}">${shortName}</div>
        </div>`;
    });
    thHtml += '</div>';
    theadUsers.innerHTML = thHtml; tbody.innerHTML = '';

    appData.sessions.forEach(session => {
        const director = appData.directors.find(d => d.id === session.director_id);
        if (!director) return;
        
        const deleteBtn = currentUser.role === 'admin' ? `<button onclick="deleteSession(${session.id})" class="text-red-400 hover:text-red-600 p-1 rounded hover:bg-red-50 transition ml-2" title="Удалить"><i data-lucide="trash-2" class="w-4 h-4"></i></button>` : '';

        if (!session.film1) {
            let html = `<tr class="table-row"><td class="py-6 px-6"><div class="flex justify-between items-start"><div class="font-bold text-2xl">${director.name}</div>${deleteBtn}</div><div class="text-sm text-gray-500 italic mb-2">${director.decade}</div><div class="text-sm text-yellow-600 font-medium italic">Ожидает выбора фильмов...</div>${currentUser.role === 'admin' ? `<button onclick="openEditFilms(${session.id})" class="mt-3 text-xs border border-black px-3 py-1.5 hover:bg-black hover:text-white transition rounded-lg">Вписать фильмы</button>` : ''}</td><td class="py-6 px-2 border-l border-gray-200 text-center text-gray-400 italic text-sm">—</td><td class="py-6 px-4 border-l border-gray-200 text-center text-gray-400 italic text-sm">—</td><td class="py-6 px-4 text-center text-gray-400 italic text-sm">—</td><td class="py-6 px-6 text-center text-gray-400 italic text-sm bg-gray-50">—</td><td class="py-6 px-6 text-center border-l border-gray-200">—</td></tr>`;
            tbody.innerHTML += html; return;
        }
        let film1Avg = 0, film1Count = 0, film2Avg = 0, film2Count = 0;
        Object.values(session.ratings).forEach(userRatings => {
            if (userRatings.f1) { film1Avg += userRatings.f1; film1Count++; }
            if (userRatings.f2) { film2Avg += userRatings.f2; film2Count++; }
        });
        const f1Disp = film1Count ? (film1Avg / film1Count).toFixed(1) : '—';
        const f2Disp = film2Count ? (film2Avg / film2Count).toFixed(1) : '—';
        let totalAvg = '—';
        if (film1Count + film2Count > 0) totalAvg = (((parseFloat(f1Disp === '—' ? 0 : f1Disp) * film1Count) + (parseFloat(f2Disp === '—' ? 0 : f2Disp) * film2Count)) / (film1Count + film2Count)).toFixed(1);

        let userScoresHtml = '<div class="flex justify-center gap-2">';
        appData.users.forEach(u => {
            const userRating = session.ratings[u.id] || {};
            const hasComment = session.comments[u.id] && (session.comments[u.id].f1 || session.comments[u.id].f2);
            userScoresHtml += `<div class="w-20 flex flex-col items-center gap-2">
                <div class="flex flex-col gap-1 items-center">
                    ${u.id === currentUser.id
                        ? `<button onclick="openRatingModal(${session.id}, '${u.id}', 'f1')" class="rating-btn ${userRating.f1 ? 'rated' : 'empty'}">${userRating.f1 || '—'}</button><button onclick="openRatingModal(${session.id}, '${u.id}', 'f2')" class="rating-btn ${userRating.f2 ? 'rated' : 'empty'}">${userRating.f2 || '—'}</button>`
                        : `<div class="text-base font-bold ${userRating.f1 ? 'text-black' : 'text-gray-300'}">${userRating.f1 || '—'}</div><div class="text-base font-bold ${userRating.f2 ? 'text-black' : 'text-gray-300'}">${userRating.f2 || '—'}</div>`}
                </div>${hasComment ? `<button onclick="openComments(${session.id}, '${u.id}')" class="text-[10px] text-gray-400 hover:text-black underline decoration-gray-300 underline-offset-2 transition">коммент</button>` : ''}</div>`;
        });
        userScoresHtml += '</div>';

        let recordBtnHtml = '';
        if (session.record_link) recordBtnHtml = `<a href="${session.record_link}" target="_blank" class="inline-flex items-center gap-2 bg-[#1a1a1a] text-white px-4 py-2 rounded-lg text-xs font-semibold hover:bg-gray-800 transition shadow-sm"><i data-lucide="play" class="w-3 h-3"></i> Смотреть</a>`;
        else if (currentUser.role === 'admin') recordBtnHtml = `<button onclick="openLinkModal(${session.id})" class="text-xs text-gray-500 border border-dashed border-gray-400 px-3 py-1.5 rounded-lg hover:border-black hover:text-black transition">+ Добавить</button>`;
        else recordBtnHtml = `<span class="text-xs text-gray-300 italic">Скоро</span>`;

        const tr = document.createElement('tr');
        tr.className = 'table-row';
        tr.innerHTML = `<td class="py-6 px-6 border-r border-gray-200"><div class="flex justify-between items-start"><div class="font-bold text-2xl mb-1">${director.name}</div>${deleteBtn}</div><div class="text-sm text-gray-500 italic mb-4">${director.decade}</div><div class="space-y-3"><div class="text-base flex items-start gap-3"><span class="text-xs text-gray-400 font-mono mt-1 bg-gray-100 px-1.5 py-0.5 rounded">01</span> <span class="font-medium">${session.film1 || '—'}</span></div><div class="text-base flex items-start gap-3"><span class="text-xs text-gray-400 font-mono mt-1 bg-gray-100 px-1.5 py-0.5 rounded">02</span> <span class="font-medium">${session.film2 || '—'}</span></div></div></td><td class="py-6 px-2 border-l border-gray-200">${userScoresHtml}</td><td class="py-6 px-4 border-l border-gray-200 text-center align-middle"><span class="text-2xl font-bold ${film1Count ? 'text-gray-800' : 'text-gray-300'}">${f1Disp}</span></td><td class="py-6 px-4 text-center align-middle"><span class="text-2xl font-bold ${film2Count ? 'text-gray-800' : 'text-gray-300'}">${f2Disp}</span></td><td class="py-6 px-6 text-center align-middle bg-gray-50/80"><span class="text-3xl font-extrabold text-black">${totalAvg}</span></td><td class="py-6 px-6 text-center align-middle border-l border-gray-200">${recordBtnHtml}</td>`;
        tbody.appendChild(tr);
    });
    safeLucide();
}

function openRatingModal(sessionId, userId, filmKey) {
    ratingContext = { sessionId, userId, filmKey };
    const s = appData.sessions.find(x => x.id === sessionId);
    document.getElementById('rating-modal-title').innerText = filmKey === 'f1' ? 'Фильм 1' : 'Фильм 2';
    document.getElementById('rating-modal-film').innerText = filmKey === 'f1' ? (s.film1 || '...') : (s.film2 || '...');
    const v = s.ratings[userId] && s.ratings[userId][filmKey] ? s.ratings[userId][filmKey] : 5;
    document.getElementById('rating-slider').value = v;
    document.getElementById('rating-display').innerText = v;
    document.getElementById('rating-modal').classList.add('active');
}

function renderHallOfFame() {
    const directorStats = appData.directors.map(dir => {
        const dirSessions = appData.sessions.filter(s => s.director_id === dir.id && s.film1);
        if (dirSessions.length === 0) return null;
        let totalScore = 0, count = 0, films = [];
        dirSessions.forEach(session => {
            films = [session.film1, session.film2].filter(Boolean);
            Object.values(session.ratings).forEach(ur => { if (ur.f1) { totalScore += ur.f1; count++; } if (ur.f2) { totalScore += ur.f2; count++; } });
        });
        if (count === 0) return null;
        return { ...dir, avg: totalScore / count, count, films };
    }).filter(Boolean);
    directorStats.sort((a, b) => b.avg - a.avg);
    const top3 = directorStats.slice(0, 3); const rest = directorStats.slice(3);
    const top3Container = document.getElementById('hall-top-3'); top3Container.innerHTML = '';
    top3.forEach((dir, index) => {
        const isFirst = index === 0;
        const bgClass = isFirst ? 'bg-[#1a2b3c] text-white' : 'bg-white text-gray-900 border border-gray-200';
        const titleClass = isFirst ? 'text-white' : 'text-gray-900'; const subClass = isFirst ? 'text-gray-300' : 'text-gray-500';
        const numClass = isFirst ? 'text-[#cbb26a]' : 'text-gray-400'; const scoreClass = isFirst ? 'text-[#cbb26a]' : 'text-gray-900';
        const borderClass = isFirst ? 'border-transparent' : 'border-gray-200';
        const card = document.createElement('div');
        card.className = `${bgClass} ${borderClass} rounded-xl p-6 relative hall-card flex flex-col justify-between h-48`;
        card.innerHTML = `<div><div class="flex justify-between items-start mb-4"><span class="font-mono text-sm font-bold ${numClass}">#${index + 1}</span><i data-lucide="bookmark" class="w-5 h-5 ${isFirst ? 'text-[#cbb26a]' : 'text-gray-300'}"></i></div><h3 class="text-2xl font-bold ${titleClass} mb-1 serif-font">${dir.name}</h3><p class="text-sm ${subClass} mb-2">${dir.films.join(' • ')}</p></div><div class="flex items-baseline gap-2 mt-auto"><span class="text-4xl font-bold ${scoreClass}">${dir.avg.toFixed(2)}</span><span class="text-xs ${subClass}">из 10 • оценок: ${dir.count}</span></div>`;
        top3Container.appendChild(card);
    });
    const listContainer = document.getElementById('hall-list'); listContainer.innerHTML = '';
    rest.forEach((dir, index) => {
        const row = document.createElement('div');
        row.className = 'flex items-center justify-between py-4 border-b border-gray-200 last:border-0';
        row.innerHTML = `<div class="flex items-center gap-6"><span class="font-mono text-sm text-gray-400">${(index + 4).toString().padStart(2, '0')}</span><div><div class="font-bold text-lg text-gray-900 serif-font">${dir.name}</div><div class="text-xs text-gray-500">${dir.films.join(' • ')}</div></div></div><div class="text-2xl font-bold text-gray-900">${dir.avg.toFixed(2)}</div>`;
        listContainer.appendChild(row);
    });
    safeLucide();
}

function openLinkModal(sessionId) { linkContext.sessionId = sessionId; const session = appData.sessions.find(s => s.id === sessionId); document.getElementById('record-link-input').value = session.record_link || ''; document.getElementById('link-modal').classList.add('active'); }
function closeLinkModal(e) { if (e && e.target !== e.currentTarget) return; document.getElementById('link-modal').classList.remove('active'); }
async function saveRecordLink() { const sessionId = linkContext.sessionId; const link = document.getElementById('record-link-input').value; await sb.from('sessions').update({ record_link: link }).eq('id', sessionId); await loadData(); closeLinkModal(); if (currentViewingUserId === currentUser.id) renderProfile(); else renderHome(); }

function updateRatingDisplay(val) { document.getElementById('rating-display').innerText = val; }
async function confirmRating() {
    const val = parseFloat(document.getElementById('rating-slider').value);
    const { sessionId, userId, filmKey } = ratingContext;
    const { data: existing } = await sb.from('ratings').select('id').eq('session_id', sessionId).eq('user_id', userId).eq('film_key', filmKey).maybeSingle();
    if (existing) await sb.from('ratings').update({ score: val }).eq('id', existing.id);
    else await sb.from('ratings').insert({ session_id: sessionId, user_id: userId, film_key: filmKey, score: val });
    await loadData(); closeRatingModal(); renderHome(); renderHallOfFame();
}
function closeRatingModal(e) { if (e && e.target !== e.currentTarget) return; document.getElementById('rating-modal').classList.remove('active'); }

function openComments(sessionId, userId) {
    const session = appData.sessions.find(s => s.id === sessionId); const user = appData.users.find(u => u.id === userId); const dir = appData.directors.find(d => d.id === session.director_id); const comments = session.comments[userId] || {};
    document.getElementById('modal-title').innerText = getRuName(user.username); document.getElementById('modal-subtitle').innerText = `Мнение о работах ${dir.name}`;
    const avContainer = document.getElementById('modal-avatar'); const url = getAvatarUrl(user.username);
    avContainer.innerHTML = url ? `<img src="${url}" class="w-full h-full object-cover object-top">` : `<div class="w-full h-full flex items-center justify-center text-2xl bg-gray-100">${user.avatar || '👤'}</div>`;
    document.getElementById('modal-film1-title').innerHTML = `<i data-lucide="film" class="w-4 h-4"></i> ${session.film1 || 'Фильм 1'}`;
    document.getElementById('modal-comment1').innerText = comments.f1 || 'Пользователь не оставил комментарий.';
    document.getElementById('modal-film2-title').innerHTML = `<i data-lucide="film" class="w-4 h-4"></i> ${session.film2 || 'Фильм 2'}`;
    document.getElementById('modal-comment2').innerText = comments.f2 || 'Пользователь не оставил комментарий.';
    document.getElementById('comment-modal').classList.add('active'); safeLucide();
}
function closeCommentModal(e) { if (e && e.target !== e.currentTarget) return; document.getElementById('comment-modal').classList.remove('active'); }

async function openEditFilms(sessionId) {
    if (currentUser.role !== 'admin') return;
    const session = appData.sessions.find(s => s.id === sessionId); const film1 = prompt("Введите первый фильм:", session.film1 || ''); if (film1 === null) return; const film2 = prompt("Введите второй фильм:", session.film2 || ''); if (film2 === null) return; await sb.from('sessions').update({ film1: film1, film2: film2 }).eq('id', sessionId); await loadData(); renderHome();
}

async function deleteSession(sessionId) {
    if (currentUser.role !== 'admin') return;
    if (!confirm('Удалить эту встречу?')) return;
    const session = appData.sessions.find(s => s.id === sessionId);
    await sb.from('ratings').delete().eq('session_id', sessionId);
    await sb.from('comments').delete().eq('session_id', sessionId);
    await sb.from('sessions').delete().eq('id', sessionId);
    if (session && session.director_id) await sb.from('directors').update({ booked_by: null }).eq('id', session.director_id);
    await loadData(); renderHome(); drawWheel(); renderHallOfFame();
}

async function resetWheelBookings() {
    if (currentUser.role !== 'admin') return;
    if (!confirm('Сбросить ВСЕ активные брони?')) return;
    const usedDirectors = appData.sessions.map(s => s.director_id);
    const bookedDirectors = appData.directors.filter(d => d.booked_by !== null && !usedDirectors.includes(d.id));
    if (bookedDirectors.length === 0) return alert('Нет активных броней.');
    for (const dir of bookedDirectors) await sb.from('directors').update({ booked_by: null }).eq('id', dir.id);
    await loadData(); drawWheel(); renderProfile(); alert('Все активные брони сброшены.');
}

function toggleAddSession() { 
    if (currentUser.role !== 'admin') return; 
    const form = document.getElementById('add-session-form'); 
    form.classList.toggle('hidden'); 
    if (!form.classList.contains('hidden')) { 
        const select = document.getElementById('new-session-director'); 
        select.innerHTML = '<option value="">Выберите режиссёра...</option>'; 
        const usedDirectors = appData.sessions.map(s => s.director_id); 
        appData.directors.filter(d => !usedDirectors.includes(d.id)).forEach(d => { 
            select.innerHTML += `<option value="${d.id}">${d.name}</option>`; 
        }); 
        document.getElementById('new-session-date').valueAsDate = new Date(); 
    } 
}

async function addSessionManually() { 
    if (currentUser.role !== 'admin') return; 
    const directorId = parseInt(document.getElementById('new-session-director').value); 
    const date = document.getElementById('new-session-date').value; 
    if (!directorId || !date) return alert('Заполните поля'); 
    await sb.from('sessions').insert({ director_id: directorId, date: date, film1: '', film2: '', record_link: '' }); 
    await loadData(); toggleAddSession(); renderHome(); drawWheel(); 
}

async function renderProfile() {
    const isOwnProfile = (currentViewingUserId === currentUser.id); const targetUser = appData.users.find(u => u.id === currentViewingUserId); if (!targetUser) return;
    document.getElementById('profile-name').innerText = getRuName(targetUser.username); document.getElementById('profile-subtitle').innerText = isOwnProfile ? 'Ваш личный кабинет' : 'Профиль участника';
    const posterContainer = document.getElementById('profile-poster-img'); const avatarUrl = getAvatarUrl(targetUser.username);
    if (avatarUrl) posterContainer.innerHTML = `<img src="${avatarUrl}" class="w-full h-full object-contain object-bottom drop-shadow-lg">`;
    else posterContainer.innerHTML = `<div class="w-full h-full flex items-center justify-center text-8xl bg-gray-100">${targetUser.avatar || '👤'}</div>`;
    const commentsContainer = document.getElementById('user-all-comments'); commentsContainer.innerHTML = ''; let hasComments = false;
    appData.sessions.forEach(session => {
        const comments = session.comments[targetUser.id];
        if (comments && (comments.f1 || comments.f2)) {
            hasComments = true; const dir = appData.directors.find(d => d.id === session.director_id);
            commentsContainer.innerHTML += `<div class="bg-white/80 backdrop-blur border border-gray-200 p-6 rounded-2xl shadow-sm mb-4"><div class="flex justify-between items-center mb-4 border-b border-gray-100 pb-2"><h4 class="text-xl font-bold">${dir ? dir.name : 'Неизвестный'}</h4><span class="text-xs text-gray-400 font-mono bg-gray-100 px-2 py-1 rounded">${session.date || ''}</span></div><div class="space-y-4">${comments.f1 ? `<div><div class="flex items-center gap-2 text-sm font-semibold mb-1"><i data-lucide="film" class="w-4 h-4"></i> ${session.film1 || 'Фильм 1'}</div><p class="text-gray-700 text-sm leading-relaxed bg-gray-50 p-3 rounded-lg border border-gray-100">${comments.f1}</p></div>` : ''}${comments.f2 ? `<div><div class="flex items-center gap-2 text-sm font-semibold mb-1"><i data-lucide="film" class="w-4 h-4"></i> ${session.film2 || 'Фильм 2'}</div><p class="text-gray-700 text-sm leading-relaxed bg-gray-50 p-3 rounded-lg border border-gray-100">${comments.f2}</p></div>` : ''}</div></div>`;
        }
    });
    if (!hasComments) commentsContainer.innerHTML = '<div class="text-gray-400 italic text-center py-10 bg-gray-50 rounded-2xl border border-gray-100">Пользователь пока не оставил ни одного комментария.</div>';
    const bookingSection = document.getElementById('booking-section');
    if (isOwnProfile) {
        bookingSection.classList.remove('hidden');
        const myActiveBooking = appData.directors.find(d => d.booked_by === currentUser.id && !appData.sessions.some(s => s.director_id === d.id));
        const activeBookingContainer = document.getElementById('my-active-booking');
        if (myActiveBooking) {
            const sub = appData.subseasons.find(s => s.id === myActiveBooking.subseason_id); const season = appData.seasons.find(s => s.id === sub?.season_id);
            activeBookingContainer.innerHTML = `<div class="bg-indigo-50 border border-indigo-200 p-6 rounded-2xl shadow-sm flex items-center justify-between"><div><h4 class="text-sm font-bold text-indigo-800 uppercase tracking-wider mb-1">Ваша бронь на колесе</h4><h3 class="text-2xl font-bold text-indigo-950 serif-font">${myActiveBooking.name}</h3><p class="text-sm text-indigo-600 mt-1">${season?.title || ''} • ${sub?.name || ''}</p></div><button onclick="cancelBooking(${myActiveBooking.id})" class="bg-white border border-red-200 text-red-600 px-4 py-2 rounded-lg text-sm font-medium hover:bg-red-50 transition shadow-sm flex items-center gap-2"><i data-lucide="x" class="w-4 h-4"></i> Отменить бронь</button></div>`;
        } else { activeBookingContainer.innerHTML = `<div class="bg-gray-100 border border-gray-200 p-6 rounded-2xl flex items-center justify-between"><div><h4 class="text-sm font-bold text-gray-400 uppercase tracking-wider mb-1">Ваша бронь</h4><h3 class="text-lg font-medium text-gray-500">Нет активной брони</h3></div></div>`; }
        const seasonSelect = document.getElementById('book-season'); if (seasonSelect.options.length <= 1) { appData.seasons.forEach(s => { seasonSelect.innerHTML += `<option value="${s.id}">${s.title}</option>`; }); }
        const sortedSessions = [...appData.sessions].sort((a, b) => b.id - a.id); const currentSession = sortedSessions.find(s => s.film1); const currentDirector = currentSession ? appData.directors.find(d => d.id === currentSession.director_id) : null;
        const bookingCard = document.getElementById('current-booking-card'); const bookingForm = document.getElementById('booking-form');
        if (currentSession && currentDirector) {
            const sub = appData.subseasons.find(s => s.id === currentDirector.subseason_id); const season = appData.seasons.find(s => s.id === sub?.season_id);
            document.getElementById('booking-director-name').innerText = currentDirector.name; document.getElementById('booking-director-context').innerText = `${season?.title || ''} • ${sub?.name || ''}`;
            const comments = currentSession.comments[currentUser.id] || { f1: '', f2: '' };
            document.getElementById('label-film1').innerText = currentSession.film1 || 'Не выбран'; document.getElementById('label-film2').innerText = currentSession.film2 || 'Не выбран';
            document.getElementById('comment-film1').value = comments.f1 || ''; document.getElementById('comment-film2').value = comments.f2 || '';
            bookingCard.classList.remove('hidden'); bookingCard.dataset.sessionId = currentSession.id;
            if (!myActiveBooking) bookingForm.classList.remove('hidden'); else bookingForm.classList.add('hidden');
        } else { bookingCard.classList.add('hidden'); bookingForm.classList.remove('hidden'); }
    } else { bookingSection.classList.add('hidden'); }
    let totalScore = 0, count = 0, decades = {};
    appData.sessions.forEach(session => {
        const ur = session.ratings[targetUser.id];
        if (ur) { if (ur.f1) { totalScore += ur.f1; count++; } if (ur.f2) { totalScore += ur.f2; count++; } }
        const dir = appData.directors.find(d => d.id === session.director_id);
        if (dir && dir.decade) { decades[dir.decade] = (decades[dir.decade] || 0) + 1; }
    });
    document.getElementById('stat-avg').innerText = count ? (totalScore / count).toFixed(1) : '—'; document.getElementById('stat-count').innerText = count;
    const decadesEl = document.getElementById('stat-decades'); decadesEl.innerHTML = '';
    const maxDecadeCount = Math.max(...Object.values(decades), 1);
    Object.entries(decades).sort((a, b) => b[1] - a[1]).forEach(([decade, c]) => { const percent = (c / maxDecadeCount) * 100; decadesEl.innerHTML += `<div><div class="flex justify-between text-xs mb-1"><span class="text-gray-800 font-medium">${decade}</span><span class="text-gray-400 font-semibold">${c}</span></div><div class="w-full bg-gray-200 h-1 rounded-full overflow-hidden"><div class="bg-[#1a1a1a] h-1 rounded-full" style="width: ${percent}%"></div></div></div>`; });
    safeLucide();
}

async function cancelBooking(directorId) { if (!confirm('Отменить бронь?')) return; await sb.from('directors').update({ booked_by: null }).eq('id', directorId); await loadData(); renderProfile(); drawWheel(); }

async function saveComments(ev) {
    const bookingCard = document.getElementById('current-booking-card'); const sessionId = parseInt(bookingCard.dataset.sessionId); if (!sessionId) return alert('Фильмы ещё не назначены!');
    const f1 = document.getElementById('comment-film1').value; const f2 = document.getElementById('comment-film2').value;
    const { data: existing1 } = await sb.from('comments').select('id').eq('session_id', sessionId).eq('user_id', currentUser.id).eq('film_key', 'f1').maybeSingle();
    if (existing1) { await sb.from('comments').update({ content: f1 }).eq('id', existing1.id); } else if (f1) { await sb.from('comments').insert({ session_id: sessionId, user_id: currentUser.id, film_key: 'f1', content: f1 }); }
    const { data: existing2 } = await sb.from('comments').select('id').eq('session_id', sessionId).eq('user_id', currentUser.id).eq('film_key', 'f2').maybeSingle();
    if (existing2) { await sb.from('comments').update({ content: f2 }).eq('id', existing2.id); } else if (f2) { await sb.from('comments').insert({ session_id: sessionId, user_id: currentUser.id, film_key: 'f2', content: f2 }); }
    await loadData(); renderProfile();
    const btn = ev?.target || null; if (btn) { const orig = btn.innerText; btn.innerText = 'Сохранено ✓'; btn.classList.add('bg-green-600'); setTimeout(() => { btn.innerText = orig; btn.classList.remove('bg-green-600'); }, 2000); }
}

function globalSearchDirectors() {
    const query = document.getElementById('global-search').value.toLowerCase().trim(); const resultsDiv = document.getElementById('global-results');
    if (userHasActiveBooking()) { resultsDiv.classList.add('hidden'); resultsDiv.innerHTML = ''; return; }
    if (query.length < 2) { resultsDiv.classList.add('hidden'); resultsDiv.innerHTML = ''; return; }
    const usedDirectors = appData.sessions.map(s => s.director_id);
    const matches = appData.directors.filter(d => d.name.toLowerCase().includes(query) && d.booked_by === null && !usedDirectors.includes(d.id)).slice(0, 50);
    resultsDiv.innerHTML = ''; resultsDiv.classList.remove('hidden');
    if (matches.length === 0) { resultsDiv.innerHTML = '<div class="p-4 text-sm text-gray-400 text-center italic">Ничего не найдено</div>'; return; }
    matches.forEach(dir => {
        const sub = appData.subseasons.find(s => s.id === dir.subseason_id); const season = sub ? appData.seasons.find(s => s.id === sub.season_id) : null; const info = getDirectorInfo(dir.name);
        const div = document.createElement('div'); div.className = 'p-4 hover:bg-gray-50 cursor-pointer transition group border-b border-gray-100 last:border-0'; div.onclick = () => bookDirector(dir.id);
        div.innerHTML = `<div class="flex items-start justify-between gap-4"><div class="flex-1"><div class="font-bold text-gray-900 group-hover:underline decoration-1 underline-offset-2 text-lg">${dir.name}</div><div class="text-xs text-gray-400 mt-0.5">${dir.decade} • ${season?.title || '?'} → ${sub?.name || '?'}</div>${info ? `<div class="mt-2 text-xs text-gray-600 bg-gray-50 p-2 rounded border border-gray-100 italic">${info}</div>` : ''}</div><span class="text-xs font-medium text-gray-400 group-hover:text-black shrink-0 mt-1">Выбрать →</span></div>`;
        resultsDiv.appendChild(div);
    });
}

function updateSubseasons() {
    const seasonId = parseInt(document.getElementById('book-season').value); const subSelect = document.getElementById('book-subseason'); const pool = document.getElementById('director-pool');
    subSelect.innerHTML = '<option value="">Выберите...</option>'; pool.innerHTML = '';
    if (!seasonId) { subSelect.disabled = true; return; }
    const subs = appData.subseasons.filter(s => s.season_id === seasonId);
    subs.forEach(s => { subSelect.innerHTML += `<option value="${s.id}">${s.name}</option>`; });
    subSelect.disabled = false;
}

function filterDirectors() {
    const subseasonId = parseInt(document.getElementById('book-subseason').value); const pool = document.getElementById('director-pool'); const usedDirectors = appData.sessions.map(s => s.director_id);
    if (userHasActiveBooking()) { pool.innerHTML = '<div class="text-sm text-amber-600 text-center py-4 italic">У вас уже есть активная бронь — сначала отмените её.</div>'; return; }
    if (!subseasonId) { pool.innerHTML = '<div class="text-sm text-gray-400 text-center py-4 italic">Сначала выберите подсезон</div>'; return; }
    const directors = appData.directors.filter(d => d.subseason_id === subseasonId && d.booked_by === null && !usedDirectors.includes(d.id));
    pool.innerHTML = '';
    if (directors.length === 0) { pool.innerHTML = '<div class="text-sm text-gray-400 text-center py-4 italic">Ничего не найдено</div>'; return; }
    directors.forEach(dir => {
        const info = getDirectorInfo(dir.name);
        const div = document.createElement('div'); div.className = 'flex items-start justify-between p-4 hover:bg-gray-50 cursor-pointer transition group gap-4'; div.onclick = () => bookDirector(dir.id);
        div.innerHTML = `<div class="flex-1"><div class="font-bold text-gray-900 group-hover:underline decoration-1 underline-offset-2">${dir.name}</div><div class="text-xs text-gray-400">${dir.decade}</div>${info ? `<div class="mt-1 text-xs text-gray-500 italic leading-snug">${info}</div>` : ''}</div><span class="text-xs font-medium text-gray-400 group-hover:text-black shrink-0 mt-1">Выбрать →</span>`;
        pool.appendChild(div);
    });
}

async function bookDirector(id) {
    if (userHasActiveBooking()) {
        alert('У вас уже есть активная бронь. Сначала отмените её или дождитесь розыгрыша.');
        return;
    }
    const { data: updated, error } = await sb.from('directors').update({ booked_by: currentUser.id }).eq('id', id).is('booked_by', null).select();
    if (error || !updated || updated.length === 0) { alert('Упс! Этого режиссёра только что забрал кто-то другой.'); await loadData(); filterDirectors(); return; }
    await loadData(); renderProfile(); drawWheel(); filterDirectors();
    document.getElementById('global-search').value = ''; document.getElementById('global-results').classList.add('hidden');
}

// --- НОУНЕЙМ ---
function userHasActiveBooking() {
    if (!currentUser) return false;
    return appData.directors.some(
        d => d.booked_by === currentUser.id &&
             !appData.sessions.some(s => s.director_id === d.id)
    );
}

function openCustomDirectorModal() {
    if (userHasActiveBooking()) {
        alert('У вас уже есть активная бронь. Сначала отмените её или дождитесь розыгрыша.');
        return;
    }
    document.getElementById('custom-director-name').value = '';
    document.getElementById('custom-director-modal').classList.add('active');
}

function closeCustomDirectorModal(e) {
    if (e && e.target !== e.currentTarget) return;
    document.getElementById('custom-director-modal').classList.remove('active');
}

async function saveCustomDirector() {
    if (userHasActiveBooking()) {
        alert('У вас уже есть активная бронь.');
        return;
    }
    const name = document.getElementById('custom-director-name').value.trim();
    if (!name) return alert('Введите имя режиссёра!');

    const { error } = await sb.from('directors').insert({
        name: name,
        subseason_id: null,
        decade: 'Ноунейм',
        is_custom: true,
        booked_by: currentUser.id
    });

    if (error) {
        console.error(error);
        return alert('Ошибка при добавлении: ' + error.message);
    }

    await loadData();
    closeCustomDirectorModal();
    renderProfile();
    drawWheel();
    renderHome();
}

// --- ЗВУК КОЛЕСА (Web Audio API, без файлов) ---
let audioCtx = null;
let tickInterval = null;

function playSpinSound() {
    try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        stopSpinSound();
        let speed = 0.06;
        function tick() {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.frequency.value = 800 + Math.random() * 200;
            osc.type = 'square';
            gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.05);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.06);
            speed = Math.max(0.02, speed * 0.985);
            tickInterval = setTimeout(tick, speed * 1000);
        }
        tick();
    } catch (e) { console.error(e); }
}

function stopSpinSound() {
    if (tickInterval) { clearTimeout(tickInterval); tickInterval = null; }
}

// --- КОЛЕСО ---
function drawWheel() {
    const canvas = document.getElementById('wheel');
    const ctx = canvas.getContext('2d');
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const baseRadius = Math.min(centerX, centerY) - 20;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const usedDirectors = appData.sessions.map(s => s.director_id).filter(Boolean);
    const bookedDirectors = appData.directors.filter(d => d.booked_by !== null && !usedDirectors.includes(d.id));

    // Фон-«шестерёнка» (зубчатый край) — рисуем всегда, даже если броней нет
    drawGearEdge(ctx, centerX, centerY, baseRadius + 8, 24, 8);

    if (bookedDirectors.length === 0) {
        ctx.fillStyle = '#e5e5e5';
        ctx.beginPath();
        ctx.arc(centerX, centerY, baseRadius, 0, 2 * Math.PI);
        ctx.fill();
        ctx.fillStyle = '#999';
        ctx.font = '14px Inter';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Нет броней', centerX, centerY);
        return;
    }

    const sliceAngle = (2 * Math.PI) / bookedDirectors.length;
    const colors = ['#6366f1', '#8b5cf6', '#ec4899', '#f43f5e', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#a855f7'];

    // Небольшое «дрожание» во время спина для угара
    const wobble = isSpinning ? (Math.random() - 0.5) * 0.02 : 0;

    bookedDirectors.forEach((dir, index) => {
        const startAngle = index * sliceAngle + wheelRotation + wobble;
        const endAngle = startAngle + sliceAngle;

        // Сектор
        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.arc(centerX, centerY, baseRadius, startAngle, endAngle);
        ctx.closePath();
        const color = colors[index % colors.length];
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Текст
        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.rotate(startAngle + sliceAngle / 2);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        const isLightColor = ['#eab308', '#22c55e', '#06b6d4'].includes(color);
        ctx.fillStyle = isLightColor ? '#1a1a1a' : '#ffffff';
        ctx.font = 'bold 16px Inter';
        let displayName = dir.name;
        if (displayName.length > 15) displayName = displayName.substring(0, 13) + '...';
        ctx.fillText(displayName, baseRadius - 25, 6);
        ctx.restore();
    });

    // Лампочки по краю (мигают во время спина)
    drawEdgeLights(ctx, centerX, centerY, baseRadius + 4, bookedDirectors.length);

    // Центральный кружок
    ctx.beginPath();
    ctx.arc(centerX, centerY, 40, 0, 2 * Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#1a1a1a';
    ctx.font = 'bold 24px Inter';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🎲', centerX, centerY);
}

// Зубчатый край (шестерёнка)
function drawGearEdge(ctx, cx, cy, radius, teeth, toothDepth) {
    ctx.beginPath();
    const totalSteps = teeth * 2;
    for (let i = 0; i <= totalSteps; i++) {
        const angle = (i / totalSteps) * 2 * Math.PI;
        const r = radius + (i % 2 === 0 ? toothDepth : 0);
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#1a1a1a';
    ctx.fill();
}

// Мигающие лампочки по краю
function drawEdgeLights(ctx, cx, cy, radius, count) {
    const lights = Math.max(count * 2, 8);
    for (let i = 0; i < lights; i++) {
        const angle = (i / lights) * 2 * Math.PI;
        const x = cx + Math.cos(angle) * radius;
        const y = cy + Math.sin(angle) * radius;
        const blink = isSpinning
            ? (Math.sin(lightPhase + i * 0.8) + 1) / 2
            : 0.7;
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, 2 * Math.PI);
        ctx.fillStyle = `rgba(255, 215, 0, ${0.3 + blink * 0.7})`;
        ctx.fill();
    }
    if (isSpinning) lightPhase += 0.15;
}

let isSpinningLoop = false;

async function spinWheel() {
    if (currentUser.role !== 'admin') return;
    if (isSpinning) return;

    const usedDirectors = appData.sessions.map(s => s.director_id).filter(Boolean);
    const bookedDirectors = appData.directors.filter(d => d.booked_by !== null && !usedDirectors.includes(d.id));
    if (bookedDirectors.length === 0) return alert('Нет забронированных!');

    isSpinning = true;
    const spinBtn = document.getElementById('spin-btn');
    spinBtn.disabled = true;
    spinBtn.innerText = 'Крутим...';
    document.getElementById('spin-result').classList.add('hidden');

    // Запускаем музыку
    playSpinSound();

    // Выбираем победителя ЗАРАНЕЕ — чтобы анимация точно остановилась на нём
    const winnerIndex = Math.floor(Math.random() * bookedDirectors.length);
    const winner = bookedDirectors[winnerIndex];

    // Целевой угол: центр сектора победителя должен оказаться под указателем (сверху = -90°)
    const sliceAngle = (2 * Math.PI) / bookedDirectors.length;
    const targetRotation = -Math.PI / 2 - (winnerIndex * sliceAngle + sliceAngle / 2);

    // Сколько оборотов накрутить (10 сек, ~6 полных оборотов)
    const extraTurns = 6 * 2 * Math.PI;
    const startRotation = wheelRotation;

    // Приводим финальный угол к «больше стартового + extraTurns»
    let finalRotation = targetRotation + extraTurns;
    while (finalRotation < startRotation + extraTurns) finalRotation += 2 * Math.PI;

    const duration = 10000; // 10 секунд
    const startTime = performance.now();

    function easeOutQuint(t) {
        return 1 - Math.pow(1 - t, 5);
    }

    function animate(now) {
        const elapsed = now - startTime;
        const t = Math.min(elapsed / duration, 1);
        wheelRotation = startRotation + (finalRotation - startRotation) * easeOutQuint(t);
        drawWheel();

        if (t < 1) {
            requestAnimationFrame(animate);
        } else {
            wheelRotation = finalRotation % (2 * Math.PI);
            drawWheel();
            stopSpinSound();

            // Показываем результат
            document.getElementById('spin-result').classList.remove('hidden');
            document.getElementById('spin-result').innerHTML = `Выпал: <span class="underline decoration-2 underline-offset-4">${winner.name}</span>`;

            // Создаём сессию
            sb.from('sessions').insert({
                director_id: winner.id,
                date: new Date().toISOString().split('T')[0],
                film1: '',
                film2: '',
                record_link: ''
            }).then(async () => {
                await loadData();
                renderHome();
                renderHallOfFame();
                drawWheel();
            });

            setTimeout(() => {
                spinBtn.disabled = false;
                spinBtn.innerText = 'Крутить';
                document.getElementById('spin-result').classList.add('hidden');
                isSpinning = false;
            }, 3000);
        }
    }

    requestAnimationFrame(animate);
}

document.getElementById('wheel').addEventListener('mousemove', (e) => {
    const canvas = document.getElementById('wheel'); const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left - canvas.width / 2; const y = e.clientY - rect.top - canvas.height / 2;
    const dist = Math.sqrt(x * x + y * y); const tooltip = document.getElementById('wheel-tooltip');
    if (dist > 40 && dist < canvas.width / 2) {
        let angle = Math.atan2(y, x) - wheelRotation; if (angle < 0) angle += 2 * Math.PI;
        const usedDirectors = appData.sessions.map(s => s.director_id);
        const bookedDirectors = appData.directors.filter(d => d.booked_by !== null && !usedDirectors.includes(d.id));
        if (bookedDirectors.length === 0) return;
        const sliceAngle = (2 * Math.PI) / bookedDirectors.length; const index = Math.floor(angle / sliceAngle);
        if (index >= 0 && index < bookedDirectors.length) {
            const dir = bookedDirectors[index]; const user = appData.users.find(u => u.id === dir.booked_by);
            tooltip.style.display = 'block'; tooltip.style.left = (e.clientX - rect.left + 15) + 'px'; tooltip.style.top = (e.clientY - rect.top + 15) + 'px';
            tooltip.innerHTML = `<b>${dir.name}</b><br>Выбрал: ${user ? getRuName(user.username) : '?'}`; return;
        }
    }
    tooltip.style.display = 'none';
});
document.getElementById('wheel').addEventListener('mouseleave', () => { document.getElementById('wheel-tooltip').style.display = 'none'; });

async function init() {
    document.getElementById('loading-screen').classList.add('hidden');
    document.getElementById('login-screen').classList.remove('hidden'); document.getElementById('login-screen').classList.add('flex');
    try {
        await Promise.race([loadData(), new Promise((_, reject) => setTimeout(() => reject(new Error('Сервер не ответил за 20 секунд.')), 20000))]);
        console.log('✅ Данные загружены');
    } catch (err) {
        console.error('❌ Ошибка:', err);
        const errorEl = document.getElementById('login-error'); errorEl.innerText = 'Не удалось загрузить данные: ' + err.message; errorEl.classList.remove('hidden');
    }
    safeLucide();
}

document.addEventListener('DOMContentLoaded', init);
