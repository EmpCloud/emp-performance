import {test,expect,type Page} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {mockShell} from './fixtures';
const languages=['en','es','de','fr','pt','hi','ja','zh','ar'];
const dictionaries=Object.fromEntries(languages.map(code=>[code,JSON.parse(fs.readFileSync(path.resolve('packages/client/src/locales',`${code}.json`),'utf8')).integrationOutbox]));
const pagePath='/settings/integration-operations';
const id='11111111-1111-4111-8111-111111111111';
const event={id,event_type:'review_outcome.corrected',aggregate_type:'review',aggregate_id:'review-42',status:'dead',attempts:5,max_attempts:5,replay_count:0,next_attempt_at:null,last_error:null,delivered_at:null,dead_at:null,last_replayed_at:null,created_at:'2026-12-14T07:00:00Z',updated_at:'2026-12-14T07:00:00Z',replayable:true,payload_metadata:{byte_size:120,property_count:4},attempt_history:[]};
async function setup(page:Page,code:string){
 await mockShell(page,'org_admin');await page.route('**/api/v1/integrations/outbox/summary',r=>r.fulfill({json:{success:true,data:{total:1200,pending:12,processing:2,retry:3,delivered:1180,dead:5,ready:12,oldest_pending_at:'2026-12-14T07:00:00Z'}}}));await page.route(/\/api\/v1\/integrations\/outbox(?:\?.*)?$/,r=>r.fulfill({json:{success:true,data:{data:[],page:1,total:0,totalPages:0}}}));await page.route(`**/api/v1/integrations/outbox/${id}`,r=>r.fulfill({json:{success:true,data:event}}));await page.goto(pagePath);await page.locator('button:has(svg.lucide-globe)').click();await page.getByRole('menu').locator(`[lang="${code}"]`).click();await expect(page.locator('html')).toHaveAttribute('lang',code);
}
function leaves(node:any,prefix=''):Record<string,string>{return Object.assign({},...Object.entries(node).map(([key,value])=>typeof value==='string'?{[prefix+key]:value}:leaves(value,prefix+key+'.')));}
const placeholders=(value:string)=>[...value.matchAll(/{{\s*(\w+)(?:,[^}]*)?\s*}}/g)].map(match=>match[1]).sort();

test('all supported locales cover Integration Health keys and preserve placeholders',()=>{
 const base=leaves(dictionaries.en);
 for(const code of languages.slice(1)){
  const translated=leaves(dictionaries[code]);
  for(const [key,value] of Object.entries(base)){
   expect(translated[key],`${code}.${key}`).toBeTruthy();expect(placeholders(translated[key]),`${code}.${key}`).toEqual(placeholders(value));
   if(!(['es','pt'].includes(code)&&key==='details.payloadBytes'))expect(translated[key],`${code}.${key} must not copy English`).not.toBe(value);
  }
 }
 for(const plural of ['zero','one','two','few','many','other'])expect(dictionaries.ar.health[`processing_${plural}`]).toBeTruthy();
});

for(const code of languages.slice(1))test(`${code}: labels, status options, empty state and errors are localized`,async({page})=>{
 await setup(page,code);const text=dictionaries[code];await expect(page.getByRole('heading',{name:text.health.title,exact:true})).toBeVisible();await expect(page.getByRole('heading',{name:text.events.title,exact:true})).toBeVisible();await expect(page.getByRole('heading',{name:text.events.emptyTitle,exact:true})).toBeVisible();await expect(page.getByText('Delivery health',{exact:true})).toHaveCount(0);if(code==='es'){await page.setViewportSize({width:1920,height:1080});await page.screenshot({path:'test-results/integration-spanish-empty.png',fullPage:true});}await expect(page.getByRole('combobox',{name:text.events.statusLabel,exact:true})).toContainText(text.status.dead);await expect(page.getByLabel(text.events.typeLabel,{exact:true})).toHaveAttribute('placeholder',text.events.typePlaceholder);await expect(page.locator('.ih-stat').first()).toContainText(new Intl.NumberFormat(code).format(1200));await page.getByRole('combobox',{name:text.events.statusLabel,exact:true}).selectOption('dead');await expect(page.getByRole('button',{name:text.events.clear,exact:true})).toBeVisible();
 await page.route(/\/api\/v1\/integrations\/outbox(?:\?.*)?$/,r=>r.fulfill({json:{success:false}}));await page.getByRole('button',{name:text.refresh,exact:true}).click();await expect(page.getByRole('alert')).toContainText(text.events.loadError);await expect(page.getByRole('status').filter({hasText:text.live.refreshError})).toBeVisible();
});

for(const code of ['es','ar'])test(`${code}: details and replay confirmation stay localized on mobile`,async({page})=>{
 await setup(page,code);const text=dictionaries[code];await page.route(/\/api\/v1\/integrations\/outbox(?:\?.*)?$/,r=>r.fulfill({json:{success:true,data:{data:[event],page:1,total:1,totalPages:1}}}));await page.getByRole('button',{name:text.refresh,exact:true}).click();await page.getByRole('button',{name:text.events.viewDetails,exact:true}).click();const panel=page.getByRole('region',{name:text.details.title,exact:true});await expect(panel.getByText(text.timeline.empty,{exact:true})).toBeVisible();await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.documentElement.classList.add('dark'));await expect(page.locator('html')).toHaveAttribute('dir',code==='ar'?'rtl':'ltr');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.getByRole('button',{name:text.replay.action,exact:true}).click();await expect(page.getByRole('dialog')).toContainText(text.replay.confirmTitle);await expect(page.getByRole('button',{name:text.replay.confirmAction,exact:true})).toBeVisible();await expect(page.getByRole('dialog').getByRole('button',{name:'Cancel',exact:true})).toHaveCount(0);await page.screenshot({path:`test-results/integration-${code}-dialog.png`,fullPage:true});
});
