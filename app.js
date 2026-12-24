const keys = 'C D♭ D E♭ E F F♯ G A♭ A B♭ B'.split(' ');
const scales = {
  'Major': [0,2,4,5,7,9,11],
  'Natural minor': [0,2,3,5,7,8,10],
  'Major pentatonic': [0,2,4,7,9],
  'Minor pentatonic': [0,3,5,7,10],
  'Blues': [0,3,5,6,7,10],
  ...Object.fromEntries(Object.entries(modalScales).map(([title,mode])=>[title,mode.steps]))
};
const tuning = strings;
const $ = selector => document.querySelector(selector);
const ui = Object.fromEntries([...document.querySelectorAll('select,input')].map(x=>[x.id,x]));
const {key,scale,box,quality,shape,form,region,view,chordRoot,chord,range,route,direction,tempo} = ui;
const board = $('#board'), tones = $('#tones'), play = $('#play');
const statusMessage = $('#status');
const modes = document.querySelectorAll('.switch button');
const tabs = document.querySelectorAll('nav button');
let mode='Scale', showIntervals=false, sequence=[], action='', pathMode=false;
let routes=[], routeKey='';
function fill(control,labels,indexed=false) {
  control.replaceChildren(...labels.map((s,i)=>new Option(s,indexed?i:s)));
}
fill(key,keys,true);
fill(chordRoot,keys,true);
function group(control,label,values) {
  const g=document.createElement('optgroup');
  g.label=label;
  g.append(...values.map(value=>new Option(value,value)));
  control.append(g);
}
const modeNames=Object.keys(modalScales);
const essentials=Object.keys(scales).filter(name=>!modeNames.includes(name));
group(scale,'Essential scales',essentials);
group(scale,'Modes',modeNames);
ui.compare.append(new Option('None',''));
group(ui.compare,'Essential scales',essentials);
group(ui.compare,'Modes',modeNames);
fill(quality,['Major','Minor']);
fill(box,['All',1,2,3,4,5],true);
fill(shape,Object.keys(forms));
fill(form,['Full','Partial']);
fill(region,['Pentatonic','Diatonic','Shape only']);
fill(view,['Chord tones','Playing patterns']);
fill(chord,Object.keys(chords));
fill(range,['1 octave','2 octaves']);
fill(direction,['Up','Down','Up & down']);
key.value=9;
scale.value='Minor pentatonic';
quality.value=chord.value='Minor';

function settings() {
  const pos=mode==='Positions', cage=mode==='CAGED', arp=mode==='Arpeggios';
  pathMode=arp && view.selectedIndex===1;
  const overlay=arp || (mode==='Scale' && ui.overlay.checked);
  const showScale=mode==='Scale' || (arp && !pathMode && ui.backing.checked);
  const modal=showScale && !!modalScales[scale.value];
  const visibility={
    compare:mode==='Scale' && modal, characteristic:modal,
    key:!arp || ui.linked.checked || showScale, scale:showScale, quality:pos||cage,
    box:pos, shape:cage, form:cage, region:cage, view:arp, chordRoot:overlay && !ui.linked.checked,
    chord:overlay, range:pathMode, route:pathMode, direction:pathMode, overlay:mode==='Scale',
    linked:overlay, backing:arp&&!pathMode, connect:pos&&box.selectedIndex>0,
    relative:pos, fingers:pathMode, repeat:pathMode, tempo:pathMode
  };
  for (const [id,control] of Object.entries(ui)) control.parentElement.hidden=!visibility[id];
  tabs.forEach(t=>t.setAttribute('aria-pressed',t.textContent===mode));
  const k=Number(key.value);
  const minor=pos||cage ? quality.value==='Minor' : scales[scale.value].includes(3);
  const pent=pos || (cage && region.selectedIndex===0);
  const title=pos||cage ? (pent ? quality.value+' pentatonic' : minor?'Natural minor':'Major') : scale.value;
  const type=cage?quality.value:chord.value;
  const root=cage||ui.linked.checked?k:Number(chordRoot.value);
  const minorChord=chords[type].includes(3);
  for (let i=0;i<12;i++) {
    key.options[i].text=rootName(i,arp&&!showScale?minorChord:minor);
    chordRoot.options[i].text=rootName(i,minorChord);
  }
  return {k,minor,title,type,root,minorChord,pos,cage,arp,overlay,showScale};
}

