(function(){
'use strict';
const {refs,frames:original,map:examples,sections:answers}=window.packet;
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s)), root=$('#root'),modal=$('#modal'),inside=$('#inside');
const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fonts=['M4 5h16v12H9l-5 4z M8 9h8m-8 4h5','m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15m6-12v15','M5 20v-1a7 6 0 0 1 14 0v1 M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0','M3 7h18v10H3z M7 17v4m10-4v4M9 7V3m6 4V3','M4 6h7a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3H6l-3 3V7Z M14 9h4q3 0 3 3v8l-3-3h-5','M9 7l-5 5 5 5m6-10 5 5-5 5','M9 11a3.6 3.6 0 1 0 0-7.2A3.6 3.6 0 0 0 9 11Zm-6 9v-1a6 5 0 0 1 12 0v1m0-16a3.5 3.5 0 0 1 0 7m2 3a5 5 0 0 1 4 5v1','m4 12 4 0 3-8 3 16 3-8h4','M4 12a8 8 0 1 0 2-5l-2 2M4 3v6h6m2-1v4l3 2','M12 6Q7 3 3 5v13q4-2 9 1 4-3 9-1V5q-4-2-9 1v13','M4 12l5 5L20 6','M5 20l4-1L21 7l-4-4L5 15l-1 5z M14 6l4 4','M12 4v16m-8-8h16','M12 3a9 9 0 1 0 .01 0M12 11v6m0-10v.4'];
const icon=(i,size=19)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${fonts[i]}"/></svg>`;
$('[data-ico]').innerHTML=icon(9);
const art=`<svg class="art" viewBox="0 0 246 141" fill="none" aria-hidden="true"><g stroke="#3b665c" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"><g transform="rotate(-10 88 66)"><rect x="35" y="19" width="108" height="103" rx="6" fill="#e7f2eb"/><path d="M51 41h34m-34 10h70m-70 11h51m-51 22h59m-59 10h35" opacity=".62"/></g><g transform="rotate(6 143 74)"><path d="M89 23h108q8 0 8 8v67q0 7-7 7h-24l-24 20 1-20H89q-8 0-8-8V31q0-8 8-8Z" fill="white"/><path stroke="#ffe59a" stroke-width="14" stroke-linecap="butt" d="m97 60 91-3m-90 21 67-2"/><path d="M98 42h48m-48 17h86m-86 17h61"/><path fill="#1f5f5b" d="M164 33h6l-3 9h-6zm11 0h6l-3 9h-6z"/></g><g transform="rotate(37 195 96)"><path fill="#f7cc72" d="M188 55h12v69l-6 13-6-13z"/><path fill="#fff" d="M188 65h12v6h-12zM188 124h12l-6 13z"/><path d="M192 131h4l-2 6ZM194 71v53" fill="#1f5f5b"/></g><path d="m14 64-10-4m14-5L7 42m18 5-5-12m193-6 8-10m-2 17 14-4"/></g></svg>`;
const btn=(action,title,cls='border',n='')=>`<button type="button" class="${cls}" data-act="${action}" data-n="${n}">${title}</button>`;
const link=(m,t)=>`<a href="${refs[m][1]}" target="_blank" rel="noopener noreferrer">${h(t||refs[m][0])}</a>`;
const jumps=['goals','map','bilal','mozfest'];
let page=Math.max(0,jumps.indexOf(location.hash.slice(1))),active=0,person=0,ready=false,busy=false,timer;
let frames=structuredClone(original);
const labels=['Keep this reading','Correct it','I disagree','Wrong question','You missed something'];
const choices=['confirmed','corrected','not_true','wrong_goal','corrected'];
const people=[{name:'Bilal',sections:answers,rows:structuredClone(examples),flags:{},seen:false,replies:{},notes:{},edits:{},history:[],decisions:{}}];
const who=()=>people[person], frame=()=>frames[active],row=()=>who().rows[active];
const cache=new WeakMap();
function verify(r,s){
 if(cache.has(r))return cache.get(r);
 const rec=new Sourced.SourcedRecord();
 const ids=r.quotes.map(({i,text},j)=>{
  if(!s[i]||!text.trim()||!s[i].text.includes(text))throw Error('The words must appear exactly in the selected answer. Copy a continuous passage.');
  const key='passage'+j;rec.addSource({id:key,text:s[i].text});
  const cut=rec.cutQuote(key,text);
  if(cut.outcome!=='exact'||!cut.quotes.length||!rec.quoteInSource(cut.quotes[0]))throw Error('This quotation has no exact source match.');
  return cut.quotes[0].id;
 });
 const claim=ids.length?rec.addClaim({label:'Possible interpretation',quotes:ids,wording:r.why}):null;
 const result={rec,claim};
 cache.set(r,result);return result;
}
people[0].rows.forEach(r=>verify(r,answers));
const words=t=>t.trim().split(/\s+/).filter(Boolean).length;
const count=(sec,val=sec.text)=>`<span class="${sec.limit&&words(val)>sec.limit?'bad':'small'}">${words(val)}${sec.limit?' / '+sec.limit:''} words</span>`;
function toast(t){clearTimeout(timer);$('#toast').textContent=t;timer=setTimeout(()=>$('#toast').textContent='',4200)}
function show(title,body){inside.innerHTML=`<div class="bar"><h2 id="modaltitle">${h(title)}</h2>${btn('close','×','close')}</div>`+body;inside.querySelector('.close').ariaLabel='Close';if(!modal.open)modal.showModal();modal.scrollTop=0}
const escapeCopy=(s,q)=>{const i=q?s.indexOf(q):-1;return i<0?h(s):h(s.slice(0,i))+'<mark>'+h(q)+'</mark>'+h(s.slice(i+q.length))};
function navigate(i,scroll=true){page=i;const hash='#'+jumps[i];if(location.hash!==hash)history.pushState(null,'',hash);render();if(scroll)window.scrollTo(0,0)}
window.onpopstate=()=>{page=Math.max(0,jumps.indexOf(location.hash.slice(1)));render()};
function hero(){
 const title=['Who gets to say what I meant?',`Reading ${h(who().name)}’s application`,`Is this what you meant, ${h(who().name)}?`,'Who would you like to meet?'][page];
 const intros=['What if an applicant could question the question? Try a reading of my own fellowship draft, then switch sides and tell the reader what they missed.','Use these passages to find your way into the application. Sourced can check the words. The map can miss important evidence. Read the whole application before drawing conclusions.','See what a reader might have heard, point out what they missed, or tell them they asked the wrong question. Your notes stay here until you choose to show them in the demo.','At MozFest 2025, the Care Commons invited people to put needs and offers on a wall. Try a different version here. Each person chooses what another person gets to see.'][page];
 return `<section class="hero"><div><div class="eyebrow">${['Organiser · An independent experiment','Reviewer · Possible connections','Applicant · Rehearsal','MozFest · Two-person rehearsal'][page]}</div><h1>${title}</h1><p class="intro">${intros}</p></div>${art}</section>`;
}
function rail(){
 return `<aside aria-label="Questions"><div class="asidehead"><span class="cap">Questions</span><span class="small">${frames.length} topics</span></div>${frames.map((f,i)=>`<button class="topic" data-act="choose" data-n="${i}" aria-pressed="${active===i}">${icon(i<6?i+4:0,20)}<span>${h(f.title)}</span>${who().replies[i]?.shared||page===2&&who().replies[i]?icon(10,15):''}</button>`).join('')}<div class="asidefoot">${btn('newframe',icon(12,16)+' Add a question','quiet')}${btn('switch',icon(6,17)+` ${h(who().name)} · Switch draft`,'quiet')}<span class="small">${person===0?'12 excerpts from a fellowship draft':'Pasted in this session'}</span></div></aside>`;
}
function topicHeading(extra=''){
 const f=frame();return `<div class="bar"><div class="meta"><span class="tag">${h(f.kind)}</span>${extra||'Illustrative question'}</div>${btn('edit',icon(11,16)+' Edit question','quiet')}</div><h2>${h(f.question)}</h2>`;
}
function goPage(){
 const f=frame();return topicHeading(f.changed?'Your version':'Proposed goal')+`<div class="pair"><div class="stack"><div class="sub">What we’d listen for</div><p>${h(f.evidence)}</p></div><div class="stack"><div class="sub">What we’d do with it</div><p>${h(f.use)}</p></div></div>
 <div class="actions">${btn('toMap',`Read ${h(who().name)}’s evidence`,'primary')}${btn('toBilal',`What ${h(who().name)} sees`,'border')}</div><div class="source"><div class="cap">${f.refs.length?'Why ask this?':'Your own frame'}</div>${f.refs.map(i=>`<div class="stack"><p>${h(refs[i][2])}</p><div class="small">${link(i)}</div></div>`).join('<div class="separator"></div>')||'<p>Tell the applicant why this question matters and how you intend to use the response.</p>'}</div>
 <div class="panefoot"><div class="mini">${f.kind==='MozFest'?'A possible festival exercise. Fellowship criteria are separate.':'An interpretation of the call. Mozilla has its own review process.'}</div></div>`;
}
function quoteBlock(q,j=0){
 const s=who().sections[q.i];return `<div class="stack"><div class="bar"><span class="sub">${h(s.name)}</span><span class="meta">${icon(10,16)} Exact match</span></div><blockquote class="quote ${j?'secondary':''}">“<mark>${h(q.text)}</mark>”</blockquote><div>${btn('context','Read in context','plain',j)}</div></div>`;
}
function noMap(){return `<div class="signal stack"><h3>This question needs a fresh reading.</h3><p>We have no reading for this question yet. Evidence might be anywhere in the full response. Start with the applicant’s own words or challenge the question itself.</p></div><div class="actions">${btn('manual','Connect a passage','primary')}${btn('papers','Read all excerpts','plain')}</div>`}
const caution=`<div class="notice">${icon(13,20)}<div><b>Read beyond these quotes.</b> The strongest connection may be somewhere we missed. An unmarked answer means we haven’t connected it yet. The full application still needs a human reader.</div></div>`;
function showShared(){
 const s=who().replies[active],d=who().decisions[active];
 if(!s?.shared)return '';
 return `<div class="signal stack"><span class="sub">${h(who().name)} shared a reply · ${h(labels[s.mode])}</span><p class="copy">${h(s.note||'This captures what I meant.')}</p>${s.extra?`<div class="source"><b>Passage the applicant added · ${h(who().sections[s.extra.i].name)}</b><blockquote class="quote secondary">“<mark>${h(s.extra.text)}</mark>”</blockquote>${btn('extra','Read in context','plain')}</div>`:''}${s.mode!==0?'<b>Revisit the old interpretation before using it.</b>':''}${d?`<div class="separator"><b>Organiser’s response</b><p>${h(d)}</p></div>`:''}<div>${btn('respond',d?'Update response':'Respond to this','border')}${s.mode===3?btn('revise','Try the proposed question','quiet'):''}</div></div>`;
}
function mapPage(){
 const r=row(),head=topicHeading(r?h(r.origin):'Your question')+showShared();
 return head+(r?`${r.quotes.length?`<div class="source">${r.quotes.map((q,i)=>quoteBlock(q,i)).join('<div class="separator"></div>')}</div>`:`<p class="signal">This reading found no passage. Check the full text and ask what the question overlooked.</p>`}
 <div class="stack"><div class="sub">Why this might fit</div><p>${h(r.why)}</p></div>
 <div class="stack"><div class="sub">Where this reading could be wrong</div><p>${h(r.limit)}</p></div>
 <div class="signal stack"><div class="sub">Ask ${h(who().name)}</div><h3>${h(r.ask)}</h3></div>
 ${caution}<div class="actions">${btn('papers',icon(9)+' Read all excerpts')}${btn('manual','Make another reading')}</div>`:noMap()+caution)+`
 <div class="separator stack"><span class="sub">Possible conversation · ${h(frame().table)}</span><p class="small">Keep connections tentative. ${who().flags[active]?'This note is for a human reader.':'No one is assigned to a group.'}</p>${who().flags[active]?`<p class="copy">${h(who().flags[active])}</p>`:''}
 <div class="actions">${btn('flag','Leave a reading note')}${btn('groups','See by topic','quiet')}${btn('toBilal',`What ${h(who().name)} sees`,'primary')}</div></div>`;
}
function replyArea(){
 const saved=who().replies[active]||{mode:row()?1:3,note:''};
 return `<div class="separator stack"><h3>Give the reader a second chance</h3><p class="small">You can object to the premise even if every quote is exact.</p></div>
 <form id="reply"><label>My response<select id="mode" name="mode">${labels.map((name,i)=>`<option value="${i}" ${i===saved.mode?'selected':''} ${!row()&&i<3?'disabled':''}>${name}</option>`).join('')}</select></label><label><span id="prompt">${guide(saved.mode)}</span><textarea name="note" id="note" maxlength="1800" rows="3" placeholder="In your own words…" ${saved.mode===0?'':'required'}>${h(saved.note)}</textarea></label>
 <details ${saved.extra?'open':''}><summary>Point to a passage the reader missed</summary><div class="stack"><label>My answer<select name="focus" id="focusextra">${who().sections.map((s,i)=>`<option value="${i}" ${i===(saved.extra?.i??row()?.focus??0)?'selected':''}>${h(s.name)}</option>`).join('')}</select></label><div class="source"><p id="morewords" class="copy">${h(who().sections[saved.extra?.i??row()?.focus??0].text)}</p><div>${btn('moreselection','Use selected text','plain')}</div></div><label>Exact quote to include with my reply<textarea name="added" rows="2" maxlength="2500">${h(saved.extra?.text)}</textarea></label></div></details><div class="error" role="alert"></div><div class="actions"><button class="border" type="submit" value="private">Save privately</button><button class="primary" type="submit" value="share">Show in reviewer demo</button></div></form><p class="small">${saved.shared?'Your reply appears in the reviewer’s view. Save privately to withdraw it.':who().replies[active]?'Private note saved in this tab.':'This is a rehearsal on one screen. Nothing goes to Mozilla.'}</p>
 ${who().decisions[active]?`<div class="signal stack"><b>Organiser replied</b><p>${h(who().decisions[active])}</p></div>`:''}`;
}
function guide(i){return ['Anything else the reader should know?','What would be more accurate?','Where does the reading go wrong?','What question should we have asked instead?','Which part of your experience did we miss?'][i]}
function selfPage(){
 const r=row(),s=who().sections;
 return topicHeading(r?h(r.origin):'New question')+(r?`<div class="stack"><div class="sub">How I heard you</div><p>${h(r.heard)}</p></div>${r.quotes.length?`<div class="source">${quoteBlock(r.quotes[0])}${r.quotes.length>1?`<details><summary>What else informed this reading?</summary>${r.quotes.slice(1).map((q,j)=>quoteBlock(q,j+1)).join('')}</details>`:''}</div>`:''}
 <div class="stack"><div class="sub">One way to strengthen “${h(s[r.focus].name)}”</div><p>${h(r.tip)}</p><p class="small">Use only what is true. You may have good reasons to leave something out.</p><div class="actions">${btn('draft','Try your own revision','border',r.focus)}</div></div>
 <div class="signal stack"><div class="sub">The question I’d ask you</div><h3>${h(r.ask)}</h3></div>`:noMap())+replyArea()+`<div class="actions">${btn('toMap','See reviewer’s view','plain')}${btn('history','Review history','quiet')}</div>`;
}


