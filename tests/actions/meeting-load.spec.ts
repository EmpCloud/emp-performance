import {test,expect} from "@playwright/test";
import {mockShell} from "./fixtures";
test("meeting outage is retryable rather than reported as missing",async({page})=>{
 await mockShell(page);let failed=true;
 await page.route("**/api/v1/meetings/m1",r=>failed?r.fulfill({status:503,json:{success:false}}):r.fulfill({json:{success:true,data:{id:"m1",title:"Recovered meeting",scheduled_at:new Date().toISOString(),status:"scheduled",agendaItems:[]}}}));
 await page.goto("/my/one-on-ones/m1");await expect(page.getByRole("alert")).toContainText("Unable to load meeting.");
 await expect(page.getByText("Meeting not found.",{exact:true})).toHaveCount(0);
 failed=false;await page.getByRole("button",{name:"Retry meeting",exact:true}).click();await expect(page.getByRole("heading",{name:"Recovered meeting"})).toBeVisible();
});
test("a real missing meeting retains its not-found state",async({page})=>{
 await mockShell(page);await page.route("**/api/v1/meetings/m1",r=>r.fulfill({status:404,json:{success:false}}));
 await page.goto("/my/one-on-ones/m1");await expect(page.getByText("Meeting not found.",{exact:true})).toBeVisible();
});