function patternFor(root,type) {
  const id=[root,type,range.value].join('/');
  if (id!==routeKey) {
    routeKey=id;
    routes=patterns(root,type,range.selectedIndex+1);
    fill(route,routes.map(notes=>{
      const frets=notes.map(p=>p.fret);
      return 'S'+(notes[0].row+1)+' · '+notes[0].fret+' → S'+(notes.at(-1).row+1)+' · '+notes.at(-1).fret+
        ' ('+Math.min(...frets)+'–'+Math.max(...frets)+')';
    }),true);
  }
  return routes[route.selectedIndex];
}

function model() {
  const state=settings();
  const {k,minor,title,type,root,minorChord,pos,cage,arp,overlay,showScale}=state;
  const comparison=mode==='Scale' && modalScales[title] ? ui.compare.value : '';
  const modal=showScale ? modeSummary(k,title,comparison) : null;
  const steps=scales[title], chordSteps=chords[type];
  const chordTitle=rootName(root,minorChord)+' '+type;
  const scaleTitle=rootName(k,minor)+' '+title;
  const relative=(k+(minor?3:9))%12;
  let guide='', heading=scaleTitle, target, active, neighbours, frets;
  let path=[];
  if (pos) {
    const boxesHere=boxes(k,minor), n=box.selectedIndex;
    guide='Relative '+(minor?'major':'minor')+' · '+rootName(relative,!minor);
    if (n) {
      active=boxesHere[n-1];
      const other=(n-1+(minor?4:1))%5+1;
      guide+=' · Box '+n+' = relative box '+other;
      target=(k-4+steps[n-1]+12)%12;
      // Prefer a full pattern when a first-position major box crosses the nut.
      if (target===0 && !minor && n===1) target=12;
      if (ui.connect.checked) neighbours=new Set([...boxesHere[(n+3)%5],...boxesHere[n%5]]);
    }
    if (ui.relative.checked) guide+=' · ◆ relative root · same five pitches';
  } else if (cage) {
    frets=voicing(k,shape.value,minor,form.selectedIndex===1);
    target=Math.min(...frets.filter(f=>f!==null));
    heading=chordTitle+' · '+shape.value+' form';
    guide='Low → high · '+[...frets].reverse().map(f=>f??'×').join('  ')+' · '+form.value;
    if (region.selectedIndex!==2) guide+=' · '+title;
    if (!region.selectedIndex) {
      const index='EDCAG'.indexOf(shape.value);
      active=boxes(k,minor)[index];
      guide+=' · box '+(index+1);
    }
  } else if (arp) {
    heading=chordTitle;
    if (pathMode) {
      path=patternFor(root,type);
      target=Math.min(...path.map(p=>p.fret));
      guide='String '+(path[0].row+1)+' · Fret '+path[0].fret+' root';
      if (ui.fingers.checked) guide+=' · 1 index · 2 middle · 3 ring · 4 little';
      if (path[0].hand!==path.at(-1).hand) guide+=' · ↔ shift hand';
    }
  }
  if (overlay && showScale) guide=scaleTitle+' with '+chordTitle+' · chord degrees on coloured chord tones';
  const pattern=ordered(path,direction.value);
  const markers=neck.map(p=>{
    const d=(p.midi-k)%12, c=(p.midi-root)%12;
    const inScale=steps.includes(d);
    const comparisonOnly=!!modal?.removed.includes(d);
    const changed=!!modal?.added.includes(d);
    const characteristic=!!modal && ui.characteristic.checked && d===modalScales[title].characteristic;
    const inShape=cage && frets[p.row]===p.fret;
    const point=path.find(q=>q.id===p.id);
    const isChord=cage ? inShape : pathMode ? !!point : overlay && chordSteps.includes(c);
    const inRegion=cage && region.selectedIndex!==2 && p.fret>=Math.max(0,target-2) && p.fret<=target+4 && (!active || active.has(p.id));
    const primary=!active || active.has(p.id);
    const neighbour=neighbours?.has(p.id);
    if (!isChord && !comparisonOnly && !(inScale && (showScale || inRegion || (pos&&(primary||neighbour))))) return null;
    const offset=isChord?c:d;
    const aug=isChord && type==='Augmented';
    const label=isChord?degree(c,aug):scaleDegree(comparisonOnly?comparison:title,d);
    const name=isChord?noteName(root,c,minorChord,aug):scaleNoteName(k,d,comparisonOnly?comparison:title,rootName(k,minor));
    const relativeRoot=pos && ui.relative.checked && p.midi%12===relative;
    const shift=point && path.some((q,i)=>i && q.hand!==path[i-1].hand &&
      (point.id===q.id || point.id===path[i-1].id));
    const tags=[
      offset===0 && (isChord || !overlay)?'root':'', isChord?'chord degree'+label.at(-1):'',
      isChord && showScale && !inScale?'outside':'',
      neighbour?(primary?'shared':'adjacent'):'', relativeRoot?'relative':'',
      overlay && showScale && !d?'tonic':'', shift?'shift':'',
      characteristic?'characteristic':'', changed?'mode-added':'', comparisonOnly?'mode-reference':''
    ].filter(Boolean);
    const extra=[isChord?'chord':'',offset===0?'root':'',relativeRoot?'relative root':'',
      neighbour?(primary?'shared':'adjacent'):'',point?'finger '+point.finger:'',
      shift?'hand shift':'',isChord&&showScale?inScale?'scale degree '+spoken(scaleDegree(title,d)):'outside scale':'',
      characteristic?'characteristic mode note':'',changed?'only in selected mode':'',comparisonOnly?'only in comparison scale':''].filter(Boolean);
    return {...p,name,label,chordBadge:isChord?(c===0?'R':label):null,tags:tags.join(' '),extra:extra.join(', '),
      finger:point&&ui.fingers.checked?point.finger:null};
  });
  if (arp) sequence=pathMode?pattern:[...chordSteps,12].map(d=>({midi:48+root+d}));
  else if (cage) sequence=markers.filter(m=>m?.tags.includes('chord')).reverse();
  else if (pos && active) sequence=markers.filter(m=>m && active.has(m.id) &&
    m.midi>=40+target && m.midi<=40+target+27 && m.fret>=target-1 && m.fret<=target+3).reverse();
  else sequence=[...steps,12].map(d=>({midi:48+k+d}));
  action=arp?'Play arpeggio':cage?'Play shape':pos&&active?'Play box':'Play scale';
  return {...state,heading,guide,markers,target,frets,steps,chordSteps,modal,comparison};
}
let audio, timer, voice;
function silence() {
  if (!voice) return;
  const now = audio.currentTime;
  voice.gain.gain.cancelScheduledValues(now);
  voice.gain.gain.setTargetAtTime(0, now, .004);
  voice.oscillator.stop(now + .025);
  voice = null;
}

