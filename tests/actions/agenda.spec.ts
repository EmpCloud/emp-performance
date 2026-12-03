import {test,expect} from "@playwright/test";
import {mockShell} from "./fixtures";
test("agenda failures are visible and retry preserves completion state",async({page})=>{
 await mockShell(page);let failed=true,done=false;
 await page.route("**/api/v1/meetings/**",r=>{
  if(r.request().method()==="POST"){if(failed)return r.fulfill({status:503,json:{success:false}});done=true;return r.fulfill({json:{success:true,data:{}}});}
  return r.fulfill({json:{success:true,data:{id:"m1",title:"Meeting",scheduled_at:new Date().toISOString(),status:"scheduled",agendaItems:[{id:"a1",title:"Discuss goals",is_discussed:done}]}}});
 });
 await page.goto("/my/one-on-ones/m1");const button=page.getByRole("button",{name:"Mark agenda item discussed",exact:true});
 await button.click();await expect(page.getByText("Unable to update the agenda item. Please try again.",{exact:true})).toBeVisible();expect(done).toBe(false);
 failed=false;await button.click();await expect(page.getByRole("button",{name:"Agenda item discussed",exact:true})).toBeDisabled();expect(done).toBe(true);
});
