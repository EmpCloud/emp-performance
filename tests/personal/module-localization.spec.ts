import {test, expect, type Page} from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import {mockShell} from './fixtures';

const localePath=path.resolve('packages/client/src/locales');
const manifest=JSON.parse(fs.readFileSync(path.resolve('packages/client/src/lib/module-ui-source.json'),'utf8'));
const read=(code:string)=>JSON.parse(fs.readFileSync(path.join(localePath,`${code}.json`),'utf8'));
const copy=(code:string,source:string)=>read(code).moduleUi[manifest[source]];
async function change(page:Page,code:string){
 await page.locator('button:has(svg.lucide-globe)').click();
 await page.getByRole('menu').locator(`[lang="${code}"]`).click();
 await expect(page.locator('html')).toHaveAttribute('lang',code);
}
async function options(page:Page){
 await page.route('**/api/v1/users**',r=>r.fulfill({json:{success:true,data:[{id:7,full_name:'Test Admin',email:'admin@example.test'},{id:8,full_name:'Alex Colleague',email:'alex@example.test'}]}}));
 await page.route('**/api/v1/review-cycles**',r=>r.fulfill({json:{success:true,data:{data:[],page:1,totalPages:0,total:0,perPage:100}}}));
 await page.route('**/api/v1/career-paths**',r=>r.fulfill({json:{success:true,data:{data:[],page:1,totalPages:0,total:0,perPage:100}}}));
 await page.route('**/api/v1/competencies**',r=>r.fulfill({json:{success:true,data:{data:[],page:1,totalPages:0,total:0,perPage:100}}}));
}

for(const code of ['es','de','fr','pt','hi','ja','zh','ar'])test(`${code}: creation forms translate without changing input or API enums`,async({page})=>{
 await mockShell(page,'hr_admin',code);await options(page);
 const crashes:string[]=[];page.on('pageerror',e=>crashes.push(e.message));
 await page.goto('/goals/new');
 await expect(page.getByRole('heading',{name:copy(code,'Create Goal'),exact:true})).toBeVisible();
 await expect(page.getByText(copy(code,'Define a new goal with key results.'),{exact:true})).toBeVisible();
 const title=page.getByPlaceholder(copy(code,'e.g. Increase customer satisfaction score to 90%'));
 await title.fill('Keep my unsaved goal title');
 const category=page.locator('select').filter({has:page.locator('option[value="individual"]')}).first();
 await category.selectOption('team');
 await change(page,'en');
 await expect(page.getByPlaceholder('e.g. Increase customer satisfaction score to 90%')).toHaveValue('Keep my unsaved goal title');
 await expect(category).toHaveValue('team');
 await expect(page.getByRole('heading',{name:'Create Goal',exact:true})).toBeVisible();
 expect(crashes).toEqual([]);
 if(code==='ar'){
  await change(page,'ar');await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>document.documentElement.classList.add('dark'));
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:'test-results/module-localization-arabic-form.png',fullPage:true});
 }
});

for(const [route,heading] of [
 ['/career-paths/new','Create Career Path'],['/career-paths','Career Paths'],
 ['/career-paths/roster','Career Track Roster'],['/career-paths/tracks','Employee Career Track'],
 ['/competencies/new','Create Framework'],['/one-on-ones/new','Schedule Meeting'],
 ['/pips/new','Create PIP'],['/pips','Performance Improvement Plans'],
 ['/letters/templates','Letter Templates'],['/settings/notification-log','Notification Log'],
 ['/profile','My Profile'],['/notifications','Notifications'],
] as const)test(`Spanish route: ${route}`,async({page})=>{
 await mockShell(page,'hr_admin','es');await options(page);
 await page.route('**/api/v1/auth/profile',r=>r.fulfill({json:{success:true,data:{id:7,first_name:'Test',last_name:'Admin',role:'hr_admin',has_password:true}}}));
 await page.goto(route);
 await expect(page.getByRole('heading',{name:copy('es',heading),exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:heading,exact:true})).toHaveCount(0);
});

test('Spanish mutation failures use a localized fallback and keep the form draft',async({page})=>{
 await mockShell(page,'hr_admin','es');await options(page);
 await page.route('**/api/v1/goals',route=>route.request().method()==='POST'?route.fulfill({status:503,json:{success:false,error:{message:'Internal English service failure'}}}):route.fallback());
 await page.goto('/goals/new');
 await page.getByPlaceholder(copy('es','e.g. Increase customer satisfaction score to 90%')).fill('Private saved title');
 await page.getByRole('button',{name:copy('es','Create Goal'),exact:true}).click();
 await expect(page.getByText(copy('es','Failed to create goal'),{exact:true})).toBeVisible();
 await expect(page.getByText('Internal English service failure',{exact:true})).toHaveCount(0);
 await expect(page.getByPlaceholder(copy('es','e.g. Increase customer satisfaction score to 90%'))).toHaveValue('Private saved title');
});

test('Spanish detail status labels, dates and confirmation stay localized',async({page})=>{
 await mockShell(page,'hr_admin','es');await options(page);
 await page.route('**/api/v1/meetings/example',r=>r.fulfill({json:{success:true,data:{id:'example',title:'Untouched meeting title',employee_id:8,manager_id:7,employee_name:'Alex Colleague',manager_name:'Test Admin',scheduled_at:'2026-12-14T10:00:00Z',duration_minutes:30,status:'scheduled',agendaItems:[],actionItems:[],meeting_notes:null}}}));
 await page.goto('/one-on-ones/example');
 await expect(page.getByRole('heading',{name:'Untouched meeting title',exact:true})).toBeVisible();
 await expect(page.getByText(copy('es','Scheduled'),{exact:true})).toBeVisible();
 await page.getByRole('button',{name:copy('es','Delete'),exact:true}).click();
 await expect(page.getByRole('dialog')).toContainText(copy('es','Delete meeting?'));
 await expect(page.getByRole('dialog')).toContainText(copy('es','Permanently delete this meeting and all its items?'));
 await page.getByRole('dialog').getByRole('button',{name:read('es').common.cancel,exact:true}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
});
