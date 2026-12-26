const assert=require('assert'), fs=require('fs'), vm=require('vm');
const source=fs.readFileSync(require('path').join(__dirname,'../assets/anzupop-status-v1.js'),'utf8');
const shared=new Map();
function createPage(pathname='/'){
  class El{
    constructor(tag){this.tagName=tag.toUpperCase();this.dataset={};this.children=[];this.attrs={};this.handlers={};this.hidden=false;this.className='';this.textContent='';this.isConnected=true;}
    get classList(){return {contains:c=>this.className.split(' ').includes(c),add:c=>{if(!this.className.split(' ').includes(c))this.className+=' '+c;}}}
    append(...children){for(const c of children){if(typeof c==='object'){c.parentElement=this;this.children.push(c)}}}
    insertBefore(child,before){child.parentElement=this;const i=this.children.indexOf(before);this.children.splice(i<0?this.children.length:i,0,child)}
    remove(){if(this.parentElement){const i=this.parentElement.children.indexOf(this);if(i>=0)this.parentElement.children.splice(i,1);}this.isConnected=false;this.parentElement=null;}
    get previousElementSibling(){return this.parentElement?.children[this.parentElement.children.indexOf(this)-1]}
    setAttribute(k,v){this.attrs[k]=v;}
    addEventListener(k,f){(this.handlers[k]??=[]).push(f)}
    click(){for(const f of this.handlers.click??[])f({});}
    focus(){}
    querySelectorAll(s){
      if(s==='h4 a'){const all=this.querySelectorAll('h4');return all.flatMap(x=>x.querySelectorAll('a'))}
      const attr=s.match(/^\[data-([a-z-]+)="([^"]+)"\]$/);
      const key=attr?.[1].replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
      const test=el=>s.startsWith('.')?el.className.split(' ').includes(s.slice(1)):attr?el.dataset[key]===attr[2]:el.tagName.toLowerCase()===s;
      const all=[];for(const c of this.children){if(test(c))all.push(c);all.push(...c.querySelectorAll(s))}return all;
    }
    querySelector(s){return this.querySelectorAll(s)[0]??null;}
  }
  const root=new El('main'), controls=new El('div');root.append(controls);
  const slugs=['www-anzupop-com','hiyo-anzupop-com','axonhub-tailscale-funnel','multica-agents','multica-iebgener','mamba-slurm-api'];
  const build=()=>{const section=new El('section');for(const slug of slugs){const card=new El('article');card.className='up';const heading=new El('h4'), a=new El('a');a.href='https://status.anzupop.com/history/'+slug;heading.append(a);card.append(heading);section.append(card);}return section;};
  let section=pathname==='/'?build():null;if(section)root.append(section);
  const timers=[], observers=[];
  const env={URL,console,location:{href:'https://status.anzupop.com'+pathname,pathname},window:{addEventListener:()=>{}},sessionStorage:{getItem:k=>shared.get(k)||null,setItem:(k,v)=>shared.set(k,v)},document:{body:root,readyState:'complete',createElement:t=>new El(t),createTextNode:t=>t,querySelector:s=>s==='section.live-status'?section:null,querySelectorAll:s=>s.split(', ').flatMap(part=>part==='main [data-az-native-hidden]'?root.children.filter(c=>c.dataset.azNativeHidden):root.querySelectorAll(part.replace(/^main /,'')))},setTimeout:fn=>{timers.push(fn);return timers.length;},clearTimeout:()=>{},setInterval:()=>{},MutationObserver:class{constructor(fn){observers.push(fn)}observe(){}},fetch:async()=>({ok:true,json:async()=>[]})};
  vm.createContext(env);
  vm.runInContext(source,env);
  return {root,get section(){return section},async tick(){while(timers.length)await timers.shift()();},refresh(){observers.forEach(fn=>fn());},rerender(){const i=root.children.indexOf(section);section.isConnected=false;section=build();section.parentElement=root;root.children[i]=section;observers.forEach(fn=>fn());},navigate(path){env.location.pathname=path;env.location.href='https://status.anzupop.com'+path;if(section)section.remove();section=path==='/'?build():null;if(section)root.append(section);observers.forEach(fn=>fn());},duplicate(){vm.runInContext(source,env)},observers};
}
(async()=>{
const p=createPage();await p.tick();const tabs=p.root.querySelector('.az-project-tabs');
const mamba=tabs.querySelector('[data-project="mamba"]'), anz=tabs.querySelector('[data-project="anzupop"]');
const visible=page=>page.section.querySelectorAll('article').filter(c=>!c.hidden).map(c=>c.querySelector('h4 a').href.split('/').pop());
assert.deepStrictEqual(visible(p),['www-anzupop-com','hiyo-anzupop-com']);
mamba.click();assert.equal(mamba.attrs['aria-selected'],'true');assert.deepStrictEqual(visible(p),['multica-agents','multica-iebgener','mamba-slurm-api']);
p.refresh();await p.tick();assert.deepStrictEqual(visible(p),['multica-agents','multica-iebgener','mamba-slurm-api']);
p.rerender();await p.tick();assert.deepStrictEqual(visible(p),['multica-agents','multica-iebgener','mamba-slurm-api']);
p.duplicate();assert.equal(p.observers.length,1);
assert.equal(p.root.querySelectorAll('.az-project-tabs').length,1);
assert.equal(p.root.querySelectorAll('.az-freshness').length,1);
p.navigate('/incident/2');await p.tick();
assert.equal(p.root.querySelectorAll('.az-project-tabs').length,0);
assert.equal(p.root.querySelectorAll('.az-freshness').length,0);
p.navigate('/');await p.tick();assert.deepStrictEqual(visible(p),['multica-agents','multica-iebgener','mamba-slurm-api']);
assert.equal(p.root.querySelectorAll('.az-project-tabs').length,1);
assert.equal(p.root.querySelectorAll('.az-freshness').length,1);
p.navigate('/history/www-anzupop-com');await p.tick();
assert.equal(p.root.querySelectorAll('.az-project-tabs').length,0);
assert.equal(p.root.querySelectorAll('.az-freshness').length,0);
const incident=createPage('/incident/2');await incident.tick();
assert.equal(incident.root.querySelectorAll('.az-project-tabs').length,0);
assert.equal(incident.root.querySelectorAll('.az-freshness').length,0);
const fresh=createPage();await fresh.tick();assert.deepStrictEqual(visible(fresh),['multica-agents','multica-iebgener','mamba-slurm-api']);
fresh.root.querySelector('.az-project-tabs').querySelector('[data-project="anzupop"]').click();assert.deepStrictEqual(visible(fresh),['www-anzupop-com','hiyo-anzupop-com']);
assert.equal(fresh.section.querySelectorAll('article').find(c=>c.querySelector('h4 a').href.endsWith('hiyo-anzupop-com')).dataset.azKind,'hosts');
console.log('Tab regression PASS: click, observer refresh, section rerender, duplicate script init, full page reload, reverse switch, Hiyo host classification, incident/detail navigation and return');
})().catch(e=>{console.error(e);process.exitCode=1;});