let offer={a:"I’d like someone to test what happens when I correct a reading.",b:"I can help check the experience on a shared phone.",x:false,y:false,ok:false};
function rehearsal(){
 const p=people[0].sections[2].text,q="Two people are introduced only when both say yes, and only then do they choose what to show each other.";
 return `<div class="layout"><aside><div class="asidehead cap">In the room</div>${btn('roleplay',icon(4)+' Try an introduction','topic')}${btn('test',icon(7)+' Test the process','topic')}${btn('showreal',icon(9)+' See Bilal’s source','topic')}<div class="asidefoot">${link(0,'The Care Commons · 2025')}</div></aside>
 <section class="panel"><div class="meta"><span class="tag">Role play</span>Made-up cards · One device</div><h2>Start with a topic. Leave the names off.</h2><p>Imagine two people at a table about consent. Each can see these offers. Try letting just one of them say yes, then both. Withdraw a yes and see what changes.</p>
 <div class="pair">${['a','b'].map((k,i)=>`<div class="source"><div class="sub">${i?'An offer':'A need'}</div><p class="quote secondary">${h(offer[k])}</p><label class="tick"><input type="checkbox" id="yes${i}" ${offer[i?'y':'x']?'checked':''}>I’d like an introduction</label></div>`).join('')}</div>
 <div class="signal stack" id="consent"></div>
 <div class="stack"><div class="sub">What would you be comfortable putting on this wall?</div><p>The wording alone could identify a person. Each participant should choose the signal and be free to say nothing. This simulation cannot recall a detail another person has already seen.</p></div>
 <details><summary>How could Mozilla test this?</summary>${protocol()}</details>
 <div class="source"><div class="sub">From Bilal’s fellowship draft · Project summary</div><p class="quote secondary">${escapeCopy(p.split('\n\n').find(x=>x.includes(q)),q)}</p><p class="small">The introduction is proposed work. This simulation runs on one screen without real matching or messages.</p></div>
 <div class="actions">${btn('showreal','Read the excerpts map','primary')}${btn('toBilalCase','What Bilal sees')}</div></section></div>`;
}
function protocol(){return `<ol class="notes"><li><b>Choose a question first.</b> Ask organisers what decision a passage could inform, what they must never infer and what an applicant could dispute.</li><li><b>Start with six volunteered or fictional answers.</b> Include a real quote that invites a false inference, an overlooked example and a well-supported claim in each of two matched sets. Agree on the factual checks with the authors in advance. Allow unresolved judgements.</li><li><b>Compare two readings.</b> Half the readers start with the full text alone and half with the full text plus this map. Switch conditions for the second set. Nobody reads the same answer twice. Each reader records evidence and a question before seeing the author’s reply.</li><li><b>Give authors the last word on what they meant.</b> Let them correct a claim, add an omission or replace the question. Readers record whether and why their view changed. Participation has no effect on selection.</li><li><b>Count errors both ways.</b> Report unsupported claims repeated out of all planted errors and supported claims missed out of all supported examples, separately by condition. Record reading time, unanticipated evidence, unresolved disagreements and refusals. Check whether a withdrawn introduction stayed visible.</li></ol><p class="small">This is a pilot protocol. Small numbers can reveal failure modes. They cannot establish fairness or a general improvement. Stop if anything is shared without permission.</p>`}
function consent(){
 const yes=offer.x&&offer.y;
 if(!yes)offer.ok=false;
 $('#consent').innerHTML=(!yes?`<h3>${offer.x||offer.y?'One yes. The introduction waits.':'Neither person has agreed yet.'}</h3><p>No contact cards are visible. Either person can decline without explaining why.</p>`:`<h3>Both people said yes.</h3><p>They still get to choose what to share. In this rehearsal each has a first-name card.</p>${offer.ok?'<p><b>Sam and Noor</b> · Fictional first names only. No application text travels with them.</p>':''}<div class="actions">${btn('reveal',offer.ok?'Hide both cards':'Both choose to share first names','border')}</div>`)+`<div>${btn('resetrole','Reset exercise','plain')}</div>`;
}
function render(){
 $('#nav').innerHTML=['Organiser’s goals','Reviewer’s map',`What ${h(who().name)} sees`,'Try at MozFest'].map((t,i)=>`<a href="#${jumps[i]}" data-act="tab" data-n="${i}" ${page===i?'aria-current="page"':''}>${icon(i)}${t}</a>`).join('');
 root.innerHTML=hero()+(page===3?rehearsal():`<div class="layout">${rail()}<section class="panel">${[goPage,mapPage,selfPage][page]()}</section></div>`);
 if(page===3)consent();
 const cur=$('nav [aria-current]');if(cur)cur.parentNode.scrollLeft=cur.offsetLeft-cur.parentNode.offsetLeft-10;
 const opt=$('button[aria-pressed="true"]');if(opt)opt.parentNode.scrollLeft=opt.offsetLeft-opt.parentNode.offsetLeft-10;
}
function form(id,body,submit){return `<form id="${id}">${body}<div class="error" role="alert"></div><div class="actions"><button class="primary" type="submit">${submit}</button>${btn('close','Cancel','quiet')}</div></form>`}
function field(name,label,val='',n=2,max=650,required=true){return `<label>${h(label)}<textarea name="${name}" rows="${n}" maxlength="${max}" ${required?'required':''}>${h(val)}</textarea></label>`}
function input(name,label,val='',max=45){return `<label>${h(label)}<input name="${name}" maxlength="${max}" value="${h(val)}" required></label>`}
function configure(mode){
 const f=mode==='newframe'?{}:frame(),revised=mode==='revise';
 show(revised?'Reconsider the question':mode==='edit'?'Edit the organiser’s frame':'Ask your own question',form('configure',`<input type="hidden" name="edit" value="${mode==='edit'?active:-1}">${input('title','Short name',revised?'Revised question':f.title,40)}${field('use','What decision do you want to make?',f.use)}${field('question','What should people be asked?',revised?who().replies[active].note:f.question)}${field('evidence','What would count as evidence? What should stay open?',f.evidence)}${input('table','Possible conversation topic',f.table,60)}<p class="small">${mode==='edit'?'Changing the frame retires earlier readings for this question across drafts. You can revisit them in the history.':'Each new question starts without a suggested answer.'}</p>`,'Use this frame'));
}
function readAll(i=-1,q=''){
 const w=who();show(`${w.name}’s excerpts`, `<p>${person===0?'These are selected passages from Bilal’s 2027 Mozilla Fellowship draft. They illustrate a possible reading. The full application is private.':'This application was added locally for the rehearsal.'}</p><p class="small">Yellow marks the passage you chose. Each excerpt is only part of an answer.</p>${w.sections.map((s,j)=>`<div id="answer${j}" class="answer stack"><div class="bar"><h3>${h(s.name)}</h3>${count(s)}</div><p class="copy">${escapeCopy(s.text,i===j?q:'')}</p><div class="actions">${btn('from','Connect this answer','plain',j)}${btn('draft','Try a revision','quiet',j)}</div></div>`).join('')}`);
 if(i>=0){const a=$('#answer'+i);modal.scrollTop=Math.max(0,a.offsetTop-30)}
}
function scratch(i){
 const s=who().sections[i],v=who().edits[i]??s.text;
 show(s.name,form('scratch',`<input type="hidden" name="section" value="${i}"><p>${row()?.focus===i?h(row().tip):'Write a version you can stand behind. The original stays intact.'}</p>${field('draft','Your private revision',v,9,24000)}<div class="bar"><div id="counter">${count(s,v)}</div>${btn('revert','Restore original','plain',i)}</div><label class="tick"><input name="fork" type="checkbox">Use this revision in a separate draft for a new reading</label><p class="small">This saves in memory for this session. The source stays unchanged. Copy any edits you want to keep before you leave.</p>`,'Save revision'));
}
function manual(i=0){
 const w=who(),s=w.sections[i];show('Connect words to the question',form('manual',`<h3>${h(frame().question)}</h3><label>Source answer<select name="section" id="pick">${w.sections.map((f,j)=>`<option value="${j}" ${i===j?'selected':''}>${h(f.name)}</option>`).join('')}</select></label><div class="source"><p id="raw" class="copy">${h(s.text)}</p><div>${btn('selection','Use selected text','plain')}</div></div>${field('passage','Exact words from this answer','',2,2000)}${field('why','How might these words relate?', '',2,1000)}${field('limit','What might this reading miss?')}${field('ask','What would you ask the writer?')}<p class="small">Making a new reading moves the previous one to this tab’s review history.</p>`,'Check quote and map'));
}
function chooseDraft(){show('Applications in this session',`<div class="stack">${people.map((p,i)=>btn('person',h(p.name)+(i===person?' · Current':''),'border',i)).join('')}</div>`+form('add',`<p>Try the same questions with a different application. Use your own text or a fictional example. Remove any private details first.</p>${input('name','Alias','',30)}${field('answer','One application or excerpt','',6,22000)}<p class="small">All review work happens in this tab. Use only anonymised examples.</p>`,'Add draft'))}
function groups(){
 show('Read across applications',`<p>These are conversation topics. A person adds a note after reading. Nobody is scored, ranked or introduced here.</p>${frames.map((f,i)=>`<div class="stack minirow"><h3>${h(f.table)}</h3><p class="small">${h(f.question)}</p>${people.map((p,n)=>`<div>${btn('jump',h(p.name),'plain',n+':'+i)} · ${h(p.flags[i]||'Open for human reading')}</div>`).join('')}</div>`).join('')}<div>${btn('switch','Add another application')}</div>`);
}
function archive(w,i){
 const r=w.rows[i];if(r||w.replies[i]||w.flags[i])w.history.unshift({heading:frames[i].question,reading:r?.why,reply:w.replies[i]?.shared?w.replies[i].note:'',note:w.flags[i],reason:w.decisions[i]});
 delete w.rows[i];delete w.flags[i];delete w.decisions[i];delete w.replies[i];
}
function newRow(r){
 const w=who();verify(r,w.sections);archive(w,active);w.rows[active]=r;
}
function buildResponse(formData,publish){
 const mode=+formData.mode,note=formData.note.trim(),w=who(),r=row();
 if(mode&&!note)throw Error('Add a correction or question before saving.');
 let extra=null;
 if(formData.added?.trim()){extra={i:+formData.focus,text:formData.added.trim()};verify({quotes:[extra],why:'The applicant considers this relevant.'},w.sections)}
 if(r?.quotes.length&&publish){
  const {rec,claim}=verify(r,w.sections);
  rec.review(claim.id,'Applicant in rehearsal','person',choices[mode],mode===1||mode===4?note:null);
 }
 if(w.flags[active]||w.replies[active]?.shared){
  w.history.unshift({heading:frame().question,reading:r?.why,reply:w.replies[active]?.shared?w.replies[active].note:'',note:w.flags[active],reason:w.decisions[active]});
  if(publish||w.replies[active]?.shared){delete w.flags[active];delete w.decisions[active]}
 }
 w.replies[active]={mode,note,extra,shared:publish};
}
function statuses(){
 const a=who().history;
 show('Review history',`<p>Earlier readings remain here for comparison while this tab is open. Withdrawn replies are hidden from the reader.</p>${a.map(z=>`<div class="stack source"><b>${h(z.heading)}</b><p>${h(z.reading)}</p><p class="small">${h(z.note)} ${h(z.reason)}</p></div>`).join('')||'<p class="small">No readings have been replaced.</p>'}`);
}


