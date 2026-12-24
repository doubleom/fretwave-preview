// MIDI tuning, string 1 first. A location ID uniquely identifies a string and fret.
const strings = [64,59,55,50,45,40];
const neck = strings.flatMap((open,row) => Array.from({length:23}, (_,fret) =>
  ({row,fret,id:row*23+fret,midi:open+fret})));
const chords = {
  Major:[0,4,7], Minor:[0,3,7], 'Dominant 7':[0,4,7,10],
  'Major 7':[0,4,7,11], 'Minor 7':[0,3,7,10],
  Diminished:[0,3,6], Augmented:[0,4,8]
};
const forms = {
  C:['x32010','x3101x','xx201x','xx101x'],
  A:['x02220','x02210','xxx220','xxx210'],
  G:['320003','310033','x200xx','x100xx'],
  E:['022100','022000','xxx100','xxx000'],
  D:['xx0232','xx0231','xxx232','xxx231']
};
const natural = [0,2,4,5,7,9,11];
const degree = (d,aug=false) => aug && d===8 ? '♯5' :
  ['1','♭2','2','♭3','3','4','♭5','5','♭6','6','♭7','7'][d];
const rootName = (k,minor) => minor && k===1 ? 'C♯' : minor && k===8 ? 'G♯' : keys[k];
// Spell by musical degree, not just pitch class: e.g. Lydian ♯4 vs diminished ♭5.
function spellNote(tonic,k,d,label) {
  const letters='CDEFGAB';
  const i=(letters.indexOf(tonic[0])+Number(label.at(-1))-1)%7;
  const diff=(k+d-natural[i]+18)%12-6;
  return letters[i]+(diff<0?'♭':'♯').repeat(Math.abs(diff));
}
function noteName(k,d,minor,aug=false) {
  return spellNote(rootName(k,minor),k,d,degree(d,aug));
}
const modalScales = {
  Ionian:     {steps:[0,2,4,5,7,9,11], labels:['1','2','3','4','5','6','7'], parent:0, characteristic:11, character:'Natural seventh', chords:[[0,'maj7'],[5,'maj7']]},
  Dorian:     {steps:[0,2,3,5,7,9,10], labels:['1','2','♭3','4','5','6','♭7'], parent:10, characteristic:9, character:'Major sixth', chords:[[0,'m7'],[5,'7']]},
  Phrygian:   {steps:[0,1,3,5,7,8,10], labels:['1','♭2','♭3','4','5','♭6','♭7'], parent:8, characteristic:1, character:'Minor second', chords:[[0,'m7'],[1,'maj7']]},
  Lydian:     {steps:[0,2,4,6,7,9,11], labels:['1','2','3','♯4','5','6','7'], parent:7, characteristic:6, character:'Raised fourth', chords:[[0,'maj7'],[2,'7']]},
  Mixolydian: {steps:[0,2,4,5,7,9,10], labels:['1','2','3','4','5','6','♭7'], parent:5, characteristic:10, character:'Minor seventh', chords:[[0,'7'],[10,'maj7']]},
  Aeolian:    {steps:[0,2,3,5,7,8,10], labels:['1','2','♭3','4','5','♭6','♭7'], parent:3, characteristic:8, character:'Minor sixth', chords:[[0,'m7'],[8,'maj7']]},
  Locrian:    {steps:[0,1,3,5,6,8,10], labels:['1','♭2','♭3','4','♭5','♭6','♭7'], parent:1, characteristic:6, character:'Diminished fifth', chords:[[0,'m7♭5'],[1,'maj7']]}
};
function scaleDegree(title,d) {
  const modal=modalScales[title];
  return modal ? modal.labels[modal.steps.indexOf(d)] : degree(d);
}
function scaleNoteName(k,d,title,tonic=rootName(k,scales[title].includes(3))) {
  return spellNote(tonic,k,d,scaleDegree(title,d));
}
function modeSummary(k,title,comparison) {
  const mode=modalScales[title];
  if (!mode) return null;
  const tonic=rootName(k,mode.steps.includes(3));
  const name=(d,t=title)=>scaleNoteName(k,d,t,tonic);
  const compared=comparison && scales[comparison];
  const added=compared?mode.steps.filter(d=>!compared.includes(d)):[];
  const removed=compared?compared.filter(d=>!mode.steps.includes(d)):[];
  return {tonic,notes:mode.steps.map(d=>name(d)),parent:name(mode.parent),characteristic:name(mode.characteristic),
    characteristicDegree:scaleDegree(title,mode.characteristic),character:mode.character,
    chords:mode.chords.map(([d,quality])=>name(d)+quality),
    added,removed,addedNames:added.map(d=>name(d)),removedNames:removed.map(d=>name(d,comparison))};
}

