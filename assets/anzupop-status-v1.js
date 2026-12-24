/* Progressive enhancement: native Upptime cards and history routes remain available
 * even when the optional daily-history data cannot be loaded. */
(function () {
  "use strict";
  const repo = "https://raw.githubusercontent.com/xiongnemo/upptime/master/history/";
  const dayMs = 86400000;
  const span = 90;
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
          if (back===0 && site.status==="down") {state="outage";tip=day+" · Currently down";}
          else if (back===0 && site.status==="degraded") {state="incident";tip=day+" · Currently degraded";}
        }
      }
      days.push({day,state,tip});
    }
    return days;
  }
  // Pure helper exported only in Node for regression tests; no globals added in the browser.
  if(typeof module !== "undefined" && module.exports){module.exports={daysFor};return;}
  let cached, inFlight, refreshAt=0, lastSection;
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
      await Promise.all(rows.filter(row=>row&&typeof row.slug==="string"&&/^[a-z0-9-]+$/.test(row.slug)).map(async row=>{
        let started=NaN;
        try {
          const response=await fetch(repo+encodeURIComponent(row.slug)+".yml",{cache:"no-cache"});
          if(response.ok) {
            const text=await response.text();
            const match=text.match(/^startTime:\s*['"]?([^'"\n\r]+)['"]?\s*$/m);
            if(match)started=Date.parse(match[1].trim());
          }
        }catch(_){}
        bySlug.set(row.slug,{row,started});
      }));
      cached=bySlug;refreshAt=Date.now()+60000;return bySlug;
    })().finally(()=>{inFlight=null;});
    return inFlight;
  }
  function addBadge(card){
    const heading=card.querySelector("h4");if(!heading)return;
    let badge=heading.querySelector(".az-badge");
    const state=card.classList.contains("down")?"down":card.classList.contains("degraded")?"degraded":card.classList.contains("up")?"up":"unknown";
    const label={up:"Operational",down:"Outage",degraded:"Degraded",unknown:"Unknown"}[state];
    if(!badge){badge=make("span","az-badge");heading.append(badge);}
    if(badge.dataset.state!==state){badge.dataset.state=state;badge.className="az-badge "+state;badge.textContent=label;}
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
    bar.setAttribute("aria-label",tracked+" tracked days of the last 90 UTC calendar days; "+down+" with recorded downtime or a current incident; "+(90-tracked)+" days without monitoring data");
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
  let timer=null;
  async function enhance(){
    timer=null;
    const section=document.querySelector("section.live-status");
    if(!section)return;
    const cards=[...section.querySelectorAll("article")];if(!cards.length)return;
    for(const card of cards)addBadge(card);
    const needs=lastSection!==section||cards.some(c=>!c.querySelector(".az-history"));
    if(!needs && Date.now()<refreshAt)return;
    try{
      const data=await getHistory();
      if(!section.isConnected)return;
      for(const card of cards){
        if(!card.isConnected)continue;
        const link=card.querySelector("h4 a");if(!link)continue;
        const slug=new URL(link.href,location.href).pathname.split("/").filter(Boolean).pop();
        showHistory(card,data.get(slug));
      }
      addLegend(section);lastSection=section;
    }catch(_){ /* preserve native Upptime cards; no invented history */ refreshAt=Date.now()+60000;}
  }
  function schedule(){if(timer===null)timer=setTimeout(enhance,80);}
  function start(){schedule();new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["class"]});setInterval(schedule,60000);}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();
