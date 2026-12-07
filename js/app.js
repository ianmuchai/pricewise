let products = [
  {id:1,name:'Sony WH-1000XM5 Wireless Headphones',category:'headphones',image:'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=700&q=85',price:42700,oldPrice:51900,rating:4.8,reviews:2841,store:'Phone Place Kenya',badge:'Top pick',savings:18,pros:['Exceptional noise cancellation','Clear call quality','Premium comfort'],cons:['Touch controls take practice'],sentiment:'94% positive'},
  {id:2,name:'AeroPress Go Travel Coffee Maker',category:'coffee',image:'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=700&q=85',price:4150,oldPrice:5190,rating:4.7,reviews:1936,store:'Jumia Kenya',badge:'Best value',savings:20,pros:['Fast, clean brewing','Compact and durable','Easy to maintain'],cons:['Produces one serving at a time'],sentiment:'91% positive'},
  {id:3,name:'Apple Watch SE 2nd Generation',category:'watch',image:'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=700&q=85',price:24570,oldPrice:32370,rating:4.6,reviews:4122,store:'iStore Kenya',badge:'Limited offer',savings:24,pros:['Reliable fitness tracking','Excellent iPhone integration','Bright Retina display'],cons:['No always-on display'],sentiment:'89% positive'},
  {id:4,name:'Dyson V11 Cordless Vacuum',category:'vacuum',image:'https://images.unsplash.com/photo-1558317374-067fb5f30001?auto=format&fit=crop&w=700&q=85',price:58500,oldPrice:74100,rating:4.5,reviews:867,store:'Hotpoint Kenya',badge:'Price drop',savings:21,pros:['Strong suction on all floors','Useful LCD run-time display','Low-maintenance bin'],cons:['Premium price','Shorter high-power runtime'],sentiment:'87% positive'},
  {id:5,name:'Fujifilm X-T30 II Mirrorless Camera',category:'camera',image:'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=700&q=85',price:116870,oldPrice:129870,rating:4.8,reviews:614,store:'Camera Place Kenya',badge:'Editors’ choice',savings:10,pros:['Beautiful film simulations','Fast and compact body','Excellent image quality'],cons:['Small grip may feel tight'],sentiment:'96% positive'},
  {id:6,name:'Sonos Era 100 Smart Speaker',category:'speaker',image:'https://images.unsplash.com/photo-1589492477829-5e65395b66cc?auto=format&fit=crop&w=700&q=85',price:28470,oldPrice:32370,rating:4.7,reviews:1088,store:'Avechi Kenya',badge:'Great sound',savings:12,pros:['Room-filling stereo sound','Simple multi-room setup','Automatic tuning'],cons:['Some features require Wi-Fi'],sentiment:'92% positive'}
];

products=products.map(product=>({...product,channel:'online'}));
const grid = document.getElementById('productGrid');
const searchInput = document.getElementById('searchInput');
const emptyState = document.getElementById('emptyState');
const vendorResults = document.getElementById('vendorResults');
const vendorResultsGrid = document.getElementById('vendorResultsGrid');
function readSaved(){try { const ids=JSON.parse(localStorage.getItem('pricewise-saved') || '[]'); return new Set(Array.isArray(ids)?ids.filter(Number.isInteger):[]); } catch { return new Set(); }}
let watched = readSaved();
let savedOnly=false;
let selected=new Set();
let lastFocus=null;
function saveWatchlist(){try{localStorage.setItem('pricewise-saved',JSON.stringify([...watched]));}catch{} document.getElementById('watchCount').textContent=watched.size;}
function updateTray(){document.getElementById('compareTray').hidden=!selected.size;document.getElementById('compareCount').textContent=`${selected.size} of 3 selected`;document.getElementById('compareSelected').disabled=selected.size<2;}
function openDrawer(){lastFocus=document.activeElement;const drawer=document.getElementById('compareDrawer');drawer.inert=false;drawer.classList.add('open');drawer.setAttribute('aria-hidden','false');document.getElementById('overlay').classList.add('show');document.body.style.overflow='hidden';document.getElementById('closeDrawer').focus();}
let visibleProducts = [...products];
let vendorSearchId = 0;
let vendorController;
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
    const seller=document.createElement('small');seller.textContent=(source.retailer||new URL(source.url).hostname)+(Number.isFinite(source.price)&&source.currency==='KES'?' ? '+money(source.price):'');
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