function about(){
 show('How this works',`<p>Imagine an organiser explained what they hoped to learn, and an applicant could ask them to reconsider their reading before it mattered. Bilal’s fellowship draft is the worked case. The questions, inferences and advice are illustrative. Mozilla hasn’t endorsed them.</p>
 <div class="source"><b>What’s running</b><p>The browser uses the JavaScript build from <a href="https://github.com/bilalghalib/sourced-core/pull/4" target="_blank" rel="noreferrer">Sourced Core PR #4</a> to check exact excerpts against the underlying answers. Interpretations start unconfirmed. The source text stays intact when someone offers a correction.</p>
 <b>What’s simulated</b><p>Both roles share one device. Notes live in this tab and vanish on reload. The two people at the MozFest table are fictional. There is no matching service, live application intake, identity separation, ranking, or delivery to Mozilla.</p></div>
 <p>The preset readings were prepared with ChatGPT. You can suggest a new reading by hand. The quotations are checked in your browser. No model receives your text here. There is no automated check of their meaning.</p><h3>What informed the questions</h3><div class="stack">${refs.map((r,i)=>link(i)).join('')}</div><div class="actions">${btn('test','How to test this')}${btn('history','Reading history')}</div>`);
}
function togglePaper(s){if(!s)return;modal.close();render();toast(s)}
function jumpToCase(p){person=active=0;navigate(p)}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-act]');if(!button)return;
 e.preventDefault();
 const action=button.dataset.act,n=+button.dataset.n,w=who();
 switch(action){
 case 'tab':navigate(n);break;
 case 'choose':active=n;render();break;
 case 'newframe':case 'edit':case 'revise':configure(action);break;
 case 'papers':readAll();break;
 case 'extra':{const q=who().replies[active].extra;readAll(q.i,q.text);break}
 case 'moreselection':{const t=window.getSelection().toString().trim();if(t&&$('#morewords').textContent.includes(t))$('#reply [name=added]').value=t;else $('#reply .error').textContent='Select the original words above or paste them in the box.';break}
 case 'context':{const q=row().quotes[n];readAll(q.i,q.text);break}
 case 'toMap':navigate(1);break;
 case 'toBilal':navigate(2);break;
 case 'showreal':jumpToCase(1);break;
 case 'toBilalCase':jumpToCase(2);break;
 case 'test':show('A small test for organisers',protocol());break;
 case 'roleplay':$('#yes0').focus();break;
 case 'reveal':offer.ok=!offer.ok;consent();break;
 case 'resetrole':offer.x=offer.y=offer.ok=false;render();break;
 case 'manual':manual(row()?.quotes[0]?.i||0);break;
 case 'from':manual(n);break;
 case 'switch':chooseDraft();break;
 case 'person':person=n;modal.close();navigate(page>2?1:page);break;
 case 'jump':{const [p,i]=button.dataset.n.split(':').map(Number);person=p;active=i;modal.close();navigate(1);break}
 case 'groups':groups();break;
 case 'flag':show('Leave a human reading note',form('flag',`<p>For the conversation about <b>${h(frame().table)}</b>, what would another reader need to look at? Be specific about the passage and your doubts.</p>${field('message','Reading note',w.flags[active],4,1200)}<label class="tick"><input type="checkbox" required>I’ve read the available text and considered what this map missed.</label>`,'Add to topic'));break;
 case 'respond':show('Respond as organiser',form('respond',`<div class="source">${h(w.replies[active].note||'This captures what I meant.')}</div>${field('message','What will you reconsider, and why?',w.decisions[active],4,1200)}`,'Show response in rehearsal'));break;
 case 'history':statuses();break;
 case 'selection':{const t=window.getSelection().toString();if(t.trim()&&$('#raw').textContent.includes(t.trim()))$('#manual [name=passage]').value=t.trim();else $('#manual .error').textContent='Select words in the source passage, or paste them into the box.';break}
 
 case 'draft':scratch(n);break;
 case 'revert':{const area=$('#scratch textarea');area.value=w.sections[n].text;area.dispatchEvent(new Event('input',{bubbles:true}));break}
 case 'about':about();break;
 
 case 'all':{const boxes=$$('input[name=include]'),v=boxes.some(b=>!b.checked);boxes.forEach(b=>b.checked=v);button.textContent=v?'Clear all':'Select all';break}
 case 'restart':show('Clear this rehearsal?',`<p>Your notes and revisions will disappear. The six example readings will return.</p><div class="actions">${btn('reset','Clear and start over','primary')}${btn('close','Cancel','quiet')}</div>`);break;
 case 'reset':location.reload();break;
 case 'close':modal.close();break;
 }
});
document.addEventListener('input',e=>{
 if(e.target.name==='draft')$('#counter').innerHTML=count(who().sections[+$('#scratch [name=section]').value],e.target.value);
});
document.addEventListener('change',e=>{
 const el=e.target;
 if(el.id==='focusextra'){$('#morewords').textContent=who().sections[+el.value].text;$('#reply [name=added]').value=''}
 if(el.id==='mode'){$('#prompt').textContent=guide(+el.value);$('#note').required=el.value!=='0'}
 if(el.id==='pick'){$('#raw').textContent=who().sections[+el.value].text;$('#manual [name=passage]').value=''}
 if(el.id==='yes0'||el.id==='yes1'){offer[el.id==='yes0'?'x':'y']=el.checked;consent()}
});
function addDraft(name,sections){
 people.push({name,sections,rows:[],flags:{},seen:false,replies:{},notes:{},edits:{},history:[],decisions:{}});
 person=people.length-1;
}
document.addEventListener('submit',async e=>{
 e.preventDefault();const el=e.target,fd=new FormData(el),d=Object.fromEntries(fd),w=who();
 const status=el.querySelector('.error');if(status)status.textContent='';
 try{
 for(const c of el.querySelectorAll('input[required],textarea[required]'))if(!c.value.trim())throw Error('Please enter a few words in each required field.');
 switch(el.id){
 case 'configure':{
  const i=+d.edit,j=i<0?frames.length:i;
  const x={...frames[i],title:d.title,question:d.question.trim(),use:d.use.trim(),evidence:d.evidence.trim(),table:d.table,kind:frames[i]?.kind||'Your frame',refs:frames[i]?.refs||[],changed:true};
  if(i>=0&&['question','use','evidence','table'].some(k=>frames[i][k]!==x[k]))people.forEach(p=>archive(p,i));
  frames[j]=x;active=j;modal.close();navigate(1);break}
 case 'flag':w.flags[active]=d.message;togglePaper('Reading note recorded in this tab.');break;
 case 'respond':w.decisions[active]=d.message;togglePaper('Response added to the applicant view.');break;
 case 'manual':{const i=+d.section;newRow({why:d.why,heard:d.why,limit:d.limit,ask:d.ask,tip:'Consider this question as you reread the passage. '+d.ask,focus:i,origin:'Human reading',quotes:[{i,text:d.passage.trim()}]});modal.close();navigate(1);break}
 case 'reply':{const shared=e.submitter?.value==='share';buildResponse(d,shared);if(shared)navigate(1);else render();toast(shared?'Reply visible here in the reviewer demo.':'Saved in your private view.');break}
 case 'add':addDraft(d.name.trim(),[{name:'Pasted response',limit:0,text:d.answer}]);modal.close();navigate(1);break;
 case 'scratch':{const i=+d.section;w.edits[i]=d.draft;if(d.fork){const s=structuredClone(w.sections);s[i].text=d.draft;addDraft(w.name.split(' · ')[0]+' · revision '+people.length,s);modal.close();navigate(1)}else togglePaper('Revision saved in this tab. The original is unchanged.');break}
 
 }
 }catch(err){if(status&&el.isConnected)status.textContent=err.message;else toast(err.message)}
});
render();
})();