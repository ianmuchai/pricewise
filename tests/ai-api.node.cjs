const test=require('node:test');
const assert=require('node:assert/strict');
const server=require('../server.js');
test('AI requests bound output and translate provider failures',async()=>{
 const nativeFetch=global.fetch;
 const previousKey=process.env.OPENROUTER_API_KEY;
 process.env.OPENROUTER_API_KEY='test-key';
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base=`http://127.0.0.1:${server.address().port}`;
 let status=200,request;
 global.fetch=async(url,options)=>{
  if(String(url).startsWith('https://openrouter.ai/')){request=JSON.parse(options.body);return new Response(JSON.stringify({choices:[{message:{content:'Generated advice',annotations:[]}}]}),{status});}
  return nativeFetch(url,options);
 };
 try{
  for(const path of ['/api/ai/summary','/api/ai/offers']){
   let response=await nativeFetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({product:{name:'Samsung Galaxy A16'}})});
   assert.equal(response.status,200);assert.equal((await response.json()).summary,'Generated advice');assert(request.max_tokens>0&&request.max_tokens<=1800);
   for(const upstream of [401,402,429,500]){
    status=upstream;response=await nativeFetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({product:{name:'Samsung'}})});
    assert.equal(response.status,upstream===429?429:upstream===500?502:503);assert((await response.json()).error);
   }
   status=200;
  }
 }finally{global.fetch=nativeFetch;if(previousKey===undefined)delete process.env.OPENROUTER_API_KEY;else process.env.OPENROUTER_API_KEY=previousKey;await new Promise(resolve=>server.close(resolve));}
});
