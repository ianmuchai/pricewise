const { test, expect } = require('@playwright/test');
const offers={summary:'Compare storage and warranty before buying.',sources:[{title:'Samsung Galaxy A16 128GB',url:'https://avechi.co.ke/product/samsung-galaxy-a16-4g/',excerpt:'Samsung Galaxy A16 KES 20,999',image:'https://avechi.co.ke/source-product.jpg'}]};
test('main search finds a product outside the sample catalog',async({page})=>{
 let requested;
 await page.route('**/source-product.jpg',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'}));
 await page.route('**/api/ai/offers',async route=>{requested=route.request().postDataJSON();await route.fulfill({json:offers});});
 await page.goto('/');await expect(page.locator('#productGrid .card')).toHaveCount(6);
 await page.getByRole('searchbox').fill('Samsung Galaxy A16');
 await page.getByRole('searchbox').press('Enter');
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
 await page.goto('/');await page.getByRole('searchbox').fill('Samsung');await page.locator('#searchForm button').click();
 await expect(page.locator('#vendorResults')).toHaveAttribute('aria-busy','true');
 await expect(page.locator('#emptyState')).toBeHidden();
 await page.getByRole('searchbox').fill('');finish();
 await expect(page.locator('#vendorResults')).toBeHidden();
 await expect(page.locator('#productGrid .card')).toHaveCount(6);
});
test('opening insights generates AI advice and reports failures clearly',async({page})=>{
 let requests=0;
 await page.route('**/api/ai/summary',async route=>{requests++;await route.fulfill(requests===1?{json:{summary:'AI advice: compare warranty and comfort.'}}:{status:503,json:{error:'AI is temporarily unavailable. Please try again.'}});});
 await page.goto('/');await page.locator('[data-compare]').first().click();
 await expect(page.locator('#aiSummary')).toHaveText('AI advice: compare warranty and comfort.');expect(requests).toBe(1);
 await page.locator('#generateAiSummary').click();await expect(page.locator('#aiSummary')).toContainText('temporarily unavailable');await expect(page.locator('#generateAiSummary')).toBeEnabled();
});
test('search errors allow retry without leaving a loading state',async({page})=>{
 let requests=0;
 await page.route('**/api/ai/offers',async route=>{requests++;await route.fulfill(requests===1?{status:502,json:{error:'Retailer search is temporarily unavailable. Try again.'}}:{json:offers});});
 await page.goto('/');await page.getByRole('searchbox').fill('Samsung');await page.locator('#searchForm button').click();
 await expect(page.locator('#vendorResultsStatus')).toContainText('temporarily unavailable');await expect(page.locator('#vendorResults')).toHaveAttribute('aria-busy','false');
 await page.locator('#retailerSearch').click();await expect(page.getByRole('link',{name:'View retailer listing'})).toBeVisible();
});

test('no sourced products does not fall back to generated comparison notes',async({page})=>{
 await page.route('**/api/ai/offers',route=>route.fulfill({json:{summary:'AI-generated notes that should not be displayed',sources:[]}}));
 await page.goto('/');await page.getByRole('searchbox').fill('Unavailable product');await page.locator('#searchForm button').click();
 await expect(page.locator('#vendorResultsStatus')).toHaveText('No retailer products found. Try a more specific product name.');
 await expect(page.locator('#vendorResults')).not.toContainText('AI-generated notes');
 await expect(page.locator('#productGrid')).toBeHidden();
});
