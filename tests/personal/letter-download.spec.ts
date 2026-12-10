import {test,expect} from "@playwright/test";
import {mockShell} from "./fixtures";
test("failed downloads report errors and can be retried",async({page})=>{
 await mockShell(page);let failed=true;const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/api/v1/letters/my?*",r=>r.fulfill({json:{success:true,data:{data:[{id:"l1",type:"appraisal",content:"Letter",created_at:new Date().toISOString()}],total:1,page:1,totalPages:1}}}));
 await page.route("**/api/v1/letters/l1/download",r=>failed?r.fulfill({status:503,json:{success:false}}):r.fulfill({contentType:"text/html",body:"<p>Letter</p>"}));
 await page.goto("/my/letters");await page.locator("main button").filter({hasText:"Appraisal Letter"}).first().click();
 await page.getByRole("button",{name:"Download: Appraisal Letter",exact:true}).click();
 await expect(page.getByText("Could not download this letter. Please try again.",{exact:true})).toBeVisible();
 failed=false;const downloaded=page.waitForEvent("download");await page.getByRole("button",{name:"Download: Appraisal Letter",exact:true}).click();
 expect((await downloaded).suggestedFilename()).toBe("letter_appraisal_l1.html");expect(errors).toEqual([]);
});
