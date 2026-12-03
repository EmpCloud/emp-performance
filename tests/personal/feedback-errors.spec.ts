import {test,expect} from "@playwright/test";
import {mockShell} from "./fixtures";
test("feedback errors are distinct from empty results and retry works",async({page})=>{
 await mockShell(page); let failed=true;
 await page.route("**/api/v1/feedback/received?*",r=>failed?r.fulfill({status:503,json:{success:false}}):r.fulfill({json:{success:true,data:{data:[],total:0,page:1,totalPages:0}}}));
 await page.goto("/my/feedback");
 await expect(page.getByRole("alert")).toContainText("Unable to load feedback.");
 await expect(page.getByText("No feedback received yet",{exact:true})).toHaveCount(0);
 failed=false;await page.getByRole("button",{name:"Retry feedback"}).click();
 await expect(page.getByText("No feedback received yet",{exact:true})).toBeVisible();
});
