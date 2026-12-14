import {test,expect} from '@playwright/test';
import {mockShell} from './fixtures';
const plan={id:'plan-1',position_title:'Principal Engineer',department:'Engineering',criticality:'critical',status:'identified',candidate_count:2};
const envelope=(items:unknown[],total=items.length,page=1,totalPages=1)=>({success:true,data:{data:items,total,page,totalPages}});
const list=/\/api\/v1\/succession-plans(?:\?.*)?$/;

test('filters persist in URL and layouts remain readable',async({page})=>{
 await mockShell(page);await page.route(list,r=>r.fulfill({json:envelope([plan,{...plan,id:'plan-2',position_title:'Engineering Manager',criticality:'high',status:'developing'}])}));
 await page.goto('/succession');await expect(page.getByRole('link',{name:/Principal Engineer/})).toHaveAttribute('href','/succession/plan-1');
 await page.getByLabel('Criticality',{exact:true}).selectOption('critical');await expect(page).toHaveURL(/criticality=critical/);await page.getByLabel('Status',{exact:true}).selectOption('ready');await page.goBack();await expect(page.getByLabel('Status',{exact:true})).toHaveValue('');
 await page.getByLabel('Search plans',{exact:true}).fill('Engineer');await expect(page).toHaveURL(/search=Engineer/);
 await page.setViewportSize({width:1920,height:1080});await page.screenshot({path:'test-results/succession-desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.documentElement.classList.add('dark'));expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'test-results/succession-mobile-dark.png',fullPage:true});
});

test('load failure retries and filtered empty state can clear filters',async({page})=>{
 await mockShell(page);let fail=true;await page.route(list,r=>fail?r.fulfill({status:503,json:{success:false}}):r.fulfill({json:envelope([])}));await page.goto('/succession?search=Missing');await expect(page.getByRole('alert')).toContainText('Could not load');await expect(page.getByText('No matching plans',{exact:true})).toHaveCount(0);fail=false;await page.getByRole('button',{name:'Try again',exact:true}).click();await expect(page.getByRole('heading',{name:'No matching plans',exact:true})).toBeVisible();await page.getByRole('button',{name:'Clear filters',exact:true}).click();await expect(page).toHaveURL(/\/succession$/);
});

test('creation preserves inputs on failure and submits selected holder',async({page})=>{
 await mockShell(page);let fail=true;let body:any;await page.route('**/api/v1/users',r=>r.fulfill({json:{success:true,data:[{id:9,full_name:'Sam Lee',email:'sam@example.test'}]}}));await page.route(list,r=>{if(r.request().method()==='POST'){body=r.request().postDataJSON();if(fail){fail=false;return r.fulfill({status:503,json:{success:false}});}return r.fulfill({json:{success:true,data:plan}});}return r.fulfill({json:envelope([plan])});});await page.goto('/succession');await page.getByRole('button',{name:'New Plan',exact:true}).click();const dialog=page.getByRole('dialog');await expect(dialog).toBeVisible();await expect(dialog.getByRole('button',{name:'Create Plan',exact:true})).toBeDisabled();await page.getByLabel('Position Title',{exact:false}).fill('Staff Engineer');await page.getByLabel('Current holder',{exact:true}).selectOption('9');await dialog.getByRole('button',{name:'Create Plan',exact:true}).click();await expect(dialog.getByRole('alert')).toContainText('Your inputs are kept');await expect(page.getByLabel('Position Title',{exact:false})).toHaveValue('Staff Engineer');await dialog.getByRole('button',{name:'Create Plan',exact:true}).click();await expect(dialog).toHaveCount(0);expect(body).toMatchObject({position_title:'Staff Engineer',current_holder_id:9,criticality:'medium'});
});

test('deletion is confirmed, failure keeps plan, and final page recovers',async({page})=>{
 await mockShell(page);let deleted=false;let fail=true;let calls=0;await page.route(list,r=>{const current=Number(new URL(r.request().url()).searchParams.get('page')||1);return r.fulfill({json:envelope(deleted&&current===2?[]:[plan],deleted?20:21,current,deleted?1:2)});});await page.route('**/api/v1/succession-plans/plan-1',r=>{calls++;if(fail){fail=false;return r.fulfill({status:503,json:{success:false}});}deleted=true;return r.fulfill({json:{success:true}});});await page.goto('/succession?page=2');await page.getByRole('button',{name:'Delete Principal Engineer',exact:true}).click();await page.getByRole('button',{name:'Cancel',exact:true}).click();expect(calls).toBe(0);await page.getByRole('button',{name:'Delete Principal Engineer',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Delete',exact:true}).click();await expect(page.getByRole('alert').filter({hasText:'Unable to delete'})).toBeVisible();await expect(page.getByRole('link',{name:/Principal Engineer/})).toBeVisible();await page.getByRole('button',{name:'Delete Principal Engineer',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Delete',exact:true}).click();await expect(page).toHaveURL(/page=1/);
});


test('employee cannot delete plans and create dialog supports Escape',async({page})=>{
 await mockShell(page,'employee');await page.route(list,r=>r.fulfill({json:envelope([plan])}));await page.route('**/api/v1/users',r=>r.fulfill({json:{success:true,data:[]}}));await page.goto('/succession');await expect(page.getByRole('link',{name:/Principal Engineer/})).toBeVisible();await expect(page.getByRole('button',{name:'Delete Principal Engineer',exact:true})).toHaveCount(0);await page.getByRole('button',{name:'New Plan',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);
});