function audioError() {
  stop();
  statusMessage.textContent = 'Audio unavailable. Check browser sound permissions and try again.';
}

function sound(midi) {
  statusMessage.textContent = '';
  try {
    const Context = window.AudioContext || window.webkitAudioContext;
    audio ??= new Context();
    if (audio.state !== 'running') audio.resume().catch(audioError);
    silence();
    startTone(midi);
    return true;
  } catch {
    audioError();
    return false;
  }
}

function startTone(midi) {
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  const now = audio.currentTime;
  oscillator.type = 'triangle';
  oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
  gain.gain.setValueAtTime(0,now);
  gain.gain.linearRampToValueAtTime(.24,now + .01);
  gain.gain.exponentialRampToValueAtTime(.0001,now + .8);
  oscillator.connect(gain).connect(audio.destination);
  voice = { oscillator, gain };
  oscillator.onended = () => {
    if (voice?.oscillator === oscillator) voice = null;
    oscillator.disconnect();
    gain.disconnect();
  };
  oscillator.start();
  oscillator.stop(now + .81);
}

function stop() {
  clearTimeout(timer);
  timer=null;
  silence();
  play.textContent='▶︎ '+action;
  statusMessage.textContent='';
  board.querySelectorAll('.sounding').forEach(b=>b.classList.remove('sounding'));
}
play.onclick=()=>{
  if (timer) return stop();
  let i=0;
  function beat() {
    if (i===sequence.length) {
      if (!pathMode || !ui.repeat.checked) return stop();
      i=sequence[0].id===sequence.at(-1).id?1:0;
    }
    const note=sequence[i++];
    if (!note) return stop();
    if (!sound(note.midi)) return;
    board.querySelectorAll('.sounding').forEach(b=>b.classList.remove('sounding'));
    const selector=note.id===undefined?'[data-midi="'+note.midi+'"]':'[data-id="'+note.id+'"]';
    const sounding=board.querySelectorAll(selector);
    sounding.forEach(b=>b.classList.add('sounding'));
    if (note.id!==undefined) reveal(note.fret);
    if (pathMode) {
      const shift=i>1 && sequence[i-2].hand!==note.hand;
      statusMessage.textContent='Step '+i+' / '+sequence.length+' · String '+(note.row+1)+' · Fret '+note.fret+
        (shift?' · Shift to fret '+note.hand:'');
    }
    timer=setTimeout(beat,pathMode?60000/Number(tempo.value):430);
  }
  play.textContent='■ Stop';
  beat();
};

