import {test,expect,type Page} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {mockShell} from './fixtures';
const codes=['en','es','de','fr','pt','hi','ja','zh','ar'];
const dictionaries=Object.fromEntries(codes.map(code=>[code,JSON.parse(fs.readFileSync(path.resolve('packages/client/src/locales',`${code}.json`),'utf8'))]));
const plan={id:'plan-1',position_title:'Principal Engineer',department:'Engineering',criticality:'critical',status:'identified',candidate_count:2};
const list=/\/api\/v1\/succession-plans(?:\?.*)?$/;
const envelope=(items:unknown[],total=items.length)=>({success:true,data:{data:items,total,page:1,totalPages:total>20?2:1}});
async function setup(page:Page,code:string,items:unknown[]=[plan]){
 await mockShell(page);await page.route(list,r=>r.fulfill({json:envelope(items,items.length?21:0)}));await page.route('**/api/v1/users',r=>r.fulfill({json:{success:true,data:[]}}));await page.goto('/succession');await page.locator('button:has(svg.lucide-globe)').click();await page.getByRole('menu').locator(`[lang="${code}"]`).click();await expect(page.locator('html')).toHaveAttribute('lang',code);
}
function leaves(node:any,prefix=''):Record<string,string>{return Object.assign({},...Object.entries(node).map(([key,value])=>typeof value==='string'?{[prefix+key]:value}:leaves(value,prefix+key+'.')));}
const placeholders=(value:string)=>[...value.matchAll(/{{\s*(\w+)(?:,[^}]*)?\s*}}/g)].map(match=>match[1]).sort();

test('new succession and pagination keys exist in all languages with matching placeholders',()=>{
 for(const code of codes)expect(dictionaries[code].dashboard.welcomeBack).toBeTruthy();
 for(const code of codes.slice(1))for(const namespace of ['succession.ui','pagination']){
  const get=(locale:string)=>namespace==='pagination'?dictionaries[locale].pagination:dictionaries[locale].succession.ui;
  const base=leaves(get('en')),actual=leaves(get(code));for(const [key,value] of Object.entries(base)){expect(actual[key],`${code}.${namespace}.${key}`).toBeTruthy();expect(placeholders(actual[key])).toEqual(placeholders(value));}
 }
 for(const kind of ['zero','one','two','few','many','other']){expect(dictionaries.ar.succession.ui[`planCount_${kind}`]).toBeTruthy();expect(dictionaries.ar.succession[`candidateCount_${kind}`]).toBeTruthy();}
});

for(const code of codes.slice(1))test(`${code}: filters, counts, pagination and create dialog are localized`,async({page})=>{
 await setup(page,code);const text=dictionaries[code].succession;await expect(page.getByRole('heading',{name:text.ui.listTitle,exact:true,level:2})).toBeVisible();await expect(page.getByLabel(text.ui.searchPlans,{exact:true})).toHaveAttribute('placeholder',text.searchPlaceholder);await expect(page.getByRole('button',{name:dictionaries[code].common.search,exact:true})).toBeVisible();await expect(page.getByRole('combobox',{name:text.criticalityLabel,exact:true})).toBeVisible();await expect(page.getByRole('combobox',{name:dictionaries[code].common.status,exact:true})).toBeVisible();await expect(page.getByRole('button',{name:dictionaries[code].pagination.next,exact:true})).toBeVisible();await expect(page.locator('.su-plan h3')).toHaveText('Principal Engineer');await expect(page.getByText('Search plans',{exact:true})).toHaveCount(0);await expect(page.getByText('Succession plans',{exact:true})).toHaveCount(0);
 if(code==='es'){await page.setViewportSize({width:1920,height:1080});await page.screenshot({path:'test-results/succession-spanish.png',fullPage:true});}
 await page.getByRole('button',{name:text.newPlan,exact:true}).click();const dialog=page.getByRole('dialog');await expect(dialog.getByLabel(text.ui.currentHolder,{exact:true})).toContainText(text.ui.selectEmployee);await expect(dialog.getByRole('button',{name:text.ui.closeCreate,exact:true})).toBeVisible();await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.documentElement.classList.add('dark'));expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);if(code==='ar')await page.screenshot({path:'test-results/succession-arabic-create.png',fullPage:true});await dialog.getByRole('button',{name:text.cancel,exact:true}).click();
});

test('Spanish empty/error states and creation failures remain localized',async({page})=>{
 await setup(page,'es',[]);const text=dictionaries.es.succession;let fail=true;await page.route(list,r=>{if(r.request().method()==='POST')return r.fulfill({json:{success:false}});return r.fulfill({json:fail?{success:false}:envelope([])});});await page.getByLabel(text.ui.searchPlans,{exact:true}).fill('Missing');await expect(page.getByRole('alert')).toContainText(text.ui.loadError);fail=false;await page.getByRole('button',{name:text.ui.retry,exact:true}).click();await expect(page.getByRole('heading',{name:text.ui.noMatches,exact:true})).toBeVisible();await page.getByRole('button',{name:text.ui.clearFilters,exact:true}).click();await expect(page.getByRole('heading',{name:text.emptyTitle,exact:true})).toBeVisible();await page.getByRole('button',{name:text.newPlan,exact:true}).click();await page.getByLabel(text.positionTitle,{exact:false}).fill('Staff Engineer');await page.getByRole('button',{name:text.createPlan,exact:true}).click();await expect(page.getByRole('dialog').getByRole('alert')).toHaveText(text.ui.createErrorDetail);await expect(page.getByLabel(text.positionTitle,{exact:false})).toHaveValue('Staff Engineer');
});

test('Spanish delete confirmation and failure are localized',async({page})=>{
 await setup(page,'es');const text=dictionaries.es.succession;await page.route('**/api/v1/succession-plans/plan-1',r=>r.fulfill({json:{success:false}}));await page.getByRole('button',{name:text.ui.deleteActionLabel.replace('{{title}}',plan.position_title),exact:true}).click();await expect(page.getByRole('dialog')).toContainText(text.ui.deleteTitle);await expect(page.getByRole('dialog')).toContainText(text.ui.deleteMessage.replace('{{title}}',plan.position_title));await page.getByRole('dialog').getByRole('button',{name:dictionaries.es.common.delete,exact:true}).click();await expect(page.getByRole('alert').filter({hasText:text.ui.deleteErrorDetail})).toBeVisible();
});
