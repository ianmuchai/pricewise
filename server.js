const http = require('http');
const fs = require('fs');
const path = require('path');
const {searchRetailers}=require('./retailer-search.cjs');

const PORT = Number(process.env.PORT || 8080);
const root = typeof __dirname === 'string' ? __dirname : '/';
const PUBLIC = new Set(['/', '/index.html', '/css/styles.css', '/js/app.js']);

const envFile = path.join(root, '.env');
if (require.main === module && fs.existsSync(envFile)) {
  const entries = fs.readFileSync(envFile, 'utf8').split(/\r?\n/);
  entries.forEach((entry, index) => {
    const line = entry.trim();
    if (!line || line.startsWith('#')) return;
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) throw new Error(`Invalid .env entry on line ${index + 1}`);
    const value = match[2].replace(/^(["'])(.*)\1$/, '$2');
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  });
}

const supermarkets = [
  { id: 101, channel:'supermarket', name:'Fresh Milk 500ml', category:'groceries', store:'Naivas', location:'Nairobi CBD', price:68, oldPrice:72, rating:4.6, reviews:184, image:'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=700&q=85', badge:'In-store price', savings:6, pros:['Consistent freshness','Widely available'], cons:['Prices can vary by branch'], sentiment:'92% positive' },
  { id: 102, channel:'supermarket', name:'White Bread 400g', category:'groceries', store:'Quickmart', location:'Westlands', price:75, oldPrice:80, rating:4.4, reviews:96, image:'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=700&q=85', badge:'Branch offer', savings:6, pros:['Freshly baked','Good everyday value'], cons:['Check branch stock'], sentiment:'88% positive' },
  { id: 103, channel:'supermarket', name:'Brown Rice 2kg', category:'groceries', store:'Carrefour Kenya', location:'Two Rivers', price:330, oldPrice:365, rating:4.5, reviews:122, image:'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=700&q=85', badge:'Best supermarket value', savings:10, pros:['Good portion size','Reliable quality'], cons:['Availability may differ'], sentiment:'90% positive' }
];

const online = [
  { id:1, channel:'online', name:'Sony WH-1000XM5 Wireless Headphones', category:'headphones', image:'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=700&q=85', price:42700, oldPrice:51900, rating:4.8, reviews:2841, store:'Phone Place Kenya', badge:'AI top pick', savings:18, pros:['Exceptional noise cancellation','Clear call quality','Premium comfort'], cons:['Touch controls take practice'], sentiment:'94% positive' },
  { id:2, channel:'online', name:'AeroPress Go Travel Coffee Maker', category:'coffee', image:'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=700&q=85', price:4150, oldPrice:5190, rating:4.7, reviews:1936, store:'Jumia Kenya', badge:'Best value', savings:20, pros:['Fast, clean brewing','Compact and durable','Easy to maintain'], cons:['Produces one serving at a time'], sentiment:'91% positive' },
  { id:3, channel:'online', name:'Apple Watch SE 2nd Generation', category:'watch', image:'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=700&q=85', price:24570, oldPrice:32370, rating:4.6, reviews:4122, store:'iStore Kenya', badge:'Limited offer', savings:24, pros:['Reliable fitness tracking','Excellent iPhone integration','Bright Retina display'], cons:['No always-on display'], sentiment:'89% positive' }
];

const products = [...online, ...supermarkets];

function json(res, status, body){
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store'});
  res.end(JSON.stringify(body));
}
function aiFailure(res, status){
  if(status===401 || status===403) return json(res,503,{error:'AI access is unavailable. The site administrator needs to check the AI service configuration.'});
  if(status===402) return json(res,503,{error:'AI search is unavailable because the service has reached its spending limit. Please try again later.'});
  if(status===429) return json(res,429,{error:'AI is busy with too many requests. Please wait a moment and try again.'});
  return json(res,502,{error:'The AI service is temporarily unavailable. Please try again.'});
}
function readBody(req){return new Promise((resolve,reject)=>{let data='';req.on('data',chunk=>{data+=chunk;if(data.length>1e6)req.destroy();});req.on('end',()=>resolve(data));req.on('error',reject);});}

const retailerImageDomains = [
  'carrefour.ke',
  'quickmart.co.ke',
  'naivas.online',
  'jumia.co.ke',
  'kilimall.co.ke',
  'greenspoon.co.ke',
  'healthwise.co.ke',
  'edgexm.co.ke',
  'urbanmall.co.ke',
  'hotpoint.co.ke',
  'avechi.co.ke',
  'mydawa.com'
];

function isRetailerHost(hostname){
  return retailerImageDomains.some(domain=>hostname===domain || hostname.endsWith('.'+domain));
}

async function retailerProductImage(pageUrl){
  let parsedUrl;
  try{
    parsedUrl=new URL(pageUrl);
  }catch(error){
    return null;
  }
  if(parsedUrl.protocol!=='https:' || !isRetailerHost(parsedUrl.hostname) || parsedUrl.username || parsedUrl.password) return null;

  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),4000);
  try{
    let response;
    for(let redirects=0;redirects<=3;redirects++){
      response=await fetch(parsedUrl.href,{
        headers:{Accept:'text/html'},
        redirect:'manual',
        signal:controller.signal
      });
      if(![301,302,303,307,308].includes(response.status)) break;
      const location=response.headers.get('location');
      if(!location) return null;
      const redirectUrl=new URL(location,parsedUrl);
      if(redirectUrl.protocol!=='https:' || !isRetailerHost(redirectUrl.hostname) || redirectUrl.username || redirectUrl.password) return null;
      parsedUrl=redirectUrl;
    }
    if(!response.ok || !(response.headers.get('content-type')||'').includes('text/html') || !response.body) return null;
    const reader=response.body.getReader();
    const chunks=[];
    let length=0;
    while(length<524288){
      const {done,value}=await reader.read();
      if(done) break;
      const chunk=value.subarray(0,524288-length);
      chunks.push(chunk);
      length+=chunk.length;
      if(chunk.length<value.length) break;
    }
    await reader.cancel();
    const html=Buffer.concat(chunks).toString('utf8');
    const tags=html.match(/<meta\b[^>]*>/gi)||[];
    const productImageCandidates=[];
    const openGraphImageCandidates=[];
    let openGraphType='';
    for(const tag of tags){
      const property=tag.match(/\b(?:property|name)\s*=\s*(["'])(.*?)\1/i)?.[2]?.toLowerCase();
      const content=tag.match(/\bcontent\s*=\s*(["'])(.*?)\1/i)?.[2];
      if(property==='og:type' && content) openGraphType=content.toLowerCase();
      if(['og:image','og:image:url','twitter:image','twitter:image:src'].includes(property)){
        if(content) openGraphImageCandidates.push(content);
      }
    }
    for(const script of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
      try{
        const collectProductImages=value=>{
          if(Array.isArray(value)) return value.forEach(collectProductImages);
          if(!value || typeof value!=='object') return;
          const types=Array.isArray(value['@type']) ? value['@type'] : [value['@type']];
          if(types.includes('Product')){
            const images=Array.isArray(value.image) ? value.image : [value.image];
            images.forEach(image=>{
              if(typeof image==='string') productImageCandidates.push(image);
              else if(image && typeof image.url==='string') productImageCandidates.push(image.url);
            });
          }
          Object.values(value).forEach(collectProductImages);
        };
        collectProductImages(JSON.parse(script[1]));
      }catch(error){
        continue;
      }
    }
    const pageProductId=parsedUrl.pathname.match(/\/p\/(\d+)(?:\/|$)/)?.[1];
    const isProductOgPage=openGraphType==='product' || /\/(?:product|products|listing)\/[^/]+/.test(parsedUrl.pathname) || /\.html$/.test(parsedUrl.pathname);
    const candidates=[...productImageCandidates];
    if(isProductOgPage || (pageProductId && openGraphImageCandidates.some(image=>image.includes(pageProductId)))){
      candidates.push(...openGraphImageCandidates);
    }
    for(const candidate of candidates){
      try{
        const imageUrl=new URL(candidate.replace(/&amp;/g,'&'),parsedUrl);
        if(imageUrl.protocol==='https:') return imageUrl.href;
      }catch(error){
        continue;
      }
    }
  }catch(error){
    return null;
  }finally{
    clearTimeout(timeout);
  }
  return null;
}

const server = http.createServer(async (req,res)=>{
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if(req.method === 'GET' && url.pathname === '/api/search'){
    const query=(url.searchParams.get('q')||'').trim();
    if(query.length>120)return json(res,400,{error:'Please use a shorter product name.'});
    try{return json(res,200,await searchRetailers(query));}
    catch{return json(res,503,{error:'Product suggestions are temporarily unavailable. Please use Search to try more retailers.'});}
  }
  if(req.method === 'GET' && url.pathname === '/api/products'){
    const query=(url.searchParams.get('q')||'').trim().toLowerCase();
    const channel=url.searchParams.get('channel');
    const filtered=products.filter(p=>(!query || `${p.name} ${p.category} ${p.store}`.toLowerCase().includes(query)) && (!channel || channel==='all' || p.channel===channel));
    return json(res,200,{products:filtered,source:'demo',updatedAt:new Date().toISOString()});
  }
  if(req.method === 'POST' && url.pathname === '/api/ai/offers'){
    const apiKey=process.env.OPENROUTER_API_KEY;
    if(!apiKey) return json(res,503,{error:'AI service is not configured. Please try again later.'});
    let body;
    try{
      body=JSON.parse(await readBody(req));
    }catch(error){
      return json(res,400,{error:'A valid JSON product is required.'});
    }
    if(!body || !body.product || typeof body.product.name !== 'string' || !body.product.name.trim()){
      return json(res,400,{error:'A product name is required.'});
    }
    try{
      const response=await fetch('https://openrouter.ai/api/v1/chat/completions',{
        method:'POST',
        signal:AbortSignal.timeout(55000),
        headers:{
          'Content-Type':'application/json',
          'Authorization':'Bearer ' + apiKey,
          'HTTP-Referer':process.env.OPENROUTER_SITE_URL || ('http://localhost:' + PORT),
          'X-Title':'Pricewise'
        },
        body:JSON.stringify({
          model:process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini',
          plugins:[{
            id:'web',
            engine:'exa',
            max_results:10,
            include_domains:retailerImageDomains
          }],
          messages:[
            {role:'system',content:'You compare shopping offers in Kenya using web search. Search the supplied Kenyan supermarkets and retailers. Report only offers and prices explicitly present in search results. Never invent vendors, prices, stock, delivery, product equivalence, or images. Distinguish exact product matches from similar brands, sizes, or variants. Cover as many different relevant retailers as results support, not multiple duplicate category pages from one retailer. If fewer than three unique sellers are found, say so plainly. Keep the summary concise and refer to sources by their titles.'},
            {role:'user',content:'Search across Kenyan supermarkets and vendors including Carrefour Kenya, Quickmart, Naivas, Jumia, Kilimall, Greenspoon, Healthwise, Edgex, UrbanMall, Hotpoint and Avechi. Find seller product pages for: ' + JSON.stringify(body.product) + '. Prefer a spread of different sellers and exact same brand/size/variant; clearly label alternatives. Include KES prices only when explicitly shown in a seller result.'}
          ],
          max_tokens:1800,
          temperature:0.2
        })
      });
      if(!response.ok){
        console.error('OpenRouter web search failed with status ' + response.status);
        return aiFailure(res,response.status);
      }
      const data=await response.json();
      const message=data.choices?.[0]?.message;
      const citedSources=(Array.isArray(message?.annotations) ? message.annotations : [])
        .filter(annotation=>annotation.type==='url_citation' && annotation.url_citation)
        .map(annotation=>annotation.url_citation)
        .filter(source=>{
          try{
            const parsedSource=new URL(source.url);
            return parsedSource.protocol==='https:' && isRetailerHost(parsedSource.hostname);
          }catch(error){return false}
        })
        .filter((source,index,all)=>all.findIndex(candidate=>candidate.url===source.url)===index)
        .map(source=>({title:source.title || new URL(source.url).hostname,url:source.url,excerpt:source.content || ''}));
      const uniqueSellerSources=[];
      const additionalSellerSources=[];
      const seenSellerHosts=new Set();
      citedSources.forEach(source=>{
        const sellerHost=new URL(source.url).hostname.replace(/^www\./,'');
        if(seenSellerHosts.has(sellerHost)) additionalSellerSources.push(source);
        else{
          seenSellerHosts.add(sellerHost);
          uniqueSellerSources.push(source);
        }
      });
      const sources=await Promise.all([...uniqueSellerSources,...additionalSellerSources].map(async source=>({
        ...source,
        image:await retailerProductImage(source.url)
      })));
      return json(res,200,{summary:typeof message?.content==='string' ? message.content : '',sources});
    }catch(error){
      console.error('OpenRouter web search failed:',error.message);
      if(error.name==='TimeoutError' || error.name==='AbortError')return json(res,504,{error:'Retailer search took too long. Please try again with a specific product name.'});
      return json(res,502,{error:'Vendor search could not be completed. Check your connection and try again.'});
    }
  }
  if(req.method === 'POST' && url.pathname === '/api/ai/summary'){
    const apiKey=process.env.OPENROUTER_API_KEY;
    if(!apiKey) return json(res,503,{error:'AI service is not configured. Please try again later.'});
    let body;
    try{
      body=JSON.parse(await readBody(req));
    }catch(error){
      return json(res,400,{error:'A valid JSON product is required.'});
    }
    if(!body || typeof body.product !== 'object' || body.product === null || Array.isArray(body.product)){
      return json(res,400,{error:'A product is required.'});
    }
    try{
      const response=await fetch('https://openrouter.ai/api/v1/chat/completions',{
        method:'POST',
        signal:AbortSignal.timeout(55000),
        headers:{
          'Content-Type':'application/json',
          'Authorization':'Bearer ' + apiKey,
          'HTTP-Referer':process.env.OPENROUTER_SITE_URL || ('http://localhost:' + PORT),
          'X-Title':'Pricewise'
        },
        body:JSON.stringify({
          model:process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini',
          messages:[
            {role:'system',content:'You are a Kenya shopping advisor. Give three concise paragraphs. The supplied catalog prices and review statistics are sample data, not verified reviews or offers. Explicitly describe them as sample data. Do not invent review consensus, price history, stock, warranties, or delivery. Distinguish general product advice from supplied facts. Recommend confirming current details with the retailer.'},
            {role:'user',content:'Analyze this Kenyan-market product and its supplied reviews: ' + JSON.stringify(body.product) + '. Cover value, review sentiment, and Kenyan buyer advice.'}
          ],
          max_tokens:600,
          temperature:0.4
        })
      });
      if(!response.ok){
        console.error('OpenRouter request failed with status ' + response.status);
        return aiFailure(res,response.status);
      }
      const data=await response.json();
      return json(res,200,{summary:data.choices?.[0]?.message?.content || ''});
    }catch(error){
      console.error('OpenRouter request failed:',error.message);
      if(error.name==='TimeoutError' || error.name==='AbortError')return json(res,504,{error:'AI advice took too long. Please try again.'});
      return json(res,502,{error:'Product insights could not be generated. Check your connection and try again.'});
    }
  }
  if(req.method === 'GET' && PUBLIC.has(url.pathname)){
    const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
    const full=path.join(root,file);
    const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8'};
    return fs.readFile(full,(error,data)=>{if(error){res.writeHead(404);return res.end('Not found')};res.writeHead(200,{'Content-Type':types[path.extname(full)]||'application/octet-stream'});res.end(data)});
  }
  json(res,404,{error:'Not found'});
});
module.exports = server;
if (require.main === module) server.listen(PORT,()=>console.log(`Pricewise running at http://localhost:${PORT}`));