function render(items){
  grid.innerHTML = items.map(p=>`<article class="card">
    <div class="card-media"><img src="${p.image}" alt="${p.name}" loading="lazy"><span class="badge">${p.badge}</span><button class="watch-btn ${watched.has(p.id)?'active':''}" data-watch="${p.id}" aria-pressed="${watched.has(p.id)}" aria-label="Save ${p.name}">${watched.has(p.id)?'♥':'♡'}</button></div>
    <div class="card-body"><div class="retailer">Best price from ${p.store}</div><h3>${p.name}</h3>
      <div class="rating"><span class="stars">★★★★★</span><strong>${p.rating}</strong><span>(${p.reviews.toLocaleString()} reviews)</span></div>
      <div class="price-row"><div><span class="price">${money(p.price)}</span><span class="old-price">${money(p.oldPrice)}</span></div><span class="save">Save ${p.savings}%</span></div>
      <label class="shortlist"><input type="checkbox" data-select="${p.id}" ${selected.has(p.id)?'checked':''}> Add to comparison</label><button class="compare-btn" data-compare="${p.id}">Compare & view insights</button>
    </div></article>`).join('');
  emptyState.hidden = items.length !== 0;
  document.getElementById("resultCount").textContent=`${items.length} sample product${items.length===1?"":"s"}${savedOnly?" in your saved list":""}`;
}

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

function showVendorResults(query, data, searchId){
  if(searchId !== vendorSearchId) return;
  const sources = Array.isArray(data.sources) ? data.sources : [];
  vendorResultsGrid.replaceChildren();
  document.getElementById('vendorResultsCount').textContent = sources.length ? `${sources.length} sourced listings` : '';
  const status=document.getElementById('vendorResultsStatus');
  if(!sources.length){
    status.textContent='No retailer products found. Try a more specific product name.';
    vendorResults.hidden = false;
    grid.hidden = true;
    emptyState.hidden=true;
    return;
  }
  status.textContent='';
  sources.forEach(source=>{
    const card=document.createElement('article');
    card.className='vendor-result-card';
    const image=createVendorImage(source,source.title || query);
    card.appendChild(image);
    const title=document.createElement('h4');
    title.textContent=source.title || 'Retailer listing';
    const priceMatch=(source.excerpt || '').match(/\b(KES|KShs?|Ksh)\s*([\d,]+(?:\s*\.\s*\d{1,2})?)/i);
    const price=document.createElement('strong');
    price.className='vendor-result-price';
    price.textContent=Number.isFinite(source.price)&&source.currency==='KES' ? money(source.price) : priceMatch ? `${priceMatch[1].toUpperCase()} ${priceMatch[2].replace(/\s+/g,'')}` : 'Check price at retailer';
    const link=document.createElement('a');
    link.href=source.url;
    link.target='_blank';
    link.rel='noopener noreferrer';
    link.textContent='View retailer listing';
    const seller=document.createElement('p');
    seller.className='retailer';
    seller.textContent=new URL(source.url).hostname.replace(/^www\./,'');
    card.append(title,seller,price,link);
    vendorResultsGrid.appendChild(card);
  });
  document.getElementById('vendorResultsTitle').textContent=`Retailer offers for “${query}”`;
  vendorResults.hidden=false;
  grid.hidden=true;
  emptyState.hidden=true;
}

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
  grid.hidden=true;
  emptyState.hidden=true;
  const normalizedQuery=query.toLowerCase();
  const matchingProduct=products.find(product=>
    `${product.name} ${product.category}`.toLowerCase().includes(normalizedQuery) ||
    normalizedQuery.split(/\s+/).every(term=>`${product.name} ${product.category}`.toLowerCase().includes(term))
  );
  const product=matchingProduct || {name:query,category:query};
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
    grid.hidden=false;
    emptyState.hidden=visibleProducts.length!==0;
  }finally{
    clearTimeout(timeout);
    if(searchId===vendorSearchId)setSearchBusy(false);
  }
}

