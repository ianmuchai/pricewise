const searchInput=document.getElementById('searchInput');
const vendorResults=document.getElementById('vendorResults');
const vendorResultsGrid=document.getElementById('vendorResultsGrid');
const emptyState=document.getElementById('emptyState');
let similarController,similarVersion=0;
let vendorSearchId=0,vendorController,currentSources=[],currentQuery='',savedOnly=false,lastFocus=null;
const selected=new Set(),knownSources=new Map();
let savedProducts=[];
try{const saved=JSON.parse(localStorage.getItem('pricewise-retailer-products')||'[]');if(Array.isArray(saved))savedProducts=saved.filter(validSource);}catch{}
function validSource(source){try{return source&&typeof source.title==='string'&&new URL(source.url).protocol==='https:';}catch{return false;}}
function money(value){return new Intl.NumberFormat('en-KE',{style:'currency',currency:'KES',maximumFractionDigits:0}).format(value);}
function sourcePrice(source){
 if(source.currency==='KES'&&Number.isFinite(source.price)&&source.price>=0)return source.price;
 const match=(source.excerpt||'').match(/\b(?:KES|KShs?)\s*([\d,]+(?:\.\d{1,2})?)/i);
 return match?Number(match[1].replace(/,/g,'')):null;
}
function sourceRating(source){return Number.isFinite(source.rating)&&source.rating>0&&source.rating<=5&&source.reviewCount>0?source.rating:null;}
function sellerName(source){return source.retailer||new URL(source.url).hostname.replace(/^www\./,'');}
function node(tag,text,className){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;}
function saveProducts(){try{localStorage.setItem('pricewise-retailer-products',JSON.stringify(savedProducts));}catch{}document.getElementById('watchCount').textContent=savedProducts.length;}
function openDrawer(){lastFocus=document.activeElement;const drawer=document.getElementById('compareDrawer');drawer.inert=false;drawer.classList.add('open');drawer.setAttribute('aria-hidden','false');document.getElementById('overlay').classList.add('show');document.body.style.overflow='hidden';document.getElementById('closeDrawer').focus();}
function closeComparison(){similarVersion++;similarController?.abort();const drawer=document.getElementById('compareDrawer');drawer.classList.remove('open');drawer.setAttribute('aria-hidden','true');drawer.inert=true;document.getElementById('overlay').classList.remove('show');document.body.style.overflow='';if(lastFocus?.isConnected)lastFocus.focus();}
const sourceSearchCache=new Map();
let suggestionTimer, suggestionController, suggestionVersion=0, activeSuggestion=-1;
let suggestionProducts=[];
const suggestionsPanel=document.getElementById('suggestionsPanel');
const suggestionsList=document.getElementById('searchSuggestions');
function closeSuggestions(){
  clearTimeout(suggestionTimer);suggestionController?.abort();suggestionVersion++;suggestionProducts=[];
  suggestionsPanel.hidden=true;searchInput.setAttribute('aria-expanded','false');searchInput.removeAttribute('aria-activedescendant');activeSuggestion=-1;
}
async function fetchSourceProducts(query,signal){
  const key=query.toLowerCase().trim();
  const cached=sourceSearchCache.get(key);
  if(cached&&cached.expires>Date.now())return cached.data;
  const response=await fetch('/api/search?q='+encodeURIComponent(query),{signal:AbortSignal.any([signal,AbortSignal.timeout(7500)])});
  if(!response.ok)throw new Error('Suggestions unavailable');
  const data=await response.json();
  if(!Array.isArray(data.sources))throw new Error('Invalid suggestions');
  if(sourceSearchCache.size>=40)sourceSearchCache.delete(sourceSearchCache.keys().next().value);
  sourceSearchCache.set(key,{data,expires:Date.now()+60000});
  return data;
}
function chooseSuggestion(source){
  searchInput.value=source.title;closeSuggestions();cancelVendorSearch();
  showVendorResults(source.title,{sources:[source]},vendorSearchId);
  document.getElementById('products').scrollIntoView({behavior:'smooth'});
}
function renderSuggestions(sources,query){
  suggestionProducts=sources.slice(0,6);activeSuggestion=-1;
  suggestionsList.replaceChildren();searchInput.removeAttribute('aria-activedescendant');
  document.getElementById('suggestionStatus').textContent=sources.length?'Product suggestions':'No suggestions yet. Search all retailers for more results.';
  document.getElementById('searchAllSuggestions').textContent=`Search all retailers for "${query}"`;
  suggestionProducts.forEach((source,index)=>{
    const row=document.createElement('button');row.type='button';row.className='suggestion-row';row.id='suggestion-'+index;row.setAttribute('role','option');row.setAttribute('aria-selected','false');row.tabIndex=-1;
    row.appendChild(createVendorImage({image:source.thumbnail||source.image},source.title));
    const details=document.createElement('span');const title=document.createElement('strong');title.textContent=source.title;
    const seller=document.createElement('small');seller.textContent=(source.retailer||new URL(source.url).hostname)+(Number.isFinite(source.price)&&source.currency==='KES'?' - '+money(source.price):'');
    details.append(title,seller);row.appendChild(details);row.addEventListener('click',()=>chooseSuggestion(source));suggestionsList.appendChild(row);
  });
  suggestionsPanel.hidden=false;searchInput.setAttribute('aria-expanded','true');
}
function scheduleSuggestions(){
  closeSuggestions();
  const query=searchInput.value.trim();if(query.length<3)return;
  const version=suggestionVersion;
  suggestionTimer=setTimeout(async()=>{
    suggestionController=new AbortController();
    document.getElementById('suggestionStatus').textContent='Finding products...';suggestionsList.replaceChildren();
    document.getElementById('searchAllSuggestions').textContent=`Search all retailers for "${query}"`;
    suggestionsPanel.hidden=false;searchInput.setAttribute('aria-expanded','true');
    try{
      const data=await fetchSourceProducts(query,suggestionController.signal);
      if(version!==suggestionVersion||searchInput.value.trim()!==query)return;
      renderSuggestions(data.sources,query);
      if(data.sources.length)showVendorResults(query,data,vendorSearchId);
    }catch(error){
      if(version!==suggestionVersion)return;
      document.getElementById('suggestionStatus').textContent='Use Search to find products across more retailers.';
    }
  },400);
}
searchInput.addEventListener('keydown',event=>{
  if(event.key==='Escape'){closeSuggestions();return;}
  if(suggestionsPanel.hidden)return;
  if(['ArrowDown','ArrowUp'].includes(event.key)&&suggestionProducts.length){
    event.preventDefault();activeSuggestion=(activeSuggestion+(event.key==='ArrowDown'?1:-1)+suggestionProducts.length)%suggestionProducts.length;
    [...suggestionsList.children].forEach((row,index)=>row.setAttribute('aria-selected',String(index===activeSuggestion)));
    searchInput.setAttribute('aria-activedescendant','suggestion-'+activeSuggestion);
    suggestionsList.children[activeSuggestion].scrollIntoView({block:'nearest'});
  }else if(event.key==='Enter'&&activeSuggestion>=0){event.preventDefault();chooseSuggestion(suggestionProducts[activeSuggestion]);}
  else if(event.key==='Tab')closeSuggestions();
});
document.addEventListener('click',event=>{if(!event.target.closest('.search-wrap'))closeSuggestions();});
document.getElementById('searchAllSuggestions').addEventListener('click',submitProductSearch);
async function requestAI(path, product, signal){
  let response;
  try {
    response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({product}),signal:signal || AbortSignal.timeout(65000)});
  } catch(error) {
    if(error.name==='AbortError' || error.name==='TimeoutError') throw new Error('The search took too long. Please try again with a specific product name.');
    throw new Error('Unable to connect. Check your connection and try again.');
  }
  let data;
  try{data=await response.json();}catch{throw new Error('The service returned an unexpected response. Please try again.');}
  if(!response.ok)throw new Error(data.error || 'The service is temporarily unavailable. Please try again.');
  return data;
}
function setSearchBusy(busy){
  vendorResults.setAttribute('aria-busy',String(busy));
  document.querySelector('#searchForm button').textContent=busy?'Searching...':'Search';
  document.getElementById('retailerSearch').textContent=busy?'Searching...':'Search retailers';
}
function cancelVendorSearch(){vendorSearchId++;vendorController?.abort();setSearchBusy(false);}
function submitProductSearch(){
  const query=searchInput.value.trim();
  closeSuggestions();
  refreshCatalog();
  if(query)searchVendorListings(query);
  else searchInput.focus();
  document.getElementById('products').scrollIntoView({behavior:'smooth'});
}