function reveal(fret,align=false) {
  const scroller=$('.scroll');
  const cell=board.querySelectorAll('.cell')[fret];
  const rect=cell.getBoundingClientRect(), frame=scroller.getBoundingClientRect();
  if (align || rect.left<frame.left+34) {
    const margin=align && frame.width>360 ? rect.width : 0;
    scroller.scrollLeft+=rect.left-frame.left-36-margin;
  }
  else if (rect.right>frame.right-4) scroller.scrollLeft+=rect.right-frame.right+8;
}

function element(tag,cls,text='') {
  const el=document.createElement(tag);
  el.className=cls;
  el.textContent=text;
  return el;
}

function renderBoard({markers,frets,target}) {
  const grid=document.createDocumentFragment();
  grid.append(element('div',''));
  for (let f=0;f<=22;f++) grid.append(element('div','number',f));
  for (const {row,id,fret} of neck) {
    if (!fret) {
      const label=element('div','string',keys[tuning[row]%12]+(frets?.[row]===null?' ×':''));
      label.setAttribute('aria-hidden','true');
      grid.append(label);
    }
    const cell=element('div',fret?'cell':'cell open');
    cell.style.setProperty('--weight',(1+row*.45)+'px');
    if (fret===12?[1,3].includes(row):row===2&&[3,5,7,9,15,17,19,21].includes(fret))
      cell.classList.add('inlay');
    const m=markers[id];
    if (m) {
      const note=element('button','pitch '+m.tags,showIntervals?m.label:m.name);
      Object.assign(note.dataset,{midi:m.midi,fret,id,degree:m.label});
      if (m.finger) note.dataset.finger=m.finger;
      else if (m.chordBadge && !showIntervals) note.dataset.badge=m.chordBadge;
      note.tabIndex=-1;
      note.setAttribute('aria-label',['String '+(row+1),'fret '+fret,spoken(m.name),'degree '+spoken(m.label),m.extra].join(', '));
      note.onclick=()=>{stop();sound(m.midi);};
      cell.append(note);
    }
    grid.append(cell);
  }
  board.replaceChildren(grid);
  const first=board.querySelector('button');
  first.tabIndex=0;
  if (target!==undefined) reveal(target,true);
}