function filterProducts(query=''){
  const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const channel=document.getElementById('channelSelect').value;
  const category=document.getElementById('categorySelect').value;
  const budget=document.getElementById('maxPrice').value;
  visibleProducts=products.filter(p=>terms.every(term=>`${p.name} ${p.category} ${p.store}`.toLowerCase().includes(term)) && (channel==='all'||p.channel===channel) && (category==='all'||p.category===category) && (budget===''||p.price<=Number(budget)) && (!savedOnly||watched.has(p.id)) && (!document.getElementById('dealsOnly').checked||p.savings>=15));

  sortProducts(document.getElementById('sortSelect').value);
}

function sortProducts(type){
  const sorted=[...visibleProducts];
  if(type==='price-low')sorted.sort((a,b)=>a.price-b.price);
  if(type==='rating')sorted.sort((a,b)=>b.rating-a.rating);
  if(type==='savings')sorted.sort((a,b)=>b.savings-a.savings);
  if(type==='recommended')sorted.sort((a,b)=>b.reviews-a.reviews);
  render(sorted);
}

function openComparison(id){
  const p=products.find(item=>item.id===Number(id));
  if(!p)return;
  document.getElementById('drawerTitle').textContent='Worth it?';
  document.getElementById('drawerContent').innerHTML=`
    <div class="ai-hero"><img src="${p.image}" alt=""><div><div class="retailer">BEST OFFER · ${p.store}</div><h3>${p.name}</h3><div class="rating"><span class="stars">★★★★★</span><strong>${p.rating}</strong></div><div><span class="price">${money(p.price)}</span><span class="old-price">${money(p.oldPrice)}</span></div></div></div>
    <div class="sentiment"><div><strong>${p.sentiment}</strong><span>sample review sentiment</span></div><div><strong>${p.savings}%</strong><span>below list price</span></div><div><strong>${p.rating}/5</strong><span>sample rating</span></div></div>
    <div class="analysis-box vendor-search"><h3>More vendors &amp; current prices</h3><p>Search the web for retailer offers for this product. Prices and stock can change; confirm them with the retailer.</p><button class="compare-btn" id="findVendorOffers">Find vendor offers online</button><div id="vendorOfferResults" aria-live="polite"></div></div>
    <div class="analysis-box"><h3>AI buying advice</h3><p id="aiSummary" aria-live="polite">Preparing advice?</p></div>
    <button class="compare-btn" id="generateAiSummary">Generate AI advice</button>
    <div class="analysis-box"><h3>What buyers love</h3><ul>${p.pros.map(x=>`<li>${x}</li>`).join('')}</ul></div>
    <div class="analysis-box"><h3>Things to consider</h3><ul>${p.cons.map(x=>`<li>${x}</li>`).join('')}</ul></div>`;
  openDrawer();
  document.getElementById('generateAiSummary').addEventListener('click',()=>generateAiSummary(p));
  document.getElementById('findVendorOffers').addEventListener('click',()=>findVendorOffers(p));
  generateAiSummary(p);

}

