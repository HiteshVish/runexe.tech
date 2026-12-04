type Attachment = { downloadUrl?: string; filename?: string; size?: number; contentType?: string };
type InboxEmail = {
  id: string;
  sender: string;
  from: string;
  subject: string;
  preview: string;
  time: string;
  unread: boolean;
  html: string | null;
  text: string | null;
  spf: string | null;
  dkim: string | null;
  attachments: Attachment[];
  downloadUrl: string | null;
  raw: Record<string, unknown>;
};
type ApiEmail = {
  id?: string;
  timestamp?: number;
  from_address?: string;
  from_name?: string;
  from?: string;
  subject?: string;
  text?: string;
  html?: string | null;
  spf?: string | null;
  dkim?: string | null;
  attachments?: Attachment[];
  downloadUrl?: string | null;
  raw?: { from_parsed?: Array<{ address?: string; name?: string }>; SPF?: string; spf?: string; dkim?: string; downloadUrl?: string };
};

class TempmailApiError extends Error {
  status?: number;
  retryAfterSec?: number;
}

function byId(id: string): HTMLElement {
  const node = document.getElementById(id);
  if (!(node instanceof HTMLElement)) throw new Error("Missing page element");
  return node;
}

function inputValue(id: string): string {
  const node = byId(id);
  return node instanceof HTMLInputElement ? node.value : "";
}

function setInputValue(id: string, value: string) {
  const node = byId(id);
  if (node instanceof HTMLInputElement) node.value = value;
}

export function initTempmail() {
let inboxEmails: InboxEmail[] = [];
let currentEmail: InboxEmail | null = null, timerSec = 600, timerInt: number | null = null, generated = false;
let mailboxTag: string | null = null;
let mailboxTimestampFrom: number | null = null;
let inboxFetchDepth = 0;

function isMobile(){return window.innerWidth<=600}

function csrfToken(){
  return document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
}

function apiEndpoint(){ return '/api/tempmail'; }

function parseApiResponse(r: Response){
  return r.json().then(function(data: { ok?: boolean; message?: string; retryAfterSec?: number; email?: string; tag?: string; timestamp?: number; timestamp_from?: number; emails?: ApiEmail[] }){
    if(r.status === 429){
      const err = new TempmailApiError((data && data.message) || 'Too many requests. Please wait and try again.');
      err.status = 429;
      err.retryAfterSec = data && data.retryAfterSec;
      throw err;
    }
  return data;
  });
}

function escapeHtml(s: unknown){
  return String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m] || m));
}

function sanitizeEmailHtml(html: unknown){
  const source = String(html ?? '');
  if(!source || typeof DOMParser === 'undefined') return '';
  const doc = new DOMParser().parseFromString(source, 'text/html');
  doc.querySelectorAll('script,style,iframe,object,embed,link,meta,base,svg,math,form').forEach((node)=>node.remove());
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ELEMENT);
  const elements: Element[] = [];
  while (walker.nextNode()) if (walker.currentNode instanceof Element) elements.push(walker.currentNode);
  elements.forEach((node)=>{
    [...node.attributes].forEach((attr)=>{
      const name = attr.name.toLowerCase();
      const value = attr.value.trim();
      if(name.startsWith('on') || name === 'srcdoc' || name === 'style') node.removeAttribute(attr.name);
      else if((name === 'href' || name === 'src') && /^(javascript|data|vbscript):/i.test(value)) node.removeAttribute(attr.name);
    });
    if(node.tagName === 'IMG'){
      const src = node.getAttribute('src') || '';
      if(!/^https:\/\//i.test(src)) node.remove();
    }
  });
  return doc.body ? doc.body.innerHTML : '';
}

