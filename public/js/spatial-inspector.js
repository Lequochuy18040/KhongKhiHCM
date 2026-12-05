(function(){
  window.createSpatialInspector=function(focus){
    const root=document.getElementById('spatial-inspector'),content=document.getElementById('spatial-content'),status=document.getElementById('spatial-status'),chartWrap=document.getElementById('spatial-chart-wrap');
    let item=null,context=null,position=null,history=[],seq=0,tab='overview',chart=null;
    const valid=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v));
    function render(){
      if(!item||!context)return;root.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===tab)));
      chartWrap.hidden=tab!=='history';if(chart){chart.destroy();chart=null;}
      const value=valid(item.gia_tri)?fmt.num(item.gia_tri)+' '+context.unit:'Không có dữ liệu';
      if(tab==='overview')content.textContent=(context.mode==='luoi'?'Ô lưới '+item.id+' · Mã quận '+(item.ma_quan||'không có'):(item.ten||item.ma))+'\n'+context.name+' · '+context.period+'\nGiá trị: '+value+(context.label?'\nPhân mức: '+context.label(item.gia_tri):'')+'\nTọa độ tâm khung bao: '+position.lat.toFixed(4)+', '+position.lng.toFixed(4);
      if(tab==='history'){
        content.textContent='Diễn biến cùng loại kỳ trong giai đoạn 2020–2025. Thiếu dữ liệu được để trống.';
        if(history.length&&window.Chart)chart=new Chart(document.getElementById('spatial-chart'),{type:'line',data:{labels:history.map(v=>v.year),datasets:[{label:context.name+' ('+context.unit+')',data:history.map(v=>v.value),borderColor:'#18733b',pointBackgroundColor:history.map(v=>context.color(v.value)||App.PM_MISSING),spanGaps:false}]},options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false}},scales:{x:{ticks:{color:'#476452'}},y:{ticks:{color:'#476452'}}}}});
      }
      if(tab==='compare'){const base=history.find(v=>v.year===2020)?.value,current=item.gia_tri;content.textContent=!valid(base)||!valid(current)?'Không đủ dữ liệu để so sánh với năm 2020.':'Kỳ gốc 2020: '+fmt.num(base)+' '+context.unit+'\n'+context.period+': '+fmt.num(current)+' '+context.unit+'\nChênh lệch: '+fmt.signed(Number(current)-Number(base))+' '+context.unit+(Number(base)!==0?' ('+fmt.pct((Number(current)-Number(base))/Number(base)*100,1,true)+')':'\nKhông tính phần trăm vì giá trị gốc bằng 0.');}
      if(tab==='source')content.textContent='Nguồn: '+(context.source||'Chưa có metadata nguồn.')+'\n'+(context.mode==='luoi'?'Giá trị ô lưới có thể được gán theo quận, không phải phép đo độc lập.':'Giá trị tổng hợp theo khu vực.')+'\nChiều cao khối chỉ dùng biểu diễn, không phải độ cao thực tế của ô nhiễm.';
    }
    root.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{tab=b.dataset.tab;render();}));
    document.getElementById('spatial-close').addEventListener('click',()=>{root.hidden=true;seq++;if(chart){chart.destroy();chart=null;}});
    document.getElementById('spatial-focus').addEventListener('click',()=>{if(position)focus(position);});
    async function select(props,ctx,pos){
      const token=++seq;item={...props};context=ctx;position=pos;history=[];root.hidden=false;document.getElementById('spatial-title').textContent=ctx.mode==='luoi'?'Ô lưới '+props.id:(props.ten||props.ma);status.textContent='Đang tải chuỗi dữ liệu…';render();
      try{const years=[2020,2021,2022,2023,2024,2025],path=ctx.mode==='luoi'?'/ban-do/luoi':'/ban-do/khu-vuc';const all=await Promise.all(years.map(nam=>API.cached(path,{thong_so:ctx.ma,nam,thang:ctx.month||undefined})));if(token!==seq)return;history=all.map((fc,i)=>{const f=fc.features.find(x=>String(ctx.mode==='luoi'?x.properties.id:x.properties.ma)===String(ctx.mode==='luoi'?props.id:props.ma));return{year:years[i],value:f?.properties.gia_tri??null};});status.textContent='Dữ liệu lịch sử; không phải quan trắc thời gian thực.';render();}catch(e){if(token===seq)status.textContent='Không tải được chuỗi dữ liệu: '+e.message;}
    }
    return {select,hide(){root.hidden=true;seq++;if(chart){chart.destroy();chart=null;}},isOpen(){return !root.hidden;}};
  };
})();