async function findVendorOffers(product){
  const button=document.getElementById('findVendorOffers');
  const results=document.getElementById('vendorOfferResults');
  if(!button || !results) return;
  button.disabled=true;
  button.textContent='Searching retailer pages...';
  results.textContent='Searching for current vendor listings and prices...';
  try{
    const data=await requestAI('/api/ai/offers',product);
    results.replaceChildren();
    if(data.sources && data.sources.length){
      const heading=document.createElement('h4');
      heading.textContent='Sources and retailer listings';
      results.appendChild(heading);
      data.sources.forEach(source=>{
        const card=document.createElement('article');
        card.className='vendor-source';
        const image=createVendorImage(source,source.title || product.name);
        card.appendChild(image);
        const link=document.createElement('a');
        link.href=source.url;
        link.target='_blank';
        link.rel='noopener noreferrer';
        link.textContent=source.title || new URL(source.url).hostname;
        card.appendChild(link);
        results.appendChild(card);
      });
    }else{
      const noSources=document.createElement('p');
      noSources.textContent='No verifiable retailer source pages were returned. Try a more specific product name or search again later.';
      results.appendChild(noSources);
    }
  }catch(error){
    results.textContent=error.message || 'Vendor search could not be completed. Please try again.';
  }finally{
    if(button.isConnected){
      button.disabled=false;
      button.textContent='Search again';
    }
  }
}

async function generateAiSummary(product){
  const summary = document.getElementById('aiSummary');
  const button = document.getElementById('generateAiSummary');
  button.disabled = true;
  button.textContent = 'Analyzing...';
  summary.textContent = 'Preparing your Kenyan-market product insights...';
  try {
    const data=await requestAI('/api/ai/summary',product);
    summary.textContent = data.summary || 'No product insights were returned. Please try again.';
  } catch(error) {
    summary.textContent = error.message || 'Product insights are temporarily unavailable. Please try again later.';
  } finally {
    button.disabled = false;
    button.textContent = 'Refresh product insights';
  }
}

function closeComparison(){
  document.getElementById('compareDrawer').classList.remove('open');
  document.getElementById('compareDrawer').setAttribute('aria-hidden','true');
  document.getElementById('overlay').classList.remove('show');
  document.getElementById('compareDrawer').inert=true;
  document.body.style.overflow='';
  if(lastFocus?.isConnected)lastFocus.focus();
}

function setupCatalog(){
  const categories=[...new Set(products.map(p=>p.category))];
  const select=document.getElementById('categorySelect');
  select.replaceChildren(new Option('All categories','all'),...categories.map(c=>new Option(c[0].toUpperCase()+c.slice(1),c)));
  saveWatchlist();filterProducts(searchInput.value);
}
setupCatalog();
async function loadProducts(){
 try{const response=await fetch('/api/products');if(!response.ok)throw new Error('Catalog unavailable');const data=await response.json();if(!Array.isArray(data.products))throw new Error('Invalid catalog');products=data.products;setupCatalog();if(!vendorResults.hidden){grid.hidden=true;emptyState.hidden=true;}}catch(error){document.getElementById('resultCount').textContent+=' ? Offline sample catalog';}
}
loadProducts();
function refreshCatalog(){cancelVendorSearch();vendorResults.hidden=true;grid.hidden=false;filterProducts(searchInput.value);}
['channelSelect','categorySelect','dealsOnly','maxPrice'].forEach(id=>document.getElementById(id).addEventListener('input',refreshCatalog));
searchInput.addEventListener('input',()=>{refreshCatalog();scheduleSuggestions();});
document.getElementById('searchForm').addEventListener('submit',e=>{e.preventDefault();submitProductSearch();});
document.getElementById('retailerSearch').addEventListener('click',submitProductSearch);
document.querySelectorAll('[data-search]').forEach(b=>b.addEventListener('click',()=>{searchInput.value=b.dataset.search;submitProductSearch();}));
document.getElementById('sortSelect').addEventListener('change',refreshCatalog);
function resetFilters(){closeSuggestions();searchInput.value='';['channelSelect','categorySelect'].forEach(id=>document.getElementById(id).value='all');document.getElementById('maxPrice').value='';document.getElementById('dealsOnly').checked=false;savedOnly=false;document.getElementById('savedFilter').setAttribute('aria-pressed','false');refreshCatalog();}
document.getElementById('clearSearch').addEventListener('click',resetFilters);
document.getElementById('resetFilters').addEventListener('click',resetFilters);
function toggleSaved(){savedOnly=!savedOnly;document.getElementById('savedFilter').setAttribute('aria-pressed',String(savedOnly));refreshCatalog();document.getElementById('products').scrollIntoView({behavior:'smooth'});}
document.getElementById('savedFilter').addEventListener('click',toggleSaved);
document.getElementById('closeDrawer').addEventListener('click',closeComparison);
document.getElementById('overlay').addEventListener('click',closeComparison);
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeComparison()});
grid.addEventListener('click',e=>{
  const compare=e.target.closest('[data-compare]');
  const watch=e.target.closest('[data-watch]');
  if(compare)openComparison(compare.dataset.compare);
  if(watch){const id=Number(watch.dataset.watch);watched.has(id)?watched.delete(id):watched.add(id);saveWatchlist();filterProducts(searchInput.value)}
});
document.getElementById('watchlistBtn').addEventListener('click',toggleSaved);
document.getElementById('aiDemoBtn').addEventListener('click',()=>openComparison(1));

