import { $, esc, safeColor, loadData, readStore, store, contributionContext } from './common.js';
import { Rack, isNote } from './rack.js';
import { language } from '../navigation.js';
import { translatePage, translator } from '../i18n.js';
import { initVotes } from '../votes.js';
import messages from './translations.js';

const t = translator(messages);
translatePage(t);

let data,rack,context,master,filter,drive,echo,feedback,wet,compressor,analyser,noiseBuffer;
let playing=false,starting=false,timer,step=0,nextTime=0,scheduled=[],playGeneration=0,activeWidget,votes,previewed;
const notes=[60,62,64,65,67,69,71,72],keyNames=['A','S','D','F','G','H','J','K'],noteNames=t('DO RÉ MI FA SOL LA SI DO').split(' ').map((n,i)=>i===7?`${n}↑`:n);
const chosenNotes={};
const picker=$('#widget-picker');
function clamp(n,min,max,fallback=min){n=Number(n);return Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;}
function tempo(){return clamp($('#tempo').value,40,220,112);}
function snapshot(){return {id:'local',name:$('#preset-name').value.trim()||t('Mon preset'),tempo:tempo(),effects:{cutoff:+$('#cutoff').value,delay:+$('#delay').value,drive:+$('#drive').value},patterns:structuredClone(rack.patterns),notes:structuredClone(rack.notes)};}
function persist(){store('synth.session',{...snapshot(),name:$('#preset-name').value,preset:$('#preset').value,volume:+$('#volume').value,widgets:[...rack.selected],muted:[...rack.muted],chosenNotes});}
function restoreSession(){
  const saved=readStore('synth.session',null);
  if(!saved||typeof saved!=='object'){loadPreset(data.presets[0]);return;}
  rack.restore(saved.widgets,saved.muted);
  for(const {id} of rack.widgets)if(isNote(saved.chosenNotes?.[id]))chosenNotes[id]=saved.chosenNotes[id];
  $('#volume').value=clamp(saved.volume??45,0,80,45);
  if([...$('#preset').options].some(o=>o.value===saved.preset))$('#preset').value=saved.preset;
  loadPreset(saved);
}
function savedPresets(){const saved=readStore('synth.saved',[]);return Array.isArray(saved)?saved.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string'):[];}
function presets(){ $('#preset').innerHTML=[...data.presets,...savedPresets()].map(p=>`<option value="${esc(p.id)}">${esc(p.name)}${p.id.startsWith('local-')?' · '+esc(t('local')):''}</option>`).join(''); }
const previewButton=i=>`<button class="preview-button" style="--track:${safeColor(i.color)}" data-preview="${esc(i.id)}" aria-pressed="${previewed?.id===i.id}" aria-label="${esc(t('Écouter {0}',i.name))}">${previewed?.id===i.id?'■':'▶'} ${esc(t('Écouter'))}</button>`;
function stopPreview(){
  clearInterval(previewed?.timer);previewed=undefined;
  document.querySelectorAll('[data-preview][aria-pressed="true"]').forEach(b=>{b.setAttribute('aria-pressed','false');b.textContent=`▶ ${t('Écouter')}`;});
}
// The keyboard sits on the C nearest to the instrument's own pitch.
const noteFrequency=(i,index)=>261.626*Math.pow(2,Math.round(Math.log2(clamp(i.frequency,30,4000,261.626)/261.626))+(notes[index]-60)/12);
const stepFrequency=(i,at)=>i.kind==='tone'?noteFrequency(i,rack.note(i.id,at)):undefined;
const chosenNote=id=>chosenNotes[id]??0;
function stepButton(i,s){
  const on=rack.patterns[i.id]?.includes(s)||false,note=on&&i.kind==='tone'?noteNames[rack.note(i.id,s)]:'';
  return `<button class="step ${s%4===0?'beat':''}" data-step="${s}" aria-label="${esc(t('{0}, pas {1}',i.name,s+1)+(note?`, ${note}`:''))}" aria-pressed="${on}">${note||s+1}</button>`;
}
function renderSteps(id){
  const i=rack.catalog.find(i=>i.id===id),steps=document.querySelector(`[data-widget="${CSS.escape(id)}"] .widget-steps`);
  if(!i||!steps)return;
  const focused=steps.contains(document.activeElement)&&document.activeElement.dataset.step;
  steps.innerHTML=Array.from({length:16},(_,s)=>stepButton(i,s)).join('');
  if(focused)steps.querySelector(`[data-step="${focused}"]`)?.focus();
}
function chooseNote(id,index){
  chosenNotes[id]=index;persist();
  document.querySelectorAll(`[data-widget="${CSS.escape(id)}"] [data-note]`).forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.note===index)));
}
// Sixteen steps of the widget alone: its own steps in the rack, the first preset's in the catalog.
async function preview(id,inRack=false){
  const again=previewed?.id===id;stopPreview();if(again)return;
  const i=data.instruments.find(i=>i.id===id);if(!i)return;
  if(inRack&&!rack.patterns[id]?.length){$('#audio-status').textContent=t('Coche des cases pour les écouter');return;}
  if(playing||starting)stop();
  const run=previewed={id};
  document.querySelectorAll(`[data-preview="${CSS.escape(id)}"]`).forEach(b=>{b.setAttribute('aria-pressed','true');b.textContent=`■ ${t('Écouter')}`;});
  try{await audio();}catch(e){$('#audio-status').textContent=e.message;stopPreview();return;}
  if(previewed!==run)return;
  const known=data.presets[0]?.patterns?.[id],demo=known?.length?known:i.kind==='tone'?[0,2,4,6,8,10,12,14]:[0,4,8,12],melody=[0,3,7,12,7,3];
  let at=0,count=0,time=context.currentTime+lead;
  const next=()=>{
    while(at<16&&time<context.currentTime+.1){
      if((inRack?rack.patterns[id]:demo).includes(at))trigger(i,Math.max(time,context.currentTime),inRack?stepFrequency(i,at):i.kind==='tone'?clamp(i.frequency,30,4000,220)*Math.pow(2,melody[count++%melody.length]/12):undefined);
      at++;time+=60/tempo()/4;
    }
    if(at>=16&&context.currentTime>=time)stopPreview();
  };
  next();run.timer=setInterval(next,25);
}
function renderCatalog(){
  $('#widget-catalog').innerHTML=data.instruments.map(i=>`<div class="catalog-row"><button class="catalog-item" style="--track:${safeColor(i.color)}" data-add="${esc(i.id)}" ${rack.selected.has(i.id)?'disabled':''}><span>${esc(i.name)}</span><small>${rack.selected.has(i.id)?t('Déjà ajouté'):i.kind==='tone'?t('Clavier ＋'):t('Percussion ＋')}</small></button>${previewButton(i)}</div>`).join('');
}
function renderRack(){
  $('#rack').innerHTML=rack.widgets.map(i=>`<article class="music-widget ${rack.muted.has(i.id)?'is-muted':''}" data-widget="${esc(i.id)}" style="--track:${safeColor(i.color)}" aria-label="${esc(t('Widget {0}',i.name))}">
    <header class="widget-header"><h2>${esc(i.name)}</h2>${votes?.button(i.voteId??`depart/${i.id}`)??''}<button class="icon-button" data-remove="${esc(i.id)}" aria-label="${esc(t('Retirer {0}',i.name))}">×</button></header>
    ${i.kind==='tone'?`<div class="widget-keyboard" role="group" aria-label="${esc(t('Clavier {0}',i.name))}">${notes.map((n,index)=>`<button class="piano-key" data-note="${index}" aria-pressed="${chosenNote(i.id)===index}" aria-label="${esc(t('{0}, {1}, touche {2}',i.name,noteNames[index],keyNames[index]))}">${noteNames[index]}</button>`).join('')}</div>`:`<button class="widget-pad" data-hit="true" aria-label="${esc(t('Jouer {0}',i.name))}">${esc(t('Jouer'))}</button>`}
    <div class="widget-steps" role="group" aria-label="${esc(t('Séquenceur {0}, 16 pas',i.name))}">${Array.from({length:16},(_,s)=>stepButton(i,s)).join('')}</div>
    <div class="widget-actions">${previewButton(i)}<button class="preview-button" data-random="true" aria-label="${esc(t('Random : {0}',i.name))}">Random</button><button class="plain-button" data-mute="true" aria-pressed="${rack.muted.has(i.id)}" aria-label="${esc(t('Couper {0}',i.name))}">${rack.muted.has(i.id)?t('Son coupé'):t('Son activé')}</button><button class="plain-button" data-clear="true" aria-label="${esc(t('Effacer les pas de {0}',i.name))}">${esc(t('Effacer'))}</button></div>
  </article>`).join('');
  const empty=rack.widgets.length===0;
  $('#empty-rack').hidden=!empty;
  $('#studio-controls').hidden=empty;
  if(empty)stop();
  renderCatalog();
}
function loadPreset(p){
  if(!p||typeof p!=='object')return;
  rack.loadPatterns(p.patterns,p.notes);
  $('#tempo').value=clamp(p.tempo,40,220,112);
  for(const [id,min,max,def]of [['cutoff',150,12000,8000],['delay',0,70,20],['drive',0,80,0]])$('#'+id).value=clamp(p.effects?.[id],min,max,def);
  $('#preset-name').value=p.id==='local'?String(p.name||''):'';
  effects();renderRack();persist();
}
function curve(amount){if(!amount)return null;const n=2048,out=new Float32Array(n),k=amount*4;for(let i=0;i<n;i++){const x=i*2/(n-1)-1;out[i]=(1+k)*x/(1+k*Math.abs(x));}return out;}
function effects(){const cutoff=+$('#cutoff').value,d=+$('#delay').value,dist=+$('#drive').value;$('#cutoff-value').textContent=`${Math.round(cutoff).toLocaleString(language)} Hz`;$('#delay-value').textContent=`${d} %`;$('#drive-value').textContent=`${dist} %`;if(context){filter.frequency.setTargetAtTime(cutoff,context.currentTime,.02);wet.gain.setTargetAtTime(d/100*.6,context.currentTime,.02);feedback.gain.setTargetAtTime(d/100*.55,context.currentTime,.02);echo.delayTime.setTargetAtTime(60/tempo()*.75,context.currentTime,.05);drive.curve=curve(dist);master.gain.setTargetAtTime(+$('#volume').value/100*.65,context.currentTime,.02);}}
// Some outputs swallow the first moments of sound after waking up.
let lead=.06;
async function audio(){lead=context?.state==='running'?.06:.3;if(!context){const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)throw Error(t('Ce navigateur ne prend pas en charge Web Audio.'));context=new Ctx();master=context.createGain();filter=context.createBiquadFilter();filter.type='lowpass';drive=context.createWaveShaper();drive.oversample='2x';compressor=context.createDynamicsCompressor();compressor.threshold.value=-14;compressor.ratio.value=8;echo=context.createDelay(2);feedback=context.createGain();wet=context.createGain();analyser=context.createAnalyser();analyser.fftSize=256;filter.connect(drive);drive.connect(compressor);drive.connect(echo);echo.connect(feedback);feedback.connect(echo);echo.connect(wet);wet.connect(compressor);compressor.connect(master);master.connect(analyser);analyser.connect(context.destination);noiseBuffer=context.createBuffer(1,context.sampleRate,context.sampleRate);const a=noiseBuffer.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;effects();meter();}if(context.state!=='running')await context.resume();$('#audio-status').textContent=t('Son activé');return context;}
// Low notes need more level than high ones, or the kick hides them.
function peak(kind,frequency){return kind==='kick'?.5:kind==='hat'?.15:kind==='tone'&&frequency<140?.55:.23;}
function trigger(instrument,time,frequency){if(!context||!instrument)return;const kind=instrument.kind,decay=clamp(instrument.decay,.02,1.5,.2),amp=context.createGain();amp.gain.setValueAtTime(.0001,time);const attack=clamp(instrument.attack,.005,Math.min(.3,decay*.6),.005);amp.gain.exponentialRampToValueAtTime(peak(kind,frequency||instrument.frequency),time+attack);amp.gain.exponentialRampToValueAtTime(.0001,time+decay);amp.connect(filter);const nodes=[amp];if(kind==='snare'||kind==='hat'){const src=context.createBufferSource();src.buffer=noiseBuffer;const highpass=context.createBiquadFilter();highpass.type='highpass';highpass.frequency.value=kind==='hat'?7000:1100;src.connect(highpass);highpass.connect(amp);src.start(time);src.stop(time+decay);nodes.push(src,highpass);}else{const osc=context.createOscillator();osc.type=kind==='kick'?'sine':['sine','square','sawtooth','triangle'].includes(instrument.wave)?instrument.wave:'triangle';const f=clamp(frequency||instrument.frequency,30,4000,220);osc.frequency.setValueAtTime(f,time);if(kind==='kick')osc.frequency.exponentialRampToValueAtTime(38,time+decay*.8);if(instrument.vibrato>0){const lfo=context.createOscillator(),depth=context.createGain();lfo.frequency.value=5.5;depth.gain.value=clamp(instrument.vibrato,0,40);lfo.connect(depth);depth.connect(osc.detune);lfo.start(time);lfo.stop(time+decay+.02);nodes.push(lfo,depth);}osc.connect(amp);osc.start(time);osc.stop(time+decay+.02);nodes.push(osc);}setTimeout(()=>nodes.forEach(n=>n.disconnect()),Math.max(0,(time-context.currentTime+decay+.08)*1000));}
function schedule(){while(playing&&nextTime<context.currentTime+.1){const at=step;for(const i of rack.audible){if(rack.patterns[i.id]?.includes(at))trigger(i,nextTime,stepFrequency(i,at));}const wait=Math.max(0,(nextTime-context.currentTime)*1000);scheduled.push(setTimeout(()=>{if(!playing)return;document.querySelectorAll('.step.current').forEach(b=>b.classList.remove('current'));document.querySelectorAll(`[data-step="${at}"]`).forEach(b=>b.classList.add('current'));},wait));if(scheduled.length>24)scheduled=scheduled.slice(-16);nextTime+=60/tempo()/4;step=(step+1)%16;}}
function stop(){playGeneration++;playing=false;starting=false;clearInterval(timer);scheduled.forEach(clearTimeout);scheduled=[];$('#play').textContent=t('▶ Jouer');$('#play').setAttribute('aria-pressed','false');document.querySelectorAll('.step.current').forEach(b=>b.classList.remove('current'));}
function meter(){if(!context||context.state==='closed')return;const a=new Uint8Array(analyser.frequencyBinCount);analyser.getByteFrequencyData(a);const mean=a.reduce((sum,n)=>sum+n,0)/a.length;$('#level').style.height=Math.min(100,mean*1.4)+'%';requestAnimationFrame(meter);}
async function play(){try{if(playing||starting){stop();return;}if(!rack.widgets.length)return;stopPreview();starting=true;const generation=++playGeneration;await audio();if(generation!==playGeneration||!rack.widgets.length)return;starting=false;playing=true;step=0;nextTime=context.currentTime+lead;schedule();timer=setInterval(schedule,25);$('#play').textContent=t('■ Arrêter');$('#play').setAttribute('aria-pressed','true');}catch(e){$('#audio-status').textContent=e.message;stop();}}
async function perform(id,index,button){try{await audio();if(!rack.selected.has(id)||rack.muted.has(id))return;const i=rack.catalog.find(i=>i.id===id);trigger(i,context.currentTime+.005,index===undefined?undefined:noteFrequency(i,index));button?.classList.add('active');setTimeout(()=>button?.classList.remove('active'),150);}catch(e){$('#audio-status').textContent=e.message;}}