function money(value){return new Intl.NumberFormat('en-KE',{style:'currency',currency:'KES',maximumFractionDigits:0}).format(value)}

function createVendorImage(source, altText){
  const container=document.createElement('div');
  container.className='vendor-image';
  if(!source.image){
    container.classList.add('vendor-image-unavailable');
    const note=document.createElement('span');
    note.textContent='Seller photo not available';
    container.appendChild(note);
    return container;
  }
  const image=document.createElement('img');
  image.src=source.image;
  image.alt=`Retailer product image for ${altText}`;
  image.loading='lazy';
  const caption=document.createElement('span');
  caption.textContent='Retailer product image';
  image.referrerPolicy='no-referrer';
  image.addEventListener('error',()=>{
    container.classList.add('vendor-image-unavailable');
    const note=document.createElement('span');note.textContent='Seller photo not available';container.replaceChildren(note);
  });
  container.append(image,caption);
  return container;
}

function updateRetailers(){
 const select=document.getElementById('retailerFilter'),previous=select.value;
 const sources=savedOnly?savedProducts:currentSources;
 select.replaceChildren(new Option('All retailers','all'),...[...new Set(sources.map(sellerName))].sort().map(seller=>new Option(seller,seller)));
 if([...select.options].some(option=>option.value===previous))select.value=previous;
}
function showVendorResults(query,data,searchId){
 if(searchId!==vendorSearchId)return;
 currentQuery=query;currentSources=(data.sources||[]).filter(validSource);
 currentSources.forEach(source=>knownSources.set(source.url,source));
 updateRetailers();renderSourceResults();
}
function renderSourceResults(){
 const all=savedOnly?savedProducts:currentSources;
 const retailer=document.getElementById('retailerFilter').value,budget=document.getElementById('maxPrice').value;
 const items=all.filter(source=>(retailer==='all'||sellerName(source)===retailer)&&(budget===''||(sourcePrice(source)!==null&&sourcePrice(source)<=Number(budget))));
 const sort=document.getElementById('sortSelect').value;
 const compareNumbers=(a,b,getter,descending=false)=>{const x=getter(a),y=getter(b);if(x===null&&y===null)return 0;if(x===null)return 1;if(y===null)return -1;return descending?y-x:x-y;};
 if(sort==='price-low'||sort==='price-high')items.sort((a,b)=>compareNumbers(a,b,sourcePrice,sort==='price-high'));
 if(sort==='rating')items.sort((a,b)=>compareNumbers(a,b,sourceRating,true)||(b.reviewCount||0)-(a.reviewCount||0));
 if(sort==='reviews')items.sort((a,b)=>compareNumbers(a,b,s=>s.reviewCount>0?s.reviewCount:null,true));
 vendorResults.hidden=false;vendorResultsGrid.replaceChildren();
 document.getElementById('vendorResultsTitle').textContent=savedOnly?'Saved products':currentQuery?`Products for "${currentQuery}"`:'Discover products';
 document.getElementById('vendorResultsCount').textContent=`${items.length} products`;
 document.getElementById('resultCount').textContent=`Showing ${items.length} of ${all.length} retailer products`;
 document.getElementById('vendorResultsStatus').textContent=all.length?'':'No retailer products found. Try a more specific product name.';
 items.forEach(source=>{
  knownSources.set(source.url,source);
  const card=node('article',undefined,'vendor-result-card');card.dataset.productUrl=source.url;
  const imageButton=node('button',undefined,'product-image-button');imageButton.type='button';imageButton.setAttribute('aria-label','View details for '+source.title);imageButton.append(createVendorImage(source,source.title));imageButton.addEventListener('click',()=>openProduct(source));
  const heading=node('h4'),titleButton=node('button',source.title,'product-title');titleButton.addEventListener('click',()=>openProduct(source));heading.append(titleButton);
  card.append(imageButton,heading,node('p',sellerName(source),'retailer'));
  const price=sourcePrice(source),rating=sourceRating(source);
  card.append(node('strong',price===null?'Check price at retailer':money(price),'vendor-result-price'));
  card.append(node('p',rating===null?'Not rated by retailer':`${rating}/5 - ${source.reviewCount} customer reviews`,'source-rating'));
  const link=node('a','View retailer listing');link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';card.append(link);
  const saved=savedProducts.some(p=>p.url===source.url),save=node('button',saved?'Saved':'Save product','source-save');save.setAttribute('aria-pressed',String(saved));
  save.addEventListener('click',()=>{savedProducts=saved?savedProducts.filter(p=>p.url!==source.url):[...savedProducts,source];saveProducts();updateRetailers();renderSourceResults();});
  const compareLabel=node('label',undefined,'shortlist'),checkbox=node('input');checkbox.type='checkbox';checkbox.checked=selected.has(source.url);
  checkbox.addEventListener('change',()=>{if(checkbox.checked&&selected.size>=3){checkbox.checked=false;document.getElementById('resultCount').textContent='Compare up to 3 products. Remove one to add another.';return;}checkbox.checked?selected.add(source.url):selected.delete(source.url);updateTray();});
  compareLabel.append(checkbox,document.createTextNode('Add to comparison'));
  const advice=node('button','View product advice','compare-btn');advice.addEventListener('click',()=>openAdvice(source));
  const similar=node('button','Compare similar products','compare-btn');similar.addEventListener('click',()=>openProduct(source,true));
  card.append(save,compareLabel,similar,advice);vendorResultsGrid.append(card);
 });
 emptyState.hidden=items.length>0;
}
function updateTray(){document.getElementById('compareTray').hidden=!selected.size;document.getElementById('compareCount').textContent=`${selected.size} of 3 selected`;document.getElementById('compareSelected').disabled=selected.size<2;}
function similarQuery(source){
 const title=source.title.toLowerCase();
 for(const [pattern,query] of [[/brown rice/,'brown rice'],[/\brice\b/,'rice'],[/headphone/,'headphones'],[/earbud|earphone/,'earbuds'],[/samsung.*galaxy/,'Samsung Galaxy'],[/iphone/,'iPhone'],[/laptop|macbook/,'laptop'],[/smartwatch|apple watch/,'watch'],[/speaker/,'speaker'],[/coffee.*maker/,'coffee maker']])if(pattern.test(title))return query;
 return source.title.replace(/[^\p{L}\p{N}\s]/gu,' ').trim().split(/\s+/).slice(0,2).join(' ');
}
function comparisonTable(items){
 const wrap=node('div',undefined,'table-scroll'),table=node('table'),head=node('thead'),header=node('tr');header.append(node('th','Feature'));items.forEach(source=>header.append(node('th',source.title)));head.append(header);table.append(head);
 const body=node('tbody');
 for(const [label,value] of [['Price',s=>sourcePrice(s)===null?'Not provided':money(sourcePrice(s))],['Retailer',sellerName],['Customer rating',s=>sourceRating(s)===null?'Not rated':sourceRating(s)+'/5'],['Reviews',s=>s.reviewCount||'Not provided']]){const row=node('tr');row.append(node('th',label));items.forEach(source=>row.append(node('td',value(source))));body.append(row);}
 const links=node('tr');links.append(node('th','Source'));items.forEach(source=>{const cell=node('td'),link=node('a','View retailer');link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';cell.append(link);links.append(cell);});body.append(links);table.append(body);wrap.append(table);return wrap;
}
function openProduct(source,findSimilar=false){
 similarVersion++;similarController?.abort();
 document.getElementById('drawerTitle').textContent=source.title;
 const content=document.getElementById('drawerContent');content.replaceChildren(createVendorImage(source,source.title));
 content.append(node('p',sellerName(source)),node('strong',sourcePrice(source)===null?'Check price at retailer':money(sourcePrice(source)),'vendor-result-price'),node('p',sourceRating(source)===null?'Customer rating not provided by retailer':`${sourceRating(source)}/5 from ${source.reviewCount} customer reviews`));
 const retailerLink=node('a','View retailer listing');retailerLink.href=source.url;retailerLink.target='_blank';retailerLink.rel='noopener noreferrer';content.append(retailerLink);
 const start=node('button','Compare similar products','compare-btn');start.id='findSimilar';
 const area=node('section');area.id='similarProducts';area.hidden=true;content.append(start,area);openDrawer();
 start.addEventListener('click',()=>loadSimilar(source,area,start));if(findSimilar)loadSimilar(source,area,start);
}
async function loadSimilar(source,area,start,queryOverride){
 similarController?.abort();similarController=new AbortController();const controller=similarController,version=++similarVersion;
 const query=queryOverride||similarQuery(source);area.hidden=false;area.replaceChildren();start.disabled=true;
 const form=node('form',undefined,'similar-search'),label=node('label','Find alternatives'),input=node('input');input.value=query;input.required=true;input.maxLength=120;input.setAttribute('aria-label','Find similar products');label.append(input);const submit=node('button','Find','compare-btn');submit.type='submit';form.append(label,submit);area.append(form);
 form.addEventListener('submit',event=>{event.preventDefault();if(input.value.trim().length>=3)loadSimilar(source,area,start,input.value.trim());});
 const status=node('p','Finding similar products...');status.setAttribute('role','status');area.append(status);
 try{
  const data=await fetchSourceProducts(query,controller.signal);if(version!==similarVersion)return;
  const alternatives=data.sources.filter(validSource).filter(item=>item.url!==source.url);
  status.textContent=alternatives.length?'Choose up to two alternatives to compare with your selected product.':'No alternatives found. Try a different product type above.';
  area.append(node('p','Customer ratings reflect retailer reviews, not an independent quality assessment. Check model, size and warranty before buying.','catalog-note'));
  const controls=node('label','Rank alternatives'),sort=node('select');sort.setAttribute('aria-label','Rank similar products');sort.append(new Option('Price: low to high','price'),new Option('Highest customer rating','rating'));controls.append(sort);area.append(controls);
  const candidates=node('div',undefined,'similar-candidates'),tableArea=node('div');area.append(candidates,tableArea);
  const chosen=new Map([[source.url,source]]);
  const renderTable=()=>{tableArea.replaceChildren();if(chosen.size>1)tableArea.append(comparisonTable([...chosen.values()]));};
  const renderChoices=()=>{
   const sorted=[...alternatives].sort((a,b)=>{const x=sort.value==='rating'?sourceRating(a):sourcePrice(a),y=sort.value==='rating'?sourceRating(b):sourcePrice(b);return x===null?y===null?0:1:y===null?-1:sort.value==='rating'?y-x:x-y;});
   candidates.replaceChildren();sorted.forEach(item=>{
    const row=node('label',undefined,'similar-choice'),checkbox=node('input');checkbox.type='checkbox';checkbox.checked=chosen.has(item.url);checkbox.setAttribute('aria-label','Compare '+item.title);
    checkbox.addEventListener('change',()=>{if(checkbox.checked&&chosen.size>=3){checkbox.checked=false;status.textContent='Remove an alternative before adding another. You can compare three products at a time.';return;}checkbox.checked?chosen.set(item.url,item):chosen.delete(item.url);renderTable();});
    const details=node('span');details.append(node('strong',item.title),node('small',`${sellerName(item)} - ${sourcePrice(item)===null?'Price not provided':money(sourcePrice(item))} - ${sourceRating(item)===null?'Not rated':sourceRating(item)+'/5'}`));
    row.append(checkbox,createVendorImage(item,item.title),details);candidates.append(row);
   });
  };
  sort.addEventListener('change',renderChoices);renderChoices();
 }catch(error){if(version===similarVersion)status.textContent='Similar products could not be loaded. Try another product type above.';}
 finally{if(version===similarVersion)start.disabled=false;}
}
function openAdvice(source){
 document.getElementById('drawerTitle').textContent=source.title;
 const content=document.getElementById('drawerContent');content.replaceChildren(createVendorImage(source,source.title));
 const summary=node('p','Preparing product advice...');summary.id='aiSummary';summary.setAttribute('aria-live','polite');
 const button=node('button','Generate advice','compare-btn');button.id='generateAiSummary';
 content.append(node('p',sellerName(source)),summary,button);openDrawer();
 const generate=async()=>{button.disabled=true;summary.textContent='Preparing product advice...';try{const data=await requestAI('/api/ai/summary',{name:source.title,price:sourcePrice(source),currency:source.currency,retailer:sellerName(source),rating:sourceRating(source),reviewCount:source.reviewCount,url:source.url});summary.textContent=data.summary||'No advice was returned. Please try again.';}catch(error){summary.textContent=error.message;}finally{button.disabled=false;button.textContent='Refresh product advice';}};
 button.addEventListener('click',generate);generate();
}
function refreshCatalog(){cancelVendorSearch();savedOnly=false;document.getElementById('savedFilter').setAttribute('aria-pressed','false');currentSources=[];currentQuery=searchInput.value.trim();vendorResultsGrid.replaceChildren();vendorResults.hidden=true;emptyState.hidden=true;document.getElementById('resultCount').textContent=currentQuery?'Type to find retailer products':'Search for a product to get started';}
async function loadProducts(){
 const id=vendorSearchId;vendorResults.hidden=false;document.getElementById('vendorResultsStatus').textContent='Loading retailer products...';
 try{const response=await fetch('/api/products',{signal:AbortSignal.timeout(9000)});if(!response.ok)throw new Error('Products could not be loaded. Search for a product to try again.');const data=await response.json();if(id===vendorSearchId&&!searchInput.value.trim())showVendorResults('',data,id);}catch(error){if(id===vendorSearchId)document.getElementById('vendorResultsStatus').textContent='Search for a product to find retailer listings.';}
}
searchInput.addEventListener('input',()=>{refreshCatalog();scheduleSuggestions();});
document.getElementById('searchForm').addEventListener('submit',event=>{event.preventDefault();submitProductSearch();});
document.getElementById('retailerSearch').addEventListener('click',submitProductSearch);
document.querySelectorAll('[data-search]').forEach(button=>button.addEventListener('click',()=>{searchInput.value=button.dataset.search;submitProductSearch();}));
['sortSelect','maxPrice'].forEach(id=>document.getElementById(id).addEventListener('input',renderSourceResults));
document.getElementById('retailerFilter').addEventListener('change',renderSourceResults);
function resetFilters(){document.getElementById('retailerFilter').value='all';document.getElementById('maxPrice').value='';document.getElementById('sortSelect').value='recommended';renderSourceResults();}
document.getElementById('resetFilters').addEventListener('click',resetFilters);
document.getElementById('clearSearch').addEventListener('click',resetFilters);
function toggleSaved(){savedOnly=!savedOnly;document.getElementById('savedFilter').setAttribute('aria-pressed',String(savedOnly));updateRetailers();renderSourceResults();document.getElementById('products').scrollIntoView({behavior:'smooth'});}
document.getElementById('savedFilter').addEventListener('click',toggleSaved);
document.getElementById('watchlistBtn').addEventListener('click',toggleSaved);
document.getElementById('closeDrawer').addEventListener('click',closeComparison);
document.getElementById('overlay').addEventListener('click',closeComparison);
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeComparison();});
document.getElementById('clearComparison').addEventListener('click',()=>{selected.clear();updateTray();renderSourceResults();});
document.getElementById('compareSelected').addEventListener('click',()=>{
 const items=[...selected].map(url=>knownSources.get(url)).filter(Boolean);if(items.length<2)return;
 document.getElementById('drawerTitle').textContent='Compare products';const content=document.getElementById('drawerContent');content.replaceChildren(node('p','Compare model, size and warranty with each retailer before buying.','catalog-note'));
 const wrap=node('div',undefined,'table-scroll'),table=node('table'),head=node('thead'),row=node('tr');row.append(node('th','Feature'));items.forEach(source=>row.append(node('th',source.title)));head.append(row);table.append(head);
 const body=node('tbody');for(const [label,value] of [['Price',s=>sourcePrice(s)===null?'Not provided':money(sourcePrice(s))],['Retailer',sellerName],['Customer rating',s=>sourceRating(s)===null?'Not rated':sourceRating(s)+'/5'],['Reviews',s=>s.reviewCount||'Not provided']]){const tr=node('tr');tr.append(node('th',label));items.forEach(source=>tr.append(node('td',value(source))));body.append(tr);}table.append(body);wrap.append(table);content.append(wrap);openDrawer();
});
document.getElementById('compareDrawer').addEventListener('keydown',event=>{if(event.key!=='Tab')return;const els=[...event.currentTarget.querySelectorAll('button,a[href],input,select')].filter(el=>!el.disabled);const first=els[0],last=els[els.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}});
saveProducts();loadProducts();
async function searchVendorListings(query){
  vendorController?.abort();
  vendorController=new AbortController();
  const controller=vendorController;
  const searchId=++vendorSearchId;
  const timeout=setTimeout(()=>controller.abort(),65000);
  setSearchBusy(true);
  vendorResults.hidden=false;
  vendorResultsGrid.replaceChildren();
  document.getElementById('vendorResultsTitle').textContent=`Retailer offers for “${query}”`;
  document.getElementById('vendorResultsCount').textContent='';
  document.getElementById('vendorResultsStatus').textContent='Searching products...';

  emptyState.hidden=true;
  const product={name:query};
  try{
    let data;
    try{data=await fetchSourceProducts(query,controller.signal);}catch(error){if(controller.signal.aborted)throw error;}
    if(searchId!==vendorSearchId)return;
    if(!data?.sources?.length)data=await requestAI('/api/ai/offers',product,controller.signal);
    showVendorResults(query,data,searchId);
  }catch(error){
    if(searchId !== vendorSearchId) return;
    vendorResults.hidden=false;
    vendorResultsGrid.replaceChildren();
    document.getElementById('vendorResultsCount').textContent='';
    document.getElementById('vendorResultsStatus').textContent=error.message || 'Vendor search could not be completed. Please try again.';
    emptyState.hidden=true;
  }finally{
    clearTimeout(timeout);
    if(searchId===vendorSearchId)setSearchBusy(false);
  }
}

