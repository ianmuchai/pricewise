const { test, expect } = require('@playwright/test');
test.beforeEach(async({page})=>{await page.route('**/api/products',route=>route.fulfill({json:offers}));await page.route('**/api/search?**',route=>route.fulfill({json:{sources:[]}}));});
const offers={summary:'Compare storage and warranty before buying.',sources:[{title:'Samsung Galaxy A16 128GB',url:'https://avechi.co.ke/product/samsung-galaxy-a16-4g/',excerpt:'Samsung Galaxy A16 KES 20,999',image:'https://avechi.co.ke/source-product.jpg'}]};
test('main search finds a product outside the sample catalog',async({page})=>{
 let requested;
 await page.route('**/source-product.jpg',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'}));
 await page.route('**/api/ai/offers',async route=>{requested=route.request().postDataJSON();await route.fulfill({json:offers});});
 await page.goto('/');await expect(page.locator('.vendor-result-card')).toHaveCount(1);
 await page.getByRole('combobox', {name:'Search products'}).fill('Samsung Galaxy A16');
 await page.getByRole('combobox', {name:'Search products'}).press('Enter');
 await expect(page.getByRole('link',{name:'View retailer listing'})).toBeVisible();
 expect(requested.product.name).toBe('Samsung Galaxy A16');
 await expect(page.locator('#vendorAiSummary')).toHaveCount(0);
 await expect(page.locator('#vendorResults')).not.toContainText(offers.summary);
 await expect(page.locator('#vendorResults .vendor-image img')).toHaveAttribute('src',offers.sources[0].image);
 await expect(page.locator('#emptyState')).toBeHidden();
 await expect(page.locator('#searchForm button')).toHaveText('Search');
});
test('loading is visible and clearing search cancels stale results',async({page})=>{
 let finish;
 await page.route('**/api/ai/offers',async route=>{await new Promise(resolve=>finish=resolve);await route.fulfill({json:offers}).catch(()=>{});});
 await page.goto('/');await page.getByRole('combobox', {name:'Search products'}).fill('Samsung');await page.locator('#searchForm button').click();
 await expect(page.locator('#vendorResults')).toHaveAttribute('aria-busy','true');
 await expect(page.locator('#emptyState')).toBeHidden();
 await page.getByRole('combobox', {name:'Search products'}).fill('');finish();
 await expect(page.locator('#vendorResults')).toBeHidden();
 await expect(page.locator('.vendor-result-card')).toHaveCount(0);
});
test('opening insights generates AI advice and reports failures clearly',async({page})=>{
 let requests=0;
 await page.route('**/api/ai/summary',async route=>{requests++;await route.fulfill(requests===1?{json:{summary:'AI advice: compare warranty and comfort.'}}:{status:503,json:{error:'AI is temporarily unavailable. Please try again.'}});});
 await page.goto('/');await page.getByRole('button',{name:'View product advice'}).first().click();
 await expect(page.locator('#aiSummary')).toHaveText('AI advice: compare warranty and comfort.');expect(requests).toBe(1);
 await page.locator('#generateAiSummary').click();await expect(page.locator('#aiSummary')).toContainText('temporarily unavailable');await expect(page.locator('#generateAiSummary')).toBeEnabled();
});
test('search errors allow retry without leaving a loading state',async({page})=>{
 let requests=0;
 await page.route('**/api/ai/offers',async route=>{requests++;await route.fulfill(requests===1?{status:502,json:{error:'Retailer search is temporarily unavailable. Try again.'}}:{json:offers});});
 await page.goto('/');await page.getByRole('combobox', {name:'Search products'}).fill('Samsung');await page.locator('#searchForm button').click();
 await expect(page.locator('#vendorResultsStatus')).toContainText('temporarily unavailable');await expect(page.locator('#vendorResults')).toHaveAttribute('aria-busy','false');
 await page.locator('#retailerSearch').click();await expect(page.getByRole('link',{name:'View retailer listing'})).toBeVisible();
});

test('no sourced products does not fall back to generated comparison notes',async({page})=>{
 await page.route('**/api/ai/offers',route=>route.fulfill({json:{summary:'AI-generated notes that should not be displayed',sources:[]}}));
 await page.goto('/');await page.getByRole('combobox', {name:'Search products'}).fill('Unavailable product');await page.locator('#searchForm button').click();
 await expect(page.locator('#vendorResultsStatus')).toHaveText('No retailer products found. Try a more specific product name.');
 await expect(page.locator('#vendorResults')).not.toContainText('AI-generated notes');
 await expect(page.locator('#productGrid')).toHaveCount(0);
});

test('typing finds real source products with photos without submitting or calling AI',async({page})=>{
 let searches=0;
 await page.route('**/api/ai/offers',()=>{throw new Error('Typing must not trigger AI web search');});
 await page.route('**/source-product.jpg',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'}));
 await page.route('**/api/search?**',async route=>{searches++;await route.fulfill({json:{sources:offers.sources.map(source=>({...source,price:20999,currency:'KES',retailer:'Avechi'}))}});});
 await page.goto('/');const input=page.getByRole('combobox',{name:'Search products'});
 await input.fill('Sam');await input.fill('Sams');await input.fill('Samsung');
 await expect(page.locator('#searchSuggestions').getByRole('option')).toHaveCount(1);
 expect(searches).toBe(1);
 await expect(page.locator('#productGrid')).toHaveCount(0);
 await expect(page.locator('#vendorResultsGrid .vendor-image img')).toHaveAttribute('src',offers.sources[0].image);
 await expect(page.locator('#vendorResultsGrid .vendor-result-price')).toContainText('20,999');
 await input.press('ArrowDown');await expect(input).toHaveAttribute('aria-activedescendant','suggestion-0');
 await input.press('Enter');await expect(page.locator('#suggestionsPanel')).toBeHidden();
 await expect(input).toHaveValue(offers.sources[0].title);
 await expect(page.locator('.vendor-result-card')).toHaveCount(1);
});
test('clearing input cancels suggestions and does not display an old response',async({page})=>{
 let finish;
 await page.route('**/api/search?**',async route=>{await new Promise(resolve=>finish=resolve);await route.fulfill({json:{sources:offers.sources}}).catch(()=>{});});
 await page.goto('/');const input=page.getByRole('combobox',{name:'Search products'});await input.fill('Samsung');
 await expect(page.locator('#suggestionStatus')).toHaveText('Finding products...');await input.fill('');finish();
 await expect(page.locator('#suggestionsPanel')).toBeHidden();await expect(input).toHaveAttribute('aria-expanded','false');
 await expect(page.locator('#vendorResults')).toBeHidden();
});

test('mobile suggestion menu fits within the viewport',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.route('**/api/search?**',route=>route.fulfill({json:{sources:offers.sources}}));
 await page.goto('/');await page.locator('#searchInput').fill('Samsung');await page.locator('#searchSuggestions .suggestion-row').first().waitFor();
 const size=await page.evaluate(()=>({content:document.documentElement.scrollWidth,viewport:innerWidth}));expect(size.content).toBeLessThanOrEqual(size.viewport);
 const menu=await page.locator('#suggestionsPanel').boundingBox();expect(menu.x).toBeGreaterThanOrEqual(0);expect(menu.x+menu.width).toBeLessThanOrEqual(size.viewport);
});

test('sorts actual results by price and rating with missing values last',async({page})=>{
 const sources=[
  {title:'Unpriced item',url:'https://avechi.co.ke/product/unknown',price:null,rating:null},
  {title:'Budget item',url:'https://avechi.co.ke/product/budget',price:100,rating:4.2,reviewCount:12},
  {title:'Best rated item',url:'https://avechi.co.ke/product/rated',price:300,rating:4.9,reviewCount:5},
  {title:'Popular item',url:'https://avechi.co.ke/product/popular',price:200,rating:4.5,reviewCount:40}
 ].map(source=>({...source,currency:'KES',retailer:'Avechi'}));
 await page.route('**/api/products',route=>route.fulfill({json:{sources}}));
 await page.goto('/');await expect(page.locator('.vendor-result-card')).toHaveCount(4);
 const titles=()=>page.locator('.vendor-result-card h4').allTextContents();
 await page.locator('#sortSelect').selectOption('price-low');expect(await titles()).toEqual(['Budget item','Popular item','Best rated item','Unpriced item']);
 await page.locator('#sortSelect').selectOption('price-high');expect(await titles()).toEqual(['Best rated item','Popular item','Budget item','Unpriced item']);
 await page.locator('#sortSelect').selectOption('rating');expect(await titles()).toEqual(['Best rated item','Popular item','Budget item','Unpriced item']);
 await page.locator('#sortSelect').selectOption('reviews');expect((await titles())[0]).toBe('Popular item');
 await page.locator('#maxPrice').fill('150');expect(await titles()).toEqual(['Budget item']);
 await page.locator('#resetFilters').click();await expect(page.locator('.vendor-result-card')).toHaveCount(4);
 await expect(page.locator('.source-rating').last()).toHaveText('4.5/5 - 40 customer reviews');
 await expect(page.locator('body')).not.toContainText('sample data');await expect(page.locator('body')).not.toContainText('Demo comparison');
});
test('saves and compares real source products',async({page})=>{
 const sources=[offers.sources[0],{title:'Second retailer product',url:'https://greenspoon.co.ke/product/second',price:100,currency:'KES',rating:4,reviewCount:10}];
 await page.route('**/api/products',route=>route.fulfill({json:{sources}}));await page.goto('/');
 await page.getByRole('button',{name:'Save product'}).first().click();await expect(page.locator('#watchCount')).toHaveText('1');
 await page.locator('.shortlist input').nth(0).check();await page.locator('.shortlist input').nth(1).check();await page.locator('#compareSelected').click();
 await expect(page.locator('#drawerContent')).toContainText('Second retailer product');await expect(page.locator('#drawerContent')).toContainText('Customer rating');
 await page.locator('#closeDrawer').click();await page.reload();await page.locator('#watchlistBtn').click();await expect(page.locator('.vendor-result-card')).toHaveCount(1);
});

test('homepage product opens similar alternatives and compares price and ratings',async({page})=>{
 const base={title:'Samsung Galaxy A16',url:'https://avechi.co.ke/product/a16',price:20000,currency:'KES',rating:4.2,reviewCount:20};
 const alternatives=[base,{...base,title:'Samsung Galaxy A26',url:'https://avechi.co.ke/product/a26',price:30000,rating:4.8,reviewCount:12},{...base,title:'Samsung Galaxy A06',url:'https://avechi.co.ke/product/a06',price:15000,rating:null,reviewCount:0}];
 await page.route('**/api/products',route=>route.fulfill({json:{sources:[base]}}));
 await page.route('**/api/search?**',route=>route.fulfill({json:{sources:alternatives}}));
 await page.goto('/');await page.getByRole('button',{name:'Samsung Galaxy A16',exact:true}).click();
 await expect(page.locator('#drawerTitle')).toHaveText(base.title);await page.locator('#findSimilar').click();
 await expect(page.locator('.similar-choice')).toHaveCount(2);
 await expect(page.locator('.similar-choice strong').first()).toHaveText('Samsung Galaxy A06');
 await page.getByRole('checkbox',{name:'Compare Samsung Galaxy A26',exact:true}).check();
 await expect(page.locator('#similarProducts table')).toContainText('Samsung Galaxy A16');
 await expect(page.locator('#similarProducts table')).toContainText('Samsung Galaxy A26');
 await expect(page.locator('#similarProducts table')).toContainText('30,000');
 await expect(page.locator('#similarProducts table')).toContainText('4.8/5');
 await page.getByRole('combobox',{name:'Rank similar products'}).selectOption('rating');
 await expect(page.locator('.similar-choice strong').first()).toHaveText('Samsung Galaxy A26');
 await expect(page.getByRole('checkbox',{name:'Compare Samsung Galaxy A26',exact:true})).toBeChecked();
 await page.getByRole('checkbox',{name:'Compare Samsung Galaxy A06',exact:true}).check();
 await expect(page.locator('#similarProducts table')).toContainText('Not rated');
});
test('similar comparison supports no matches and retry with edited product type',async({page})=>{
 let requests=0;
 await page.route('**/api/search?**',route=>{requests++;return route.fulfill({json:{sources:[]}});});
 await page.goto('/');await page.getByRole('button',{name:'Compare similar products',exact:true}).first().click();
 await expect(page.locator('#similarProducts')).toContainText('No alternatives found');
 await page.getByRole('textbox',{name:'Find similar products'}).fill('headphones');
 await page.locator('.similar-search').getByRole('button',{name:'Find',exact:true}).click();
 await expect.poll(()=>requests).toBe(2);await expect(page.locator('#findSimilar')).toBeEnabled();
});
