'use strict';
function updateEventCountdown(){
  const cards=[...document.querySelectorAll('#event-list [data-event-date]')];
  if(!cards.length)return;
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));
  const today=Date.parse(parts.year+'-'+parts.month+'-'+parts.day+'T00:00:00+09:00');
  for(const card of cards){
    const event=Date.parse(card.dataset.eventDate+'T00:00:00+09:00');
    const days=Math.round((event-today)/86400000);
    if(!Number.isFinite(days)||days<0){card.remove();continue}
    const countdown=card.querySelector('.countdown');
    if(countdown)countdown.textContent=days===0?'本日開催です':'開催まであと'+days+'日';
  }
  const list=document.getElementById('event-list');
  if(!list.querySelector('[data-event-date]')){
    const pending=document.createElement('div');pending.className='event-pending';
    const title=document.createElement('h3');title.textContent='次回開催は準備中です';
    const note=document.createElement('p');note.textContent='新しい日程が決まり次第、こちらとSNSでお知らせします。';
    pending.append(title,note);list.append(pending);
  }
}
updateEventCountdown();setInterval(updateEventCountdown,60000);
document.addEventListener('click',e=>{
  if(e.target.closest('[data-preview-disabled]')){e.preventDefault();alert('プレビューでは外部リンク・予約操作は無効です。')}
});