// History commits are skipped when status remains unchanged; freshness uses actual workflow runs.
{
const {freshness,probeState,checkedTime,successfulRunTime}=require('../assets/anzupop-status-v1.js');
const now=Date.parse('2026-12-24T23:15:00Z');
const slugs=[...fs.readFileSync(require('path').join(__dirname,'../.upptimerc.yml'),'utf8').matchAll(/^\s+slug: ([a-z0-9-]+)$/gm)].map(m=>m[1]);
const records=new Map(slugs.map(s=>[s,{checked:now-24*60*60000,observedStatus:'up'}]));
const payload={workflow_runs:[{status:'completed',conclusion:'success',head_branch:'master',run_started_at:'2026-12-24T23:10:00Z'}]};
const run=successfulRunTime(payload);
assert.equal(run,now-5*60000);
assert.equal(freshness(records,slugs,now,run).state,'fresh'); // old history is expected
assert.equal(freshness(records,slugs,now+11*60000,run).state,'stale');
assert.equal(freshness(records,slugs,now,NaN).state,'unknown');
assert.equal(freshness(records,slugs,now,now+120000).state,'unknown');
assert.equal(freshness(records,['new-site'],now,run).state,'unknown');
assert.equal(freshness(records,slugs,now,run).total,15);
// Old summary or rendered cards must not turn a retired service into an active outage.
const retired=new Map(records);retired.set('axonhub-tailscale-funnel',{observedStatus:'down'});
assert.equal(freshness(retired,[...slugs,'axonhub-tailscale-funnel'],now,run).total,15);
assert.equal(freshness(retired,slugs,now,run).state,'fresh');
for(const key of ['conclusion','status','head_branch']){
const broken={workflow_runs:[{...payload.workflow_runs[0],[key]:'wrong'}]};assert(Number.isNaN(successfulRunTime(broken)));
}
assert(Number.isNaN(successfulRunTime({workflow_runs:[]})));
assert(Number.isNaN(successfulRunTime([])));
assert.equal(checkedTime("lastUpdated: 2026-12-24T23:15:00.000Z\n"),now);
assert.equal(probeState(now-900000,now),'fresh');assert.equal(probeState(now-900001,now),'stale');
console.log('Freshness regression PASS: real run, unchanged history, missing/failed run, future, missing sites, expiry boundary');
}
