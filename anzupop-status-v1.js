/* Progressive enhancement: native Upptime cards and history routes remain available
 * even when the optional daily-history data cannot be loaded. */
(function () {
  "use strict";
  const repo = "https://raw.githubusercontent.com/xiongnemo/upptime/master/history/";
  const dayMs = 86400000;
  const span = 90;
  // Minimum configured coverage; keep in sync with .upptimerc.yml. New rendered sites are also included.
  const expectedSlugs = ["www-anzupop-com","blog-anzupop-com","techblog-anzupop-com","navidrome-anzupop-com","hiyo-anzupop-com","vless-anzupop-com","axonhub-cloudflared","sub2api-cloudflared","multica-agents","multica-iebgener","mamba-axonhub-public","mamba-axonhub","mamba2-axonhub","mamba-slurm-api","mamba2-slurm-api"];
  // Retired service history can remain in the repository or a cached summary.
  const retiredSlugs = new Set(["axonhub-tailscale-funnel"]);
  const freshnessLimit = 15*60000;
  function probeState(ms,now){return !Number.isFinite(ms)||ms>now+60000?"unknown":now-ms>freshnessLimit?"stale":"fresh";}
  // Uptime CI intentionally skips history commits when endpoint status is unchanged.
  // Therefore lastUpdated is NOT the last probe time; use the actual successful run.
  function successfulRunTime(payload){
    const run=payload?.workflow_runs?.[0];
    return run?.status==="completed"&&run?.conclusion==="success"&&run?.head_branch==="master"?Date.parse(run.run_started_at):NaN;
  }
  function freshness(records,slugs,now,runTime){
    const required=new Set([...expectedSlugs,...slugs,...(records?.keys()||[])].filter(slug=>!retiredSlugs.has(slug)));
    let unknown=0;
    for(const slug of required)if(!["up","down","degraded"].includes(records?.get(slug)?.observedStatus))unknown++;
    const runState=probeState(runTime,now);
    return {state:runState==="fresh"&&unknown?"unknown":runState,runState,unknown,total:required.size};
  }
  function checkedTime(text){const line=text.split(/\r?\n/).find(x=>x.startsWith("lastUpdated:"));return line?Date.parse(line.slice(12).trim().replace(/^['"]|['"]$/g,"")):NaN;}
  const formatTime=ms=>new Date(ms).toISOString().replace("T"," ").slice(0,19)+" UTC";
  const utcDay = ms => new Date(ms).toISOString().slice(0,10);
  function daysFor(site, started, now) {
    const first = Number.isFinite(started) ? utcDay(started) : null;
    const days = [];
    for (let back=span-1; back>=0; back--) {
      const day = utcDay(now-back*dayMs);
      let state="unknown", tip=day+" · No monitoring data";
      if (first && day>=first) {
        const minutes = Number(site.dailyMinutesDown && site.dailyMinutesDown[day] || 0);
        if (Number.isFinite(minutes) && minutes>=0) {
          state=minutes>=1440?"outage":minutes>0?"incident":"good";
          tip=day+" · "+(minutes>0?Math.min(1440,minutes)+" min recorded downtime":"No recorded downtime");
          if (back===0 && site.status==="down") {state="outage";tip=day+" · Latest recorded status: down";}
          else if (back===0 && site.status==="degraded") {state="incident";tip=day+" · Latest recorded status: degraded";}
        }
      }
      days.push({day,state,tip});
    }
    return days;
  }

  const mambaSlugs=new Set(["multica-agents","multica","multica-iebgener","mamba-axonhub-public","mamba-axonhub","mamba2-axonhub","mamba-slurm-api","mamba2-slurm-api"]);
  const hostSlugs=new Set(["hiyo-anzupop-com"]);
  function groupFor(slug){return {project:mambaSlugs.has(slug)?"mamba":"anzupop",kind:hostSlugs.has(slug)?"hosts":"web"};}
  const projects=[["anzupop","Anzupop"],["mamba","Mamba Optimization"]];
  const tabKey="az-status-active-project-v2";
  let activeProject="anzupop";
  function readProject(){try{const key=sessionStorage.getItem(tabKey);if(projects.some(p=>p[0]===key))activeProject=key;}catch(_){}return activeProject;}
  function isDashboardPath(path){return path==="/"||path==="/index.html";}
  function selectProject(key){if(!isDashboardPath(location.pathname))return;activeProject=key;try{sessionStorage.setItem(tabKey,key);}catch(_){}const current=document.querySelector("section.live-status");if(current)applyGroups(current,[...current.querySelectorAll("article")]);}
  function slugOf(card){
    const link=card.querySelector("h4 a");if(!link)return "";
    try{return new URL(link.href,location.href).pathname.split("/").filter(Boolean).pop()||"";}catch(_){return "";}
  }
  function applyGroups(section,cards){
    readProject();
    let tabs=section.parentElement.querySelector(".az-project-tabs");
    if(!tabs){
      tabs=make("div","az-project-tabs");
      tabs.setAttribute("role","tablist");tabs.setAttribute("aria-label","Infrastructure");
      for(const [key,label] of projects){
        const button=make("button","az-project-tab",label);button.type="button";button.dataset.project=key;
        button.id="az-tab-"+key;button.setAttribute("role","tab");button.setAttribute("aria-controls","az-services");
        button.addEventListener("click",()=>selectProject(key));
        button.addEventListener("keydown",event=>{
          if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
          event.preventDefault();const keys=projects.map(p=>p[0]);const next=event.key==="Home"?keys[0]:event.key==="End"?keys[keys.length-1]:keys[1-keys.indexOf(key)];
          tabs.querySelector('[data-project="'+next+'"]').click();tabs.querySelector('[data-project="'+next+'"]').focus();
        });
        tabs.append(button);
      }
      const preceding=section.previousElementSibling;
      section.parentElement.insertBefore(tabs,preceding&&preceding.tagName==="DIV"?preceding:section);
    }
    section.id="az-services";section.setAttribute("role","tabpanel");section.setAttribute("aria-labelledby","az-tab-"+activeProject);
    if(!section.classList.contains("az-grouped"))section.classList.add("az-grouped");
    for(const button of tabs.querySelectorAll("button")){
      const selected=button.dataset.project===activeProject;
      button.setAttribute("aria-selected",String(selected));button.tabIndex=selected?0:-1;
    }
    const counts={web:0,hosts:0};
    for(const card of cards){
      const slug=slugOf(card), group=groupFor(slug);
      card.dataset.azKind=group.kind;
      card.hidden=retiredSlugs.has(slug)||group.project!==activeProject;
      if(!card.hidden)counts[group.kind]++;
      // The API's anonymous 401 validates reachability, not authenticated jobs.
      if(slug.endsWith("-slurm-api")&&!card.querySelector(".az-api-note")){
        card.append(make("p","az-api-note","Reachability check • authentication required"));
      }
    }
    for(const [kind,label] of [["web","Web Services"],["hosts","Hosts"]]){
      let heading=section.querySelector('[data-az-heading="'+kind+'"]');
      if(!heading){heading=make("h3","az-group-heading");heading.dataset.azHeading=kind;section.append(heading);}
      const headingText=label+" ("+counts[kind]+")";
      if(heading.textContent!==headingText)heading.textContent=headingText;
      let empty=section.querySelector('[data-az-empty="'+kind+'"]');
      if(!empty){empty=make("p","az-group-empty",kind==="hosts"?"No hosts are monitored in this group yet.":"No web services are monitored in this group yet.");empty.dataset.azEmpty=kind;section.append(empty);}
      empty.hidden=counts[kind]>0;
    }
  }
  // Pure helper exported only in Node for regression tests; no globals added in the browser.
  if(typeof module !== "undefined" && module.exports){module.exports={daysFor,groupFor,probeState,freshness,checkedTime,successfulRunTime,isDashboardPath};return;}
  if(window.__anzupopStatusEnhanced)return;
  window.__anzupopStatusEnhanced=true;
  readProject();
  let cached, inFlight, refreshAt=0, lastSection;
  let runTime=NaN,runInFlight=false,runRefreshAt=0;
  const runURL="https://api.github.com/repos/xiongnemo/upptime/actions/workflows/uptime.yml/runs?branch=master&status=success&per_page=1";
  async function refreshRun(){
    if(runInFlight||Date.now()<runRefreshAt)return;
    runInFlight=true;runRefreshAt=Date.now()+5*60000;
    try{const res=await fetch(runURL,{cache:"no-cache",headers:{Accept:"application/vnd.github+json"}});runTime=res.ok?successfulRunTime(await res.json()):NaN;}
    catch(_){runTime=NaN;}
    finally{runInFlight=false;schedule();}
  }
  const make=(tag,cls,txt)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(txt!=null)el.textContent=txt;return el;};
  async function getHistory(){
    if(cached && Date.now()<refreshAt)return cached;
    if(inFlight)return inFlight;
    inFlight=(async()=>{
      const res=await fetch(repo+"summary.json",{cache:"no-cache"});
      if(!res.ok)throw Error("Summary unavailable");
      const rows=await res.json();
      if(!Array.isArray(rows))throw Error("Invalid summary");
      const bySlug=new Map();
      await Promise.all(rows.filter(row=>row&&typeof row.slug==="string"&&!retiredSlugs.has(row.slug)&&/^[a-z0-9-]+$/.test(row.slug)).map(async row=>{
        let started=NaN,checked=NaN,observedStatus=null;
        try {
          const response=await fetch(repo+encodeURIComponent(row.slug)+".yml",{cache:"no-cache"});
          if(response.ok) {
            const text=await response.text();
            const match=text.match(/^startTime:\s*['"]?([^'"\n\r]+)['"]?\s*$/m);
            if(match)started=Date.parse(match[1].trim());
            checked=checkedTime(text);
            observedStatus=text.match(/^status:[ \t]*(up|down|degraded)[ \t]*\r?$/m)?.[1]||null;
          }
        }catch(_){}
        bySlug.set(row.slug,{row,started,checked,observedStatus});
      }));
      cached=bySlug;refreshAt=Date.now()+60000;return bySlug;
    })().finally(()=>{inFlight=null;});
    return inFlight;
  }
  function addBadge(card,record,now,runFresh){
    const heading=card.querySelector("h4");if(!heading)return;
    let badge=heading.querySelector(".az-badge");
    const state=record?.observedStatus||(card.classList.contains("down")?"down":card.classList.contains("degraded")?"degraded":card.classList.contains("up")?"up":"unknown");
    const fresh=runFresh&&!!record?.observedStatus;
    const label="Recorded: "+{up:"Operational",down:"Outage",degraded:"Degraded",unknown:"Unknown"}[state];
    if(!badge){badge=make("span","az-badge");heading.append(badge);}
    const marker=state+"|"+fresh;
    if(badge.dataset.state!==marker){badge.dataset.state=marker;badge.className="az-badge "+(fresh?state:"unknown");badge.textContent=label;}
    let stamp=card.querySelector(".az-probe-time");
    if(!stamp){stamp=make("p","az-probe-time");card.append(stamp);}
    const ms=record?.checked;const valid=probeState(ms,now)!=="unknown";
    const detail=valid?"History updated: "+formatTime(ms):"History update time unavailable";
    if(stamp.textContent!==detail)stamp.textContent=detail;
  }
  function showHistory(card,record){
    const current=card.querySelector(".az-history");
    if(!record){return;}
    const marker=record.row.status+"|"+utcDay(Date.now())+"|"+JSON.stringify(record.row.dailyMinutesDown||{})+"|"+record.started;
    if(current && current.dataset.marker===marker)return;
    const box=make("div","az-history");box.dataset.marker=marker;
    const bar=make("div","az-days");const days=daysFor(record.row,record.started,Date.now());
    const tracked=days.filter(d=>d.state!=="unknown").length;
    const down=days.filter(d=>d.state==="incident"||d.state==="outage").length;
    bar.setAttribute("role","img");
    bar.setAttribute("aria-label",tracked+" tracked days of the last 90 UTC calendar days; "+down+" with recorded downtime or a latest recorded incident; "+(90-tracked)+" days without monitoring data");
    for(const d of days){const item=make("span","az-day "+d.state);item.title=d.tip;item.setAttribute("aria-hidden","true");bar.append(item);}
    box.append(bar);
    const note=make("div","az-days-note");
    note.append(make("span",null,"90-day history • UTC"),make("span",null,tracked+" tracked "+(tracked===1?"day":"days")+" · Today"));
    box.append(note);
    if(current)current.replaceWith(box);else card.append(box);
  }
  function addLegend(section){
    if(section.querySelector(".az-legend"))return;
    const legend=make("div","az-legend");
    for(const [state,name] of [["good","No recorded downtime"],["incident","Recorded downtime / degradation"],["outage","Outage"],["unknown","No monitoring data"]]){
      const label=make("span");label.append(make("i",state),document.createTextNode(name));legend.append(label);
    }
    section.append(legend);
  }
  function renderFreshness(section,cards,records){
    const parent=section.parentElement, now=Date.now();
    const f=freshness(records,cards.map(slugOf).filter(Boolean),now,runTime);
    const native=[...parent.children].find(el=>el.tagName==="ARTICLE"&&["up","down","degraded"].some(s=>el.classList.contains(s)));
    let box=parent.querySelector(".az-freshness");
    if(!box){box=make("div","az-freshness");box.setAttribute("role","status");parent.insertBefore(box,native||section);}
    const observed=probeState(runTime,now)!=="unknown"?" Latest successful Uptime CI started: "+formatTime(runTime)+".":" Latest successful run time unavailable." ;
    const missing=f.unknown?" "+f.unknown+" of "+f.total+" probe records incomplete.":"";
    const counts={up:0,down:0,degraded:0};
    if(records)for(const [slug,row] of records)if(!retiredSlugs.has(slug)&&row.observedStatus in counts)counts[row.observedStatus]++;
    const severity=counts.down?"down":counts.degraded?"degraded":"up";
    const summary=counts.up+" operational"+(counts.down?", "+counts.down+" down":"")+(counts.degraded?", "+counts.degraded+" degraded":"");
    const message=f.state==="fresh"?"Recent successful monitor run. Last recorded states: "+summary+"."+observed:
      f.state==="stale"?"Monitoring delayed: no successful Uptime CI started within 15 min."+observed+missing+" Last recorded states are shown below; current availability is not confirmed.":
      "Monitoring freshness unknown."+missing+observed+" Last recorded states are shown below; current availability is not confirmed.";
    const marker=f.state==="fresh"?severity:f.state;
    if(box.dataset.state!==marker){box.dataset.state=marker;box.className="az-freshness "+marker;}
    if(box.textContent!==message)box.textContent=message;
    if(native&&!native.hidden){native.dataset.azNativeHidden="true";native.hidden=true;}
    for(const card of cards)addBadge(card,records?.get(slugOf(card)),now,f.state==="fresh");
  }
  // Sapper client-side navigation removes its own route DOM, not siblings
  // injected by this enhancement. Never leave dashboard controls on detail pages.
  function cleanupDashboard(){
    for(const el of document.querySelectorAll("main .az-project-tabs, main .az-freshness"))el.remove();
    for(const el of document.querySelectorAll("main [data-az-native-hidden]")){
      el.hidden=false;delete el.dataset.azNativeHidden;
    }
    lastSection=null;
  }
  function currentDashboard(section){
    return isDashboardPath(location.pathname)&&section.isConnected&&document.querySelector("section.live-status")===section;
  }
  let timer=null;
  async function enhance(){
    timer=null;
    if(!isDashboardPath(location.pathname)){cleanupDashboard();return;}
    const section=document.querySelector("section.live-status");
    if(!section){cleanupDashboard();return;}
    const cards=[...section.querySelectorAll("article")];if(!cards.length)return;
    void refreshRun();
    renderFreshness(section,cards,cached);
    applyGroups(section,cards);
    const needs=lastSection!==section||cards.some(c=>!c.querySelector(".az-history"));
    if(Date.now()<refreshAt && (!needs||!cached))return;
    try{
      const data=await getHistory();
      if(!currentDashboard(section))return;
      for(const card of cards){
        if(!card.isConnected)continue;
        const slug=slugOf(card);if(!slug)continue;
        showHistory(card,data.get(slug));
      }
      renderFreshness(section,cards,data);
      addLegend(section);lastSection=section;
    }catch(_){ /* preserve historical observations, but no claim of live freshness */ cached=null;refreshAt=Date.now()+60000;if(currentDashboard(section))renderFreshness(section,cards,null);}
  }
  function schedule(){
    if(!isDashboardPath(location.pathname)){
      if(timer!==null){clearTimeout(timer);timer=null;}
      cleanupDashboard();return;
    }
    if(timer===null)timer=setTimeout(enhance,80);
  }
  function start(){schedule();new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["class"]});window.addEventListener("popstate",schedule);setInterval(schedule,60000);}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();
