import {test,expect} from "@playwright/test";
import {mockShell} from "./fixtures";
for(const list of [false,true]) test(`failed goal check-in retains input and supports retry (${list?"list":"detail"})`,async({page})=>{
 await mockShell(page);let failed=true,count=0;
 const goal={id:"g1",title:"Test goal",status:"in_progress",progress:40,key_results:[{id:"k1",title:"Tasks",current_value:40,target_value:100}],check_ins:[]};
 await page.route("**/api/v1/goals**",r=>{
  if(r.request().method()==="POST"){count++;return failed?r.fulfill({status:503,json:{success:false}}):r.fulfill({json:{success:true,data:{}}});}
  return r.fulfill({json:{success:true,data:new URL(r.request().url()).pathname.endsWith("/g1")?goal:{data:[goal],page:1,totalPages:1,total:1}}});
 });
 await page.goto(list?"/my/goals":"/my/goals/g1");
 if(list){await page.locator('button:has(svg.lucide-chevron-right)').click();await page.getByRole("button",{name:"Check In",exact:true}).click();}
 else await page.getByRole("button",{name:"New",exact:true}).click();
 const input=page.getByRole("spinbutton").first();await input.fill("60");
 const submit=page.getByRole("button",{name:list?"Save":"Submit Check-in",exact:true});
 await submit.click();await expect(page.getByText("Unable to save your check-in. Please try again.",{exact:true})).toBeVisible();
 await expect(input).toHaveValue("60");failed=false;await submit.click();await expect(submit).toHaveCount(0);expect(count).toBe(2);
});
