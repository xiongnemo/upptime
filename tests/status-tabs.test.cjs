const assert=require('assert'), fs=require('fs'), vm=require('vm');
const source=fs.readFileSync(require('path').join(__dirname,'../assets/anzupop-status-v1.js'),'utf8');
const shared=new Map();
function createPage(){
  class El{
    constructor(tag){this.tagName=tag.toUpperCase();this.dataset={};this.children=[];this.attrs={};this.handlers={};this.hidden=false;this.className='';this.textContent='';this.isConnected=true;}
    get classList(){return {contains:c=>this.className.split(' ').includes(c),add:c=>{if(!this.className.split(' ').includes(c))this.className+=' '+c;}}}
    append(...children){for(const c of children){if(typeof c==='object'){c.parentElement=this;this.children.push(c)}}}
    insertBefore(child,before){child.parentElement=this;const i=this.children.indexOf(before);this.children.splice(i<0?this.children.length:i,0,child)}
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
  const slugs=['www-anzupop-com','hiyo-anzupop-com','multica-agents','multica-iebgener','mamba-slurm-api'];
  const build=()=>{const section=new El('section');for(const slug of slugs){const card=new El('article');card.className='up';const heading=new El('h4'), a=new El('a');a.href='https://status.anzupop.com/history/'+slug;heading.append(a);card.append(heading);section.append(card);}return section;};
  let section=build();root.append(section);
  const timers=[], observers=[];
  const env={URL,console,location:{href:'https://status.anzupop.com/'},window:{},sessionStorage:{getItem:k=>shared.get(k)||null,setItem:(k,v)=>shared.set(k,v)},document:{body:root,readyState:'complete',createElement:t=>new El(t),createTextNode:t=>t,querySelector:s=>s==='section.live-status'?section:null},setTimeout:fn=>{timers.push(fn);return timers.length;},setInterval:()=>{},MutationObserver:class{constructor(fn){observers.push(fn)}observe(){}},fetch:async()=>({ok:true,json:async()=>[]})};
  vm.createContext(env);
  vm.runInContext(source,env);
  return {root,get section(){return section},async tick(){while(timers.length)await timers.shift()();},refresh(){observers.forEach(fn=>fn());},rerender(){const i=root.children.indexOf(section);section.isConnected=false;section=build();section.parentElement=root;root.children[i]=section;observers.forEach(fn=>fn());},duplicate(){vm.runInContext(source,env)},observers};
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
const fresh=createPage();await fresh.tick();assert.deepStrictEqual(visible(fresh),['multica-agents','multica-iebgener','mamba-slurm-api']);
fresh.root.querySelector('.az-project-tabs').querySelector('[data-project="anzupop"]').click();assert.deepStrictEqual(visible(fresh),['www-anzupop-com','hiyo-anzupop-com']);
assert.equal(fresh.section.querySelectorAll('article').find(c=>c.querySelector('h4 a').href.endsWith('hiyo-anzupop-com')).dataset.azKind,'hosts');
console.log('Tab regression PASS: click, observer refresh, section rerender, duplicate script init, full page reload, reverse switch, Hiyo host classification');
})().catch(e=>{console.error(e);process.exitCode=1;});

// All configured probes must be present, parseable and recent to display a live claim.
{
const {freshness,probeState,checkedTime}=require('../assets/anzupop-status-v1.js');
const now=Date.parse('2026-12-24T23:15:00Z'), slugs=["www-anzupop-com","blog-anzupop-com","techblog-anzupop-com","navidrome-anzupop-com","hiyo-anzupop-com","vless-anzupop-com","axonhub-tailscale-funnel","axonhub-cloudflared","sub2api-cloudflared","multica-agents","multica-iebgener","mamba-axonhub-public","mamba-axonhub","mamba2-axonhub","mamba-slurm-api","mamba2-slurm-api"];
const configured=[...fs.readFileSync(require('path').join(__dirname,'../.upptimerc.yml'),'utf8').matchAll(/^\s+slug: ([a-z0-9-]+)$/gm)].map(m=>m[1]);
assert.deepEqual(configured,slugs);
const fresh=new Map(slugs.map(s=>[s,{checked:now-5*60000,observedStatus:'up'}]));
assert.equal(freshness(fresh,slugs,now).state,'fresh');
assert.equal(freshness(fresh,slugs,now+11*60000).state,'stale');
assert.equal(freshness(fresh,['unlisted-new-probe'],now).state,'unknown');
assert.equal(freshness(new Map([...fresh,['unlisted-new-probe',{checked:now,observedStatus:'up'}]]),slugs,now).total,17);
const missing=new Map(fresh);missing.delete(slugs[0]);assert.equal(freshness(missing,slugs,now).unknown,1);assert.equal(freshness(missing,slugs,now).state,'unknown');
const future=new Map(fresh);future.set(slugs[1],{checked:now+120000,observedStatus:'up'});assert.equal(freshness(future,slugs,now).state,'unknown');
const invalid=new Map(fresh);invalid.set(slugs[2],{checked:now,observedStatus:null});assert.equal(freshness(invalid,slugs,now).state,'unknown');
missing.set(slugs[1],{checked:now-60*60000,observedStatus:'down'});assert.equal(freshness(missing,slugs,now).state,'stale');assert.equal(freshness(missing,slugs,now).unknown,1);
assert.equal(checkedTime("startTime: 2026-12-24T10:20:00Z\nlastUpdated: 2026-12-24T23:15:00.000Z\n"),now);
assert.equal(checkedTime("lastUpdated: '2026-12-24T23:15:00Z'\r\n"),now);
assert(Number.isNaN(checkedTime("startTime: 2026-12-24T23:15:00Z")));
assert.equal(probeState(now-900000,now),'fresh');assert.equal(probeState(now-900001,now),'stale');
console.log('Freshness regression PASS: complete coverage, missing and new sites, expired, future, malformed, exact boundaries');
}
