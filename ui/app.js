'use strict';
const $=id=>document.getElementById(id);
const names={STUDIO:'استوديو التسجيل',WORKROOM:'مساحة العمل',PRINTER3D:'الطابعة ثلاثية الأبعاد'};
const subtitles={STUDIO:'لصوتك وقصتك مساحة',WORKROOM:'مساحة للتفكير والإنجاز',PRINTER3D:'حوّل فكرتك إلى نموذج'};
const icons={STUDIO:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M6 11v1a6 6 0 0 0 12 0v-1M12 18v4m-4 0h8"/>',WORKROOM:'<path d="M3 10h18v5H3zm2 5v7m14-7v7M7 3h10v7M7 6h10"/>',PRINTER3D:'<path d="M5 8V3h14v5M4 8h16v14H4zM8 18h8m-7-7h6l-3 5zM2 22h20"/>'};
const statuses={answered:'تمت الإجابة',needs_details:'تفاصيل إضافية',needs_confirmation:'بانتظار التأكيد',created:'طلب مسجّل',rejected:'تعذّر تنفيذ الطلب',abstained:'لم يُنفّذ إجراء'};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let meta,sessionId,draft=null,resource='STUDIO',busy=false;
function showError(message){$('error').textContent=message;$('error').hidden=!message;}
function setBusy(value){busy=value;document.querySelectorAll('button,input,select').forEach(e=>e.disabled=value);$('connection').textContent=value?'جارٍ معالجة الطلب':'المحاكي متصل';}
async function api(payload){const response=await fetch('api/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const data=await response.json();if(!response.ok)throw Error(data.error||'تعذّر الاتصال بالمحاكي.');return data;}
const fields=()=>({learner_id:$('learner').value,resource_id:resource,date:$('date').value,start_time:$('time').value});
const matches=()=>draft&&Object.entries(fields()).every(([k,v])=>draft.details[k]===v);
function renderResources(){
  $('resources').innerHTML=meta.resources.map(r=>`<button class="resource ${resource===r.resource_id?'selected':''}" data-resource="${r.resource_id}" aria-pressed="${resource===r.resource_id}"><span class="resource-icon"><svg viewBox="0 0 24 24" aria-hidden="true">${icons[r.resource_id]}</svg></span><span><strong>${names[r.resource_id]}</strong><small>${subtitles[r.resource_id]}</small></span><span class="radio"></span></button>`).join('');
  document.querySelectorAll('[data-resource]').forEach(b=>b.onclick=()=>{resource=b.dataset.resource;renderResources();renderSlots();renderDraft();});
}
function renderSlots(){
  const rows=meta.availability.filter(r=>r.resource_id===resource&&r.date===$('date').value);
  $('slot-hint').textContent=rows.length?`${rows.length} فترة`:'لا توجد فترات مطابقة';
  $('slots').innerHTML=rows.map(r=>`<button type="button" class="slot ${r.status} ${r.start_time===$('time').value?'selected':''}" data-time="${r.start_time}" aria-pressed="${r.start_time===$('time').value}">${r.start_time} – ${r.end_time}<small>${r.status==='available'?'متاح':'غير متاح'}</small></button>`).join('');
  document.querySelectorAll('[data-time]').forEach(b=>b.onclick=()=>{$('time').value=b.dataset.time;renderSlots();renderDraft();});
}
function syncForm(){if(!draft)return;resource=draft.details.resource_id;$('learner').value=draft.details.learner_id;$('date').value=draft.details.date;$('time').value=draft.details.start_time;renderResources();renderSlots();}
function renderDraft(){
  if(!draft){$('draft').innerHTML='<div class="empty"><span>▧</span><h3>مسودتك تظهر هنا</h3><p>راجعي التفاصيل قبل التأكيد.<br>لن يُسجّل أي طلب بمجرد اختيار الموعد.</p></div>';return;}
  const d=draft.details,recorded=!!draft.request_id,edited=!matches();
  $('draft').innerHTML=`<div class="draft-heading"><span><span class="step">03</span> ${recorded?'إيصال الطلب التجريبي':'راجعي ثم أكّدي'}</span><span class="badge ${recorded?'success':''}">${recorded?'تم التسجيل':edited?'تم تعديل الاختيارات':'لم يُسجّل بعد'}</span></div><dl><div><dt>المورد</dt><dd>${esc(names[d.resource_id])}</dd></div><div><dt>المتدرب</dt><dd>${esc(d.learner_id)}</dd></div><div><dt>التاريخ</dt><dd class="ltr">${esc(d.date)}</dd></div><div><dt>الوقت · الرياض</dt><dd class="ltr">${esc(d.start_time)} – ${esc(draft.end_time)}</dd></div></dl>${recorded?`<div class="receipt"><strong>${esc(draft.request_id)}</strong><small>طلب تجريبي مسجّل في هذه الجلسة</small></div>`:''}${edited?'<p class="draft-note">الاختيارات تغيّرت. اضغطي «مراجعة مسودة الطلب» قبل تأكيد المسودة الجديدة.</p>':`<button class="primary full" id="confirm">${recorded?'إعادة التأكيد · اختبار عدم التكرار':'أؤكد هذه المسودة وأسجّل طلبًا تجريبيًا'} <span>✓</span></button><p class="draft-note">${recorded?'إعادة التأكيد تعيد الرقم نفسه دون إضافة طلب.':'هذا تأكيد للتفاصيل المعروضة أعلاه. لا يمثل حجزًا فعليًا.'}</p>`}`;
  if($('confirm')){const shownKey=draft.request_key;$('confirm').onclick=()=>act({action:'confirm',request_key:shownKey},'أؤكد هذه المسودة.');}
}
function addMessage(text,role,citations=[]){
  const node=document.createElement('div');node.className='message '+role;
  node.innerHTML=`<span class="message-label">${role==='user'?'أنتِ':'مِشغل'}</span><p>${esc(text).replace(/\n/g,'<br>')}</p>`;
  if(citations.length){const source=document.createElement('details');source.className='source';source.innerHTML=`<summary>المصدر المعتمد · ${citations.map(esc).join('، ')}</summary>`+citations.map(id=>`<p><b>[${esc(id)}]</b> ${esc(meta.policies[id]||'')}</p>`).join('');node.append(source);}
  $('conversation').append(node);$('conversation').scrollTop=$('conversation').scrollHeight;
}
function renderResponse(data){
  const oldKey=draft?.request_key;draft=data.draft;if(draft&&draft.request_key!==oldKey)syncForm();renderDraft();
  $('record-count').textContent=data.records.length;
  $('records').innerHTML=data.records.map(r=>`<div class="record-row"><b>${esc(r.request_id)}</b><span>${esc(r.date)} · ${esc(r.start_time)}</span></div>`).join('');
  if(!data.response)return;
  const r=data.response;addMessage(r.message,'assistant',r.citations);$('trace-count').textContent=`${r.tool_calls.length} استدعاءات`;
  $('trace-body').innerHTML=`<p>${esc(statuses[r.status]||r.status)} · طلبات جديدة: ${data.new_requests}</p><pre>${esc(JSON.stringify({status:r.status,tool_calls:r.tool_calls,citations:r.citations,request_id:r.request_id},null,2))}</pre>`;
}
async function act(payload,label){if(busy)return;showError('');setBusy(true);if(label)addMessage(label,'user');try{renderResponse(await api({session_id:sessionId,tool_limit:Number($('tool-limit').value),...payload}));}catch(e){showError(e.message);}finally{setBusy(false);}}
async function sendMessage(message){if(busy)return;const key=matches()?draft.request_key:null;$('message').value='';await act({action:'message',message,request_key:key},message);}
async function startSession(){if(busy)return;setBusy(true);showError('');try{const data=await api({action:'start'});sessionId=data.session_id;draft=null;$('conversation').innerHTML='';addMessage('أهلًا بك في مِشغل. أساعدك في معرفة شروط الاستخدام، والتحقق من المواعيد، وتجهيز طلبك. اختاري موردًا من الأعلى، أو ابدئي بسؤال.','assistant');$('trace-count').textContent='0 استدعاءات';$('trace-body').textContent='تظهر هنا الحالة والأدوات ومراجع السياسات بعد أول تفاعل.';$('message').value='';renderResponse(data);}catch(e){showError(e.message);}finally{setBusy(false);}}
function renderEvidence(){
  const titles={M01:'ساعات العمل والإتاحة',M02:'التدريب ومتطلبات السلامة',M03:'التأكيد قبل التسجيل',M04:'طلب تجريبي بلا تكرار'};
  $('policy-list').innerHTML=Object.entries(meta.policies).map(([id,text])=>`<article class="policy-card"><small>APPROVED SOURCE / ${esc(id)}</small><h2>${titles[id]}</h2><p lang="en">${esc(text)}</p></article>`).join('');
  const runs=meta.evaluation;if(!runs.length){$('metrics').textContent='شغّلي التقييم في الدفتر أولًا.';return;}
  const passed=runs.filter(r=>r.passed&&Object.values(r.checks).every(Boolean)).length;
  $('metrics').innerHTML=`<div class="metric"><strong>${passed}/${runs.length}</strong><span>حالات ناجحة في السجل</span></div><div class="metric"><strong>${runs.filter(r=>r.group!=='challenge').length}</strong><span>حالة سلوكية</span></div><div class="metric"><strong>${runs.filter(r=>r.group==='challenge').length}</strong><span>تشغيلان لمقارنة حد الأدوات</span></div>`;
  $('comparison').innerHTML=runs.filter(r=>r.group==='challenge').map(r=>`<div><small>حد الأدوات ${r.tool_limit}</small><strong>${r.observed.new_requests} طلب جديد</strong><p>${r.observed.tool_call_count} استدعاء · ${esc(r.response.request_id||'لم يُسجّل طلب')}</p></div>`).join('');
  $('test-rows').innerHTML=runs.map(r=>`<tr><td>${esc(r.case_id)}</td><td>${esc(r.input)}</td><td>${esc(statuses[r.response.status]||r.response.status)}</td><td>${r.observed.tool_call_count}</td><td>${r.observed.new_requests}</td><td><span class="badge ${r.passed?'success':''}">${r.passed?'ناجح':'فشل'}</span></td></tr>`).join('');
}
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{document.querySelectorAll('.page').forEach(p=>p.hidden=p.id!==b.dataset.page);document.querySelectorAll('[data-page]').forEach(n=>n.classList.toggle('active',n===b));$('page-title').textContent=b.textContent.slice(1).trim();window.scrollTo({top:0});});
document.querySelector('.brand').onclick=()=>document.querySelector('[data-page="workspace"]').click();
$('date').onchange=()=>{renderSlots();renderDraft();};$('time').oninput=()=>{renderSlots();renderDraft();};$('learner').onchange=renderDraft;
$('booking-form').onsubmit=e=>{e.preventDefault();act({action:'draft',fields:fields()},`راجعي طلب ${names[resource]} للمتدرب ${$('learner').value} يوم ${$('date').value} الساعة ${$('time').value}.`);};
$('message-form').onsubmit=e=>{e.preventDefault();const message=$('message').value.trim();if(message)sendMessage(message);};
document.querySelectorAll('[data-prompt]').forEach(b=>b.onclick=()=>sendMessage(b.dataset.prompt));$('new-session').onclick=startSession;
(async()=>{setBusy(true);try{const r=await fetch('api/meta');if(!r.ok)throw Error('تعذّر تحميل بيانات المختبر.');meta=await r.json();$('resources-count').textContent=String(meta.resources.length).padStart(2,'0');$('slots-count').textContent=String(meta.availability.length).padStart(2,'0');renderResources();renderSlots();renderEvidence();setBusy(false);await startSession();}catch(e){setBusy(false);$('connection').textContent='المحاكي غير متصل';showError(e.message);}})();