function render() {
  stop();
  const state=model();
  const {heading,guide,steps,chordSteps,overlay,cage,pos,k,root,type,minor,minorChord,title,modal,comparison}=state;
  $('.bar h2').textContent=heading;
  $('#guide').textContent=guide;
  const info=$('#modeInfo');
  info.hidden=!modal;
  info.replaceChildren();
  if (modal) {
    const summary=element('p','', 'Parent major: '+modal.parent+' major · '+modal.character+' ('+
      modal.characteristicDegree+' · '+modal.characteristic+')');
    const harmony=element('p','', 'Try with: '+modal.chords.join(' · '));
    info.append(summary,element('p','','Notes: '+modal.notes.join(' · ')),harmony);
    if (comparison) info.append(element('p','comparison-summary', modal.tonic+' '+title+' vs '+modal.tonic+' '+comparison+
      ': '+ (modal.added.length||modal.removed.length ?
      'Only here: '+(modal.addedNames.join(', ')||'none')+' · Only in comparison: '+(modal.removedNames.join(', ')||'none') :
      'Same notes.')));
  }
  play.textContent='▶︎ '+action;
  renderBoard(state);
  const legend=$('.legend');
  const items=[['',overlay||cage?'R · Chord root':'Root'],['','Scale note']];
  if (overlay||cage) {
    const names={'♭3':'Minor third','3':'Major third','♭5':'Diminished fifth','5':'Perfect fifth','♯5':'Augmented fifth','♭7':'Minor seventh','7':'Major seventh'};
    for (const d of chordSteps.slice(1)) {
      const label=degree(d,type==='Augmented');
      items.push([{'3':'third','5':'fifth','7':'seventh'}[label.at(-1)],label+' · '+names[label]]);
    }
    if (overlay && state.showScale) items.push(['plain','★ / ring = scale root · dashed = outside scale']);
    if (!state.showScale && (!cage||region.selectedIndex===2)) items.splice(1,1);
  }
  if (modal && ui.characteristic.checked) items.push(['characteristic-key','Characteristic note']);
  if (modal?.added.length) items.push(['added-key','Only in selected mode']);
  if (modal?.removed.length) items.push(['reference-key','Only in comparison']);
  if (pos && box.selectedIndex && ui.connect.checked) items.push(['plain','Ring = shared · faded = neighbour']);
  legend.replaceChildren(...items.map(([cls,text])=>element('span',cls,text)),$('#help'));
  const useChord=overlay||cage;
  $('.formula h2').textContent=useChord?'Chord tones':'Scale tones';
  tones.replaceChildren();
  for (const d of useChord?chordSteps:steps) {
    const aug=useChord&&type==='Augmented';
    const label=useChord?degree(d,aug):scaleDegree(title,d);
    const tone=element('div','');
    const badge=element('span','pitch '+(!d?'root':useChord?'degree'+label.at(-1):''),
      useChord?noteName(root,d,minorChord,aug):scaleNoteName(k,d,title));
    tone.append(badge,label);
    tones.append(tone);
  }
}
function spoken(label) {
  return label.replaceAll('♭', ' flat ').replaceAll('♯', ' sharp ').trim();
}

// Keep a single tab stop. Move vertically to the closest available fret.
board.onfocusin = ({target}) => {
  board.querySelector('button[tabindex="0"]').tabIndex = -1;
  target.tabIndex = 0;
};
board.onkeydown = event => {
  const {target, key} = event;
  if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(key)) return;
  event.preventDefault();
  const fret = Number(target.dataset.fret);
  const open = Number(target.dataset.midi) - fret;
  const row = tuning.indexOf(open) + (key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0);
  const notes = [...board.querySelectorAll('button')].filter(note =>
    Number(note.dataset.midi) - Number(note.dataset.fret) === tuning[row]);
  if (!notes.length) return;
  const index = notes.indexOf(target);
  const distance = note => Math.abs(Number(note.dataset.fret) - fret);
  const next = {
    Home: notes[0], End: notes.at(-1),
    ArrowLeft: notes[index - 1], ArrowRight: notes[index + 1]
  };
  const destination = index < 0
    ? notes.reduce((a,b) => distance(a) <= distance(b) ? a : b)
    : next[key];
  destination?.focus();
  destination?.scrollIntoView({block:'nearest', inline:'nearest'});
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop();
});
tabs.forEach(tab=>tab.onclick=()=>{
  mode=tab.textContent;
  render();
});
for (const control of Object.values(ui)) {
  if (control===tempo || control===ui.repeat) continue;
  control.onchange=()=>{
    if (control===ui.linked && !control.checked) chordRoot.value=key.value;
    render();
  };
}
tempo.oninput=()=>{$('output').textContent=tempo.value+' BPM';};
modes.forEach((button,index) => button.onclick = () => {
  showIntervals = Boolean(index);
  modes.forEach(mode => mode.setAttribute('aria-pressed',mode === button));
  render();
});

const wave = document.querySelector('#wave');
for (let i = 0; i < 17; i++) {
  const path = document.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('d', 'M0 45 C90 ' + (45-i*8) + ' 90 ' + (45+i*8) + ' 180 45 S270 ' + (45+i*8) + ' 360 45');
  wave.append(path);
}
render();