const carouselSlides = [...document.querySelectorAll('.slide')];
const carouselDots = [...document.querySelectorAll('.dot')];
let carouselIndex = 0;
function showSlide(index){
  carouselIndex = (index + carouselSlides.length) % carouselSlides.length;
  carouselSlides.forEach((slide, i) => slide.classList.toggle('active', i === carouselIndex));
  carouselDots.forEach((dot, i) => dot.classList.toggle('active', i === carouselIndex));
  const heroImage = carouselSlides[carouselIndex].querySelector('img');
  document.querySelector('.hero').style.setProperty('--hero-image', `url("${heroImage.src}")`);
}
carouselDots.forEach(dot => dot.addEventListener('click', () => showSlide(Number(dot.dataset.slide))));
showSlide(0);


grid.addEventListener('change',e=>{if(!e.target.matches('[data-select]'))return;const id=Number(e.target.dataset.select);if(e.target.checked&&selected.size>=3){e.target.checked=false;document.getElementById('resultCount').textContent='You can compare up to 3 products. Remove one to add another.';return;}e.target.checked?selected.add(id):selected.delete(id);updateTray();});
document.getElementById('clearComparison').addEventListener('click',()=>{selected.clear();updateTray();filterProducts(searchInput.value);});
document.getElementById('compareSelected').addEventListener('click',()=>{
 const items=products.filter(p=>selected.has(p.id));if(items.length<2)return;
 document.getElementById('drawerTitle').textContent='Compare your shortlist';
 const rows=[['Sample price',p=>money(p.price)],['Retailer',p=>p.store],['Category',p=>p.category],['Market',p=>p.channel || 'online'],['Sample rating',p=>`${p.rating}/5`],['Sample savings',p=>`${p.savings}%`]];
 document.getElementById('drawerContent').innerHTML=`<p class="catalog-note">Sample catalog data. Compare matching models, sizes and warranties with each retailer before buying.</p><div class="table-scroll"><table><caption>Selected product comparison</caption><thead><tr><th scope="col">Feature</th>${items.map(p=>`<th scope="col">${p.name}</th>`).join('')}</tr></thead><tbody>${rows.map(([label,value])=>`<tr><th scope="row">${label}</th>${items.map(p=>`<td>${value(p)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;openDrawer();
});
document.getElementById('compareDrawer').addEventListener('keydown',e=>{if(e.key!=='Tab')return;const els=[...e.currentTarget.querySelectorAll('button,a[href],input,select,summary')].filter(el=>!el.disabled);const first=els[0],last=els[els.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}});