// Play consecutive degrees, two on each string, starting on low E.
function boxes(k,minor) {
  const steps = minor ? [0,3,5,7,10] : [0,2,4,7,9];
  return steps.map((_,i) => {
    const ids = new Set();
    for (let n=0;n<12;n++) {
      const row = 5-Math.floor(n/2);
      const pitch = k+steps[(i+n)%5]+12*Math.floor((i+n)/5);
      for (let f=(pitch-strings[row]+60)%12;f<=22;f+=12) ids.add(row*23+f);
    }
    return ids;
  });
}

function voicing(k,shape,minor,partial) {
  const mask = forms[shape][Number(minor)+2*Number(partial)];
  const shift = (k-({C:0,A:9,G:7,E:4,D:2})[shape]+12)%12;
  return [...mask].reverse().map(f => f==='x' ? null : Number(f)+shift);
}

// Split an ascending route into at most two four-fret hand positions.
// A shift must be signalled at the boundary, including in reverse playback.
function fingering(path) {
  function hands(group) {
    const frets = group.map(p=>p.fret);
    const low = Math.max(1,Math.max(...frets)-3);
    const high = Math.min(19,...frets);
    return Array.from({length:Math.max(0,high-low+1)},(_,i)=>low+i);
  }
  let best;
  for (let cut=2;cut<=path.length-2;cut++) {
    for (const a of hands(path.slice(0,cut))) for (const b of hands(path.slice(cut))) {
      if (Math.abs(a-b)>3) continue;
      const notes = path.map((p,i)=>{
        const hand = i<cut?a:b;
        return {...p,hand,finger:p.fret-hand+1};
      });
      let score = 10*Math.abs(a-b);
      for (let i=1;i<notes.length;i++) {
        const p=notes[i-1], q=notes[i];
        score += Math.abs(q.fret-p.fret)+(p.finger===q.finger?2:0);
      }
      if (!best || score<best.score) best={notes,score};
    }
  }
  return best;
}

function patterns(k,type,octaves) {
  const offsets = [...chords[type]];
  if (octaves===2) offsets.push(...chords[type].map(d=>12+d));
  offsets.push(12*octaves);
  const routes=[];
  for (const start of neck.filter(p=>p.fret && p.midi%12===k)) {
    const options=[];
    function extend(path) {
      if (path.length===offsets.length) {
        const result=fingering(path);
        if (result) options.push(result);
        return;
      }
      const prev=path.at(-1);
      for (const row of [prev.row,prev.row-1]) {
        const fret=start.midi+offsets[path.length]-strings[row];
        if (fret>=1 && fret<=22 && Math.abs(fret-prev.fret)<=4)
          extend([...path,neck[row*23+fret]]);
      }
    }
    extend([start]);
    options.sort((a,b)=>a.score-b.score);
    // Keep compact alternatives with different fret spans for symmetric triads.
    // Other chords already offer multiple starting or ending strings.
    const seen=new Set();
    for (const {notes} of options) {
      const frets=notes.map(p=>p.fret);
      const region=type==='Augmented' && octaves===2
        ? [Math.min(...frets),Math.max(...frets)].join('-') : notes.at(-1).row;
      if (!seen.has(region)) routes.push(notes);
      seen.add(region);
    }
  }
  return routes.sort((a,b)=>a[0].fret-b[0].fret);
}

function ordered(notes,direction) {
  if (direction==='Down') return [...notes].reverse();
  if (direction==='Up & down') return notes.concat(notes.slice(0,-1).reverse());
  return notes;
}
