const retailers = [
  {name:'Avechi', origin:'https://avechi.co.ke'},
  {name:'Greenspoon', origin:'https://greenspoon.co.ke'},
  {name:'Healthwise', origin:'https://healthwise.co.ke'}
];
const cache = new Map();
const pending = new Map();
function decodeText(value){
  return String(value || '').replace(/<[^>]*>/g,'').replace(/&#(x[0-9a-f]+|\d+);/gi,(_,code)=>{const point=code[0].toLowerCase()==='x'?parseInt(code.slice(1),16):Number(code);return point>0&&point<=0x10ffff?String.fromCodePoint(point):'';}).replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&apos;|&#039;/g,"'").replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
}
function httpsURL(value, origin){
 if(typeof value!=='string'||!value.trim())return null;
 try{const url=new URL(value,origin);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null;}catch{return null;}
}
function matchesQuery(title,query){
 const words=title.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
 return (query.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).every(term=>words.some(word=>word.startsWith(term)));
}
async function fetchRetailer(retailer,query){
 const url=new URL('/wp-json/wc/store/v1/products',retailer.origin);
 url.searchParams.set('search',query);url.searchParams.set('per_page','12');
 const response=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(5500)});
 if(!response.ok)throw new Error('Retailer unavailable');
 const data=await response.json();
 if(!Array.isArray(data))throw new Error('Invalid retailer feed');
 return data.flatMap(product=>{
   const title=decodeText(product.name),link=httpsURL(product.permalink,retailer.origin);
   if(!link || new URL(link).hostname!==new URL(retailer.origin).hostname || !matchesQuery(title,query))return [];
   const images=Array.isArray(product.images)?product.images:[];
   const image=httpsURL(images[0]?.src || images[0]?.thumbnail,retailer.origin);
   const minor=Number(product.prices?.currency_minor_unit);
   const raw=product.prices?.price;
   const price=typeof raw==='string'&&/^\d+$/.test(raw)&&Number.isInteger(minor)&&minor>=0&&minor<=4?Number(raw)/10**minor:null;
   const reviewCount=Number(product.review_count || product.rating_count || 0);
   const average=Number(product.average_rating);
   const rating=Number.isFinite(average)&&average>0&&average<=5&&Number.isInteger(reviewCount)&&reviewCount>0?average:null;
   return [{rating,reviewCount:rating===null?0:reviewCount,title,url:link,image,thumbnail:httpsURL(images[0]?.thumbnail,retailer.origin)||image,price,currency:product.prices?.currency_code||null,retailer:retailer.name,excerpt:'',source:'retailer-feed'}];
 });
}
async function searchRetailers(query, {browse=false}={}){
 const key=query.trim().toLowerCase().replace(/\s+/g,' ').slice(0,120);
 if(key.length<3&&!browse)return {sources:[],retailersChecked:0,unavailableRetailers:0};
 const cacheKey=browse?'__browse__':key;
 const saved=cache.get(cacheKey);
 if(saved&&saved.expires>Date.now())return saved.data;
 if(pending.has(cacheKey))return pending.get(cacheKey);
 const task=(async()=>{
  const results=await Promise.allSettled(retailers.map(retailer=>fetchRetailer(retailer,key)));
  const lists=results.filter(result=>result.status==='fulfilled').map(result=>result.value);
  const sources=[];for(let i=0;i<12;i++)for(const list of lists)if(list[i])sources.push(list[i]);
  const distinct=[...new Map(sources.map(source=>[source.url,source])).values()];
  distinct.sort((a,b)=>Number(Boolean(b.image))-Number(Boolean(a.image)) || Number(b.title.toLowerCase().startsWith(key))-Number(a.title.toLowerCase().startsWith(key)));
  const data={sources:distinct.slice(0,24),retailersChecked:results.filter(r=>r.status==='fulfilled').length,unavailableRetailers:results.filter(r=>r.status==='rejected').length};
  if(cache.size>=150)cache.delete(cache.keys().next().value);
  cache.set(cacheKey,{data,expires:Date.now()+(data.unavailableRetailers?30000:300000)});
  return data;
 })();
 pending.set(cacheKey,task);
 try{return await task;}finally{pending.delete(cacheKey);}
}
module.exports={searchRetailers,decodeText,matchesQuery};
