import {test,expect} from "@playwright/test";
import {mockShell} from "./fixtures";
const cycle={id:"c1",name:"Annual performance review",status:"in_review",framework_id:"f1"};
const nomination={id:"n1",employee_id:8,status:"approved"};
async function setup(page:import('@playwright/test').Page){
 await mockShell(page);
 const state={responseFail:false,frameworkFail:false,submitFail:false,submitted:false,payload:null as any};
 await page.route("**/api/v1/review-cycles**",route=>route.fulfill({json:{success:true,data:{data:[cycle,{...cycle,id:"closed",status:"closed"}],page:1,totalPages:1}}}));
 await page.route("**/api/v1/users**",route=>route.fulfill({json:{success:true,data:[{id:8,full_name:"Alex Jones"}]}}));
 await page.route("**/api/v1/competencies/**",route=>state.frameworkFail?route.fulfill({status:503,json:{success:false}}):route.fulfill({json:{success:true,data:{competencies:[{id:"skill1",name:"Communication",description:"Share clear, timely information."}]}}}));
 await page.route("**/api/v1/peer-reviews/**",route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.endsWith('/nominations'))return route.fulfill({json:{success:true,data:{data:[nomination],page:1,totalPages:1}}});
  if(path.endsWith('/response'))return state.responseFail?route.fulfill({status:503,json:{success:false}}):route.fulfill({json:{success:true,data:state.submitted?{status:"submitted",overall_rating:4,strengths:"Clear communication",ratings:[]}:null}});
  state.payload=route.request().postDataJSON();
  if(state.submitFail){state.submitFail=false;return route.fulfill({status:503,json:{success:false}});}
  state.submitted=true;return route.fulfill({json:{success:true,data:{}}});
 });return state;
}
async function select(page:import('@playwright/test').Page){await page.goto('/peer-reviews/submit');await page.getByLabel('Review Cycle',{exact:true}).selectOption('c1');await page.getByLabel('Colleague to review',{exact:true}).selectOption('n1');}
test('review validation, failed submission retry and submitted read-only state',async({page})=>{
 const state=await setup(page);state.submitFail=true;await select(page);
 await page.getByRole('button',{name:'Submit Peer Review',exact:true}).click();expect(state.payload).toBeNull();
 await page.getByRole('group',{name:'Overall Rating'}).getByRole('radio',{name:'4 out of 5',exact:true}).check();
 await page.getByLabel('Key Strengths',{exact:true}).fill('Clear communication');await page.getByRole('button',{name:'Submit Peer Review',exact:true}).click();await expect(page.getByRole('alert')).toContainText('Your feedback is kept');await expect(page.getByLabel('Key Strengths',{exact:true})).toHaveValue('Clear communication');
 await page.getByRole('button',{name:'Submit Peer Review',exact:true}).click();await expect(page.getByText('This peer review has been submitted and can no longer be edited.')).toBeVisible();expect(state.payload).toMatchObject({overall_rating:4,strengths:'Clear communication',ratings:[]});await expect(page.getByLabel('Key Strengths',{exact:true})).toBeDisabled();await expect(page.getByRole('button',{name:'Submit Peer Review',exact:true})).toHaveCount(0);
});
test('response and framework failures never expose an editable blank review',async({page})=>{
 const state=await setup(page);state.responseFail=true;await select(page);await expect(page.getByText('Unable to load this review.')).toBeVisible();await expect(page.getByLabel('Key Strengths',{exact:true})).toHaveCount(0);state.responseFail=false;await page.getByRole('button',{name:'Try again',exact:true}).click();await expect(page.getByLabel('Key Strengths',{exact:true})).toBeVisible();
 state.frameworkFail=true;await page.reload();await page.getByLabel('Review Cycle',{exact:true}).selectOption('c1');await page.getByLabel('Colleague to review',{exact:true}).selectOption('n1');await expect(page.getByText('Unable to load the competency framework.')).toBeVisible();state.frameworkFail=false;await page.getByRole('button',{name:'Try again',exact:true}).click();await expect(page.getByText('Communication',{exact:true})).toBeVisible();
});
test('keyboard ratings, protected drafts, responsive light and dark layouts',async({page})=>{
 await setup(page);await select(page);await expect(page.getByRole('option',{name:/closed/})).toHaveCount(0);
 const radio=page.getByRole('group',{name:'Overall Rating'}).getByRole('radio',{name:'3 out of 5',exact:true});await radio.focus();await radio.press('Space');await expect(radio).toBeChecked();await page.getByLabel('Key Strengths',{exact:true}).fill('Examples of strong teamwork');
 page.once('dialog',dialog=>dialog.dismiss());await page.getByLabel('Review Cycle',{exact:true}).selectOption('');await expect(page.getByLabel('Review Cycle',{exact:true})).toHaveValue('c1');await expect(page.getByLabel('Key Strengths',{exact:true})).toHaveValue('Examples of strong teamwork');
 await page.getByRole('heading',{name:'Submit Peer Review',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:'test-results/peer-submit-desktop.png',fullPage:true});await page.setViewportSize({width:390,height:844});await page.evaluate(()=>document.documentElement.classList.add('dark'));expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.getByRole('heading',{name:'Submit Peer Review',exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:'test-results/peer-submit-mobile-dark.png',fullPage:true});
});

test('empty assignments disable colleague selection and use a neutral icon',async({page})=>{
 await setup(page);await page.route('**/api/v1/peer-reviews/nominations**',route=>route.fulfill({json:{success:true,data:{data:[],page:1,totalPages:0}}}));
 await page.goto('/peer-reviews/submit');await page.getByLabel('Review Cycle',{exact:true}).selectOption('c1');await expect(page.getByRole('heading',{name:'No approved nominations',exact:true})).toBeVisible();await expect(page.getByLabel('Colleague to review',{exact:true})).toBeDisabled();await expect(page.locator('.ps-state .lucide-clipboard-check')).toBeVisible();
});