function fmtTime(ts: unknown){
  if(!ts) return '';
  const n = Number(ts);
  if(Number.isNaN(n)) return '';
  const d = new Date(n);
  const diff = Math.max(0, Date.now() - d.getTime());
  const mins = Math.floor(diff / 60000);
  if(mins < 1) return 'just now';
  if(mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if(hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function updateCounts(){
  const c = inboxEmails.length;
  const tabCount = byId('tabCount');
  const countBadges = document.querySelectorAll('.count-badge');
  if(tabCount) tabCount.textContent = String(c);
  countBadges.forEach(b => b.textContent = String(c));
}

function syncListLoadingUi(){
  const panel = byId('listPanel');
  const list = byId('emailList');
  const busy = inboxFetchDepth > 0;
  const empty = inboxEmails.length === 0;
  if(panel) panel.classList.toggle('list-panel--loading', busy && empty);
  if(list) list.setAttribute('aria-busy', busy && empty ? 'true' : 'false');
}

function beginInboxFetch(){
  inboxFetchDepth++;
  syncListLoadingUi();
}

function endInboxFetch(){
  inboxFetchDepth = Math.max(0, inboxFetchDepth - 1);
  syncListLoadingUi();
  // Requests call renderEmails before finally; when last fetch ends, swap skeleton → empty state if still no mail.
  if(inboxFetchDepth === 0 && inboxEmails.length === 0){
    renderEmails();
  }
}

function repTier(v: unknown){
  const s = String(v ?? '').toLowerCase();
  if (s === 'pass' || s === 'bestpass') return 'ok';
  if (s === 'fail' || s === 'softfail') return 'bad';
  return 'neutral';
}

function repLabel(tier: string){
  if (tier === 'ok') return '✓';
  if (tier === 'bad') return '✕';
  return '—';
}

function repMiniHtml(spf?: string | null, dkim?: string | null){
  const ts = `SPF: ${spf || '—'} · DKIM: ${dkim || '—'}`;
  const sp = repTier(spf), dk = repTier(dkim);
  return `<span class="rep-mini" title="${escapeHtml(ts)}"><span class="rep-dot rep-${sp}" title="SPF: ${escapeHtml(spf || '—')}">${repLabel(sp)}</span><span class="rep-dot rep-${dk}" title="DKIM: ${escapeHtml(dkim || '—')}">${repLabel(dk)}</span></span>`;
}

function repRowHtml(spf?: string | null, dkim?: string | null){
  const sp = repTier(spf), dk = repTier(dkim);
  return `<div class="rep-row rep-row--header" title="Email authentication"><span class="rep-pill rep-${sp}"><span class="tick">${repLabel(sp)}</span> SPF <span style="opacity:.75;font-weight:500">${escapeHtml(spf || '—')}</span></span><span class="rep-pill rep-${dk}"><span class="tick">${repLabel(dk)}</span> DKIM <span style="opacity:.75;font-weight:500">${escapeHtml(dkim || '—')}</span></span></div>`;
}

function fmtFileSize(bytes: unknown){
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}

function attKind(contentType?: string, filename?: string){
  const c = String(contentType || '').toLowerCase();
  const f = String(filename || '').toLowerCase();
  if (c.includes('pdf') || f.endsWith('.pdf')) return 'pdf';
  if (c.startsWith('image/')) return 'img';
  return 'file';
}

function buildAttachmentsHtml(attachments: Attachment[] | undefined){
  let html = '';
  const list = Array.isArray(attachments) ? attachments : [];
  if (list.length){
    const cards = list.map(a=>{
      const url = a.downloadUrl || '';
      const name = escapeHtml(a.filename || 'file');
      const sz = fmtFileSize(a.size);
      const kind = attKind(a.contentType, a.filename);
      const icon = kind === 'pdf' ? '📄' : kind === 'img' ? '🖼' : '📎';
      const inner = `<div class="att-icon ${kind}">${icon}</div><div class="att-info"><div class="att-name" title="${name}">${name}</div><div class="att-size">${escapeHtml(sz || a.contentType || '')}</div></div>`;
      if (url) return `<a class="att-card" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${inner}<span class="dl-btn">↓ Open</span></a>`;
      return `<div class="att-card">${inner}</div>`;
    }).join('');
    html += `<div class="attachments"><div class="att-title">Attachments (${list.length})</div><div class="att-list">${cards}</div></div>`;
  }
  return html;
}

function buildEmlFooter(emlUrl?: string | null){
  if (!emlUrl) return '';
  return `<div class="preview-eml-footer"><a class="btn-eml" href="${escapeHtml(emlUrl)}" target="_blank" rel="noopener noreferrer"><svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>Download raw .eml</a><p class="eml-hint">Full RFC822 message for archiving, forwarding, or debugging. Opens in a new tab.</p></div>`;
}

function mapApiEmail(e: ApiEmail, idx: number): InboxEmail {
  const raw = e.raw || {};
  let fromAddr = e.from_address;
  let fromNm = e.from_name;
  const fp = raw.from_parsed;
  if (!fromAddr && Array.isArray(fp) && fp[0] && typeof fp[0] === 'object'){
    fromAddr = fp[0].address || fromAddr;
    fromNm = (fp[0].name !== undefined && fp[0].name !== '') ? fp[0].name : fromNm;
  }
  return {
    id: e.id ?? `${e.timestamp ?? ''}-${idx}`,
    sender: e.from_name || fromNm || (fromAddr ? String(fromAddr).split('@')[0] : '') || 'Sender',
    from: e.from || fromAddr || '',
    subject: e.subject || '(no subject)',
    preview: (e.text ? String(e.text).slice(0, 90) : '') || '',
    time: fmtTime(e.timestamp),
    unread: true,
    html: e.html || null,
    text: e.text || null,
    spf: e.spf ?? raw.SPF ?? raw.spf ?? null,
    dkim: e.dkim ?? raw.dkim ?? null,
    attachments: Array.isArray(e.attachments) ? e.attachments : [],
    downloadUrl: e.downloadUrl ?? raw.downloadUrl ?? null,
    raw,
  };
}

function generateEmail(){
  if(generated)return;generated=true;
  const btn=byId('genBtn');
  btn.textContent='Generating...';btn.style.opacity='0.75';btn.style.cursor='default';

  fetch(apiEndpoint() + "?action=generate",{
    method:'POST',
    headers:{'Content-Type':'application/json','Accept':'application/json','X-CSRF-TOKEN':csrfToken()},
    body: JSON.stringify({})
  }).then(parseApiResponse).then(data=>{
    if(!data?.ok) throw new Error(data?.message || 'Failed to generate email');
    mailboxTag = data.tag ?? null;
    mailboxTimestampFrom = data.timestamp_from ?? null;

    setInputValue('emailVal', data.email || '');
    byId('emailDisplay').style.display='block';
    btn.textContent='✓ Email Generated!';
    btn.style.background='linear-gradient(135deg,#059669,#0d9488)';
    startTimer();showMailbox();

    refreshInbox({ manual: false });
  }).catch((err: unknown) => {
    generated=false;
    btn.textContent='✦ Generate Email Address';
    btn.style.opacity='1';btn.style.cursor='pointer';
    const message = err instanceof Error ? err.message : '';
    const failed = message.toLowerCase().includes('failed to fetch') || (err instanceof TypeError);
    alert(failed
      ? 'Could not reach the temp mail API. Check your connection and try again.'
      : (message || 'Something went wrong'));
  });
}

function startTimer(){
  timerInt=window.setInterval(()=>{
    timerSec--;
    const m=Math.floor(timerSec/60),s=timerSec%60;
    byId('timerTxt').textContent=`Expires in ${m}:${s.toString().padStart(2,'0')}`;
    if(timerSec<=0){ if(timerInt) window.clearInterval(timerInt); byId('timerTxt').textContent='Session expired'; }
  },1000);
}

function copyEmail(){
  navigator.clipboard.writeText(inputValue('emailVal')).catch(()=>{});
  const tip=byId('copyTip');tip.classList.add('show');
  setTimeout(()=>tip.classList.remove('show'),1500);
}

function showMailbox(){
  const mb=byId('mailbox');mb.style.display='block';
  mb.scrollIntoView({behavior:'smooth',block:'nearest'});
}

function renderSkeletons(){
  const el=byId('emailList');
  if(!el) return;
  el.innerHTML='';
  for(let i=0;i<3;i++)el.innerHTML+=`<div class="skel-row" aria-hidden="true"><div class="skel" style="height:11px;width:55%;margin-bottom:8px"></div><div class="skel" style="height:10px;width:80%;margin-bottom:6px"></div><div class="skel" style="height:9px;width:48%"></div></div>`;
}

function announceInbox(message: string){
  const status = byId('inboxStatus');
  if(status) status.textContent = message;
}

function renderEmails(){
  const el=byId('emailList');
  if(!el) return;

  // Keep skeleton while a fetch is still in flight and the list is empty.
  if(inboxEmails.length === 0 && inboxFetchDepth > 0){
    renderSkeletons();
    updateCounts();
    syncListLoadingUi();
    return;
  }

  el.innerHTML='';
  inboxEmails.forEach(e=>el.appendChild(makeItem(e)));
  updateCounts();
  if(!inboxEmails.length){
    el.innerHTML = `<div class="empty-note">No emails yet. Click “Refresh inbox” after something sends to this address.</div>`;
  }
  syncListLoadingUi();
}

function makeItem(e: InboxEmail){
  const d=document.createElement('button');
  d.type='button';
  d.className='email-item'+(currentEmail&&currentEmail.id===e.id?' active':'');
  d.onclick=()=>openEmail(e,d);
  const senderName = e.sender || 'Unknown';
  const subjectName = e.subject || '(no subject)';
  const sender = escapeHtml(senderName);
  const subject = escapeHtml(subjectName);
  const preview = escapeHtml(e.preview || '');
  const time = escapeHtml(e.time || '');
  const rep = repMiniHtml(e.spf, e.dkim);
  const unread = e.unread ? 'Unread. ' : '';
  d.setAttribute('aria-label', `${unread}${senderName}. ${subjectName}`);
  const attHint = (e.attachments && e.attachments.length) ? `<span style="font-size:10px;color:rgba(212,92,92,0.85);margin-left:4px;flex-shrink:0" title="Has attachments">📎${e.attachments.length}</span>` : '';
  d.innerHTML=`<div class="item-top"><div class="item-top-main">${e.unread?'<span class="unread-dot" aria-hidden="true"></span><span class="sr-only">Unread</span>':''}<span class="sender">${sender}</span>${attHint}</div><div class="item-top-meta"><span class="item-time">${time}</span>${rep}</div></div><div class="item-subject">${subject}</div><div class="item-preview">${preview}</div>`;
  return d;
}

function openEmail(e: InboxEmail, el: HTMLElement){
  document.querySelectorAll('.email-item').forEach(i=>i.classList.remove('active'));
  el.classList.add('active');
  e.unread=false;currentEmail=e;
  if(isMobile())switchTab('preview');
  byId('emptyState').style.display='none';
  const pc=byId('previewContent');
  pc.style.display='flex';
  const tAddr=inputValue('emailVal');
  const from = escapeHtml(e.from || '');
  const at = escapeHtml(e.time || '');
  const subject = escapeHtml(e.subject || '(no subject)');

  let innerBody = '';
  if(e.html){
    innerBody = sanitizeEmailHtml(e.html);
  }else if(e.text){
    innerBody = `<pre>${escapeHtml(e.text)}</pre>`;
  }else if(e.raw){
    innerBody = `<pre>${escapeHtml(JSON.stringify(e.raw,null,2))}</pre>`;
  }else{
    innerBody = `<div style="opacity:.6">No body available.</div>`;
  }
  const bodyHtml = `<div class="preview-body-inner">${innerBody}</div>`;

  const repBlock = repRowHtml(e.spf, e.dkim);
  const attBlock = buildAttachmentsHtml(e.attachments);
  const emlBlock = buildEmlFooter(e.downloadUrl);
  pc.innerHTML=`<div class="preview-header"><div class="preview-header-top"><h2 class="preview-subject">${subject}</h2><div class="preview-header-rep" aria-label="SPF and DKIM">${repBlock}</div></div><div class="meta-row"><span class="meta-label">From</span><span class="meta-value">${from}</span></div><div class="meta-row"><span class="meta-label">To</span><span class="meta-value" style="color:#D45C5C">${escapeHtml(tAddr)}</span></div><div class="meta-row"><span class="meta-label">At</span><span class="meta-value">${at}</span></div></div><div class="preview-body">${bodyHtml}</div>${attBlock}${emlBlock}`;
  updateCounts();
}

function switchTab(tab: string){
  const lp=byId('listPanel'),pp=byId('previewPanel');
  const ti=byId('tabInbox'),tp=byId('tabPreview');
  const bb=byId('backBtn');
  if(tab==='inbox'){
    lp.classList.remove('mobile-hide');pp.classList.remove('mobile-show');
    ti.classList.add('active');tp.classList.remove('active');bb.style.display='none';
  }else{
    lp.classList.add('mobile-hide');pp.classList.add('mobile-show');
    tp.classList.add('active');ti.classList.remove('active');
    if(currentEmail)bb.style.display='flex';
  }
}

function refreshInbox(opts?: { silent?: boolean; manual?: boolean }){
  const o = opts || {};
  const manual = o.manual === true;
  const icon = document.getElementById('refreshIcon');
  if(!mailboxTag) return;
  if(manual) icon?.classList.add('spin');

  const knownIds = new Set(inboxEmails.map(e => e.id));
  beginInboxFetch();
  if(manual) announceInbox('Checking inbox.');
  if(inboxEmails.length === 0) renderSkeletons();

  const qs = new URLSearchParams({
    tag: mailboxTag,
    timestamp_from: mailboxTimestampFrom ? String(mailboxTimestampFrom) : '',
  });

  fetch(`${apiEndpoint()}?action=inbox&${qs.toString()}`,{
    headers:{'Accept':'application/json'}
  }).then(parseApiResponse).then(data=>{
    if(!data?.ok) throw new Error(data?.message || 'Failed to fetch inbox');

    inboxEmails = (data.emails || []).map(mapApiEmail);
    const fresh = inboxEmails.filter(e => !knownIds.has(e.id));
    if(fresh.length === 1){
      announceInbox(`New message from ${fresh[0].sender || 'unknown sender'}: ${fresh[0].subject || 'no subject'}.`);
    }else if(fresh.length > 1){
      announceInbox(`${fresh.length} new messages.`);
    }else if(manual){
      announceInbox(inboxEmails.length ? `${inboxEmails.length} messages in this inbox.` : 'No emails yet.');
    }

    renderEmails();
  }).catch(err=>{
    const message = err?.message || 'Failed to refresh inbox';
    byId('emailList').innerHTML = `<div class="empty-note">${escapeHtml(message)}</div>`;
    announceInbox(message);
  }).finally(()=>{
    if(manual) icon?.classList.remove('spin');
    endInboxFetch();
  });
}

const w = window as unknown as Record<string, unknown>;
w.generateEmail = generateEmail;
w.copyEmail = copyEmail;
w.refreshInbox = refreshInbox;
w.switchTab = switchTab;

return () => {
  delete w.generateEmail;
  delete w.copyEmail;
  delete w.refreshInbox;
  delete w.switchTab;
};
}
