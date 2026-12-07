const test=require('node:test');
const assert=require('node:assert/strict');
const {searchRetailers,decodeText,matchesQuery}=require('../retailer-search.cjs');
test('source feeds supply correct images, currency units and match whole search terms',async()=>{
 const original=global.fetch;let requests=0;
 global.fetch=async url=>{
  requests++;const origin=new URL(url).origin;
  if(origin.includes('healthwise'))return new Response('{}',{status:503});
  return new Response(JSON.stringify([
   {name:'Brown Rice &#8211; 2kg',average_rating:'4.6',review_count:18,permalink:origin+'/product/brown-rice/',images:[{src:origin+'/uploads/brown-rice.jpg'}],prices:{price:'36500',currency_minor_unit:2,currency_code:'KES'}},
   {name:'Licorice',permalink:origin+'/product/licorice/',images:[],prices:{price:'999',currency_minor_unit:0,currency_code:'KES'}},
   {name:'Brown Rice bag',permalink:origin+'/product/brown-rice-bag/',images:[],prices:{price:'700',currency_minor_unit:0,currency_code:'KES'}},
   {name:'Brown Rice',permalink:'http://127.0.0.1/private',images:[],prices:{}}
  ]),{headers:{'Content-Type':'application/json'}});
 };
 try{
  const result=await searchRetailers('brown rice');assert.equal(result.sources.length,4);assert.equal(result.unavailableRetailers,1);
  const first=result.sources.find(s=>s.title.endsWith('2kg'));assert.equal(first.price,365);assert.equal(first.rating,4.6);assert.equal(first.reviewCount,18);assert(first.image.endsWith('/uploads/brown-rice.jpg'));
  assert.equal(result.sources.find(s=>s.title==='Brown Rice bag').image,null);
  await searchRetailers(' BROWN rice ');assert.equal(requests,3);
  assert.equal(matchesQuery('Licorice tablets','rice'),false);
  assert.equal(decodeText('Rice &amp; beans'),'Rice & beans');
  assert.deepEqual((await searchRetailers('ri')).sources,[]);assert.equal(requests,3);
 }finally{global.fetch=original;}
});