$('#add-widget').onclick=()=>{renderCatalog();picker.showModal();};
$('#close-picker').onclick=()=>picker.close();
picker.addEventListener('click',e=>{if(e.target===picker){const r=picker.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)picker.close();}});
$('#widget-catalog').onclick=e=>{const heard=e.target.closest('[data-preview]');if(heard){preview(heard.dataset.preview);return;}const b=e.target.closest('[data-add]');if(!b||!rack.add(b.dataset.add))return;activeWidget=b.dataset.add;renderRack();persist();picker.close();$('#audio-status').textContent=t('{0} ajouté',rack.catalog.find(i=>i.id===activeWidget).name);$('#add-widget').focus();};
$('#rack').onclick=e=>{
  const button=e.target.closest('button'),card=button?.closest('[data-widget]');if(!card)return;
  const id=card.dataset.widget;activeWidget=id;
  if(button.hasAttribute('data-preview')){preview(id,true);return;}
  if(button.hasAttribute('data-remove')){if(previewed?.id===id)stopPreview();rack.remove(id);renderRack();persist();$('#add-widget').focus();return;}
  if(button.hasAttribute('data-step')){const s=+button.dataset.step;rack.toggle(id,s,chosenNote(id));renderSteps(id);persist();return;}
  if(button.hasAttribute('data-random')){rack.randomize(id);renderSteps(id);persist();return;}
  if(button.hasAttribute('data-mute')){if(rack.muted.has(id))rack.muted.delete(id);else rack.muted.add(id);card.classList.toggle('is-muted',rack.muted.has(id));button.setAttribute('aria-pressed',String(rack.muted.has(id)));button.textContent=rack.muted.has(id)?t('Son coupé'):t('Son activé');persist();return;}
  if(button.hasAttribute('data-clear')){rack.clear(id);renderSteps(id);persist();return;}
  if(button.hasAttribute('data-hit'))perform(id,undefined,button);
  if(button.hasAttribute('data-note')){chooseNote(id,+button.dataset.note);perform(id,+button.dataset.note,button);}
};
$('#rack').addEventListener('focusin',e=>{const card=e.target.closest('[data-widget]');if(card)activeWidget=card.dataset.widget;});
$('#play').onclick=play;
for(const id of ['cutoff','delay','drive','volume'])$('#'+id).oninput=()=>{effects();persist();};
$('#tempo').onchange=()=>{$('#tempo').value=tempo();effects();persist();};
$('#preset-name').oninput=persist;
$('#preset').onchange=()=>loadPreset([...data.presets,...savedPresets()].find(p=>p.id===$('#preset').value));
$('#randomize').onclick=()=>{for(const i of rack.widgets)rack.randomize(i.id);renderRack();persist();};
$('#save-preset').onclick=()=>{const p={...snapshot(),id:`local-${Date.now()}`};store('synth.saved',[...savedPresets(),p].slice(-20));presets();$('#preset').value=p.id;persist();$('#audio-status').textContent=t('Preset conservé dans ce navigateur');};
window.addEventListener('keydown',e=>{if(!rack||e.repeat||e.ctrlKey||e.metaKey||e.altKey||picker.open||e.target.closest('input,textarea,select,.language-picker'))return;const index=keyNames.indexOf(e.key.toUpperCase());if(index<0)return;const i=rack.widgets.find(i=>i.id===activeWidget&&i.kind==='tone')||rack.widgets.find(i=>i.kind==='tone');if(i){e.preventDefault();chooseNote(i.id,index);const card=[...document.querySelectorAll('[data-widget]')].find(el=>el.dataset.widget===i.id);perform(i.id,index,card?.querySelector(`[data-note="${index}"]`));}});
window.addEventListener('pagehide',()=>{stop();stopPreview();context?.close();});
try{
  data=await loadData();if(!data.instruments?.length||!data.presets?.length)throw Error();
  for (const item of [...data.instruments,...data.presets]) item.name=t(item.name);
  rack=new Rack(data.instruments);presets();
  if(data.nouveau){rack.add(data.nouveau);activeWidget=data.nouveau;loadPreset(data.presets[0]);rack.patterns[data.nouveau]=[0,4,8,12];rack.notes[data.nouveau]&&=({0:0,4:2,8:4,12:7});document.documentElement.classList.add('apercu');}else restoreSession();
contributionContext('Ajouter un instrument jouable au catalogue du studio, à partir d’une demande libre, même très courte.');
  $('#add-widget').disabled=false;
  votes=initVotes('synth-lab',{data:{...data,instruments:data.instruments.filter(i=>!i.voteId)},contributions:data.contributions},{t,open:({source},test)=>{
    const id=source.instrument?source.slug:source.id;
    if(!source.kind&&!source.instrument)return false;
    if(!test){rack.add(id);activeWidget=id;renderRack();persist();}
    return true;
  }});
  renderRack();
}catch{$('#audio-status').textContent=t('Le studio est indisponible. Recharge la page.');}
