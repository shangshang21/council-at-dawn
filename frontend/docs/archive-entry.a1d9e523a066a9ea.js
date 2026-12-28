/* Read only the immutable simulated archive, never the trading feed. */
const el=document.getElementById('history-book');
if(el) fetch('./meetings.json',{cache:'no-store',credentials:'same-origin'})
  .then(res=>{if(!res.ok)throw new Error('archive unavailable');return res.json()})
  .then(entries=>{
    if(!Array.isArray(entries)||!entries.length||entries.some(x=>typeof x.id!=='string'))throw new Error('invalid archive');
    const n=entries.length;
    el.querySelector('.archive-count').textContent=String(n);
    el.style.setProperty('--paper-thick',Math.min(12,Math.max(2,n))+'px');
    el.setAttribute('aria-label','翻会议记录，已有'+n+'场模拟会议');
    el.hidden=false;
  })
  .catch(()=>{/* no fake records/count on fetch failure */});
