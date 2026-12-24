/* Explicit user-initiated export only. No network, persistence or automatic sharing. */
(function(root){
  'use strict';
  function readableCard(card, typeTitle, format, rawOnFailure) {
    const out=['航空條碼｜'+typeTitle, '條碼格式：'+format];
    function fields(dl){
      for(const row of dl.querySelectorAll('.scanner-field')){
        const key=row.querySelector('dt')?.textContent?.split(' / ')[0];
        const value=row.querySelector('.scanner-source-value')?.textContent;
        const note=row.querySelector('.scanner-annotation')?.textContent;
        if(key&&value!==undefined)out.push(key+'：'+value+(note?'（'+note+'）':''));
      }
    }
    for(const node of card.children){
      if(node.classList.contains('scanner-booking-summary')){
        for(const cell of node.children) out.push(cell.querySelector('small')?.textContent+'：'+cell.querySelector('strong')?.textContent);
      }else if(node.classList.contains('scanner-fields'))fields(node);
      else if(node.classList.contains('scanner-leg')){
        out.push('',node.querySelector('h3')?.textContent||'航段');
        const dl=node.querySelector('.scanner-fields');if(dl)fields(dl);
      }else if(node.classList.contains('scanner-warning')||node.classList.contains('scanner-hint'))out.push(node.textContent);
    }
    if(rawOnFailure!==undefined)out.push('','完整條碼原文：',rawOnFailure);
    return out.join('\n');
  }
  async function copyText(text,navigator,doc){
    try{
      if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);return true;}
    }catch(_){}
    const box=doc.createElement('textarea');box.value=text;
    box.setAttribute('aria-label','要複製的文字');box.style.cssText='position:fixed;left:0;top:0;width:1px;height:1px;opacity:0';
    doc.body.append(box);
    box.focus();box.select();
    try{return !!doc.execCommand?.('copy');}catch(_){return false;}finally{box.remove();}
  }
  function createActions(doc,navigator,text,labels={}){
    const block=doc.createElement('div');block.className='scanner-export';
    const actions=doc.createElement('div');actions.className='scanner-export-buttons';
    const msg=doc.createElement('p');msg.className='scanner-export-status';msg.setAttribute('role','status');
    const manual=doc.createElement('textarea');manual.className='scanner-export-manual';manual.hidden=true;manual.readOnly=true;manual.value=text;
    manual.setAttribute('aria-label','可手動選取的結果文字');manual.rows=6;
    const button=(label)=>{const b=doc.createElement('button');b.type='button';b.className='button ghost';b.textContent=label;return b;};
    const copy=button(labels.copy||'複製結果文字'),share=button(labels.share||'分享結果');
    const doCopy=async(isFallback=false)=>{
      if(await copyText(text,navigator,doc)){
        manual.hidden=true;msg.textContent=isFallback?'此瀏覽器不支援直接分享，已複製文字，可貼到其他 App。':'已複製文字。';
      }else{manual.hidden=false;manual.focus();manual.select();msg.textContent='無法自動複製，已展開文字，請長按或選取複製。';}
    };
    copy.addEventListener('click',()=>doCopy());
    share.addEventListener('click',async()=>{
      if(typeof navigator.share!=='function')return doCopy(true);
      try{await navigator.share({title:'幸福地球｜航空條碼結果',text});msg.textContent='已開啟分享。';}
      catch(e){if(e?.name==='AbortError'){msg.textContent='已取消分享。';return;} await doCopy(true);}
    });
    actions.append(copy,share);block.append(actions,msg,manual);return block;
  }
  const api={readableCard,copyText,createActions};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.BoardingExport=api;
})(typeof globalThis!=='undefined'?globalThis:this);
