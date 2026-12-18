import { version as appVersion } from '../package.json';
import { canDistribute, canDistributeProduct, collections, collectionStatusLabel, exerciseChapterIds, isSurveyGift, openedCollection, release, saveName, type Collection, type Material } from './manifest';
export const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
type Layout = 'entry' | 'library' | 'course' | 'status';
// Status screens (errors, preparation, closed) carry only the version in the footer, as in the design.
// Screens that are not tied to one collection (entry, catalogue, statuses) show the app version;
// a course, product or guide page passes its own version, so a buyer never sees the gift version.
// `learning` marks the gift's learning page: its mobile board has no bookmark sentence in the footer.
// /guide and the product page share the course layout but have no board, so they keep the sentence.
export function page(title: string, body: string, layout: Layout = 'status', version: string = appVersion, learning = false): string {
  const note = layout === 'status' ? '' : '<br><span class="note-long">ご案内のURLをブックマークしてご利用ください。</span><span class="note-short">ご案内のURLをブックマークしてご利用ください。</span>';
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} | 教材ライブラリ</title><link rel="stylesheet" href="/style.css"><script defer src="/app.js"></script></head><body><header><a href="/" class="brand">COURSE LIBRARY</a></header><main class="${layout}${learning ? ' learning' : ''}">${body}</main><footer>教材ライブラリ · ${escape(version)}${note}</footer></body></html>`;
}
// PC and mobile boards word or break some lines differently; each variant is its own text, the other one is hidden.
const variants = (wide: string, narrow: string) => `<span class="wide-only">${wide}</span><span class="narrow-only">${narrow}</span>`;
const lead = (first: string, second: string) => `<p class="lead">${variants(`${first}<br>${second}`, first + second)}</p>`;
const shelf = '<div class="shelf" aria-hidden="true"><i class="spine ink"></i><i class="spine forest"></i><i class="spine pale"></i><div class="shelf-book">LEARN<br>BUILD<br><b>REPEAT.</b></div></div>';
const waiting = '<div class="waiting" aria-hidden="true"><i class="spine ink"></i><i class="spine forest"></i><i class="spine dashed"></i></div>';
const logout = (nonce: string, label: string, note: string) => `<form method="post" action="/logout" class="logout"><input type="hidden" name="csrf" value="${escape(nonce)}"><button class="secondary">${label}</button><p class="muted">${note}</p></form>`;
// One centred card for every non-catalogue state: errors, the #7 preparation page and the closed page.
export function notice(options: { eyebrow: string; title: string; body: string; action?: { href: string; label: string }; note?: string; art?: boolean; role?: 'status'; after?: string }): string {
  const { eyebrow, title, body, action, note, art, role, after = '' } = options;
  return `<section class="card status-card"${role ? ` role="${role}"` : ''}>${art ? waiting : ''}<div class="eyebrow">${eyebrow}</div><h1>${escape(title)}</h1><p class="lead">${body}</p>${action ? `<a class="button" href="${action.href}">${action.label}</a>` : ''}${note ? `<p class="muted">${note}</p>` : ''}</section>${after}`;
}
export function login(csrf: string, error = '', info = ''): string {
  const invalid = error ? ' aria-invalid="true" aria-describedby="phrase-error"' : '';
  const note = error ? '続けて間違えると、1分ほど入力を受け付けなくなります。' : '合言葉をお持ちの方だけが教材を開けます。PDFを開くパスワードは配布時のご案内をご確認ください。';
  return page('合言葉を入力して教材を開く', `<div class="entry-copy"><div class="eyebrow">COURSE LIBRARY</div><h1>次の学びを、<br>ひとつずつ。</h1>${lead('教材の合言葉をお持ちの方がご利用いただけます。', 'ご案内に記載された合言葉を入力してください。')}${shelf}</div><section class="card login-card"><h2>合言葉で教材を開く</h2>${error ? `<p role="alert" class="error" id="phrase-error">${escape(error)}</p>` : ''}${info ? `<p role="status" class="notice">${escape(info)}</p>` : ''}<form method="post" action="/login"><input type="hidden" name="csrf" value="${escape(csrf)}"><label for="phrase">アクセス用の合言葉</label><input id="phrase" type="password" name="phrase" required maxlength="256" autocomplete="current-password"${invalid}><button>教材ページを開く <span aria-hidden="true">→</span></button><p class="muted form-note">${note}</p><p class="muted busy-note">送信は1回で大丈夫です。画面が切り替わるまでお待ちください。</p></form></section>`, 'entry');
}
function links(course: Collection, group: string): string {
  return course.materials.filter(m => m.group === group).map(m => `<a class="download${m.group === 'bundle' ? ' bundle' : ''}" href="/download/${course.id}/${m.id}"><span>${m.group === 'exercises' ? variants(escape(m.title), escape(m.title.replace(/^練習問題/, '問題'))) : escape(m.title)}</span><small>${m.type === 'application/pdf' ? 'PDF' : 'ZIP'}</small></a>`).join('');
}
const chapterCount = (course: Collection) => course.materials.filter(m => m.group === 'books').length;
const exerciseCount = (course: Collection) => course.materials.filter(m => m.group === 'exercises').length;
function missingExercises(course: Collection): string {
  const chapters = course.materials.filter(m => m.group === 'books').map(m => m.id.replace('chapter-', ''));
  const missing = chapters.filter(n => !exerciseChapterIds.includes(n)).map(n => `第${Number(n)}章`);
  return missing.length ? `${missing.join('・')}には練習問題がありません。` : '';
}
export function library(nonce: string, course: Collection): string {
  const verification = course.release?.verification;
  // まとめ ZIP は 10 段目だけで開く。開けないセッションには見出し・リンク・ZIP の案内を出さず、確認範囲の文だけを残す。
  // 01〜03 の欄も同じく、段で1つも開けない欄は見出しごと出さない（段の無いセッションでは3つとも出ない）。
  const [intro, books, exercises, bundle] = ['intro', 'books', 'exercises', 'bundle'].map(group => links(course, group));
  return page(course.title, `<a href="/library" class="breadcrumb">← プレゼント一覧へ</a><div class="eyebrow">YOUR TYPESCRIPT LEARNING GIFT</div><h1>TypeScriptを、<br>自分のペースで。</h1>${lead('学習の進め方を確認したら、本編と練習問題へ。', '手元に保存して、ひとつずつ進めましょう。')}${course.release?.synthetic ? '<p class="notice">ローカル確認用のダミー教材です。実教材と配布設定の確認が終わるまで本番配布は行いません。</p>' : ''}${intro ? `<section class="card"><div class="section-title"><b>01</b><h2>まずは学習の進め方から</h2></div><p class="lead wide-only">教材の読み方と進め方を確認しましょう。</p>${intro}<a href="/guide" class="text-link">保存と閲覧の手順を見る →</a></section>` : ''}${books ? `<section class="card"><div class="section-title"><b>02</b><h2>本編 ${chapterCount(course)}章</h2></div><p class="lead wide-only">必要な章を1つずつ保存できます。</p><div class="book-grid">${books}</div></section>` : ''}${exercises ? `<section class="card"><div class="section-title"><b>03</b><h2>練習問題 ${exerciseCount(course)}本</h2></div><p class="lead wide-only">学んだ内容を手を動かして確かめましょう。${missingExercises(course)}</p>${missingExercises(course) ? `<p class="lead narrow-only">${missingExercises(course)}</p>` : ''}<div class="book-grid">${exercises}</div></section>` : ''}<section class="card bundle-card">${bundle ? `<h2>まとめて手元に</h2>${bundle}<p class="muted">ZIPを展開してからPDFを開いてください。PDF用パスワードは配布時のご案内をご確認ください。</p>` : ''}<p class="muted">${escape(verification?.delivery || '')} ${escape(verification?.materials || '')} ${escape(verification?.platforms || '')}</p></section>${logout(nonce, '教材ページを閉じる', 'アクセスは4時間で期限切れになります。続ける場合は再度合言葉を入力してください。')}`, 'course', course.version || appVersion, true);
}
export function guide(): string {
  return page('保存と閲覧の手順', '<a href="/library" class="breadcrumb">← プレゼント一覧へ</a><div class="eyebrow">GETTING STARTED</div><h1>教材を手元に。</h1><section class="card"><ol><li>アンケート回答後のご案内から、合言葉を確認します。</li><li>TypeScript教材の「学習の進め方」と必要なPDFを保存します。</li><li>まとめて保存した場合はZIPを展開し、案内されたPDF用パスワードで開きます。</li></ol><h2>確認済みの範囲</h2><p>教材の確認済み環境は教材一覧に記載しています。お使いの環境が確認対象に含まれているかご確認ください。</p><p>配布版とPDFリーダーの案内もあわせてご確認ください。</p><a href="/library" class="text-link">← プレゼント一覧へ戻る</a></section>', 'course', release.version);
}
// giftLevel はセッションの段。カードの数は、段で開ける教材（openedCollection）から数える。
// present は、開けた商品ごとの「今出せる教材」に絞ったコレクション（R2 に在る optional の教材を含む）。無い商品は必ず出す教材だけで数える。
export function catalogue(nonce: string, local = false, unlocked: readonly string[] = [], giftLevel = 0, present: Readonly<Record<string, Collection>> = {}): string {
  // 開けられるカードを先に並べる。欄の中も欄どうしも、合言葉で開いた教材が先に来る。
  const byOpen = (a: Collection, b: Collection) => Number(unlocked.includes(b.id)) - Number(unlocked.includes(a.id));
  // 購入者（商品だけ開けた人）の一覧には、受け取れないアンケートのお礼を出さない。
  const productOpen = collections.some(c => !isSurveyGift(c) && unlocked.includes(c.id));
  const giftOpen = collections.some(c => isSurveyGift(c) && unlocked.includes(c.id));
  const buyerOnly = productOpen && !giftOpen;
  const gifts = buyerOnly ? [] : collections.filter(isSurveyGift).sort(byOpen);
  const products = collections.filter(c => !isSurveyGift(c)).sort(byOpen);
  // A released gift reads as the board's badge; the synthetic preview keeps its preview label so it is never taken for the real gift.
  const giftBadge = (c: Collection) => (c.release?.synthetic ? collectionStatusLabel(c.status) : '受け取れます');
  const giftCard = (c: Collection) => {
    const open = unlocked.includes(c.id);
    const available = canDistribute(c, local) && open;
    // 開ける物が無い項目は書かない。まとめて保存は 10 段目だけ。段の無いセッションでは内訳の行ごと出さない。
    const opened = openedCollection(c, giftLevel);
    const has = (group: string) => opened.materials.some(m => m.group === group);
    const parts = [has('intro') ? '学習の進め方' : '', has('books') ? `本編 ${chapterCount(opened)}章` : '', has('exercises') ? `練習問題 ${exerciseCount(opened)}本` : ''].filter(Boolean).join(' / ');
    const contents = parts ? variants(has('bundle') ? `${parts} / まとめて保存` : parts, parts) : '';
    // 開けられないカードは、状態の説明と開き方をバッジと本文に置く。ボタンの文字は行き先の操作だけを言う。
    const meta = available ? contents : open ? '回答後のご案内と配布版を確認しています' : 'アンケート回答後のご案内にある合言葉で開きます';
    const state = open ? (available ? (c.release?.synthetic ? 'ダミー教材を見る' : '教材を受け取る') : '配布準備状況を見る') : '合言葉を入力する';
    // The survey description is shown only to those who opened the gift, so buyers read no survey wording.
    return `<article class="course-card${open ? '' : ' locked'}"><div class="course-cover"><div class="cover-title"><span>THANK-YOU GIFT</span><strong>${escape(c.cover).replaceAll('\n', '<br>')}</strong></div><div class="cover-mark">${escape(c.mark)}</div></div><div class="course-body"><span class="badge${open ? '' : ' locked'}">${open ? (available ? giftBadge(c) : '配布準備中') : '合言葉が必要'}</span><h2>${escape(c.title)}</h2>${open ? `<p>${escape(c.description)}</p>` : ''}${meta ? `<div class="course-meta">${meta}</div>` : ''}<a class="course-action${open ? '' : ' secondary'}" href="/courses/${c.id}">${state} <span aria-hidden="true">↗</span></a>${c.version && available ? `<small class="version">${c.version}</small>` : ''}</div></article>`;
  };
  const productSummary = (shown: Collection) => `${shown.materials.some(m => m.id === 'textbook') ? '教材本文とソースコード' : 'ソースコード一式'} / ${shown.materials.length} ファイル`;
  const productCard = (c: Collection) => {
    const open = unlocked.includes(c.id);
    const available = canDistributeProduct(c);
    const state = !open ? '合言葉を入力する' : available ? '教材を受け取る' : '配布準備状況を見る';
    return `<article class="course-card${open ? '' : ' locked'}"><div class="course-cover"><div class="cover-title"><span>PAID PRODUCT</span><strong>${escape(c.cover).replaceAll('\n', '<br>')}</strong></div><div class="cover-mark">${escape(c.mark)}</div></div><div class="course-body"><span class="badge${open ? '' : ' locked'}">${!open ? '商品用の合言葉が必要' : available ? collectionStatusLabel(c.status) : '配布準備中'}</span><h2>${escape(c.title)}</h2><p>${escape(c.description)}</p><div class="course-meta">${open ? (available ? `${productSummary(present[c.id] ?? { ...c, materials: c.materials.filter(m => !m.optional) })}` : '配布の準備を確認しています') : 'ご購入時にお渡しする商品用の合言葉で開きます'}</div>${!open && c.salesUrl ? `<a class="course-action" href="${escape(c.salesUrl)}" target="_blank" rel="noopener noreferrer">詳しく見る <span aria-hidden="true">↗</span></a>` : ''}<a class="course-action${open ? '' : ' secondary'}" href="/courses/${c.id}">${state} <span aria-hidden="true">↗</span></a>${c.version && open && available ? `<small class="version">${c.version}</small>` : ''}</div></article>`;
  };
  // The hero follows what the phrase opened: gift wording for gift holders, product wording for buyers only.
  const hero = productOpen && !giftOpen
    ? { title: '教材一覧', eyebrow: 'YOUR LIBRARY', heading: 'ご購入の教材を、<br>手元に。', lead: lead('ご購入いただいた教材をお届けします。', '教材ページを開いて保存してください。') }
    : productOpen
      ? { title: '教材一覧', eyebrow: 'YOUR LIBRARY', heading: '次の学びを、<br>ひとつずつ。', lead: lead('お持ちの合言葉で開ける教材をお届けします。', '教材ページを開いて保存してください。') }
      : { title: 'プレゼント教材', eyebrow: 'THANK YOU FOR YOUR FEEDBACK', heading: 'ご協力の感謝を、<br>次の学びに。', lead: lead('アンケートにお答えいただいた方へ。', 'TypeScript教材を無料プレゼントとしてお届けします。') };
  // 開いた教材を持つ欄を先に出す。どちらも開いていなければ今までどおりギフトが先。
  const sections = [
    { open: giftOpen, html: !gifts.length ? '' : `<div class="library-label"><h2>回答者限定プレゼント</h2><span>SURVEY GIFT</span></div>${gifts.map(giftCard).join('')}` },
    { open: productOpen, html: products.length ? `<div class="library-label"><h2>教材（販売）</h2><span>PAID PRODUCT</span></div>${products.map(productCard).join('')}` : '' },
  ].filter(s => s.html).sort((a, b) => Number(b.open) - Number(a.open));
  return page(hero.title, `<div class="catalogue-hero"><div><div class="eyebrow">${hero.eyebrow}</div><h1>${hero.heading}</h1>${hero.lead}</div><div class="hero-art" aria-hidden="true"><div class="cover-book"><div>LEARN<br>BUILD<br><b>REPEAT.</b></div><span>ONE STEP AT A TIME</span></div><div class="art-tag">一歩ずつ、自分のペースで。</div></div></div>${sections.map(s => s.html).join('')}${logout(nonce, 'ライブラリを閉じる', 'アクセスの有効期限は4時間です。')}`, 'library');
}
export function productLibrary(nonce: string, course: Collection): string {
  const hint = course.filenameHint;
  // 教材ごとに、リンクの後へその教材の案内を置く。教材本文は読み始めの案内、ソースの ZIP は名前の変え方の案内。
  const note = (m: Material): string => {
    if (m.id === 'textbook') return `<p>保存されるファイル名は ${escape(saveName(course, m))} です。展開すると、Day ごとの本文（PDF）が入っています。本文の Day 1 から順に読み進めてください。</p>`;
    // 完成コードの ZIP が出ている版では、土台の ZIP にそれが入っていない事と、どちらをいつ使うかを並べて書く。
    const hasAnswer = course.materials.some(x => x.id === 'answer-zip');
    if (hint && m.id === hint.material && course.release) return `<p>保存されるファイル名は ${escape(saveName(course, m))} です。教材の ${escape(hint.day)} の手順は <code>${escape(hint.filename)}</code> という名前で書かれています。保存したファイルの名前を <code>${escape(hint.filename)}</code> に変えてから、${escape(hint.day)} の手順どおりに進めてください。</p>${hasAnswer ? '<p>この ZIP は Day 1 から手を動かして写経するための土台です。完成したアプリの src/ や prisma/ は入っていません。完成コードは下の「答え合わせ用の完成コード」にあります。</p>' : ''}`;
    if (m.id === 'answer-zip') return `<p>保存されるファイル名は ${escape(saveName(course, m))} です。完成したアプリの src/・prisma/・Vitest のテストが入っています。写経のあとに、自分のコードと見比べる時に使ってください。Day 1 から写経する時は、上の「写経用の土台」を使います。展開したフォルダの README.md に、動かす手順があります。</p>`;
    return '';
  };
  const items = course.materials.map(m => `<a class="download${m.group === 'bundle' ? ' bundle' : ''}" href="/download/${course.id}/${m.id}"><span>${escape(m.title)}</span><small>${m.type === 'application/pdf' ? 'PDF' : 'ZIP'}</small></a>${note(m)}`).join('');
  const verification = course.release?.verification;
  return page(course.title, `<a href="/library" class="breadcrumb">← 教材一覧へ</a><div class="eyebrow">PAID PRODUCT</div><h1>${escape(course.title)}</h1><p class="lead">${escape(course.description)}</p><section class="card"><h2>ダウンロード</h2>${items}${course.release ? `<p class="release-meta">${escape(course.release.version)} · <time datetime="${escape(course.release.date)}">${escape(course.release.date)}</time></p>` : ''}${verification ? `<ul class="verification"><li>${escape(verification.materials)}</li><li>${escape(verification.delivery)}</li><li>${escape(verification.platforms)}</li></ul>` : ''}</section>${logout(nonce, '教材ページを閉じる', 'アクセスは4時間で期限切れになります。続ける場合は再度合言葉を入力してください。')}`, 'course', course.version || appVersion);
}
// 2つ目の合言葉で入り直した時の今の動き（前の教材は閉じる）を、そのまま伝える。
export const switchNote = '別の合言葉で入り直すと、いま開いている教材は閉じます。続けて使う時は、その教材の合言葉でもう一度入ってください。';
export function lockedCourse(course: Collection, nonce: string): string {
  const paid = course.distribution === 'paid-product';
  const body = paid
    ? `${escape(course.title)}は商品用の合言葉を持つ方だけが開けます。ご購入時にお渡しした商品用の合言葉を入力してください。`
    : `${escape(course.title)}はアンケート回答後のご案内にある合言葉を持つ方だけが開けます。ご案内の合言葉を入力してください。`;
  return page(`${course.title}へのアクセス`, `<a href="/library" class="breadcrumb">← 教材一覧へ</a>${notice({ eyebrow: 'PHRASE REQUIRED', title: 'この教材の合言葉が必要です', body, action: { href: '/phrase', label: 'この教材の合言葉を入力する' }, note: switchNote, after: logout(nonce, 'ライブラリを閉じる', 'アクセスの有効期限は4時間です。') })}`);
}
export function pendingCourse(course: Collection, nonce: string): string {
  const paid = course.distribution === 'paid-product';
  const body = paid
    ? 'ご購入いただいた商品の教材です。配布の準備を確認しています。準備が整い次第、こちらから受け取れるようになります。'
    : 'アンケート回答者限定の無料プレゼントです。回答後のご案内と教材の配布設定を確認しています。準備が整い次第、こちらから受け取れるようになります。';
  return page(`${course.title}の準備状況`, `<a href="/library" class="breadcrumb">← ${paid ? '教材一覧' : 'プレゼント一覧'}へ</a>${notice({ eyebrow: paid ? 'GETTING YOUR MATERIALS READY' : 'GETTING YOUR GIFT READY', title: course.title, body, action: { href: '/library', label: '一覧に戻る' }, note: '現在ダウンロードできるファイルはありません。', art: true, after: logout(nonce, 'ライブラリを閉じる', 'アクセスの有効期限は4時間です。') })}`);
}
export function preparingMaterial(course: Collection): string {
  return page('教材の準備中', notice({ eyebrow: 'GETTING READY', title: 'この教材はただいま準備中です', body: 'ファイルの用意が整っていないため、今は保存できません。少し時間をおいてから、もう一度お試しください。ほかの教材はそのまま受け取れます。', action: { href: `/courses/${course.id}`, label: '教材ページに戻る' }, note: 'しばらくたっても変わらない場合は、配布時のご案内にある連絡先へお知らせください。', art: true }));
}
export function closed(): string {
  return page('教材ページを閉じました', notice({ eyebrow: 'SEE YOU AGAIN', title: '教材ページを閉じました', body: 'この端末に残っていたアクセスの記録を消しました。保存したPDFとZIPは手元に残っています。続けて受け取るときは、もう一度合言葉を入力してください。', action: { href: '/', label: '入口へ戻る' }, role: 'status' }));
}
export function message(title: string, body = '', action = { href: '/', label: '入口へ戻る' }): string {
  return page(title, notice({ eyebrow: 'NOTICE', title, body, action }));
}
// Progressive enhancement only: the form already submits without this script.
// The input becomes read-only, not disabled, because disabled fields are left out of the submission.
export const js = `for(const form of document.querySelectorAll('form')){form.addEventListener('submit',()=>{const button=form.querySelector('button');if(button){button.dataset.label=button.innerHTML;button.textContent='確認しています…';const spinner=document.createElement('span');spinner.className='spinner';spinner.setAttribute('aria-hidden','true');button.append(spinner);button.disabled=true;form.setAttribute('aria-busy','true');}for(const input of form.querySelectorAll('input[type=password]'))input.readOnly=true;});}window.addEventListener('pageshow',()=>{for(const form of document.querySelectorAll('form')){form.removeAttribute('aria-busy');for(const input of form.querySelectorAll('input[type=password]'))input.readOnly=false;const button=form.querySelector('button');if(button?.dataset.label){button.innerHTML=button.dataset.label;delete button.dataset.label;button.disabled=false;}}});`;
// Values follow the reviewed design boards (PC 1440 / mobile 390). No external fonts or images.
// The PC block is the exact negation of the mobile query: min-width:721px would miss a zoomed width such as 720.5px.
export const css = `:root{color-scheme:light;--paper:#f4f6f1;--ink:#1f3341;--muted:#536875;--line:#d9e3e4;--accent:#11675d;--accent-dark:#0b4a43;--pale:#c9d8cf;--field:#82969c;--error:#9b231f;--error-bg:#fbeaea;--busy:#4d7f78}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;flex-direction:column;background:var(--paper);color:var(--ink);font:16px/normal system-ui,-apple-system,"Hiragino Kaku Gothic ProN","Yu Gothic",sans-serif}
a{color:var(--accent)}a:hover{color:var(--accent-dark)}
a:focus-visible,button:focus-visible,input:focus-visible{outline:3px solid #c07424;outline-offset:4px}
header{background:#fff;border-bottom:1px solid var(--line);padding:22px 72px;display:flex;align-items:baseline;gap:14px}
.brand{font-weight:800;letter-spacing:.12em;color:var(--ink);text-decoration:none;font-size:16px}
main{flex:1;width:100%}
footer{padding:28px 24px;text-align:center;color:var(--muted);font-size:12px;border-top:1px solid var(--line);line-height:1.8}
.note-short{display:none}
h1{margin:0;font-size:48px;line-height:1.5;letter-spacing:.025em;font-weight:800}
h2{margin:0;font-size:21px}
p{margin:0}
.eyebrow{color:var(--accent);font-size:12px;letter-spacing:.18em;font-weight:800}
.lead{color:var(--muted);line-height:1.9}
.muted{font-size:13px;color:var(--muted);line-height:1.8}
.card{background:#fff;border:1px solid var(--line);border-radius:20px;padding:32px;display:flex;flex-direction:column;gap:12px}
.button{align-self:flex-start;margin-top:8px;padding:13px 22px;border-radius:9px;background:var(--accent);color:#fff;text-decoration:none;font-weight:700}
.button:hover{background:var(--accent-dark);color:#fff}
.spine{display:block;border-radius:4px 4px 2px 2px}.spine.ink{background:var(--ink)}.spine.forest{background:var(--accent)}.spine.pale{background:var(--pale)}.spine.dashed{border:2px dashed var(--field);border-radius:3px}
.entry{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:72px;align-items:center;width:min(1200px,100% - 48px);margin:0 auto;padding:88px 0}
.entry-copy{display:flex;flex-direction:column;gap:20px}
.shelf{margin-top:28px;display:flex;align-items:flex-end;gap:10px;height:180px}
.shelf .spine.ink{width:46px;height:150px}.shelf .spine.forest{width:38px;height:170px}.shelf .spine.pale{width:52px;height:132px}
.shelf-book{width:148px;height:162px;background:#fff;border:1px solid var(--line);border-radius:6px 14px 14px 6px;box-shadow:inset 10px 0 0 var(--accent);display:flex;flex-direction:column;justify-content:center;padding-left:26px;font-size:13px;font-weight:800;letter-spacing:.08em;line-height:1.5}
.shelf-book b,.cover-book b{color:var(--accent);font-weight:inherit}
.login-card{padding:40px;gap:0}
.login-card h2{margin:0 0 10px}
.login-card form{display:flex;flex-direction:column}
.error{margin:6px 0 4px;padding:12px 14px;border-radius:8px;background:var(--error-bg);color:var(--error);font-size:15px;line-height:1.7}
label{font-weight:600;margin-top:12px;font-size:15px}
.error+form label{margin-top:14px}
input[type=password]{margin-top:8px;padding:14px;border:1px solid var(--field);border-radius:8px;font:inherit;font-size:16px;width:100%}
input[aria-invalid=true]{border:2px solid var(--error)}
button{margin-top:22px;padding:15px 20px;border:0;border-radius:9px;background:var(--accent);color:#fff;font:inherit;font-size:16px;font-weight:700;display:flex;justify-content:space-between;cursor:pointer;width:100%}
button:disabled{background:var(--busy);cursor:wait;align-items:center}
.spinner{width:24px;height:24px;border:3px solid #fff;border-right-color:transparent;border-radius:50%;animation:spin 1s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.form-note{margin-top:18px}.busy-note{display:none;margin-top:18px}
form[aria-busy=true] .form-note{display:none}form[aria-busy=true] .busy-note{display:block}
form[aria-busy=true] input[type=password]{border:1px solid #b7c4c8;background:var(--paper);color:var(--muted)}
.library{width:min(1120px,100% - 48px);margin:0 auto;padding:72px 0;display:flex;flex-direction:column;gap:40px}
.catalogue-hero{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:56px;align-items:center}
.catalogue-hero>div:first-child{display:flex;flex-direction:column;gap:18px}
.library h1{font-size:46px;letter-spacing:0}
.hero-art{display:flex;justify-content:center;align-items:center;gap:24px}
.cover-book{width:210px;height:270px;background:#fff;border:1px solid var(--line);border-radius:8px 22px 22px 8px;box-shadow:inset 14px 0 0 var(--ink);display:flex;flex-direction:column;justify-content:space-between;padding:30px 26px 26px 44px}
.cover-book div{font-size:18px;font-weight:800;letter-spacing:.08em;line-height:1.5}
.cover-book span{font-size:10px;letter-spacing:.16em;color:var(--muted)}
.art-tag{padding:10px 16px;background:var(--ink);color:#fff;border-radius:999px;font-size:13px}
.library-label{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid var(--line);padding-bottom:12px}
.library-label span{font-size:12px;letter-spacing:.16em;color:var(--muted)}
.course-card{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));background:#fff;border:1px solid var(--line);border-radius:20px;overflow:hidden}
.course-cover{background:var(--accent);color:#fff;padding:30px;display:flex;flex-direction:column;justify-content:space-between;min-height:320px}
.cover-title{display:contents}.cover-title span{font-size:11px;letter-spacing:.18em}
.course-cover strong{font-size:26px;line-height:1.4}
.cover-mark{align-self:flex-end;width:60px;height:60px;border:2px solid #fff;border-radius:10px;display:flex;align-items:center;justify-content:center;font-weight:800}
.course-body{grid-column:span 2;padding:34px 40px;display:flex;flex-direction:column;gap:12px}
.badge{align-self:flex-start;padding:4px 12px;border-radius:999px;background:#e3f0ea;color:var(--accent-dark);font-size:12px;font-weight:700}
.course-body h2{font-size:24px}
.course-body p{color:var(--muted);line-height:1.8}
.course-meta{font-size:14px;color:var(--muted)}
.course-action{margin-top:10px;align-self:flex-start;padding:13px 22px;border-radius:9px;background:var(--accent);color:#fff;text-decoration:none;font-weight:700}
.course-action:hover{background:var(--accent-dark);color:#fff}
.course-action.secondary{background:transparent;color:var(--accent);border:1px solid var(--accent)}
.course-action.secondary:hover{background:#e3f0ea;color:var(--accent-dark)}
.course-card.locked .course-cover{background:var(--pale);color:var(--ink)}
.course-card.locked .cover-mark{border-color:var(--field)}
.badge.locked{background:var(--paper);color:var(--muted)}
.version{font-size:11px;color:var(--muted)}
.course{width:min(920px,100% - 48px);margin:0 auto;padding:56px 0;display:flex;flex-direction:column;gap:24px}
.course h1{font-size:44px;letter-spacing:0}
.course li,.course .card>p{line-height:1.8}
.course .card .lead,.course .card .muted,.logout .muted{line-height:normal}
.bundle-card{gap:10px}
.breadcrumb{font-size:14px;align-self:flex-start}
.notice{line-height:1.8;padding:14px 20px;background:#fff0cd;border-radius:10px;font-size:14px}
.section-title{display:flex;align-items:baseline;gap:16px}.section-title b{color:var(--accent);font-size:14px}
.download{display:flex;justify-content:space-between;gap:12px;padding:14px 16px;border:1px solid var(--line);border-radius:8px;text-decoration:none}
.download:hover{background:#eaf5ed}
.download small{white-space:nowrap;color:var(--muted)}
.download.bundle{background:#edf5eb}
.book-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px 12px}
.text-link{font-size:15px;align-self:flex-start}
.logout{width:min(460px,100%);margin:16px auto 0;text-align:center;display:flex;flex-direction:column;gap:10px}
.logout .secondary{margin:0;justify-content:center;background:transparent;color:var(--accent);border:1px solid var(--accent)}
.logout .secondary:disabled{color:var(--busy);border-color:var(--busy)}
.logout .secondary .spinner{display:none}
.status{display:flex;flex-direction:column;justify-content:center;align-items:center;padding:56px}
.status .breadcrumb{width:min(690px,100%);margin-bottom:16px;align-self:center}
.status-card{width:min(690px,100%);padding:44px;gap:16px}
.status-card h1{font-size:30px;letter-spacing:0}
.status-card .muted{margin-top:6px;line-height:normal}
.waiting{display:flex;align-items:flex-end;gap:8px;height:72px}
.waiting .spine{border-radius:3px}.waiting .ink{width:22px;height:64px}.waiting .forest{width:18px;height:72px}.waiting .dashed{width:22px;height:56px}
ol,ul{margin:0;padding-left:22px}li{margin:10px 0}
.release-meta{margin:12px 0 0;color:var(--muted)}
@media not all and (max-width:720px){
.narrow-only{display:none}
.login-card:not(:has(.error,form[aria-busy=true])),.login-card:not(:has(.error,form[aria-busy=true])) form{gap:4px}
}
@media(max-width:720px){
header{padding:16px 20px;flex-direction:column;align-items:flex-start;gap:2px}
.brand{font-size:15px}
footer{padding:20px 18px}
main.status+footer{line-height:normal}
main.learning+footer br,main.learning+footer .note-short{display:none}
.note-long,.wide-only{display:none}.note-short{display:inline}
h1,.library h1,.course h1{font-size:30px;letter-spacing:0}
h2{font-size:19px}
.eyebrow{font-size:11px;letter-spacing:.16em}
.lead{font-size:15px;line-height:1.8}
.card{border-radius:14px;padding:22px 18px;gap:10px}
.button,.course-action{align-self:stretch;min-height:52px;padding:14px 18px;display:flex;justify-content:center;align-items:center}
.course-action{justify-content:space-between;margin-top:8px}
.entry{display:flex;flex-direction:column;gap:14px;align-items:stretch;width:100%;padding:32px 18px}
.entry-copy{gap:14px}
.shelf{display:none}
.login-card{margin-top:10px;padding:22px 18px;gap:0}
.login-card h2{margin-bottom:6px}
.error{font-size:14px;padding:12px}
.error+form label{margin-top:12px}
button{margin-top:18px;min-height:52px;padding:14px 18px;align-items:center}
.form-note,.busy-note{margin-top:14px}
.library{width:100%;padding:32px 18px;gap:16px}
.catalogue-hero{display:flex;flex-direction:column;gap:16px;align-items:stretch}
.catalogue-hero>div:first-child{gap:16px}
.hero-art{margin:12px 0}
.cover-book{width:160px;height:206px;border-radius:6px 18px 18px 6px;box-shadow:inset 11px 0 0 var(--ink);padding:22px 18px 18px 32px}
.cover-book div{font-size:15px}.cover-book span{font-size:9px;letter-spacing:.14em}
.art-tag{display:none}
.library-label{padding-bottom:10px}.library-label span{font-size:11px;letter-spacing:.14em}
.course-card{display:flex;flex-direction:column;border-radius:14px}
.course-cover{flex-direction:row;align-items:flex-end;min-height:194px;padding:22px}
.cover-title{display:flex;flex-direction:column;gap:18px}.cover-title span{font-size:10px;letter-spacing:.16em}
.course-cover{justify-content:space-between}
.course-cover strong{font-size:22px}
.cover-mark{width:50px;height:50px;border-radius:9px;align-self:auto;flex:none}
.course-body{padding:22px 18px;gap:10px}
.course-body h2{font-size:20px}.course-body p{font-size:15px}.course-meta{font-size:13px}
.course{width:100%;padding:28px 18px;gap:16px}
.breadcrumb{min-height:44px;display:flex;align-items:center}
.section-title{gap:12px}.section-title b{font-size:13px}
.course .card .lead{font-size:14px}
.course .card .muted,.logout .muted{line-height:1.8}
.download{min-height:48px;padding:12px;align-items:center}
.book-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.logout{margin-top:8px}
.logout .secondary{min-height:52px}
.status{display:block;padding:36px 18px}
.status .breadcrumb{margin-bottom:8px}
.status-card{padding:26px 20px;gap:14px}
.status-card .button{margin-top:6px}
.status-card .muted{margin-top:0;line-height:1.8}
.status-card h1{font-size:24px}
.waiting{gap:7px;height:60px}.waiting .ink{width:18px;height:52px}.waiting .forest{width:15px;height:60px}.waiting .dashed{width:18px;height:46px}
}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important}.spinner{animation:none}}
`;
